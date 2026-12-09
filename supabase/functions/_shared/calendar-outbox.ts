import { GoogleAuthError } from './google-token.ts'

export type CalendarJob = {
  id:string; maintenance_id:string; user_id:string; operation:'upsert'|'delete'; revision:number; lease_token:string; attempts:number
  google_calendar_id:string|null; google_event_id:string; payload:Record<string, unknown>
}
type Completion = {success:boolean;error:string|null;retrySeconds:number|null}
export type CalendarJobIO = {
  getToken:(userId:string)=>Promise<string>
  leaseValid:(job:CalendarJob)=>Promise<boolean>
  fetch:(url:string, options:RequestInit)=>Promise<Response>
  finish:(job:CalendarJob, completion:Completion)=>Promise<boolean>
}
export type CalendarSyncState = 'synced'|'pending'|'needs_attention'

class DeliveryError extends Error {
  constructor(message:string, public retryable=false) { super(message) }
}
class StaleLease extends Error {}

export async function authorizeCalendarWorker(
  authorization:string|null, workerSecret:string, verify:(jwt:string)=>Promise<{id:string}|null>,
):Promise<{userId:string|null;cron:boolean}> {
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!token) throw new Error('Sesión no válida.')
  if (workerSecret && token === workerSecret) return {userId:null,cron:true}
  const user = await verify(token)
  if (!user) throw new Error('Sesión no válida.')
  return {userId:user.id,cron:false}
}

/** Abort bounds the whole response read as well as connecting to Google. */
export async function fetchWithTimeout(url:string|URL|Request, options:RequestInit = {}):Promise<Response> {
  return fetch(url,{...options,signal:AbortSignal.timeout(15_000)})
}

export function calendarEventPayload(payload:Record<string, unknown>) {
  const colors:Record<string,string> = {pending:'5',scheduled:'1',completed:'2',cancelled:'4'}
  const status = String(payload.status)
  if (!colors[status] || typeof payload.full_name !== 'string' || !payload.full_name.trim()) {
    throw new DeliveryError('La cita no tiene datos válidos para Google Calendar.')
  }
  const inactive = status === 'completed' || status === 'cancelled'
  let bounds
  if (payload.scheduled_at) {
    const start=Date.parse(String(payload.scheduled_at)), duration=Number(payload.duration_hours)
    if (!Number.isFinite(start) || duration < .5 || duration > 12 || duration % .5 !== 0) {
      throw new DeliveryError('La fecha o duración de la cita no es válida.')
    }
    bounds={start:{date:null,dateTime:new Date(start).toISOString(),timeZone:'America/Puerto_Rico'},
      end:{date:null,dateTime:new Date(start+duration*3_600_000).toISOString(),timeZone:'America/Puerto_Rico'}}
  } else {
    const date=String(payload.due_date), start=Date.parse(`${date}T00:00:00Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(start) || new Date(start).toISOString().slice(0,10)!==date) {
      throw new DeliveryError('La fecha de la cita no es válida.')
    }
    bounds={start:{date,dateTime:null,timeZone:null},end:{date:new Date(start+86_400_000).toISOString().slice(0,10),dateTime:null,timeZone:null}}
  }
  return {
    summary:`Mantenimiento - ${payload.full_name}`,
    description:`Mantenimiento de aire acondicionado\nCliente: ${payload.full_name}${typeof payload.notes==='string' && payload.notes.trim() ? `\n${payload.notes}` : ''}`,
    location:typeof payload.address==='string' && payload.address.trim() ? payload.address.trim() : null,
    colorId:colors[status],...bounds,
    reminders:{useDefault:false,overrides:inactive ? [] : [{method:'email',minutes:10080},{method:'popup',minutes:10080}]},
  }
}

async function providerError(response:Response):Promise<DeliveryError> {
  let quota=false
  if (response.status === 403) {
    // Inspect only reason codes. Never expose provider text, calendar IDs or tokens.
    const data=await response.json().catch(()=>null)
    quota=Array.isArray(data?.error?.errors) && data.error.errors.some((error:{reason?:string})=>
      ['rateLimitExceeded','userRateLimitExceeded','quotaExceeded','dailyLimitExceeded','backendError'].includes(error.reason ?? ''))
  }
  const retryable=response.status===408 || response.status===429 || response.status>=500 || quota
  return new DeliveryError(retryable ? 'Google Calendar no está disponible temporalmente. Se reintentará automáticamente.'
    : response.status===401 || response.status===403 ? 'Revisa los permisos y vuelve a conectar Google Calendar.'
    : 'Google no pudo actualizar la cita. Revisa su configuración y reintenta.',retryable)
}

/** No database or Deno dependency: leases, HTTP and acknowledgement are injectable. */
export async function processCalendarJob(job:CalendarJob, io:CalendarJobIO):Promise<CalendarSyncState> {
  let completion:Completion
  let state:CalendarSyncState
  try {
    if (!job.google_calendar_id || !job.google_event_id) throw new DeliveryError('Selecciona un calendario y vuelve a conectar Google Calendar.')
    const payload=job.operation==='upsert' ? calendarEventPayload(job.payload) : null
    const token=await io.getToken(job.user_id)
    const root=`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(job.google_calendar_id)}/events`
    const eventUrl=`${root}/${encodeURIComponent(job.google_event_id)}`
    const write=async(method:string,url:string,body?:unknown)=>{
      if (!await io.leaseValid(job)) throw new StaleLease()
      return io.fetch(url,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body ? {body:JSON.stringify(body)} : {})})
    }
    let response=await write(job.operation==='delete'?'DELETE':'PATCH',eventUrl,payload)
    if (job.operation==='delete' && (response.status===404 || response.status===410)) {
      completion={success:true,error:null,retrySeconds:null};state='synced'
    } else {
      if (job.operation==='upsert' && response.status===404 && job.payload.had_event!==true) {
        response=await write('POST',root,{...payload,id:job.google_event_id})
        if (response.status===409) response=await write('PATCH',eventUrl,payload)
      }
      if (!response.ok) {
        if (response.status===404 || response.status===410) throw new DeliveryError('La cita fue eliminada de Google Calendar. Revisa la cita antes de reintentar.')
        throw await providerError(response)
      }
      completion={success:true,error:null,retrySeconds:null};state='synced'
    }
  } catch(error) {
    if (error instanceof StaleLease) {
      completion={success:false,error:null,retrySeconds:0};state='pending'
    } else {
      const retryable=error instanceof DeliveryError ? error.retryable
        : error instanceof GoogleAuthError ? error.status===408 || error.status===429 || error.status>=502
        : true
      const retry=retryable && job.attempts<8
      const message=error instanceof DeliveryError ? error.message : error instanceof GoogleAuthError
        ? 'No se pudo conectar con Google Calendar. Revisa la conexión de tu cuenta.'
        : 'No se pudo contactar con Google Calendar. Se reintentará automáticamente.'
      completion={success:false,error:message,retrySeconds:retry ? Math.min(3600,60*2**Math.max(0,job.attempts-1)) : null}
      state=retry?'pending':'needs_attention'
    }
  }
  // A failed acknowledgement must propagate. The durable lease will expire and retry.
  const applied=await io.finish(job,completion)
  return applied ? state : 'pending'
}
