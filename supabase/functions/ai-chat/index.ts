import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import { validPrice } from '../_shared/price.ts'

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

// ─── Provider configuration ───────────────────────────────────────────────────

const GROQ_API_KEY       = Deno.env.get('GROQ_API_KEY') ?? ''
const OPENROUTER_API_KEY = Deno.env.get('OPENROUTER_API_KEY') ?? ''

const PROVIDERS = [
  {
    name: 'groq-120b',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-120b',
    apiKey: () => GROQ_API_KEY,
    headers: () => ({
      'Authorization': `Bearer ${GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    }),
    enabled: () => !!GROQ_API_KEY,
  },
  {
    name: 'groq-20b',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-20b',
    apiKey: () => GROQ_API_KEY,
    headers: () => ({
      'Authorization': `Bearer ${GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    }),
    enabled: () => !!GROQ_API_KEY,
  },
  {
    name: 'openrouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'google/gemini-flash-1.5',
    apiKey: () => OPENROUTER_API_KEY,
    headers: () => ({
      'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://hvac-yan.vercel.app',
      'X-Title': 'INNOVA AIR CONDITION',
    }),
    enabled: () => !!OPENROUTER_API_KEY,
  },
] as const

const TIMEOUT_MS = 25_000

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...CORS, ...(init?.headers ?? {}) },
  })
}

