/**
 * Motor de cálculo de mantenimientos
 *
 * Regla clave: addMonthsToDate usa aritmética de calendario real,
 * NO multiplica días fijos. Si la fecha resultante no existe
 * (ej: 31 ene + 1 mes = 31 feb), retrocede al último día válido.
 */

import { addMonths, subMonths, parseISO, format, isBefore, startOfDay } from 'date-fns'
import { toZonedTime } from 'date-fns-tz'

export const PR_TIMEZONE = 'America/Puerto_Rico'

/**
 * Devuelve la fecha actual en Puerto Rico como string 'YYYY-MM-DD'
 */
export function todayPR(): string {
  const now = toZonedTime(new Date(), PR_TIMEZONE)
  return format(now, 'yyyy-MM-dd')
}

/**
 * Suma `months` meses a una fecha 'YYYY-MM-DD' y devuelve 'YYYY-MM-DD'.
 * date-fns/addMonths ya maneja correctamente el desbordamiento de días:
 * 31 ene + 1 = 28 feb (o 29 en bisiesto), 29 feb + 12 = 28 feb.
 */
export function addMonthsToDate(dateStr: string, months: number): string {
  const date = parseISO(dateStr)
  const result = addMonths(date, months)
  return format(result, 'yyyy-MM-dd')
}

/**
 * Calcula la próxima fecha de mantenimiento a partir de la fecha
 * en que se completó el último servicio.
 */
export function calcNextMaintenanceDate(
  lastMaintenanceDate: string,
  frequencyMonths: number,
): string {
  if (frequencyMonths < 1 || frequencyMonths > 24) {
    throw new Error(`Frecuencia inválida: ${frequencyMonths}. Debe estar entre 1 y 24.`)
  }
  return addMonthsToDate(lastMaintenanceDate, frequencyMonths)
}

/**
 * Calcula la fecha del último mantenimiento a partir de la próxima fecha.
 */
export function calcLastMaintenanceDate(
  nextMaintenanceDate: string,
  frequencyMonths: number,
): string {
  if (frequencyMonths < 1 || frequencyMonths > 24) {
    throw new Error(`Frecuencia inválida: ${frequencyMonths}. Debe estar entre 1 y 24.`)
  }
  return format(subMonths(parseISO(nextMaintenanceDate), frequencyMonths), 'yyyy-MM-dd')
}

/**
 * Determina si un mantenimiento está vencido.
 * Vencido = due_date < hoy Y estado no es completed/cancelled
 */
export function isOverdue(
  dueDate: string,
  status: 'pending' | 'scheduled' | 'completed' | 'cancelled',
): boolean {
  if (status === 'completed' || status === 'cancelled') return false
  const today = startOfDay(toZonedTime(new Date(), PR_TIMEZONE))
  const due = startOfDay(parseISO(dueDate))
  return isBefore(due, today)
}

/**
 * Determina si un mantenimiento corresponde al mes/año indicado.
 */
export function isInMonth(dueDate: string, year: number, month: number): boolean {
  const d = parseISO(dueDate)
  return d.getFullYear() === year && d.getMonth() + 1 === month
}

/**
 * Ordena registros de mantenimiento por due_date ascendente.
 */
export function sortByDueDate<T extends { due_date: string }>(records: T[]): T[] {
  return [...records].sort((a, b) =>
    a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0,
  )
}

/**
 * Formatea una fecha 'YYYY-MM-DD' para mostrar al usuario en español.
 * Ej: "5 de abril de 2027"
 */
export function formatDateES(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00-04:00`)
  return d.toLocaleDateString('es-PR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: PR_TIMEZONE,
  })
}

/**
 * Formatea un TIMESTAMPTZ ISO para mostrar fecha y hora en PR.
 */
export function formatDateTimeES(isoString: string): string {
  const d = new Date(isoString)
  return d.toLocaleString('es-PR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: PR_TIMEZONE,
  })
}

/**
 * Extrae el municipio o primeros 30 chars de la dirección para mostrar
 * en listas compactas.
 */
export function shortAddress(address: string | null): string {
  if (!address?.trim()) return 'Sin dirección'
  const parts = address.split(',')
  if (parts.length >= 2) {
    return parts[parts.length - 2].trim()
  }
  return address.length > 30 ? address.slice(0, 30) + '…' : address
}

/**
 * Genera el texto de la descripción de un evento de Google Calendar.
 */
export function buildCalendarDescription(params: {
  clientName: string
  phone: string
  equipmentCount: number
  notes?: string | null
}): string {
  const lines = [
    `Cliente: ${params.clientName}`,
    `Teléfono: ${params.phone}`,
    `Cantidad de aires: ${params.equipmentCount}`,
  ]
  if (params.notes) lines.push(`Notas: ${params.notes}`)
  return lines.join('\n')
}
