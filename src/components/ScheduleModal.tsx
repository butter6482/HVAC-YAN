import { useState } from 'react'
import { X, Calendar, Clock } from 'lucide-react'
import type { MaintenanceWithClient } from '@/types'
import { formatDateES } from '@/utils/maintenance'

interface Props {
  record: MaintenanceWithClient
  onConfirm: (scheduledAt: string, durationHours: number, price: number | null) => Promise<void>
  onClose: () => void
}

export default function ScheduleModal({ record, onConfirm, onClose }: Props) {
  const today = new Date()
  const defaultDate = record.due_date ?? today.toISOString().slice(0, 10)
  const defaultTime = '09:00'

  const [date, setDate] = useState(defaultDate)
  const [time, setTime] = useState(defaultTime)
  const [durationHours, setDurationHours] = useState(1)
  const [price, setPrice] = useState<number | null>(record.price)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      // Construir ISO string en hora de Puerto Rico (UTC-4)
      const scheduledAt = `${date}T${time}:00`
      await onConfirm(scheduledAt, durationHours, price)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al programar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50">
      <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Programar mantenimiento</h2>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100">
            <X size={20} />
          </button>
        </div>

        <div className="mb-4 p-3 bg-gray-50 rounded-xl">
          <p className="font-medium text-gray-900">{record.client.full_name}</p>
          <p className="text-sm text-gray-500">{record.client.address}</p>
          <p className="text-sm text-gray-500">
            Fecha límite: {formatDateES(record.due_date)}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              <Calendar size={14} className="inline mr-1" />
              Fecha
            </label>
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              required
              className="input w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Duración (horas)
            </label>
            <input
              type="number"
              min="0.5"
              max="12"
              step="0.5"
              value={durationHours}
              onChange={e => setDurationHours(Number(e.target.value))}
              required
              className="input w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Precio de este servicio ($)</label>
            <input
              type="number" min="0" step="0.01" value={price ?? ''}
              onChange={e => setPrice(e.target.value === '' ? null : Number(e.target.value))}
              className="input w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              <Clock size={14} className="inline mr-1" />
              Hora (hora de Puerto Rico)
            </label>
            <input
              type="time"
              value={time}
              onChange={e => setTime(e.target.value)}
              required
              className="input w-full"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 border border-gray-300 rounded-xl text-gray-700 font-medium hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 bg-primary-600 text-white rounded-xl font-medium hover:bg-primary-700 disabled:opacity-50"
            >
              {loading ? 'Programando…' : 'Confirmar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
