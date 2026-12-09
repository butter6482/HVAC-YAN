import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import { getGoogleAccessToken, GoogleAuthError } from '../_shared/google-token.ts'
import { calendarUpdate } from '../_shared/calendar-update.ts'
import { fetchWithTimeout } from '../_shared/calendar-outbox.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{global:{fetch:fetchWithTimeout}})
const headers = {'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'}
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null,{headers})
  if (req.method !== 'POST') return Response.json({error:'Método no permitido'},{status:405,headers})
  try {
    const {data:{user},error:authError} = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace('Bearer ',''))
    if (authError || !user) return Response.json({error:'Sesión no válida'},{status:401,headers})
    const {data:creds,error:credError} = await db.from('google_credentials').select('access_token,expires_at,refresh_token').eq('user_id',user.id).maybeSingle()
    if (credError) throw credError
    if (!creds) throw new GoogleAuthError(401,'Vuelve a conectar Google Calendar.')
    const token = await getGoogleAccessToken(creds,Deno.env.get('GOOGLE_CLIENT_ID') ?? '',Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '',async tokens => {
      const {error} = await db.from('google_credentials').update(tokens).eq('user_id',user.id)
      if (error) throw error
    })
    // Service role bypasses RLS: the explicit inner-owner filter is mandatory.
    const {data:records,error} = await db.from('maintenance_records')
      .select('id,google_event_id,google_calendar_id,google_sync_state,google_sync_version,client:clients!inner(user_id)')
      .eq('client.user_id',user.id).not('google_event_id','is',null).in('status',['pending','scheduled'])
      .eq('google_sync_state','synced')
    if (error) throw error
    let synced = 0, missing = 0
    const errors: string[] = []
    for (const record of records ?? []) {
      if (!record.google_calendar_id) continue
      const response = await fetchWithTimeout(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(record.google_calendar_id)}/events/${encodeURIComponent(record.google_event_id)}`,{headers:{Authorization:`Bearer ${token}`}})
      if (!response.ok && response.status !== 404 && response.status !== 410) { errors.push('No se pudo leer una cita de Google.'); continue }
      try {
        const deleted = response.status === 404 || response.status === 410
        const patch = deleted ? {status:'cancelled'} : calendarUpdate(await response.json())
        // Preserve the original ID even after Google deletion, so it is not silently recreated.
        const {data:applied,error} = await db.rpc('apply_google_calendar_update',{p_record_id:record.id,p_version:record.google_sync_version,p_patch:patch})
        if (error) throw error
        if (applied) {
          if (deleted) missing++
          else synced++
        }
      } catch { errors.push('No se pudo actualizar una cita. Revisa su duración y fecha en Google.') }
    }
    return Response.json({ok:!errors.length,synced,missing,total:records?.length ?? 0,...(errors.length ? {error:errors[0],errors} : {})},{status:errors.length ? 502 : 200,headers})
  } catch (error) {
    return Response.json({error:error instanceof GoogleAuthError ? error.message : 'No se pudo sincronizar el calendario.'},{status:error instanceof GoogleAuthError ? error.status : 500,headers})
  }
})
