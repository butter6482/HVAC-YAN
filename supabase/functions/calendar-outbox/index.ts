import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import { authorizeCalendarWorker, fetchWithTimeout, processCalendarJob, type CalendarJob, type CalendarJobIO } from '../_shared/calendar-outbox.ts'
import { getGoogleAccessToken, GoogleAuthError } from '../_shared/google-token.ts'

const headers = {'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{
  auth:{persistSession:false,autoRefreshToken:false},global:{fetch:fetchWithTimeout},
})

Deno.serve(async(req:Request)=>{
  if (req.method==='OPTIONS') return new Response(null,{headers})
  if (req.method!=='POST') return Response.json({error:'Método no permitido.'},{status:405,headers})
  let scope
  try {
    scope=await authorizeCalendarWorker(req.headers.get('Authorization'),Deno.env.get('CALENDAR_WORKER_TOKEN') ?? '',async jwt=>{
      const {data:{user},error}=await db.auth.getUser(jwt)
      return error ? null : user
    })
  } catch { return Response.json({error:'Sesión no válida.'},{status:401,headers}) }
  let body
  try { body=await req.json() } catch { return Response.json({error:'Solicitud no válida.'},{status:400,headers}) }
  // The only scope is derived above; browser-supplied user IDs are never used.
  if (!body || typeof body!=='object' || Array.isArray(body) || (body.retry===true && scope.cron)) {
    return Response.json({error:'Solicitud no válida.'},{status:400,headers})
  }
  try {
    if (body.retry===true) {
      const {error}=await db.rpc('retry_calendar_sync_jobs',{p_user_id:scope.userId})
      if (error) throw error
    }
    const {data,error}=await db.rpc('claim_calendar_sync_jobs',{p_user_id:scope.userId,p_limit:10})
    if (error) throw error
    const jobs=(data ?? []) as CalendarJob[]
    const tokens=new Map<string,Promise<string>>()
    const io:CalendarJobIO={
      getToken(userId) {
        const cached=tokens.get(userId)
        if (cached) return cached
        const promise=(async()=>{
          const {data:credentials,error}=await db.from('google_credentials').select('access_token,expires_at,refresh_token').eq('user_id',userId).maybeSingle()
          if (error) throw error
          if (!credentials) throw new GoogleAuthError(401,'Vuelve a conectar Google Calendar.')
          return getGoogleAccessToken(credentials,Deno.env.get('GOOGLE_CLIENT_ID') ?? '',Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '',async refreshed=>{
            const {error}=await db.from('google_credentials').update(refreshed).eq('user_id',userId)
            if (error) throw error
          })
        })()
        tokens.set(userId,promise)
        return promise
      },
      fetch:fetchWithTimeout,
      async leaseValid(job) {
        const {data,error}=await db.rpc('calendar_sync_lease_valid',{p_job_id:job.id,p_lease_token:job.lease_token,p_revision:job.revision})
        if (error) throw error
        return data===true
      },
      async finish(job,result) {
        const {data,error}=await db.rpc('finish_calendar_sync_job',{
          p_job_id:job.id,p_lease_token:job.lease_token,p_revision:job.revision,p_success:result.success,
          p_error:result.error,p_retry_seconds:result.retrySeconds,
        })
        if (error) throw error
        return data===true
      },
    }
    const counts={processed:jobs.length,synced:0,pending:0,needs_attention:0}
    let next=0
    // Each claimed job is processed once; no unbounded parallel HTTP fanout.
    await Promise.all(Array.from({length:Math.min(3,jobs.length)},async()=>{
      while (next<jobs.length) {
        const job=jobs[next++]
        counts[await processCalendarJob(job,io)]++
      }
    }))
    return Response.json(counts,{headers})
  } catch {
    // Never serialize database errors, provider bodies, tokens or appointment data.
    return Response.json({error:'No se pudo procesar la cola del calendario.'},{status:503,headers})
  }
})
