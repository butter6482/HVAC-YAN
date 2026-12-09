import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const OPENROUTER_API_KEY = Deno.env.get('OPENROUTER_API_KEY')!
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
const MODEL = 'google/gemini-flash-1.5'

// ─── Tool definitions ────────────────────────────────────────────────────────

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'buscar_citas',
      description: 'Busca citas (mantenimientos) por rango de fechas, nombre de cliente o estado. Úsala para responder preguntas sobre la agenda.',
      parameters: {
        type: 'object',
        properties: {
          desde: { type: 'string', description: 'Fecha de inicio YYYY-MM-DD (opcional)' },
          hasta: { type: 'string', description: 'Fecha fin YYYY-MM-DD (opcional)' },
          cliente: { type: 'string', description: 'Texto a buscar en el nombre del cliente (opcional)' },
          estado: { type: 'string', enum: ['pending', 'scheduled', 'completed', 'cancelled'], description: 'Filtrar por estado (opcional)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'consultar_cliente',
      description: 'Obtiene información de un cliente (próxima cita, frecuencia, equipos). Úsala cuando el usuario pregunte por un cliente específico.',
      parameters: {
        type: 'object',
        required: ['nombre'],
        properties: {
          nombre: { type: 'string', description: 'Nombre o parte del nombre del cliente' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cancelar_cita',
      description: 'Cancela una cita pendiente o confirmada dado su ID. Pregunta confirmación antes de usar esta herramienta.',
      parameters: {
        type: 'object',
        required: ['cita_id', 'razon'],
        properties: {
          cita_id: { type: 'string', description: 'UUID de la cita (maintenance_record) a cancelar' },
          razon: { type: 'string', description: 'Motivo de la cancelación' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'reprogramar_cita',
      description: 'Cambia la fecha (y opcionalmente la hora) de una cita existente.',
      parameters: {
        type: 'object',
        required: ['cita_id', 'nueva_fecha'],
        properties: {
          cita_id: { type: 'string', description: 'UUID de la cita a reprogramar' },
          nueva_fecha: { type: 'string', description: 'Nueva fecha YYYY-MM-DD' },
          nueva_hora: { type: 'string', description: 'Nueva hora ISO 8601 con zona, p.ej. 2026-01-15T10:00:00-04:00 (opcional)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'verificar_disponibilidad',
      description: 'Devuelve los días de un mes que ya tienen citas y los que están libres.',
      parameters: {
        type: 'object',
        required: ['año', 'mes'],
        properties: {
          año: { type: 'integer', description: 'Año, p.ej. 2026' },
          mes: { type: 'integer', description: 'Mes 1-12' },
        },
      },
    },
  },
]

// ─── Tool execution ──────────────────────────────────────────────────────────

async function executeTool(name: string, args: Record<string, unknown>, userId: string): Promise<string> {
  if (name === 'buscar_citas') {
    const { desde, hasta, cliente, estado } = args as {
      desde?: string; hasta?: string; cliente?: string; estado?: string
    }
    let q = db
      .from('maintenance_records')
      .select('id, due_date, scheduled_at, status, cancellation_reason, price, clients!inner(full_name, address, equipment_count, user_id)')
      .eq('clients.user_id', userId)
      .order('due_date')

    if (desde) q = q.gte('due_date', desde)
    if (hasta) q = q.lte('due_date', hasta)
    if (estado) q = q.eq('status', estado)

    const { data, error } = await q
    if (error) return `Error al buscar citas: ${error.message}`

    let results = data ?? []
    if (cliente) {
      const q = cliente.toLowerCase()
      results = results.filter((r) => {
        const c = r.clients as { full_name: string } | null
        return c?.full_name.toLowerCase().includes(q)
      })
    }

    if (!results.length) return 'No se encontraron citas con esos criterios.'
    return results.map(r => {
      const c = r.clients as { full_name: string; address: string } | null
      const hora = r.scheduled_at
        ? new Date(r.scheduled_at).toLocaleString('es-PR', { timeZone: 'America/Puerto_Rico', hour: '2-digit', minute: '2-digit' })
        : 'sin hora'
      return `ID:${r.id} | ${r.due_date} | ${c?.full_name} | ${r.status} | ${hora} | ${c?.address ?? ''}`
    }).join('\n')
  }

  if (name === 'consultar_cliente') {
    const { nombre } = args as { nombre: string }
    const { data, error } = await db
      .from('clients')
      .select('id, full_name, phone, address, equipment_count, maintenance_frequency_months, next_maintenance_date, last_maintenance_date, notes, is_active')
      .eq('user_id', userId)
      .ilike('full_name', `%${nombre}%`)

    if (error) return `Error al buscar cliente: ${error.message}`
    if (!data?.length) return `No se encontró ningún cliente con el nombre "${nombre}".`
    return data.map(c =>
      `ID:${c.id} | ${c.full_name} | Tel:${c.phone} | ${c.address ?? 'sin dirección'} | ${c.equipment_count} equipos | Frecuencia:${c.maintenance_frequency_months}m | Próximo:${c.next_maintenance_date} | Activo:${c.is_active}`
    ).join('\n')
  }

  if (name === 'cancelar_cita') {
    const { cita_id, razon } = args as { cita_id: string; razon: string }

    // Verify the record belongs to this user
    const { data: rec, error: fetchErr } = await db
      .from('maintenance_records')
      .select('id, status, clients!inner(user_id)')
      .eq('id', cita_id)
      .eq('clients.user_id', userId)
      .single()

    if (fetchErr || !rec) return `Cita no encontrada o no tienes permiso para cancelarla.`
    if (rec.status === 'cancelled') return `Esa cita ya está cancelada.`
    if (rec.status === 'completed') return `No se puede cancelar una cita ya completada.`

    const { error } = await db
      .from('maintenance_records')
      .update({ status: 'cancelled', cancellation_reason: razon })
      .eq('id', cita_id)

    if (error) return `Error al cancelar: ${error.message}`
    return `✅ Cita ${cita_id} cancelada. Motivo: ${razon}`
  }

  if (name === 'reprogramar_cita') {
    const { cita_id, nueva_fecha, nueva_hora } = args as {
      cita_id: string; nueva_fecha: string; nueva_hora?: string
    }

    const { data: rec, error: fetchErr } = await db
      .from('maintenance_records')
      .select('id, status, clients!inner(user_id)')
      .eq('id', cita_id)
      .eq('clients.user_id', userId)
      .single()

    if (fetchErr || !rec) return `Cita no encontrada o no tienes permiso.`
    if (rec.status === 'completed') return `No se puede reprogramar una cita completada.`
    if (rec.status === 'cancelled') return `No se puede reprogramar una cita cancelada.`

    const update: Record<string, unknown> = { due_date: nueva_fecha }
    if (nueva_hora) update.scheduled_at = nueva_hora

    const { error } = await db
      .from('maintenance_records')
      .update(update)
      .eq('id', cita_id)

    if (error) return `Error al reprogramar: ${error.message}`
    return `✅ Cita reprogramada al ${nueva_fecha}${nueva_hora ? ' a las ' + nueva_hora : ''}.`
  }

  if (name === 'verificar_disponibilidad') {
    const { año, mes } = args as { año: number; mes: number }
    const from = `${año}-${String(mes).padStart(2, '0')}-01`
    const lastDay = new Date(año, mes, 0).getDate()
    const to = `${año}-${String(mes).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

    const { data, error } = await db
      .from('maintenance_records')
      .select('due_date, status, clients!inner(full_name, user_id)')
      .eq('clients.user_id', userId)
      .gte('due_date', from)
      .lte('due_date', to)
      .in('status', ['pending', 'scheduled'])

    if (error) return `Error al verificar: ${error.message}`

    const busy: Record<string, string[]> = {}
    for (const r of data ?? []) {
      const c = r.clients as { full_name: string } | null
      if (!busy[r.due_date]) busy[r.due_date] = []
      busy[r.due_date].push(c?.full_name ?? '?')
    }

    const lines: string[] = []
    for (let d = 1; d <= lastDay; d++) {
      const date = `${año}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      if (busy[date]) {
        lines.push(`${date}: OCUPADO (${busy[date].join(', ')})`)
      } else {
        lines.push(`${date}: libre`)
      }
    }
    return lines.join('\n')
  }

  return `Herramienta desconocida: ${name}`
}

// ─── Main handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return Response.json({ error: 'Método no permitido' }, { status: 405 })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return Response.json({ error: 'No autorizado' }, { status: 401 })

  const { data: { user }, error: authErr } = await db.auth.getUser(authHeader.replace('Bearer ', ''))
  if (authErr || !user) return Response.json({ error: 'Sesión inválida' }, { status: 401 })

  const { message, history } = await req.json() as { message: string; history?: { role: string; content: string }[] }
  if (!message?.trim()) return Response.json({ error: 'Mensaje vacío' }, { status: 400 })

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' })

  const systemPrompt = `Eres el Asistente IA de INNOVA AIR CONDITION, una empresa de aire acondicionado en Puerto Rico.
Ayudas al técnico a gestionar su agenda, clientes y citas de mantenimiento.
Responde siempre en español, de forma concisa y directa.
Hoy es ${today} (hora de Puerto Rico).

INSTRUCCIONES:
- Usa las herramientas disponibles para consultar datos reales, no inventes información.
- Antes de cancelar o reprogramar una cita, confirma los detalles al usuario.
- Para operaciones destructivas (cancelar), siempre confirma antes de ejecutar.
- Cuando des IDs, muéstralos solo si el usuario los pide explícitamente.
- Usa formato claro: fechas como "15 de enero", horas como "10:00 AM".`

  const messages: { role: string; content: string }[] = [
    ...(history ?? []).slice(-8), // últimos 8 mensajes de historial
    { role: 'user', content: message },
  ]

  // Agentic loop: hasta 5 iteraciones de tool calling
  let toolCallResults: { name: string; result: string }[] = []
  let finalReply = ''

  for (let iter = 0; iter < 5; iter++) {
    const payload: Record<string, unknown> = {
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages,
        ...(toolCallResults.length > 0
          ? [{ role: 'assistant', content: toolCallResults.map(t => `[${t.name}]: ${t.result}`).join('\n') }]
          : []),
      ],
      max_tokens: 800,
      tools: TOOLS,
      tool_choice: 'auto',
    }

    const res = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://hvac-yan.vercel.app',
        'X-Title': 'INNOVA AIR CONDITION',
      },
      body: JSON.stringify(payload),
    })

    if (!res.ok) {
      const err = await res.text()
      return Response.json({ error: `OpenRouter error: ${err}` }, { status: 500 })
    }

    const data = await res.json() as {
      choices: {
        message: {
          content?: string
          tool_calls?: { id: string; function: { name: string; arguments: string } }[]
        }
        finish_reason: string
      }[]
    }

    const choice = data.choices?.[0]
    if (!choice) break

    // If no tool calls, we have the final reply
    if (!choice.message.tool_calls?.length || choice.finish_reason === 'stop') {
      finalReply = choice.message.content ?? 'No pude generar una respuesta.'
      break
    }

    // Execute tool calls
    toolCallResults = []
    for (const tc of choice.message.tool_calls) {
      let args: Record<string, unknown> = {}
      try { args = JSON.parse(tc.function.arguments) } catch { /* use empty */ }
      const result = await executeTool(tc.function.name, args, user.id)
      toolCallResults.push({ name: tc.function.name, result })
    }
  }

  if (!finalReply) finalReply = 'No pude completar la solicitud. Inténtalo de nuevo.'

  return Response.json({ reply: finalReply, toolsUsed: toolCallResults.map(t => t.name) })
})
