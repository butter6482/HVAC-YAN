import { useState } from 'react'
import type { MaintenanceWithClient } from '@/types'
import { addDurationToDateTime, puertoRicoInput, toGoogleCalendarDateTime } from '@/utils/calendar'
import { validPrice } from '@/utils/clients'
import { Modal } from './Modal'

interface Props {
  record: MaintenanceWithClient
  onConfirm: (scheduledAt: string, durationHours: number, price: number | null) => Promise<void>
  onClose: () => void
}

export default function ScheduleModal({ record, onConfirm, onClose }: Props) {
  const initial = record.scheduled_at ? puertoRicoInput(record.scheduled_at) : `${record.due_date}T09:00:00`
  const [date, setDate] = useState(initial.slice(0, 10))
  const [time, setTime] = useState(initial.slice(11, 16))
  const [duration, setDuration] = useState(record.duration_hours ?? 1)
  const [price, setPrice] = useState<number | null>(record.price)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  let end = ''
  try { end = addDurationToDateTime(`${date}T${time}:00`, duration) } catch { /* validation below */ }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (!validPrice(price)) throw new Error('Introduce un precio válido con un máximo de dos decimales.')
      const start = toGoogleCalendarDateTime(`${date}T${time}:00`)
      addDurationToDateTime(start, duration)
      await onConfirm(start, duration, price)
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar. Inténtalo de nuevo.') }
    finally { setLoading(false) }
  }
  return <Modal title={record.scheduled_at ? 'Cambiar fecha y hora' : 'Confirmar mantenimiento'} onClose={onClose} busy={loading}>
    <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
      <div className="rounded-2xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 p-4">
        <p className="font-semibold text-gray-900 dark:text-white">{record.client.full_name}</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{record.client.address || 'Sin dirección'}</p>
        <p className="mt-2 text-xs text-secondary">Puerto Rico · UTC−04:00</p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Fecha<input className="input mt-2" type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Hora de llegada<input className="input mt-2" type="time" required value={time} onChange={e => setTime(e.target.value)} /></label>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Duración (horas)<input className="input mt-2" type="number" min="0.5" max="12" step="0.5" required value={duration} onChange={e => setDuration(Number(e.target.value))} /></label>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Precio del servicio ($)<input className="input mt-2" type="number" min="0" max="99999999.99" step="0.01" value={price ?? ''} onChange={e => setPrice(e.target.value === '' ? null : Number(e.target.value))} /></label>
      </div>
      <div className="rounded-2xl border border-primary-200 dark:border-primary-700/40 bg-primary-50 dark:bg-primary-900/20 p-4 text-sm text-gray-700 dark:text-gray-300" aria-live="polite">
        {end ? <>Finaliza: <strong>{end.slice(0, 10)} · {end.slice(11, 16)}</strong></> : 'Revisa la fecha, hora y duración.'}
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Se actualizará la misma cita en azul, sin crear una copia.</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button type="button" disabled={loading} onClick={onClose} className="flex-1 rounded-xl border border-gray-300 dark:border-white/15 py-3 text-sm font-semibold dark:text-gray-300">Cancelar</button>
        <button disabled={loading} className="flex-1 rounded-xl bg-primary-600 py-3 text-sm font-semibold text-white disabled:opacity-50">{loading ? 'Guardando…' : 'Confirmar cita'}</button>
      </div>
    </form>
  </Modal>
}
