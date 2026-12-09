import { describe, expect, it, vi } from 'vitest'
import { authorizeCalendarWorker, calendarEventPayload, processCalendarJob, type CalendarJob, type CalendarJobIO } from '../supabase/functions/_shared/calendar-outbox'
import { GoogleAuthError } from '../supabase/functions/_shared/google-token'

const job: CalendarJob = {
  id:'job',user_id:'owner',maintenance_id:'appointment',operation:'upsert',revision:3,lease_token:'lease',attempts:1,
  google_calendar_id:'original/calendar',google_event_id:'hvacstable',payload:{full_name:'Ana',address:'Calle 1',due_date:'2027-01-31',scheduled_at:null,duration_hours:2,status:'pending',notes:'Revisar filtro',had_event:false},
}
function harness(responses: (Response | Error)[] = []) {
  const writes: {url:string;method:string;body:Record<string, any>}[] = []
  const completions: Parameters<CalendarJobIO['finish']>[] = []
  const io: CalendarJobIO = {
    getToken:async userId=>{ expect(userId).toBe('owner'); return 'server-token' },
    leaseValid:async()=>true,
    fetch:async(url,options)=>{
      writes.push({url,method:String(options.method),body:options.body ? JSON.parse(String(options.body)) : {}})
      const response = responses.shift() ?? new Response(null,{status:200})
      if (!(response instanceof Response)) throw response
      return response
    },
    finish:async(...args)=>{completions.push(args);return true},
  }
  return {io,writes,completions}
}

describe('durable calendar event snapshots',()=>{
  it('preserves all-day boundaries, metadata, yellow and weekly reminders',()=>{
    expect(calendarEventPayload(job.payload)).toEqual({summary:'Mantenimiento - Ana',description:'Mantenimiento de aire acondicionado\nCliente: Ana\nRevisar filtro',location:'Calle 1',colorId:'5',start:{date:'2027-01-31',dateTime:null,timeZone:null},end:{date:'2027-02-01',dateTime:null,timeZone:null},reminders:{useDefault:false,overrides:[{method:'email',minutes:10080},{method:'popup',minutes:10080}]}})
  })
  it.each([['scheduled','1'],['completed','2'],['cancelled','4']])('writes timed %s appointments with color %s and clears all-day bounds',(status,color)=>{
    const event=calendarEventPayload({...job.payload,status,scheduled_at:'2027-01-31T23:30:00-04:00',duration_hours:2.5,address:''})
    expect(event.colorId).toBe(color)
    expect(event.start).toEqual({date:null,dateTime:'2027-02-01T03:30:00.000Z',timeZone:'America/Puerto_Rico'})
    expect(event.end).toEqual({date:null,dateTime:'2027-02-01T06:00:00.000Z',timeZone:'America/Puerto_Rico'})
    expect(event.location).toBeNull()
    expect(event.reminders.overrides).toHaveLength(status==='scheduled'?2:0)
  })
  it('rejects malformed dates and durations without sending provider data',async()=>{
    const {io,writes,completions}=harness()
    expect(await processCalendarJob({...job,payload:{...job.payload,due_date:'2027-02-30'}},io)).toBe('needs_attention')
    expect(writes).toHaveLength(0)
    expect(completions[0][1]).toMatchObject({success:false,retrySeconds:null})
  })
})

