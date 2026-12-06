/**
 * Edge Function: google-auth
 * Maneja el flujo OAuth 2.0 con Google:
 * - POST /exchange  → intercambia code por tokens, guarda refresh_token
 * - POST /refresh   → renueva access_token usando refresh_token
 * - POST /revoke    → revoca tokens y elimina credenciales
 * - GET  /calendars → lista calendarios del usuario
 *
 * SECRETOS requeridos en Supabase (supabase secrets set):
 *   GOOGLE_CLIENT_ID
 *   GOOGLE_CLIENT_SECRET
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const GOOGLE_TOKEN_URL   = 'https://oauth2.googleapis.com/token'
const GOOGLE_REVOKE_URL  = 'https://oauth2.googleapis.com/revoke'
const GOOGLE_CALENDAR_URL = 'https://www.googleapis.com/calendar/v3'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

Deno.serve(async (req: Request) => {
  const url     = new URL(req.url)
  const action  = url.searchParams.get('action') ?? url.pathname.split('/').pop()
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }

  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: { ...headers, 'Access-Control-Allow-Headers': 'Authorization, Content-Type' } })
  }

  // Verificar JWT de Supabase
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return error(401, 'No autorizado', headers)

  const { data: { user }, error: authError } = await supabase.auth.getUser(
    authHeader.replace('Bearer ', '')
  )
  if (authError || !user) return error(401, 'Token inválido', headers)

  const clientId     = Deno.env.get('GOOGLE_CLIENT_ID')!
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')!

  // ─── exchange: code → tokens ───
  if (action === 'exchange') {
    const body = await req.json()
    const { code, redirect_uri, state } = body

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, redirect_uri, client_id: clientId, client_secret: clientSecret,
        grant_type: 'authorization_code',
      }),
    })
    const tokens = await tokenRes.json()
    if (!tokens.refresh_token) return error(400, 'No se recibió refresh_token. Asegúrate de usar prompt=consent.', headers)

    await supabase.from('google_credentials').upsert({
      user_id:      user.id,
      refresh_token: tokens.refresh_token,
      access_token:  tokens.access_token,
      expires_at:    new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
      scope:         tokens.scope,
    }, { onConflict: 'user_id' })

    return Response.json({ ok: true }, { headers })
  }

  // ─── refresh: renovar access_token ───
  if (action === 'refresh') {
    const { data: creds } = await supabase
      .from('google_credentials')
      .select('refresh_token, expires_at')
      .eq('user_id', user.id)
      .single()

    if (!creds) return error(404, 'No hay credenciales de Google', headers)

    // Si el token aún es válido (5 min de margen), devolverlo
    if (creds.expires_at && new Date(creds.expires_at) > new Date(Date.now() + 5 * 60 * 1000)) {
      const { data } = await supabase
        .from('google_credentials')
        .select('access_token')
        .eq('user_id', user.id)
        .single()
      return Response.json({ access_token: data?.access_token }, { headers })
    }

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        refresh_token: creds.refresh_token,
        client_id:     clientId,
        client_secret: clientSecret,
        grant_type:    'refresh_token',
      }),
    })
    const tokens = await tokenRes.json()
    if (tokens.error) return error(400, tokens.error_description ?? 'Error al renovar token', headers)

    await supabase.from('google_credentials').update({
      access_token: tokens.access_token,
      expires_at:   new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
    }).eq('user_id', user.id)

    return Response.json({ access_token: tokens.access_token }, { headers })
  }

  // ─── revoke ───
  if (action === 'revoke') {
    const { data: creds } = await supabase
      .from('google_credentials')
      .select('refresh_token')
      .eq('user_id', user.id)
      .single()

    if (creds?.refresh_token) {
      await fetch(`${GOOGLE_REVOKE_URL}?token=${creds.refresh_token}`, { method: 'POST' })
    }
    await supabase.from('google_credentials').delete().eq('user_id', user.id)
    await supabase.from('settings').update({ selected_calendar_id: null }).eq('user_id', user.id)

    return Response.json({ ok: true }, { headers })
  }

  // ─── calendars: listar calendarios ───
  if (action === 'calendars') {
    const accessToken = await getAccessToken(user.id)
    if (!accessToken) return error(401, 'No hay token de Google activo', headers)

    const res = await fetch(`${GOOGLE_CALENDAR_URL}/users/me/calendarList`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const data = await res.json()
    return Response.json({ calendars: data.items ?? [] }, { headers })
  }

  return error(404, 'Acción no encontrada', headers)
})

async function getAccessToken(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('google_credentials')
    .select('access_token, expires_at')
    .eq('user_id', userId)
    .single()
  if (!data) return null
  if (data.expires_at && new Date(data.expires_at) < new Date()) return null // expirado
  return data.access_token
}

function error(status: number, message: string, headers: Record<string, string>) {
  return new Response(JSON.stringify({ error: message }), { status, headers })
}
