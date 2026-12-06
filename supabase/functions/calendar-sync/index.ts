/**
 * Edge Function: calendar-sync
 * Sincroniza eventos de Google Calendar con maintenance_records.
 * Se puede invocar manualmente desde el frontend o via cron.
 *
 * Solo procesa eventos que tienen google_event_id en la DB.
 * No toca eventos personales del usuario.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

const GCAL = 'https://www.googleapis.com/calendar/v3'

Deno.serve(async (req: Request) => {
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: { ...headers, 'Access-Control-Allow-Headers': 'Authorization, Content-Type' } })
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers })

  const { data: { user }, error: authError } = await supabase.auth.getUser(
    authHeader.replace('Bearer ', '')
  )
  if (authError || !user) return new Response(JSON.stringify({ error: 'Token inválido' }), { status: 401, headers })

  // Obtener access token del usuario
  const { data: creds } = await supabase
    .from('google_credentials')
    .select('access_token, expires_at, refresh_token')
    .eq('user_id', user.id)
    .single()

  if (!creds?.access_token) {
    return new Response(JSON.stringify({ error: 'Google Calendar no conectado' }), { status: 400, headers })
  }

  // Obtener registros con google_event_id
  const { data: records } = await supabase
    .from('maintenance_records')
    .select('id, google_event_id, google_calendar_id, status, scheduled_at')
    .not('google_event_id', 'is', null)
    .in('status', ['scheduled', 'pending'])

  let synced = 0
  let missing = 0

  for (const record of (records ?? [])) {
    if (!record.google_event_id || !record.google_calendar_id) continue

    const res = await fetch(
      `${GCAL}/calendars/${encodeURIComponent(record.google_calendar_id)}/events/${record.google_event_id}`,
      { headers: { Authorization: `Bearer ${creds.access_token}` } }
    )

    if (res.status === 404) {
      // El evento fue eliminado en Google Calendar
      await supabase
        .from('maintenance_records')
        .update({
          google_event_id:    null,
          google_calendar_id: null,
          notes: 'Evento eliminado de Google Calendar — pendiente revisión',
        })
        .eq('id', record.id)
      missing++
      continue
    }

    if (!res.ok) continue

    const event = await res.json()

    // Sincronizar fecha si cambió en Google Calendar
    if (event.start?.dateTime) {
      const gcalStart = new Date(event.start.dateTime).toISOString()
      if (gcalStart !== record.scheduled_at) {
        await supabase
          .from('maintenance_records')
          .update({ scheduled_at: gcalStart })
          .eq('id', record.id)
        synced++
      }
    }
  }

  return Response.json({ ok: true, synced, missing, total: records?.length ?? 0 }, { headers })
})
