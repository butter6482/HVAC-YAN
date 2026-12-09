import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { supabase } from '@/lib/supabase'
import { useMaintenanceActions } from '@/hooks/useMaintenanceRecords'
import { nudgeCalendarOutbox } from '@/services/calendarService'

vi.mock('@/services/calendarService',()=>({nudgeCalendarOutbox:vi.fn(),ensurePendingEvent:vi.fn(async()=>{throw new Error('Google offline')})}))

describe('durable maintenance saves',()=>{
  it('completes locally even when Google is offline, without browser linking',async()=>{
    Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
    vi.mocked(supabase.rpc).mockResolvedValue({data:{client_id:'client-id'},error:null} as never)
    vi.mocked(supabase.from).mockImplementation(()=>{throw new Error('No browser calendar queries allowed')})
    const host=document.createElement('div'),root=createRoot(host)
    let actions:ReturnType<typeof useMaintenanceActions>
    function Probe(){actions=useMaintenanceActions();return null}
    act(()=>root.render(<Probe/>))
    try {
      let result: {error:string|null;warning?:string}|undefined
      await act(async()=>{result=await actions.updateStatus('current','completed')})
      expect(result).toEqual({error:null})
      expect(nudgeCalendarOutbox).toHaveBeenCalled()
      expect(supabase.from).not.toHaveBeenCalled()
    } finally {act(()=>root.unmount());vi.clearAllMocks()}
  })
  it('schedules without a Google calendar and preserves existing event links',async()=>{
    Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
    const builder={update:vi.fn().mockReturnThis(),eq:vi.fn(async()=>({error:null}))}
    vi.mocked(supabase.from).mockReturnValue(builder as never)
    const host=document.createElement('div'),root=createRoot(host)
    let actions:ReturnType<typeof useMaintenanceActions>
    function Probe(){actions=useMaintenanceActions();return null}
    act(()=>root.render(<Probe/>))
    try {
      let result: {error:string|null}|undefined
      await act(async()=>{result=await actions.scheduleRecord('current','2026-12-10T10:00:00',175.25,2.5)})
      expect(result).toEqual({error:null})
      expect(builder.update).toHaveBeenCalledWith({status:'scheduled',scheduled_at:'2026-12-10T10:00:00-04:00',due_date:'2026-12-10',duration_hours:2.5,price:175.25})
    } finally {act(()=>root.unmount());vi.clearAllMocks()}
  })
})
