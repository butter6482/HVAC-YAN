/**
 * Modal para cambiar estado de un mantenimiento.
 * - completed: solo confirma
 * - cancelled: pide motivo opcional
 * - scheduled: abre ScheduleModal
 */
import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Modal } from './Modal'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'
import { STATUS_LABELS } from '@/types'

interface Props {
  record: MaintenanceWithClient
  targetStatus: MaintenanceStatus
  onConfirm: (extra?: { reason?: string }) => Promise<void>
  onCancel: () => void
}

export function StatusModal({ record, targetStatus, onConfirm, onCancel }: Props) {
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleConfirm() {
    setLoading(true)
    setError(null)
    try {
      await onConfirm(targetStatus === 'cancelled' ? { reason: reason || undefined } : undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el mantenimiento')
    } finally {
      setLoading(false)
    }
  }

  const isDestructive = targetStatus === 'cancelled'
  const title = `Cambiar a ${STATUS_LABELS[targetStatus]}`

  return (
    <Modal title={title} onClose={onCancel} busy={loading}>

        <div className="p-5 space-y-4">
          {isDestructive && (
            <div className="flex items-start gap-3 p-3 bg-red-50 rounded-lg border border-red-100">
              <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
              <p className="text-sm text-red-700">
                Se marcará el mantenimiento de <strong>{record.client.full_name}</strong> como cancelado.
              </p>
            </div>
          )}

          {targetStatus === 'completed' && (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Se registrará como completado hoy y se calculará el próximo mantenimiento de{' '}
              <strong>{record.client.full_name}</strong> automáticamente.
            </p>
          )}

          {targetStatus === 'cancelled' && (
            <div>
              <label htmlFor="cancellation-reason" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Motivo de cancelación <span className="text-gray-400 dark:text-gray-500 font-normal">(opcional)</span>
              </label>
              <textarea
                id="cancellation-reason"
                rows={3}
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder="Cliente no estaba disponible, equipo en garantía…"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 resize-none"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>
          )}

          <div className="flex gap-3">
            <button
              onClick={onCancel}
              disabled={loading}
              className="flex-1 py-2.5 border border-gray-300 dark:border-white/15 rounded-xl text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/8"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirm}
              disabled={loading}
              className={`flex-1 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50 ${
                isDestructive ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'
              }`}
            >
              {loading ? 'Guardando…' : 'Confirmar'}
            </button>
          </div>
        </div>
    </Modal>
  )
}
