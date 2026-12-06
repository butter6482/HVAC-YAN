// Optional live smoke: reads existing records/events; never creates customers or events.
// Supply SMOKE_EMAIL, SMOKE_PASSWORD and the public VITE_* environment values.
import { createClient } from '@supabase/supabase-js'
const {SMOKE_EMAIL,SMOKE_PASSWORD,VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY} = process.env
if (!SMOKE_EMAIL || !SMOKE_PASSWORD || !VITE_SUPABASE_URL || !VITE_SUPABASE_ANON_KEY) throw new Error('Missing smoke-test environment variables')
const db = createClient(VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
const {data:{session},error} = await db.auth.signInWithPassword({email:SMOKE_EMAIL,password:SMOKE_PASSWORD})
if (error || !session) throw new Error('Live sign-in failed')
try {
  const {count,error:clientError} = await db.from('clients').select('id',{count:'exact',head:true})
  const {data:settings,error:settingsError} = await db.from('settings').select('selected_calendar_id').single()
  const {data:records,error:recordError} = await db.from('maintenance_records').select('id,status,due_date,scheduled_at,google_event_id,google_calendar_id').limit(1000)
  if (clientError || settingsError || recordError) throw new Error('Live database read failed')
  const pr = new Date(Date.now()-4*3600000).toISOString().slice(0,7)
  const next = new Date(Date.UTC(Number(pr.slice(0,4)),Number(pr.slice(5)),1)).toISOString().slice(0,10)
  const {count:monthlyCount,error:monthError} = await db.from('maintenance_records').select('id',{head:true,count:'exact'})
    .or(`and(status.eq.completed,completed_at.gte.${pr}-01T00:00:00-04:00,completed_at.lt.${next}T00:00:00-04:00),and(status.neq.completed,due_date.gte.${pr}-01,due_date.lt.${next})`)
  if (monthError) throw new Error('Live monthly report query failed')
  const auth = {Authorization:`Bearer ${session.access_token}`}
  const response = await fetch(`${VITE_SUPABASE_URL}/functions/v1/google-auth?action=calendars`,{headers:auth})
  const calendars = response.ok ? (await response.json()).calendars : []
  const result = {login:true,clients:count,records:records.length,calendarCredentials:response.ok,selectedCalendarVisible:calendars.some(item => item.id === settings.selected_calendar_id),linkedEvents:0,foundEvents:0,missingEvents:0,missingEventStatuses:[],dateMismatches:0,unlinkedPending:records.filter(item=>item.status==='pending'&&!item.google_event_id).length}
  if (response.ok) {
    const tokenResponse = await fetch(`${VITE_SUPABASE_URL}/functions/v1/google-auth?action=refresh`,{method:'POST',headers:auth})
    if (!tokenResponse.ok) throw new Error('Live token refresh failed')
    const {access_token} = await tokenResponse.json()
    for (const record of records.filter(item=>item.google_event_id && item.google_calendar_id)) {
      result.linkedEvents++
      const eventResponse = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(record.google_calendar_id)}/events/${encodeURIComponent(record.google_event_id)}`,{headers:{Authorization:`Bearer ${access_token}`}})
      if (eventResponse.status===404 || eventResponse.status===410) {result.missingEvents++;result.missingEventStatuses.push(record.status);continue}
      if (!eventResponse.ok) throw new Error('Live event read failed')
      const event = await eventResponse.json()
      if (event.status==='cancelled') { result.missingEvents++;result.missingEventStatuses.push(record.status);continue }
      result.foundEvents++
      if (record.scheduled_at && event.start?.dateTime) {
        if (Date.parse(record.scheduled_at)!==Date.parse(event.start.dateTime)) result.dateMismatches++
      } else if (event.start?.date && event.start.date!==record.due_date) result.dateMismatches++
    }
  }
  console.log(JSON.stringify({...result,monthlyCount}))
} finally { await db.auth.signOut({scope:'local'}) }
