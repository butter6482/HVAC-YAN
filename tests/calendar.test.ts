import { describe, expect, it } from 'vitest'
import { addDurationToDateTime, calendarEventAction, toGoogleCalendarDateTime, puertoRicoInput, allDayEnd, maintenanceEventId } from '@/utils/calendar'

describe('calendar helpers', () => {
  it('mantiene PR aunque el valor guardado venga en UTC', () => {
    expect(puertoRicoInput('2026-12-09T13:00:00Z')).toBe('2026-12-09T09:00:00')
    expect(addDurationToDateTime('2026-12-09T23:30:00', 2.5)).toBe('2026-12-10T02:00:00')
    expect(allDayEnd('2026-12-31')).toBe('2027-01-01')
  })
  it.each(['2026-02-30T09:00:00', '2026-12-09T25:00:00', 'no-date', '2026-00-09T09:00:00'])('rechaza %s', value => {
    expect(() => toGoogleCalendarDateTime(value)).toThrow()
  })
  it.each([0, -1, NaN, 13, 0.1])('rechaza duración %s', value => {
    expect(() => addDurationToDateTime('2026-12-09T09:00:00', value)).toThrow()
  })
  it('reutiliza un identificador válido de Google en reintentos', () => {
    const id = maintenanceEventId('11111111-2222-3333-4444-555555555555')
    expect(id).toMatch(/^[a-v0-9]{5,1024}$/)
    expect(maintenanceEventId('11111111-2222-3333-4444-555555555555')).toBe(id)
  })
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
