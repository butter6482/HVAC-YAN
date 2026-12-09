import { supabase } from '@/lib/supabase'
import { allDayEnd, CALENDAR_TIMEZONE, calendarError, maintenanceEventId, toGoogleCalendarDateTime } from '@/utils/calendar'
import type { MaintenanceWithClient } from '@/types'
import { GCAL_COLOR_BY_STATUS } from '@/types'
import { optionalAddress } from '@/utils/clients'

const EDGE_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`
const GCAL = 'https://www.googleapis.com/calendar/v3/calendars'

async function authHeaders(): Promise<HeadersInit> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.')
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
}

export async function exchangeOAuthCode(code: string, redirectUri: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`${EDGE_BASE}/google-auth?action=exchange`, {method:'POST', headers:await authHeaders(), body:JSON.stringify({code,redirect_uri:redirectUri})})
  const data = await res.json()
  return {ok:res.ok, error:data.error}
}

export async function getAccessToken(): Promise<string | null> {
  const res = await fetch(`${EDGE_BASE}/google-auth?action=refresh`, {method:'POST', headers:await authHeaders()})
  if (!res.ok) return null
  return (await res.json()).access_token ?? null
}

export async function listCalendars(): Promise<{id:string;summary:string;primary?:boolean}[]> {
  const res = await fetch(`${EDGE_BASE}/google-auth?action=calendars`, {headers:await authHeaders()})
  if (!res.ok) throw new Error('No se pudieron cargar los calendarios. Vuelve a conectar Google.')
  return (await res.json()).calendars ?? []
}

export async function revokeGoogleAccess(): Promise<boolean> {
  return (await fetch(`${EDGE_BASE}/google-auth?action=revoke`, {method:'POST',headers:await authHeaders()})).ok
}

interface EventParams {
  calendarId: string
  title: string
  description: string
  location?: string | null
  colorId?: string
  maintenanceId?: string
}
interface TimedEventParams extends EventParams { startDateTime: string; endDateTime: string }
type EventResult = {eventId:string|null;error?:string}

function eventReminders(colorId?: string) {
  const inactive = colorId === GCAL_COLOR_BY_STATUS.completed || colorId === GCAL_COLOR_BY_STATUS.cancelled
  return {useDefault:false,overrides:inactive ? [] : [
    {method:'email',minutes:7 * 24 * 60},
    {method:'popup',minutes:7 * 24 * 60},
  ]}
}

function timedBounds(params: TimedEventParams) {
  const start = toGoogleCalendarDateTime(params.startDateTime)
  const end = toGoogleCalendarDateTime(params.endDateTime)
  if (Date.parse(end) <= Date.parse(start)) throw new Error('La hora final debe ser posterior a la hora de inicio.')
  return {start:{date:null,dateTime:start,timeZone:CALENDAR_TIMEZONE},end:{date:null,dateTime:end,timeZone:CALENDAR_TIMEZONE}}
}

/** Clearing the incompatible field is essential when PATCH changes all-day/timed type. */
function allDayBounds(date: string) {
  return { start:{date,dateTime:null,timeZone:null}, end:{date:allDayEnd(date),dateTime:null,timeZone:null} }
}

async function writeEvent(params: EventParams, bounds: object, eventId?: string): Promise<EventResult> {
  try {
    const token = await getAccessToken()
    if (!token) return {eventId:null,error:'No hay conexión con Google Calendar. Conecta tu cuenta en Configuración.'}
    const id = eventId ?? (params.maintenanceId ? maintenanceEventId(params.maintenanceId) : undefined)
    const root = `${GCAL}/${encodeURIComponent(params.calendarId)}/events`
    const fields = {summary:params.title,description:params.description,colorId:params.colorId,reminders:eventReminders(params.colorId),...bounds,
      ...(optionalAddress(params.location) ? {location:optionalAddress(params.location)} : eventId ? {location:null} : {})}
    const headers = {'Content-Type':'application/json',Authorization:`Bearer ${token}`}
    let res = await fetch(eventId ? `${root}/${encodeURIComponent(eventId)}` : root, {
      method:eventId ? 'PATCH' : 'POST',headers,body:JSON.stringify({...fields,...(!eventId && id ? {id} : {})}),
    })
    // A network retry or lost DB link must repair the same event, never insert a second one.
    if (!eventId && id && res.status === 409) {
      res = await fetch(`${root}/${encodeURIComponent(id)}`, {method:'PATCH',headers,body:JSON.stringify({...fields,location:optionalAddress(params.location)})})
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return {eventId:null,error:calendarError(data.error?.message,res.status)}
    return {eventId:data.id ?? id ?? null}
  } catch (error) {
    return {eventId:null,error:error instanceof TypeError ? calendarError() : error instanceof Error ? error.message : calendarError()}
  }
}

export async function createCalendarEvent(params: TimedEventParams): Promise<EventResult> {
  try {
    // Finish a concurrent yellow insert before the blue write/409 repair.
    if (params.maintenanceId) await syncing.get(`${params.calendarId}:${params.maintenanceId}`)
    return await writeEvent(params,timedBounds(params))
  } catch(error) { return {eventId:null,error:(error as Error).message} }
}

export async function createAllDayCalendarEvent(params: EventParams & {date:string}): Promise<EventResult> {
  try { return await writeEvent(params,allDayBounds(params.date)) } catch(error) { return {eventId:null,error:(error as Error).message} }
}

export async function updateCalendarEvent(params: TimedEventParams & {eventId:string}): Promise<{ok:boolean;error?:string}> {
  try {
    const result = await writeEvent(params,timedBounds(params),params.eventId)
    return {ok:!!result.eventId,error:result.error}
  } catch(error) { return {ok:false,error:(error as Error).message} }
}

export async function updateAllDayCalendarEvent(calendarId:string,eventId:string,date:string,metadata?:Pick<EventParams,'title'|'description'|'location'|'colorId'>): Promise<boolean> {
  try {
    if (metadata) return !!(await writeEvent({calendarId,...metadata},allDayBounds(date),eventId)).eventId
    const token = await getAccessToken()
    if (!token) return false
    const res = await fetch(`${GCAL}/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
      method:'PATCH',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({...allDayBounds(date),reminders:eventReminders()}),
    })
    return res.ok
  } catch { return false }
}