describe('durable delivery',()=>{
  it('repairs crash-after-insert with the same deterministic ID, never a second insert',async()=>{
    const {io,writes}=harness([new Response(null,{status:404}),new Response(null,{status:409}),new Response(null,{status:200})])
    expect(await processCalendarJob(job,io)).toBe('synced')
    expect(writes.map(write=>write.method)).toEqual(['PATCH','POST','PATCH'])
    expect(writes[1].body.id).toBe('hvacstable')
    expect(writes[0].url).toContain('original%2Fcalendar/events/hvacstable')
    expect(writes[2].url).toBe(writes[0].url)
  })
  it.each([404,410])('never resurrects a previously linked missing event (%s)',async status=>{
    const {io,writes,completions}=harness([new Response(null,{status})])
    expect(await processCalendarJob({...job,payload:{...job.payload,had_event:true}},io)).toBe('needs_attention')
    expect(writes.map(write=>write.method)).toEqual(['PATCH'])
    expect(completions[0][1].retrySeconds).toBeNull()
  })
  it.each([404,410])('idempotently completes delete tombstones (%s)',async status=>{
    const {io,writes}=harness([new Response(null,{status})])
    expect(await processCalendarJob({...job,operation:'delete',payload:{}},io)).toBe('synced')
    expect(writes.map(write=>write.method)).toEqual(['DELETE'])
  })
  it('does not write a superseded revision, but releases its lease',async()=>{
    const {io,writes,completions}=harness()
    io.leaseValid=async()=>false
    io.finish=async(...args)=>{completions.push(args);return false}
    expect(await processCalendarJob(job,io)).toBe('pending')
    expect(writes).toHaveLength(0)
    expect(completions).toHaveLength(1)
    expect(completions[0][1]).toMatchObject({success:false,retrySeconds:0})
  })
  it('fences a follow-up insert if an edit arrives after PATCH404',async()=>{
    const {io,writes}=harness([new Response(null,{status:404})])
    let checks=0
    io.leaseValid=async()=>++checks===1
    io.finish=async()=>false
    expect(await processCalendarJob(job,io)).toBe('pending')
    expect(writes).toHaveLength(1)
  })
  it('cannot mark a newer revision synced when the old HTTP response succeeds',async()=>{
    const {io}=harness()
    io.finish=async()=>false
    expect(await processCalendarJob(job,io)).toBe('pending')
  })
  it.each([408,429,500,503])('persists exponential retry for HTTP %s',async status=>{
    const {io,completions}=harness([new Response(null,{status})])
    expect(await processCalendarJob({...job,attempts:3},io)).toBe('pending')
    expect(completions[0][1]).toMatchObject({success:false,retrySeconds:240})
  })
  it('retries quota403 but not insufficient permission403',async()=>{
    for (const [reason,state] of [['rateLimitExceeded','pending'],['insufficientPermissions','needs_attention']]) {
      const {io}=harness([Response.json({error:{errors:[{reason}] }},{status:403})])
      expect(await processCalendarJob(job,io)).toBe(state)
    }
  })
  it('handles network timeouts as retryable and caps failures at eight',async()=>{
    const first=harness([new DOMException('secret upstream','AbortError')])
    expect(await processCalendarJob(job,first.io)).toBe('pending')
    expect(first.completions[0][1].error).not.toContain('secret')
    const last=harness([new TypeError('network')])
    expect(await processCalendarJob({...job,attempts:8},last.io)).toBe('needs_attention')
    expect(last.completions[0][1].retrySeconds).toBeNull()
  })
  it.each([400,401])('requires attention for provider HTTP %s',async status=>{
    const {io}=harness([Response.json({error:{message:'sensitive'}},{status})])
    expect(await processCalendarJob(job,io)).toBe('needs_attention')
  })
  it('requires reconnect for credentials and configuration without leaking details',async()=>{
    const {io,completions}=harness()
    io.getToken=async()=>{throw new GoogleAuthError(401,'secret token')}
    expect(await processCalendarJob(job,io)).toBe('needs_attention')
    expect(completions[0][1].error).not.toContain('secret')
  })
  it('keeps missing calendar configuration out of Google',async()=>{
    const {io,writes}=harness()
    expect(await processCalendarJob({...job,google_calendar_id:null},io)).toBe('needs_attention')
    expect(writes).toHaveLength(0)
  })
  it('does not hide failed database acknowledgements',async()=>{
    const {io}=harness()
    io.finish=async()=>{throw new Error('database unavailable')}
    await expect(processCalendarJob(job,io)).rejects.toThrow('database unavailable')
  })
})

describe('worker authorization',()=>{
  it('only scopes a verified JWT to its real owner',async()=>{
    const verify=vi.fn(async()=>({id:'real-owner'}))
    expect(await authorizeCalendarWorker('Bearer jwt','cron-secret',verify)).toEqual({userId:'real-owner',cron:false})
    expect(verify).toHaveBeenCalledWith('jwt')
  })
  it('allows cron only with a configured matching secret',async()=>{
    expect(await authorizeCalendarWorker('Bearer cron-secret','cron-secret',async()=>null)).toEqual({userId:null,cron:true})
    await expect(authorizeCalendarWorker('Bearer bad','',async()=>null)).rejects.toThrow()
    await expect(authorizeCalendarWorker(null,'cron-secret',async()=>null)).rejects.toThrow()
  })
})
