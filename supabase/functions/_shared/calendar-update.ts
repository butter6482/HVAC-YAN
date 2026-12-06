export function calendarUpdate(event: {
  status?: string; start?: {date?:string;dateTime?:string}; end?: {dateTime?:string};
}) {
  if (event.status === 'cancelled') return {status:'cancelled'}
  if (event.start?.dateTime) {
    const start = Date.parse(event.start.dateTime)
    const end = Date.parse(event.end?.dateTime ?? '')
    const duration = (end - start) / 3600000
    if (!Number.isFinite(start) || !Number.isFinite(end) || duration < .5 || duration > 12 || duration % .5 !== 0) {
      throw new Error('La cita de Google debe durar entre 0.5 y 12 horas, en intervalos de 30 minutos.')
    }
    return {scheduled_at:new Date(start).toISOString(),due_date:new Date(start - 4 * 3600000).toISOString().slice(0,10),duration_hours:duration}
  }
  if (event.start?.date && /^\d{4}-\d{2}-\d{2}$/.test(event.start.date)) return {due_date:event.start.date,scheduled_at:null}
  throw new Error('El evento de Google no tiene una fecha válida.')
}
