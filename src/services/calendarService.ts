/**
 * Servicio de Google Calendar (cliente)
 * Llama a las Edge Functions de Supabase — NUNCA expone credenciales al frontend.
 */

import { supabase } from '@/lib/supabase'
import { toGoogleCalendarDateTime } from '@/utils/calendar'

const EDGE_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

/** Headers comunes con JWT de Supabase */
async function authHeaders(): Promise<HeadersInit> {
  const { data: { session } } = await supabase.auth.getSession()
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${session?.access_token ?? ''}`,
  }
}

/** Intercambia el code de OAuth por tokens */
export async function exchangeOAuthCode(code: string, redirectUri: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`${EDGE_BASE}/google-auth?action=exchange`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ code, redirect_uri: redirectUri }),
  })
  const data = await res.json()
  return { ok: res.ok, error: data.error }
}

/** Obtiene un access_token fresco (renueva si está expirado) */
export async function getAccessToken(): Promise<string | null> {
  const res = await fetch(`${EDGE_BASE}/google-auth?action=refresh`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  if (!res.ok) return null
  const data = await res.json()
  return data.access_token ?? null
}

/** Lista los calendarios del usuario */
export async function listCalendars(): Promise<{ id: string; summary: string; primary?: boolean }[]> {
  const res = await fetch(`${EDGE_BASE}/google-auth?action=calendars`, {
    headers: await authHeaders(),
  })
  if (!res.ok) return []
  const data = await res.json()
  return data.calendars ?? []
}

/** Desconecta Google Calendar */
export async function revokeGoogleAccess(): Promise<boolean> {
  const res = await fetch(`${EDGE_BASE}/google-auth?action=revoke`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  return res.ok
}

/** Crea un evento en Google Calendar */
export async function createCalendarEvent(params: {
  calendarId: string
  title: string
  description: string
  location: string
  startDateTime: string
  endDateTime: string
  colorId?: string
}): Promise<{ eventId: string | null; error?: string }> {
  const accessToken = await getAccessToken()
  if (!accessToken) return { eventId: null, error: 'No hay conexión con Google Calendar' }

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(params.calendarId)}/events`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        summary:     params.title,
        description: params.description,
        location:    params.location,
        colorId:     params.colorId,
        start: { dateTime: toGoogleCalendarDateTime(params.startDateTime), timeZone: 'America/Puerto_Rico' },
        end:   { dateTime: toGoogleCalendarDateTime(params.endDateTime),   timeZone: 'America/Puerto_Rico' },
      }),
    }
  )

  if (!res.ok) {
    const err = await res.json()
    return { eventId: null, error: err.error?.message ?? 'Error al crear evento' }
  }
  const event = await res.json()
  return { eventId: event.id }
}

export async function createAllDayCalendarEvent(params: {
  calendarId: string; title: string; description: string; location: string; date: string; colorId?: string
}): Promise<{ eventId: string | null; error?: string }> {
  const accessToken = await getAccessToken()
  if (!accessToken) return { eventId: null, error: 'No hay conexión con Google Calendar' }
  const nextDate = new Date(`${params.date}T12:00:00Z`)
  nextDate.setUTCDate(nextDate.getUTCDate() + 1)
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(params.calendarId)}/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ summary: params.title, description: params.description, location: params.location, colorId: params.colorId,
      start: { date: params.date }, end: { date: nextDate.toISOString().slice(0, 10) } }),
  })
  if (!res.ok) { const err = await res.json().catch(() => ({})); return { eventId: null, error: err.error?.message ?? 'Error al crear evento' } }
  return { eventId: (await res.json()).id }
}

export async function updateAllDayCalendarEvent(calendarId: string, eventId: string, date: string): Promise<boolean> {
  const accessToken = await getAccessToken()
  if (!accessToken) return false
  const nextDate = new Date(`${date}T12:00:00Z`)
  nextDate.setUTCDate(nextDate.getUTCDate() + 1)
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ start: { date }, end: { date: nextDate.toISOString().slice(0, 10) } }),
  })
  return res.ok
}

/** Actualiza un evento existente sin crear una segunda cita. */
export async function updateCalendarEvent(params: {
  calendarId: string
  eventId: string
  title: string
  description: string
  location: string
  startDateTime: string
  endDateTime: string
  colorId?: string
}): Promise<{ ok: boolean; error?: string }> {
  const accessToken = await getAccessToken()
  if (!accessToken) return { ok: false, error: 'No hay conexión con Google Calendar' }

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(params.calendarId)}/events/${encodeURIComponent(params.eventId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        summary: params.title,
        description: params.description,
        location: params.location,
        colorId: params.colorId,
        start: { dateTime: toGoogleCalendarDateTime(params.startDateTime), timeZone: 'America/Puerto_Rico' },
        end: { dateTime: toGoogleCalendarDateTime(params.endDateTime), timeZone: 'America/Puerto_Rico' },
      }),
    },
  )

  if (res.ok) return { ok: true }
  const err = await res.json().catch(() => ({}))
  return { ok: false, error: err.error?.message ?? 'Error al actualizar evento' }
}

/** Actualiza el color / status de un evento existente */
export async function updateCalendarEventColor(
  calendarId: string,
  eventId: string,
  colorId: string,
): Promise<boolean> {
  const accessToken = await getAccessToken()
  if (!accessToken) return false

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ colorId }),
    }
  )
  return res.ok
}

/** Elimina un evento de Google Calendar */
export async function deleteCalendarEvent(calendarId: string, eventId: string): Promise<boolean> {
  const accessToken = await getAccessToken()
  if (!accessToken) return false

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  )
  return res.status === 204 || res.ok
}

/** Sincroniza manualmente desde el frontend */
export async function syncCalendar(): Promise<{ synced: number; missing: number }> {
  const res = await fetch(`${EDGE_BASE}/calendar-sync`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  if (!res.ok) return { synced: 0, missing: 0 }
  return res.json()
}
