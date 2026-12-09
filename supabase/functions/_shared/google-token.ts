// No Deno imports: validation can also run in the local Vitest suite.
export class GoogleAuthError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

type Credentials = { access_token: string | null; expires_at: string | null; refresh_token: string | null }
export type GoogleTokens = { access_token: string; expires_at: string; refresh_token?: string; scope?: string }

export function needsTokenRefresh(creds: Pick<Credentials, 'access_token' | 'expires_at'>, now = Date.now()): boolean {
  return !creds.access_token || !creds.expires_at || !(Date.parse(creds.expires_at) > now + 5 * 60 * 1000)
}

export function parseGoogleTokens(payload: unknown, now = Date.now()): GoogleTokens {
  const data = payload as Record<string, unknown> | null
  if (!data || data.error || typeof data.access_token !== 'string' || !data.access_token.trim()
    || typeof data.expires_in !== 'number' || !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
    throw new GoogleAuthError(502, 'Respuesta de tokens de Google inválida')
  }
  const expiry = new Date(now + data.expires_in * 1000)
  if (!Number.isFinite(expiry.getTime())) throw new GoogleAuthError(502, 'Expiración de Google inválida')
  return {
    access_token: data.access_token,
    expires_at: expiry.toISOString(),
    ...(typeof data.refresh_token === 'string' && data.refresh_token.trim() ? { refresh_token: data.refresh_token } : {}),
    ...(typeof data.scope === 'string' ? { scope: data.scope } : {}),
  }
}

export async function requestGoogleTokens(params: URLSearchParams): Promise<GoogleTokens> {
  if (!params.get('client_id') || !params.get('client_secret')) {
    throw new GoogleAuthError(500, 'OAuth de Google no configurado')
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
    signal: AbortSignal.timeout(15_000),
  })
  // Do not return or log upstream bodies: they can contain credentials.
  if (!res.ok) throw new GoogleAuthError(res.status >= 500 ? 502 : [408,429].includes(res.status) ? res.status : 400, 'Google rechazó la solicitud de tokens; vuelve a conectar la cuenta')
  return parseGoogleTokens(await res.json())
}

export async function getGoogleAccessToken(
  creds: Credentials,
  clientId: string,
  clientSecret: string,
  save: (tokens: GoogleTokens) => Promise<void>,
): Promise<string> {
  if (!needsTokenRefresh(creds)) return creds.access_token!
  if (!creds.refresh_token) throw new GoogleAuthError(401, 'Vuelve a conectar Google Calendar')
  const tokens = await requestGoogleTokens(new URLSearchParams({
    client_id: clientId, client_secret: clientSecret,
    refresh_token: creds.refresh_token, grant_type: 'refresh_token',
  }))
  // Missing refresh_token in a refresh response must not erase the stored one.
  await save(tokens)
  return tokens.access_token
}
