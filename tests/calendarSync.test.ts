import { describe, expect, it } from 'vitest'
import { calendarUpdate } from '../supabase/functions/_shared/calendar-update'

describe('Google edits stay on the linked maintenance', () => {
  it('moves date/time and fractional duration using PR dates across midnight', () => {
    expect(calendarUpdate({start:{dateTime:'2026-12-08T03:30:00Z'},end:{dateTime:'2026-12-08T06:00:00Z'}})).toEqual({scheduled_at:'2026-12-08T03:30:00.000Z',due_date:'2026-12-07',duration_hours:2.5})
  })
  it('preserves cancellation instead of clearing the ID and recreating a deleted event', () => {
    expect(calendarUpdate({status:'cancelled'})).toEqual({status:'cancelled'})
  })
  it('clears a previous time when Google changes back to all day', () => {
    expect(calendarUpdate({start:{date:'2026-12-09'}})).toEqual({due_date:'2026-12-09',scheduled_at:null})
  })
  it('rejects malformed and unsupported event lengths', () => {
    expect(() => calendarUpdate({start:{dateTime:'invalid'}})).toThrow()
    expect(() => calendarUpdate({start:{dateTime:'2026-12-07T09:00:00-04:00'},end:{dateTime:'2026-12-07T09:15:00-04:00'}})).toThrow()
  })
})
