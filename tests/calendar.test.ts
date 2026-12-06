import { describe, expect, it } from 'vitest'
import { addDurationToDateTime, calendarEventAction, toGoogleCalendarDateTime } from '@/utils/calendar'

describe('calendar helpers', () => {
  it('calcula la hora final usando la duración elegida', () => {
    expect(addDurationToDateTime('2026-12-08T09:00:00', 2.5)).toBe('2026-12-08T11:30:00')
  })

  it('actualiza el evento existente para evitar duplicados', () => {
    expect(calendarEventAction('event-123', 'calendar@example.com')).toBe('update')
  })

  it('crea un evento cuando el mantenimiento aún no tiene evento', () => {
    expect(calendarEventAction(null, 'calendar@example.com')).toBe('create')
  })

  it('convierte la hora local de Puerto Rico a RFC3339 para Google Calendar', () => {
    expect(toGoogleCalendarDateTime('2026-12-08T09:00:00')).toBe('2026-12-08T09:00:00-04:00')
  })
})
