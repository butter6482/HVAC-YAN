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

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import { getGoogleAccessToken, GoogleAuthError, requestGoogleTokens } from '../_shared/google-token.ts'

const GOOGLE_REVOKE_URL  = 'https://oauth2.googleapis.com/revoke'
const GOOGLE_CALENDAR_URL = 'https://www.googleapis.com/calendar/v3'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

Deno.serve(async (req: Request) => {
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }

  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: { ...headers, 'Access-Control-Allow-Headers': 'Authorization, Content-Type' } })
  }

  try {
    return await handleRequest(req, headers)
  } catch (e) {
    return error(e instanceof GoogleAuthError ? e.status : 500,
      e instanceof GoogleAuthError ? e.message : 'No se pudo completar la operación de Google', headers)
  }
})

async function handleRequest(req: Request, headers: Record<string, string>) {
  const url = new URL(req.url)
  const action = url.searchParams.get('action') ?? url.pathname.split('/').pop()
  if (req.method !== (action === 'calendars' ? 'GET' : 'POST')) return error(405, 'Método no permitido', headers)
  // Verificar JWT de Supabase
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return error(401, 'No autorizado', headers)

  const { data: { user }, error: authError } = await supabase.auth.getUser(
    authHeader.replace('Bearer ', '')
  )
  if (authError || !user) return error(401, 'Token inválido', headers)

  const clientId     = Deno.env.get('GOOGLE_CLIENT_ID') ?? ''
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? ''

  // ─── exchange: code → tokens ───
  if (action === 'exchange') {
    const body = await req.json().catch(() => null)
    const { code, redirect_uri } = body ?? {}
    if (typeof code !== 'string' || !code.trim() || typeof redirect_uri !== 'string' || !redirect_uri.trim()) {
      return error(400, 'Se requieren code y redirect_uri', headers)
    }
    const tokens = await requestGoogleTokens(new URLSearchParams({
      code, redirect_uri, client_id: clientId, client_secret: clientSecret,
      grant_type: 'authorization_code',
    }))
    if (!tokens.refresh_token) return error(400, 'No se recibió refresh_token. Asegúrate de usar prompt=consent.', headers)

    const { data: saved, error: saveError } = await supabase.from('google_credentials').upsert({
      user_id:      user.id,
      ...tokens,
    }, { onConflict: 'user_id' }).select('user_id').single()
    if (saveError || !saved) throw new Error('Credential save failed')

    return Response.json({ ok: true }, { headers })
  }

  // ─── refresh: renovar access_token ───
  if (action === 'refresh') {
    const creds = await getCredentials(user.id)
    if (!creds) return error(404, 'No hay credenciales de Google', headers)
    const accessToken = await getGoogleAccessToken(creds, clientId, clientSecret, tokens => saveTokens(user.id, tokens))
    return Response.json({ access_token: accessToken }, { headers })
  }

  // ─── revoke ───
  if (action === 'revoke') {
    const creds = await getCredentials(user.id)

    if (creds?.refresh_token) {
      const res = await fetch(GOOGLE_REVOKE_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: creds.refresh_token }),
      })
      // Already-revoked tokens are safe to remove locally; other failures must surface.
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        if (res.status !== 400 || body?.error !== 'invalid_token') {
          throw new GoogleAuthError(502, 'Google no pudo revocar las credenciales')
        }
      }
    }
    const { error: settingsError } = await supabase.from('settings').update({ selected_calendar_id: null }).eq('user_id', user.id)
    if (settingsError) throw new Error('Calendar settings update failed')
    const { error: deleteError } = await supabase.from('google_credentials').delete().eq('user_id', user.id)
    if (deleteError) throw new Error('Credential delete failed')

    return Response.json({ ok: true }, { headers })
  }

  // ─── calendars: listar calendarios ───
  if (action === 'calendars') {
    const creds = await getCredentials(user.id)
    if (!creds) return error(401, 'No hay token de Google activo', headers)
    const accessToken = await getGoogleAccessToken(creds, clientId, clientSecret, tokens => saveTokens(user.id, tokens))

    const calendars = []
    let pageToken: string | undefined
    do {
      const params = new URLSearchParams()
      if (pageToken) params.set('pageToken', pageToken)
      const res = await fetch(`${GOOGLE_CALENDAR_URL}/users/me/calendarList?${params}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new GoogleAuthError(res.status === 401 ? 401 : 502, 'No se pudieron listar los calendarios de Google')
      const data = await res.json()
      if (data.error || (data.items !== undefined && !Array.isArray(data.items))) {
        throw new GoogleAuthError(502, 'Respuesta de calendarios de Google inválida')
      }
      calendars.push(...(data.items ?? []).filter((item: {accessRole?:string}) => item.accessRole === 'owner' || item.accessRole === 'writer'))
      pageToken = data.nextPageToken
    } while (pageToken)
    return Response.json({ calendars }, { headers })
  }

  return error(404, 'Acción no encontrada', headers)
}

async function getCredentials(userId: string) {
  const { data, error } = await supabase
    .from('google_credentials')
    .select('access_token, refresh_token, expires_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw new Error('Credential read failed')
  return data
}

async function saveTokens(userId: string, tokens: Parameters<Parameters<typeof getGoogleAccessToken>[3]>[0]) {
  const { data, error } = await supabase.from('google_credentials')
    .update(tokens).eq('user_id', userId).select('user_id').single()
  if (error || !data) throw new Error('Credential update failed')
}

function error(status: number, message: string, headers: Record<string, string>) {
  return new Response(JSON.stringify({ error: message }), { status, headers })
}
