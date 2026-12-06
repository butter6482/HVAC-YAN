/**
 * Edge Function: daily-check
 * Ejecutar diariamente via Supabase Cron.
 * Idempotente: registra en execution_logs para evitar duplicados.
 *
 * Funciones:
 * 1. Detectar clientes activos sin registro pending/scheduled futuro y crearlo.
 * 2. Detectar mantenimientos vencidos (pasan info para alertas futuras).
 *
 * SECRETOS requeridos:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

Deno.serve(async (req: Request) => {
  const headers = { 'Content-Type': 'application/json' }

  // Verificar que viene de Supabase Cron (autorización interna)
  const authHeader = req.headers.get('Authorization')
  if (authHeader !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers })
  }

  const today  = new Date().toISOString().slice(0, 10)
  const jobKey = `daily-check-${today}`

  // Idempotencia: si ya corrió hoy, salir
  const { data: existing } = await supabase
    .from('execution_logs')
    .select('id')
    .eq('job_name', 'daily-check')
    .gte('executed_at', `${today}T00:00:00Z`)
    .single()

  if (existing) {
    return Response.json({ skipped: true, reason: 'Ya ejecutado hoy' }, { headers })
  }

  let created = 0
  let errors: string[] = []

  try {
    // Obtener todos los clientes activos
    const { data: clients } = await supabase
      .from('clients')
      .select('id, next_maintenance_date')
      .eq('is_active', true)

    for (const client of (clients ?? [])) {
      // Verificar si ya tiene un registro pending o scheduled futuro
      const { data: existing } = await supabase
        .from('maintenance_records')
        .select('id')
        .eq('client_id', client.id)
        .in('status', ['pending', 'scheduled'])
        .gte('due_date', today)
        .limit(1)
        .single()

      if (!existing) {
        // Crear registro pendiente para la próxima fecha
        const { error } = await supabase
          .from('maintenance_records')
          .insert({
            client_id: client.id,
            due_date:  client.next_maintenance_date,
            status:    'pending',
          })

        if (!error) created++
        else errors.push(`client ${client.id}: ${error.message}`)
      }
    }

    // Registrar ejecución exitosa
    await supabase.from('execution_logs').insert({
      job_name: 'daily-check',
      status:   errors.length === 0 ? 'success' : 'error',
      details:  { created, errors, total: clients?.length ?? 0 },
    })

    return Response.json({ ok: true, created, errors }, { headers })
  } catch (e) {
    await supabase.from('execution_logs').insert({
      job_name: 'daily-check',
      status:   'error',
      details:  { message: String(e) },
    })
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers })
  }
})
