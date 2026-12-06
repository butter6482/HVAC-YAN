/**
 * Edge Function: monthly-report
 * Ejecutar el 1ro de cada mes a las 7 a.m. hora de Puerto Rico (11:00 UTC).
 * Envía resumen por correo vía Resend (plan gratuito: 3000 emails/mes).
 *
 * SECRETOS requeridos:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   RESEND_API_KEY  (opcional — si no existe, solo registra en logs)
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

Deno.serve(async (req: Request) => {
  const headers = { 'Content-Type': 'application/json' }

  const authHeader = req.headers.get('Authorization')
  if (authHeader !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers })
  }

  // Fecha en Puerto Rico: UTC-4
  const now    = new Date()
  const prDate = new Date(now.getTime() - 4 * 60 * 60 * 1000)
  const year   = prDate.getUTCFullYear()
  const month  = prDate.getUTCMonth() + 1

  const jobName = `monthly-report-${year}-${String(month).padStart(2, '0')}`

  // Idempotencia
  const { data: existing } = await supabase
    .from('execution_logs')
    .select('id')
    .eq('job_name', jobName)
    .single()

  if (existing) {
    return Response.json({ skipped: true }, { headers })
  }

  // Obtener mantenimientos del mes
  const from = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const to   = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const { data: records } = await supabase
    .from('maintenance_records')
    .select(`*, client:clients(full_name, phone, address, equipment_count)`)
    .gte('due_date', from)
    .lte('due_date', to)

  const stats = {
    total:     records?.length ?? 0,
    pending:   records?.filter(r => r.status === 'pending').length ?? 0,
    scheduled: records?.filter(r => r.status === 'scheduled').length ?? 0,
    completed: records?.filter(r => r.status === 'completed').length ?? 0,
    cancelled: records?.filter(r => r.status === 'cancelled').length ?? 0,
  }

  // Obtener configuración de todos los usuarios para email
  const { data: allSettings } = await supabase
    .from('settings')
    .select('report_email, monthly_report_enabled, business_name')
    .eq('monthly_report_enabled', true)

  let emailsSent = 0
  const resendKey = Deno.env.get('RESEND_API_KEY')

  for (const s of (allSettings ?? [])) {
    if (!s.report_email || !resendKey) continue

    const months = ['enero','febrero','marzo','abril','mayo','junio',
                    'julio','agosto','septiembre','octubre','noviembre','diciembre']

    const html = `
      <h2>${s.business_name} — Reporte ${months[month - 1]} ${year}</h2>
      <table border="1" cellpadding="6" style="border-collapse:collapse">
        <tr><td>Total mantenimientos</td><td>${stats.total}</td></tr>
        <tr><td style="color:#f59e0b">Pendientes</td><td>${stats.pending}</td></tr>
        <tr><td style="color:#3b82f6">Confirmados</td><td>${stats.scheduled}</td></tr>
        <tr><td style="color:#10b981">Completados</td><td>${stats.completed}</td></tr>
        <tr><td style="color:#ef4444">Cancelados</td><td>${stats.cancelled}</td></tr>
      </table>
      <p>Ver reporte completo en la aplicación.</p>
    `

    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from:    'HVAC Manager <noreply@resend.dev>',
        to:      [s.report_email],
        subject: `Reporte HVAC — ${months[month - 1]} ${year}`,
        html,
      }),
    })
    emailsSent++
  }

  await supabase.from('execution_logs').insert({
    job_name: jobName,
    status:   'success',
    details:  { stats, emailsSent, resendConfigured: !!resendKey },
  })

  return Response.json({ ok: true, stats, emailsSent }, { headers })
})
