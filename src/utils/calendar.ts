export type CalendarEventAction = 'create' | 'update'

export function addDurationToDateTime(startDateTime: string, durationHours: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(startDateTime)
  if (!match || !Number.isFinite(durationHours) || durationHours <= 0) {
    throw new Error('Fecha u horas de duración inválidas')
  }

  const [, year, month, day, hour, minute, second] = match
  const start = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second)
  const end = new Date(start + durationHours * 60 * 60 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}T${pad(end.getUTCHours())}:${pad(end.getUTCMinutes())}:${pad(end.getUTCSeconds())}`
}

export function calendarEventAction(eventId: string | null, _calendarId: string): CalendarEventAction {
  return eventId ? 'update' : 'create'
}
