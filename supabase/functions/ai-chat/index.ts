import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const OPENROUTER_API_KEY = Deno.env.get('OPENROUTER_API_KEY')!
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return Response.json({ error: 'Método no permitido' }, { status: 405 })

  // Verificar sesión del usuario
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return Response.json({ error: 'No autorizado' }, { status: 401 })

  const { data: { user }, error: authErr } = await db.auth.getUser(authHeader.replace('Bearer ', ''))
  if (authErr || !user) return Response.json({ error: 'Sesión inválida' }, { status: 401 })

  const { message } = await req.json() as { message: string }
  if (!message?.trim()) return Response.json({ error: 'Mensaje vacío' }, { status: 400 })

  // Cargar citas del usuario (próximos 60 días + último mes)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' })
  const from = new Date(today)
  from.setDate(from.getDate() - 30)
  const to = new Date(today)
  to.setDate(to.getDate() + 60)

  const { data: records } = await db
    .from('maintenance_records')
    .select('due_date, scheduled_at, status, clients(full_name, address, equipment_count)')
    .eq('clients.user_id', user.id)
    .gte('due_date', from.toISOString().slice(0, 10))
    .lte('due_date', to.toISOString().slice(0, 10))
    .order('due_date')

  const { data: clients } = await db
    .from('clients')
    .select('full_name, next_maintenance_date, maintenance_frequency_months, equipment_count, is_active')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .order('next_maintenance_date')

  const context = `
Eres un asistente inteligente para un técnico de HVAC en Puerto Rico que usa la app HVAC-YAN.
Tienes acceso a su agenda y clientes. Responde de forma concisa y útil en español.
Hoy es ${today} (hora de Puerto Rico).

CLIENTES ACTIVOS:
${(clients ?? []).map(c => `- ${c.full_name}: ${c.equipment_count} equipos, próximo mantenimiento ${c.next_maintenance_date}, frecuencia cada ${c.maintenance_frequency_months} meses`).join('\n')}

CITAS PRÓXIMAS Y RECIENTES (últimos 30 días + próximos 60):
${(records ?? []).map(r => {
  const c = r.clients as { full_name: string; address: string; equipment_count: number } | null
  const time = r.scheduled_at ? new Date(r.scheduled_at).toLocaleString('es-PR', { timeZone: 'America/Puerto_Rico', hour: '2-digit', minute: '2-digit' }) : 'hora no definida'
  return `- ${r.due_date} | ${c?.full_name ?? '?'} | ${r.status} | ${time} | ${c?.address ?? 'sin dirección'}`
}).join('\n') || 'No hay citas en este período.'}

Cuando el usuario pregunte por disponibilidad, considera "libre" cualquier día que no tenga cita scheduled o pending.
`.trim()

  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://hvac-yan.vercel.app',
      'X-Title': 'HVAC-YAN',
    },
    body: JSON.stringify({
      model: 'google/gemini-flash-1.5',
      messages: [
        { role: 'system', content: context },
        { role: 'user', content: message },
      ],
      max_tokens: 500,
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    return Response.json({ error: `OpenRouter error: ${err}` }, { status: 500 })
  }

  const data = await res.json() as { choices: { message: { content: string } }[] }
  const reply = data.choices?.[0]?.message?.content ?? 'No pude generar una respuesta.'

  return Response.json({ reply })
})
