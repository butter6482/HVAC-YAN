import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({data:{session:{access_token:'test-session'}}}) } } }))
import { createAllDayCalendarEvent, createCalendarEvent, ensurePendingEvent, updateCalendarEvent, updateAllDayCalendarEvent, updateCalendarEventColor } from '@/services/calendarService'

afterEach(() => vi.unstubAllGlobals())
describe('wire contract de Google Calendar (mock, no producción)', () => {
  it('convierte un evento all-day con PATCH eliminando date, no solo agregando dateTime', async () => {
    const fetcher = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      if (url.includes('google-auth')) return Response.json({access_token:'test-google'})
      const body = JSON.parse(options.body as string)
      // Google retains the original all-day date unless the patch explicitly clears it.
      if (body.start.date !== null || body.end.date !== null) return Response.json({error:{message:'Invalid start time.'}}, {status:400})
      expect(body.start.dateTime).toBe('2026-12-09T09:00:00-04:00')
      expect(body.end.dateTime).toBe('2026-12-09T11:30:00-04:00')
      expect(body.location).toBeNull()
      return Response.json({id:'existing'})
    })
    vi.stubGlobal('fetch', fetcher)
    const result = await updateCalendarEvent({calendarId:'primary',eventId:'existing',title:'Mantenimiento',description:'Cliente',location:'',startDateTime:'2026-12-09T09:00:00',endDateTime:'2026-12-09T11:30:00'})
    expect(result.ok).toBe(true)
  })
  it('reintentar creación después de HTTP 409 actualiza el mismo ID, sin duplicar', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({access_token:'test-google'}))
      .mockResolvedValueOnce(Response.json({error:{}},{status:409}))
      .mockResolvedValueOnce(Response.json({id:'hvac11111111222233334444555555555555'}))
    vi.stubGlobal('fetch', fetcher)
    const params = {maintenanceId:'11111111-2222-3333-4444-555555555555',calendarId:'primary',title:'Visita',description:'Cliente',location:'',date:'2026-12-09',colorId:'5'}
    const result = await createAllDayCalendarEvent(params)
    expect(result.eventId).toBe('hvac11111111222233334444555555555555')
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(fetcher.mock.calls[2][1].method).toBe('PATCH')
  })
  it('muestra error en español y no informa éxito si Google rechaza la hora', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({access_token:'test-google'})).mockResolvedValueOnce(Response.json({error:{message:'Invalid start time.'}},{status:400})))
    const result = await updateCalendarEvent({calendarId:'primary',eventId:'existing',title:'Visita',description:'',location:'',startDateTime:'2026-12-09T09:00:00',endDateTime:'2026-12-09T10:00:00'})
    expect(result.ok).toBe(false)
    expect(result.error).toContain('Google rechazó la hora')
  })
})


describe('weekly appointment reminders', () => {
  const weekly={useDefault:false,overrides:[{method:'email',minutes:10080},{method:'popup',minutes:10080}]}
  it('sends email and phone-popup reminders for new all-day visits',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:'test-google'})).mockResolvedValueOnce(Response.json({id:'new-event'}))
    vi.stubGlobal('fetch',fetcher)
    await createAllDayCalendarEvent({calendarId:'primary',date:'2027-01-10',title:'Visit',description:''})
    expect(JSON.parse(fetcher.mock.calls[1][1].body).reminders).toEqual(weekly)
  })
  it('keeps weekly reminders when reprogramming a timed visit',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:'test-google'})).mockResolvedValueOnce(Response.json({id:'existing'}))
    vi.stubGlobal('fetch',fetcher)
    await updateCalendarEvent({calendarId:'primary',eventId:'existing',title:'Visit',description:'',startDateTime:'2027-01-10T09:00:00',endDateTime:'2027-01-10T10:00:00'})
    expect(JSON.parse(fetcher.mock.calls[1][1].body).reminders).toEqual(weekly)
  })
  it('keeps weekly reminders when moving an all-day visit without metadata',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:'test-google'})).mockResolvedValueOnce(Response.json({id:'existing'}))
    vi.stubGlobal('fetch',fetcher)
    expect(await updateAllDayCalendarEvent('primary','existing','2027-01-10')).toBe(true)
    expect(JSON.parse(fetcher.mock.calls[1][1].body).reminders).toEqual(weekly)
  })
  it.each(['2','4','1','5'])('disables completed/cancelled reminders and restores active reminders: %s',async colorId=>{
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:'test-google'})).mockResolvedValueOnce(Response.json({id:'existing'}))
    vi.stubGlobal('fetch',fetcher)
    await updateCalendarEventColor('primary','existing',colorId)
    expect(JSON.parse(fetcher.mock.calls[1][1].body).reminders).toEqual(['2','4'].includes(colorId)?{useDefault:false,overrides:[]}:weekly)
  })
})


it('confirmation waits for an in-flight yellow creation, so it cannot overwrite blue later',async()=>{
  const id='11111111-2222-3333-4444-555555555555'
  let release!:(value:Response)=>void
  const pendingResponse=new Promise<Response>(resolve=>{release=resolve})
  const writes:{method:string;body:any}[]=[]
  vi.stubGlobal('fetch',vi.fn(async(url:string,options:RequestInit)=>{
    if(url.includes('google-auth'))return Response.json({access_token:'test-google'})
    const body=JSON.parse(options.body as string)
    writes.push({method:String(options.method),body})
    if(body.start?.date)return pendingResponse
    if(options.method==='POST')return Response.json({error:{}},{status:409})
    return Response.json({id:`hvac${id.replace(/-/g,'')}`})
  }))
  const record={id,due_date:'2027-06-07',google_event_id:null,client:{full_name:'Local'}} as any
  const pending=ensurePendingEvent(record,'primary')
  await vi.waitFor(()=>expect(writes).toHaveLength(1))
  const confirming=createCalendarEvent({calendarId:'primary',maintenanceId:id,title:'Local',description:'',colorId:'1',startDateTime:'2027-06-07T09:00:00',endDateTime:'2027-06-07T10:00:00'})
  try {
    await new Promise(resolve=>setTimeout(resolve,0))
    expect(writes).toHaveLength(1)
  } finally {
    release(Response.json({id:`hvac${id.replace(/-/g,'')}`}))
    await Promise.all([pending,confirming])
  }
  expect(writes[writes.length-1]?.body.colorId).toBe('1')
  expect(writes[writes.length-1]?.method).toBe('PATCH')
})