// ─── Tool definitions ────────────────────────────────────────────────────────

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'buscar_citas',
      description: 'Busca citas (mantenimientos) por rango de fechas, nombre de cliente o estado.',
      parameters: {
        type: 'object',
        properties: {
          desde:   { type: 'string', description: 'Fecha inicio YYYY-MM-DD (opcional)' },
          hasta:   { type: 'string', description: 'Fecha fin YYYY-MM-DD (opcional)' },
          cliente: { type: 'string', description: 'Texto a buscar en nombre del cliente (opcional)' },
          estado:  { type: 'string', enum: ['pending','scheduled','completed','cancelled'], description: 'Estado (opcional)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'consultar_cliente',
      description: 'Obtiene datos de un cliente: próxima cita, frecuencia, equipos, teléfono.',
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
      name: 'verificar_disponibilidad',
      description: 'Devuelve días con citas y días libres de un mes.',
      parameters: {
        type: 'object',
        required: ['año', 'mes'],
        properties: {
          año: { type: 'integer', description: 'Año, ej. 2026' },
          mes: { type: 'integer', description: 'Mes 1-12' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'crear_cita',
      description: 'Crea un mantenimiento solo si el usuario pide una cita nueva y confirma. Para cambiar el precio de una cita existente, usa editar_precio_cita.',
      parameters: {
        type: 'object',
        required: ['cliente_id', 'fecha'],
        properties: {
          cliente_id:    { type: 'string', description: 'UUID del cliente' },
          fecha:         { type: 'string', description: 'Fecha YYYY-MM-DD' },
          hora_inicio:   { type: 'string', description: 'ISO 8601 con zona, ej. 2026-12-15T10:00:00-04:00 (opcional)' },
          precio:        { type: 'number', description: 'Precio en dólares (opcional)' },
          duracion_horas:{ type: 'number', description: 'Duración en horas (default 1)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'editar_precio_cita',
      description: 'Cambia solo el precio de una cita existente. Identifica la cita con buscar_citas y pide confirmación antes de editar.',
      parameters: {
        type: 'object',
        required: ['cita_id', 'precio'],
        properties: {
          cita_id: { type: 'string', description: 'UUID de la cita existente obtenido con buscar_citas' },
          precio: { type: 'number', description: 'Nuevo precio en dólares, con un máximo de dos decimales' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cancelar_cita',
      description: 'Cancela una cita. Siempre pide confirmación antes de usar.',
      parameters: {
        type: 'object',
        required: ['cita_id', 'razon'],
        properties: {
          cita_id: { type: 'string', description: 'UUID de la cita' },
          razon:   { type: 'string', description: 'Motivo de cancelación' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'reprogramar_cita',
      description: 'Cambia fecha u hora de una cita. Siempre confirma antes.',
      parameters: {
        type: 'object',
        required: ['cita_id', 'nueva_fecha'],
        properties: {
          cita_id:    { type: 'string', description: 'UUID de la cita' },
          nueva_fecha:{ type: 'string', description: 'Nueva fecha YYYY-MM-DD' },
          nueva_hora: { type: 'string', description: 'Nueva hora ISO 8601 con zona (opcional)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'confirmar_cita',
      description: 'Cambia el estado de una cita a "scheduled" (confirmada).',
      parameters: {
        type: 'object',
        required: ['cita_id'],
        properties: {
          cita_id: { type: 'string', description: 'UUID de la cita a confirmar' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'completar_mantenimiento',
      description: 'Marca un mantenimiento como completado y registra el precio final.',
      parameters: {
        type: 'object',
        required: ['cita_id'],
        properties: {
          cita_id:     { type: 'string', description: 'UUID de la cita completada' },
          precio_final:{ type: 'number', description: 'Precio cobrado (opcional)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'consultar_ingresos',
      description: 'Devuelve total de ingresos y servicios completados del período.',
      parameters: {
        type: 'object',
        properties: {
          desde: { type: 'string', description: 'Fecha inicio YYYY-MM-DD (default: inicio del mes)' },
          hasta: { type: 'string', description: 'Fecha fin YYYY-MM-DD (default: hoy)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'crear_cliente',
      description: 'Registra un nuevo cliente. Pide los datos faltantes antes de llamar.',
      parameters: {
        type: 'object',
        required: ['nombre', 'telefono', 'equipos'],
        properties: {
          nombre:            { type: 'string', description: 'Nombre completo' },
          telefono:          { type: 'string', description: 'Teléfono ej. 7875550000' },
          equipos:           { type: 'integer', description: 'Cantidad de equipos de AC' },
          frecuencia_meses:  { type: 'integer', description: 'Frecuencia mantenimiento en meses (default 3)' },
          direccion:         { type: 'string', description: 'Dirección (opcional)' },
          notas:             { type: 'string', description: 'Notas (opcional)' },
        },
      },
    },
  },
]

// ─── Tool execution ──────────────────────────────────────────────────────────

async function executeTool(name: string, args: Record<string, unknown>, userId: string): Promise<string> {
  if (name === 'buscar_citas') {
    const { desde, hasta, cliente, estado } = args as { desde?:string; hasta?:string; cliente?:string; estado?:string }
    let q = db
      .from('maintenance_records')
      .select('id, due_date, scheduled_at, status, price, clients!inner(full_name, address, equipment_count, user_id)')
      .eq('clients.user_id', userId)
      .order('due_date')
    if (desde)  q = q.gte('due_date', desde)
    if (hasta)  q = q.lte('due_date', hasta)
    if (estado) q = q.eq('status', estado)
    const { data, error } = await q
    if (error) return `Error: ${error.message}`
    let results = data ?? []
    if (cliente) {
      const kw = cliente.toLowerCase()
      results = results.filter(r => (r.clients as {full_name:string}|null)?.full_name.toLowerCase().includes(kw))
    }
    if (!results.length) return 'No se encontraron citas con esos criterios.'
    return results.map(r => {
      const c = r.clients as {full_name:string; address?:string}|null
      const hora = r.scheduled_at
        ? new Date(r.scheduled_at).toLocaleString('es-PR', {timeZone:'America/Puerto_Rico', hour:'2-digit', minute:'2-digit'})
        : 'sin hora'
      return `ID:${r.id} | ${r.due_date} | ${c?.full_name} | ${r.status} | ${hora} | $${r.price ?? '—'}`
    }).join('\n')
  }

  if (name === 'consultar_cliente') {
    const { nombre } = args as {nombre:string}
    const { data, error } = await db
      .from('clients')
      .select('id, full_name, phone, address, equipment_count, maintenance_frequency_months, next_maintenance_date, last_maintenance_date, is_active, notes')
      .eq('user_id', userId)
      .ilike('full_name', `%${nombre}%`)
    if (error) return `Error: ${error.message}`
    if (!data?.length) return `No se encontró cliente con nombre "${nombre}".`
    return data.map(c =>
      `ID:${c.id} | ${c.full_name} | Tel:${c.phone} | ${c.address ?? 'sin dirección'} | ${c.equipment_count} equipos | Frecuencia:${c.maintenance_frequency_months}m | Próximo:${c.next_maintenance_date ?? '—'}`
    ).join('\n')
  }

  if (name === 'verificar_disponibilidad') {
    const { año, mes } = args as {año:number; mes:number}
    const from    = `${año}-${String(mes).padStart(2,'0')}-01`
    const lastDay = new Date(año, mes, 0).getDate()
    const to      = `${año}-${String(mes).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}`
    const { data, error } = await db
      .from('maintenance_records')
      .select('due_date, status, clients!inner(full_name, user_id)')
      .eq('clients.user_id', userId)
      .gte('due_date', from).lte('due_date', to)
      .in('status', ['pending','scheduled'])
    if (error) return `Error: ${error.message}`
    const busy: Record<string, string[]> = {}
    for (const r of data ?? []) {
      const c = r.clients as {full_name:string}|null
      if (!busy[r.due_date]) busy[r.due_date] = []
      busy[r.due_date].push(c?.full_name ?? '?')
    }
    const lines: string[] = []
    for (let d = 1; d <= lastDay; d++) {
      const date = `${año}-${String(mes).padStart(2,'0')}-${String(d).padStart(2,'0')}`
      lines.push(busy[date] ? `${date}: OCUPADO (${busy[date].join(', ')})` : `${date}: libre`)
    }
    return lines.join('\n')
  }

  if (name === 'crear_cita') {
    const { cliente_id, fecha, hora_inicio, precio, duracion_horas } = args as {
      cliente_id:string; fecha:string; hora_inicio?:string; precio?:number; duracion_horas?:number
    }
    const { data: client, error: cErr } = await db
      .from('clients').select('id, full_name, user_id').eq('id', cliente_id).eq('user_id', userId).single()
    if (cErr || !client) return 'Cliente no encontrado o sin permiso.'
    let existing = db.from('maintenance_records').select('id')
      .eq('client_id', cliente_id).eq('due_date', fecha)
    if (hora_inicio) existing = existing.eq('scheduled_at', hora_inicio)
    const { data: matches, error: lookupError } = await existing.limit(1)
    if (lookupError) return 'No se pudo verificar si ya existe una cita para ese cliente y fecha.'
    if (matches?.length) {
      return 'Ya existe una cita para ese cliente en esa fecha y horario. Usa buscar_citas para identificarla y editar_precio_cita si el usuario quiere cambiar el precio.'
    }
    const { data: rec, error } = await db
      .from('maintenance_records')
      .insert({ client_id:cliente_id, due_date:fecha, scheduled_at:hora_inicio??null, price:precio??null, duration_hours:duracion_horas??1, status:hora_inicio?'scheduled':'pending' })
      .select('id').single()
    if (error) return `Error al crear cita: ${error.message}`
    return `✅ Cita creada para ${client.full_name} el ${fecha}${hora_inicio ? ' a las '+new Date(hora_inicio).toLocaleString('es-PR',{timeZone:'America/Puerto_Rico',hour:'2-digit',minute:'2-digit'}) : ''}. ID: ${rec.id}`
  }

  if (name === 'editar_precio_cita') {
    const { cita_id, precio } = args
    if (typeof cita_id !== 'string' || !cita_id.trim()) return 'Identifica primero la cita con buscar_citas.'
    if (typeof precio !== 'number' || !validPrice(precio)) {
      return 'Introduce un precio válido en dólares, con un máximo de dos decimales.'
    }

    const { data: rec, error: fetchError } = await db.from('maintenance_records')
      .select('id, client_id, due_date, status, clients!inner(full_name, user_id)')
      .eq('id', cita_id).eq('clients.user_id', userId).maybeSingle()
    if (fetchError) return 'No se pudo verificar la cita.'
    if (!rec) return 'Cita no encontrada o sin permiso.'
    if (rec.status === 'cancelled') return 'La cita está cancelada. Confirma cuál cita activa quieres editar.'

    const { data: updated, error } = await db.from('maintenance_records')
      .update({ price: precio }).eq('id', rec.id).eq('client_id', rec.client_id)
      .neq('status', 'cancelled').select('price').maybeSingle()
    if (error) return `Error al editar el precio: ${error.message}`
    if (!updated) return 'La cita ya no está disponible para editar.'
    const clientName = (rec.clients as { full_name: string } | null)?.full_name ?? 'el cliente'
    return `✅ Precio actualizado a $${precio.toFixed(2)} en la cita de ${clientName} del ${rec.due_date}.`
  }

  if (name === 'cancelar_cita') {
    const { cita_id, razon } = args as {cita_id:string; razon:string}
    const { data: rec, error: fetchErr } = await db
      .from('maintenance_records').select('id, status, clients!inner(full_name, user_id)')
      .eq('id', cita_id).eq('clients.user_id', userId).single()
    if (fetchErr || !rec) return 'Cita no encontrada o sin permiso.'
    if (rec.status === 'cancelled') return 'La cita ya está cancelada.'
    if (rec.status === 'completed') return 'No se puede cancelar una cita completada.'
    const { error } = await db.from('maintenance_records').update({ status:'cancelled', cancellation_reason:razon }).eq('id', cita_id)
    if (error) return `Error al cancelar: ${error.message}`
    return `✅ Cita de ${(rec.clients as {full_name:string}|null)?.full_name ?? cita_id} cancelada. Motivo: ${razon}`
  }

  if (name === 'reprogramar_cita') {
    const { cita_id, nueva_fecha, nueva_hora } = args as {cita_id:string; nueva_fecha:string; nueva_hora?:string}
    const { data: rec, error: fetchErr } = await db
      .from('maintenance_records').select('id, status, clients!inner(full_name, user_id)')
      .eq('id', cita_id).eq('clients.user_id', userId).single()
    if (fetchErr || !rec) return 'Cita no encontrada o sin permiso.'
    if (rec.status === 'completed') return 'No se puede reprogramar una cita completada.'
    if (rec.status === 'cancelled') return 'No se puede reprogramar una cita cancelada.'
    const update: Record<string,unknown> = {due_date:nueva_fecha}
    if (nueva_hora) update.scheduled_at = nueva_hora
    const { error } = await db.from('maintenance_records').update(update).eq('id', cita_id)
    if (error) return `Error al reprogramar: ${error.message}`
    return `✅ Cita de ${(rec.clients as {full_name:string}|null)?.full_name ?? cita_id} reprogramada al ${nueva_fecha}${nueva_hora ? ' a las '+new Date(nueva_hora).toLocaleString('es-PR',{timeZone:'America/Puerto_Rico',hour:'2-digit',minute:'2-digit'}) : ''}.`
  }

  if (name === 'confirmar_cita') {
    const { cita_id } = args as {cita_id:string}
    const { data: rec, error: fetchErr } = await db
      .from('maintenance_records').select('id, status, clients!inner(full_name, user_id)')
      .eq('id', cita_id).eq('clients.user_id', userId).single()
    if (fetchErr || !rec) return 'Cita no encontrada o sin permiso.'
    if (rec.status === 'scheduled') return 'La cita ya está confirmada.'
    if (rec.status === 'completed') return 'La cita ya está completada.'
    if (rec.status === 'cancelled') return 'No se puede confirmar una cita cancelada.'
    const { error } = await db.from('maintenance_records').update({status:'scheduled'}).eq('id', cita_id)
    if (error) return `Error: ${error.message}`
    return `✅ Cita de ${(rec.clients as {full_name:string}|null)?.full_name ?? cita_id} confirmada.`
  }

  if (name === 'completar_mantenimiento') {
    const { cita_id, precio_final } = args as {cita_id:string; precio_final?:number}
    const { data: rec, error: fetchErr } = await db
      .from('maintenance_records').select('id, status, clients!inner(full_name, user_id)')
      .eq('id', cita_id).eq('clients.user_id', userId).single()
    if (fetchErr || !rec) return 'Cita no encontrada o sin permiso.'
    if (rec.status === 'completed') return 'El mantenimiento ya está completado.'
    if (rec.status === 'cancelled') return 'No se puede completar una cita cancelada.'
    const update: Record<string,unknown> = {status:'completed', completed_at:new Date().toISOString()}
    if (precio_final !== undefined) update.price = precio_final
    const { error } = await db.from('maintenance_records').update(update).eq('id', cita_id)
    if (error) return `Error: ${error.message}`
    return `✅ Mantenimiento de ${(rec.clients as {full_name:string}|null)?.full_name ?? cita_id} completado.${precio_final !== undefined ? ` Precio: $${precio_final}` : ''}`
  }

  if (name === 'consultar_ingresos') {
    const { desde, hasta } = args as {desde?:string; hasta?:string}
    const today = new Date().toLocaleDateString('en-CA', {timeZone:'America/Puerto_Rico'})
    const firstOfMonth = today.substring(0, 8) + '01'
    const { data, error } = await db
      .from('maintenance_records')
      .select('price, due_date, clients!inner(user_id)')
      .eq('clients.user_id', userId)
      .eq('status', 'completed')
      .gte('due_date', desde ?? firstOfMonth)
      .lte('due_date', hasta ?? today)
    if (error) return `Error: ${error.message}`
    const total = (data ?? []).reduce((s, r) => s + (r.price ?? 0), 0)
    const count = (data ?? []).length
    return `💰 ${desde??firstOfMonth} → ${hasta??today}: ${count} servicios completados. Total: $${total.toFixed(2)}`
  }

  if (name === 'crear_cliente') {
    const { nombre, telefono, equipos, frecuencia_meses, direccion, notas } = args as {
      nombre:string; telefono:string; equipos:number; frecuencia_meses?:number; direccion?:string; notas?:string
    }
    const { data: existing } = await db
      .from('clients').select('id, full_name').eq('user_id', userId).ilike('full_name', nombre).single()
    if (existing) return `Ya existe "${existing.full_name}" (ID:${existing.id}). ¿Es el mismo cliente?`
    const { data: client, error } = await db
      .from('clients')
      .insert({user_id:userId, full_name:nombre, phone:telefono, equipment_count:equipos, maintenance_frequency_months:frecuencia_meses??3, address:direccion??null, notes:notas??null, is_active:true})
      .select('id').single()
    if (error) return `Error al crear cliente: ${error.message}`
    return `✅ Cliente "${nombre}" creado (ID: ${client.id}). Ya puedes agendar una cita.`
  }

  return `Herramienta desconocida: ${name}`
}

// ─── Message types ───────────────────────────────────────────────────────────

type ToolCall = {id:string; type:'function'; function:{name:string; arguments:string}}
type Message =
  | {role:'system';    content:string}
  | {role:'user';      content:string}
  | {role:'assistant'; content:string|null; tool_calls?:ToolCall[]}
  | {role:'tool';      tool_call_id:string; content:string}

// ─── Single provider call ─────────────────────────────────────────────────────

async function callProvider(
  provider: typeof PROVIDERS[number],
  messages: Message[],
  signal: AbortSignal,
): Promise<{choices:[{message:{content?:string|null; tool_calls?:ToolCall[]}; finish_reason:string}]; error?:{message:string}} | null> {
  if (!provider.enabled()) return null
  try {
    const res = await fetch(provider.url, {
      method: 'POST',
      headers: provider.headers(),
      body: JSON.stringify({ model: provider.model, messages, max_tokens: 1000, tools: TOOLS, tool_choice: 'auto' }),
      signal,
    })
    if (!res.ok) {
      const txt = await res.text()
      console.error(`[${provider.name}] HTTP ${res.status}:`, txt)
      // 429 = rate limit, 503 = unavailable — try next provider
      if (res.status === 429 || res.status === 503 || res.status >= 500) return null
      // 401/403 = auth error — don't retry on this provider
      return null
    }
    return await res.json()
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e // propagate abort
    console.error(`[${provider.name}] fetch error:`, e)
    return null
  }
}

// ─── Main handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return json({error:'Método no permitido'}, {status:405})

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({error:'No autorizado'}, {status:401})

  const {data:{user}, error:authErr} = await db.auth.getUser(authHeader.replace('Bearer ', ''))
  if (authErr || !user) return json({error:'Sesión inválida'}, {status:401})

  if (!GROQ_API_KEY && !OPENROUTER_API_KEY) {
    return json({error:'Ningún proveedor de IA configurado. Contacta al administrador.'}, {status:503})
  }

  let body: {message?:string; history?:{role:string; content:string}[]}
  try { body = await req.json() } catch { return json({error:'Cuerpo inválido'}, {status:400}) }

  const {message, history} = body
  if (!message?.trim()) return json({error:'Mensaje vacío'}, {status:400})

  const today = new Date().toLocaleDateString('en-CA', {timeZone:'America/Puerto_Rico'})

  const systemPrompt = `Eres el Asistente IA de INNOVA AIR CONDITION, empresa de aire acondicionado en Puerto Rico.
Ayudas al técnico a gestionar su agenda, clientes y citas de mantenimiento.
Responde siempre en español, de forma concisa y directa.
Hoy es ${today} (zona horaria: America/Puerto_Rico).

INSTRUCCIONES:
- Usa las herramientas disponibles para consultar datos reales, no inventes información.
- Antes de crear, cancelar o reprogramar una cita, muestra todos los detalles al usuario y espera confirmación explícita.
- Si el usuario pide cambiar, corregir o actualizar el precio de una cita, busca la cita existente con buscar_citas por cliente y fecha. Si hay varias coincidencias posibles, pregunta cuál desea editar y muestra la fecha, hora, estado y precio para distinguirlas.
- Antes de editar el precio, muestra la cita y el nuevo importe y espera confirmación explícita. Usa editar_precio_cita con el ID de esa cita. Una confirmación se refiere a la operación que acabas de proponer.
- Si no puedes identificar o editar una cita, informa al usuario y solicita el dato necesario. Nunca crees, canceles, reprogrames ni completes otra cita para aplicar un cambio de precio.
- Usa crear_cita solo cuando el usuario solicite explícitamente una cita nueva. Primero busca al cliente para obtener su ID.
- Usa formato natural: "15 de enero", "10:00 AM", "$80.00".
- Si falta información, pregunta solo lo necesario.
- No repitas el ID de las citas a menos que el usuario lo pida.`

  const messages: Message[] = [
    ...(history ?? []).slice(-8).map(m => ({role: m.role as 'user'|'assistant', content: m.content})),
    {role: 'user', content: message},
  ]

  const toolsUsed: string[] = []
  let finalReply = ''

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    for (let iter = 0; iter < 6; iter++) {
      const msgWithSystem: Message[] = [{role:'system', content:systemPrompt}, ...messages]

      // Try providers in order: groq-120b → groq-20b → openrouter
      let data: Awaited<ReturnType<typeof callProvider>> = null
      let activeProvider = ''
      for (const provider of PROVIDERS) {
        data = await callProvider(provider, msgWithSystem, controller.signal)
        if (data) { activeProvider = provider.name; break }
      }

      if (!data) {
        return json({error:'No hay proveedores de IA disponibles. Verifica la configuración.'}, {status:503})
      }

      if (data.error) {
        return json({error:`Error del modelo (${activeProvider}): ${data.error.message}`}, {status:500})
      }

      const choice = data.choices?.[0]
      if (!choice) break

      const assistantMsg = choice.message

      // No tool calls → final answer
      if (!assistantMsg.tool_calls?.length || choice.finish_reason === 'stop') {
        finalReply = assistantMsg.content ?? 'No pude generar una respuesta.'
        break
      }

      // Add assistant message WITH tool_calls (correct OpenAI format)
      messages.push({
        role: 'assistant',
        content: assistantMsg.content ?? null,
        tool_calls: assistantMsg.tool_calls,
      })

      // Execute tools and add tool responses with tool_call_id (correct format)
      for (const tc of assistantMsg.tool_calls) {
        let toolArgs: Record<string,unknown> = {}
        try { toolArgs = JSON.parse(tc.function.arguments) } catch { /* use empty */ }

        const result = await executeTool(tc.function.name, toolArgs, user.id)
        toolsUsed.push(tc.function.name)

        messages.push({role:'tool', tool_call_id:tc.id, content:result})
      }
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') {
      return json({error:'Tiempo de espera agotado. El modelo tardó demasiado. Intenta de nuevo.'}, {status:504})
    }
    throw e
  } finally {
    clearTimeout(timer)
  }

  if (!finalReply) finalReply = 'No pude completar la solicitud. Por favor intenta de nuevo.'

  return json({reply:finalReply, toolsUsed:[...new Set(toolsUsed)]})
})
