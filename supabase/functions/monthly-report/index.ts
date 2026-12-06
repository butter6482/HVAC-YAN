import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import { previousMonthPR, reportStats, escapeHtml } from '../_shared/report.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
Deno.serve(async (req: Request) => {
  if (req.headers.get('Authorization') !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) return Response.json({error:'No autorizado'},{status:401})
  if (req.method !== 'POST') return Response.json({error:'Método no permitido'},{status:405})
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return Response.json({skipped:true,reason:'Proveedor de correo no configurado'})
  try {
    const {year,month,from,to} = previousMonthPR()
    const next = new Date(Date.UTC(year,month,1)).toISOString().slice(0,10)
    const period = `${year}-${String(month).padStart(2,'0')}`
    const {data:settings,error} = await db.from('settings').select('user_id,business_name,report_email').eq('monthly_report_enabled',true).not('report_email','is',null)
    if (error) throw error
    let emailsSent = 0
    for (const setting of settings ?? []) {
      const jobName = `monthly-report-${period}-${setting.user_id}`
      const {data:sent,error:logError} = await db.from('execution_logs').select('id').eq('job_name',jobName).eq('status','success').limit(1)
      if (logError) throw logError
      if (sent?.length) continue
      // Never send one customer's data to another user's report.
      const {data:records,error:readError} = await db.from('maintenance_records')
        .select('status,price,client:clients!inner(user_id)').eq('client.user_id',setting.user_id)
        .or(`and(status.eq.completed,completed_at.gte.${from}T00:00:00-04:00,completed_at.lt.${next}T00:00:00-04:00),and(status.neq.completed,due_date.gte.${from},due_date.lte.${to})`)
      if (readError) throw readError
      const stats = reportStats(records ?? [])
      const name = escapeHtml(setting.business_name)
      const response = await fetch('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':jobName},
        body:JSON.stringify({from:Deno.env.get('REPORT_FROM_EMAIL') ?? 'HVAC Manager <onboarding@resend.dev>',to:[setting.report_email],
          subject:`Reporte HVAC — ${period}`,html:`<h2>${name} — ${period}</h2><p>Total: ${stats.total}</p><p>Pendientes: ${stats.pending} · Confirmados: ${stats.scheduled} · Cancelados: ${stats.cancelled}</p><p>Servicios completados: ${stats.completed}</p><p>Ingresos por servicios realizados: $${stats.totalRevenue.toFixed(2)}</p>`}),
      })
      if (!response.ok) throw new Error('Email rejected')
      const {error:saveError} = await db.from('execution_logs').insert({job_name:jobName,status:'success',details:{period,stats}})
      if (saveError) throw saveError
      emailsSent++
    }
    return Response.json({ok:true,period,emailsSent})
  } catch { return Response.json({error:'No se pudo completar el reporte. Revisa el proveedor de correo y los registros de ejecución.'},{status:500}) }
})