export async function updateCalendarEventColor(calendarId:string,eventId:string,colorId:string): Promise<boolean> {
  try {
    const token = await getAccessToken()
    if (!token) return false
    return (await fetch(`${GCAL}/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
      method:'PATCH',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({colorId,reminders:eventReminders(colorId)}),
    })).ok
  } catch { return false }
}

export async function deleteCalendarEvent(calendarId:string,eventId:string): Promise<boolean> {
  const token = await getAccessToken()
  if (!token) return false
  const res = await fetch(`${GCAL}/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,{method:'DELETE',headers:{Authorization:`Bearer ${token}`}})
  return res.ok || res.status === 404 || res.status === 410
}

export async function syncCalendar(): Promise<{synced:number;missing:number}> {
  const res = await fetch(`${EDGE_BASE}/calendar-sync`,{method:'POST',headers:await authHeaders()})
  if (!res.ok) throw new Error('No se pudo sincronizar el calendario. Comprueba la conexión de Google.')
  return res.json()
}

/** User-invoked repair also covers future months; deterministic IDs make retries safe. */
export async function syncPendingMaintenances(calendarId:string): Promise<number> {
  const {data:records,error} = await supabase.from('maintenance_records')
    .select('*,client:clients!inner(full_name,phone,address,equipment_count,is_active)')
    .eq('status','pending').is('google_event_id',null)
  if (error) throw new Error('No se pudieron consultar las citas pendientes.')
  let count = 0
  for (const record of (records ?? []) as MaintenanceWithClient[]) {
    const result = await ensurePendingEvent(record,calendarId)
    if (!result.eventId) throw new Error(result.error ?? 'No se pudo sincronizar una cita pendiente.')
    const {error:linkError} = await supabase.from('maintenance_records').update({google_event_id:result.eventId,google_calendar_id:calendarId}).eq('id',record.id)
    if (linkError) throw new Error('La cita existe en Google pero no se guardó su enlace. Puedes reintentar sin duplicarla.')
    count++
  }
  return count
}

const syncing = new Map<string,Promise<EventResult>>()
export function ensurePendingEvent(record: MaintenanceWithClient, calendarId:string): Promise<EventResult> {
  if (record.google_event_id) return Promise.resolve({eventId:record.google_event_id})
  const key = `${calendarId}:${record.id}`
  const existing = syncing.get(key)
  if (existing) return existing
  const request = createAllDayCalendarEvent({calendarId,maintenanceId:record.id,title:`Mantenimiento - ${record.client.full_name}`,
    description:`Mantenimiento de aire acondicionado\nCliente: ${record.client.full_name}`, location:record.client.address,date:record.due_date,colorId:GCAL_COLOR_BY_STATUS.pending,
  }).finally(() => syncing.delete(key))
  syncing.set(key,request)
  return request
}

export interface CalendarOutboxResult { processed: number; synced: number; pending: number; needs_attention: number }

export async function processCalendarOutbox(retry = false): Promise<CalendarOutboxResult> {
  const res = await fetch(`${EDGE_BASE}/calendar-outbox`, {method:'POST',headers:await authHeaders(),body:JSON.stringify({retry})})
  if (!res.ok) throw new Error('No se pudo consultar la sincronización. Tus cambios siguen guardados; se reintentará automáticamente.')
  return res.json()
}

/** The database already owns the durable queue; this only reduces delivery latency. */
export function nudgeCalendarOutbox(): void {
  void processCalendarOutbox().catch(() => {})
}
