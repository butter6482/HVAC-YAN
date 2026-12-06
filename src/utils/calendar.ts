export type CalendarEventAction = 'create' | 'update'
export const CALENDAR_TIMEZONE = 'America/Puerto_Rico'

/** Validate calendar fields before Date can silently normalize an impossible date. */
export function toGoogleCalendarDateTime(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value)
  if (!match) throw new Error('Selecciona una fecha y hora válidas.')
  const [, y, m, d, h, minute, second = '00', fraction = '', zone = '-04:00'] = match
  const date = new Date(Date.UTC(+y, +m - 1, +d))
  if (date.getUTCFullYear() !== +y || date.getUTCMonth() !== +m - 1 || date.getUTCDate() !== +d || +h > 23 || +minute > 59 || +second > 59) {
    throw new Error('Selecciona una fecha y hora válidas.')
  }
  const result = `${y}-${m}-${d}T${h}:${minute}:${second}${fraction}${zone}`
  if (!Number.isFinite(Date.parse(result))) throw new Error('La zona horaria de la cita no es válida.')
  return result
}

export function puertoRicoInput(value: string): string {
  const timestamp = Date.parse(toGoogleCalendarDateTime(value))
  return new Date(timestamp - 4 * 60 * 60 * 1000).toISOString().slice(0, 19)
}

export function addDurationToDateTime(start: string, hours: number): string {
  if (!Number.isFinite(hours) || hours < 0.5 || hours > 12 || hours * 2 % 1 !== 0) {
    throw new Error('La duración debe ser de 0.5 a 12 horas, en intervalos de media hora.')
  }
  const end = new Date(Date.parse(toGoogleCalendarDateTime(start)) + hours * 3600000).toISOString()
  return puertoRicoInput(end)
}

export function calendarEventAction(eventId: string | null, _calendarId: string): CalendarEventAction {
  return eventId ? 'update' : 'create'
}

export function maintenanceEventId(id: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Identificador de mantenimiento inválido.')
  return `hvac${id.replace(/-/g, '').toLowerCase()}`
}

export function allDayEnd(date: string): string {
  toGoogleCalendarDateTime(`${date}T00:00:00`)
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
}

export function calendarError(message?: string, status?: number): string {
  if (/invalid (start|end) time/i.test(message ?? '')) return 'Google rechazó la hora de la cita. Revisa la fecha, la hora y la duración (hora de Puerto Rico).'
  if (status === 401 || status === 403) return 'Google Calendar no tiene autorización. Vuelve a conectar tu cuenta en Configuración.'
  if (status === 404 || status === 410) return 'La cita o el calendario ya no existe en Google. Revisa el calendario seleccionado antes de reintentar.'
  if (status === 429) return 'Google Calendar está recibiendo muchas solicitudes. Espera un momento e intenta nuevamente.'
  return 'No se pudo sincronizar con Google Calendar. Revisa tu conexión e intenta nuevamente.'
}
