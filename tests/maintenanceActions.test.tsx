import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { supabase } from '@/lib/supabase'
import { useMaintenanceActions } from '@/hooks/useMaintenanceRecords'
import { ensurePendingEvent } from '@/services/calendarService'

vi.mock('@/services/calendarService',()=>({ensurePendingEvent:vi.fn(async()=>({eventId:'next-event'}))}))

describe('completion creates the next yellow Calendar visit immediately',()=>{
  it.each([true,false])('accepts composite RPC payload array=%s',async(array)=>{
    Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
    const completed = {client_id:'client-id'}
    vi.mocked(supabase.rpc).mockResolvedValue({data:array ? [completed] : completed,error:null} as never)
    const record = {id:'future-record',client_id:'client-id',due_date:'2027-03-01',status:'pending',google_event_id:null,client:{full_name:'Local fixture'}}
    const builder = {select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),is:vi.fn().mockReturnThis(),update:vi.fn().mockReturnThis(),
      single:vi.fn(async()=>({data:{selected_calendar_id:'calendar'},error:null})),
      then:(resolve:(value:unknown)=>void)=>Promise.resolve({data:[record],error:null}).then(resolve)}
    vi.mocked(supabase.from).mockReturnValue(builder as never)
    const host = document.createElement('div'), root = createRoot(host)
    let actions:ReturnType<typeof useMaintenanceActions>
    function Probe(){ actions=useMaintenanceActions(); return null }
    act(()=>root.render(<Probe />))
    try {
      let result: {error:string|null}|undefined
      await act(async()=>{result=await actions.updateStatus('current-record','completed')})
      expect(result?.error).toBeNull()
      expect(ensurePendingEvent).toHaveBeenCalledWith(record,'calendar')
      expect(builder.update).toHaveBeenCalledWith({google_event_id:'next-event',google_calendar_id:'calendar'})
    } finally {act(()=>root.unmount());vi.clearAllMocks()}
  })
})
