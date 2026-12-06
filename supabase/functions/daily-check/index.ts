import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import { puertoRicoDate } from '../_shared/report.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
Deno.serve(async (req: Request) => {
  if (req.headers.get('Authorization') !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) return Response.json({error:'No autorizado'},{status:401})
  if (req.method !== 'POST') return Response.json({error:'Método no permitido'},{status:405})
  const today = puertoRicoDate()
  const job = {job_name:`daily-check-${today}`,job_date:today}
  try {
    const {data:logs,error:logError} = await db.from('execution_logs').select('id').eq('job_name',job.job_name).eq('status','success').limit(1)
    if (logError) throw logError
    if (logs?.length) return Response.json({skipped:true})
    const {data:clients,error} = await db.from('clients').select('id,next_maintenance_date').eq('is_active',true)
    if (error) throw error
    let created = 0
    const errors: string[] = []
    for (const client of clients ?? []) {
      // An overdue active record is still active: do not create a second visit.
      const {data:active,error:readError} = await db.from('maintenance_records').select('id').eq('client_id',client.id).in('status',['pending','scheduled']).limit(1)
      if (readError) { errors.push('No se pudo consultar un mantenimiento.'); continue }
      if (active?.length) continue
      const {error} = await db.from('maintenance_records').insert({client_id:client.id,due_date:client.next_maintenance_date,status:'pending'})
      if (!error) created++
      else if (error.code !== '23505') errors.push('No se pudo crear un mantenimiento.')
    }
    const {error:saveError} = await db.from('execution_logs').upsert({...job,status:errors.length ? 'error' : 'success',details:{created,errors,total:clients?.length ?? 0}},{onConflict:'job_name,job_date'})
    if (saveError) throw saveError
    return Response.json({ok:!errors.length,created,errors},{status:errors.length ? 500 : 200})
  } catch {
    await db.from('execution_logs').upsert({...job,status:'error',details:{message:'No se pudo completar la revisión diaria.'}},{onConflict:'job_name,job_date'})
    return Response.json({error:'No se pudo completar la revisión diaria.'},{status:500})
  }
})
