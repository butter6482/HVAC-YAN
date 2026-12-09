import { GoogleSyncBadge } from '@/components/GoogleSyncBadge'
import { Phone, MessageCircle, Calendar, Wrench, ChevronDown } from 'lucide-react'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'
import { STATUS_LABELS } from '@/types'
import { StatusBadge } from './StatusBadge'
import { formatDateES, isOverdue, shortAddress } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import { useState, useEffect, useRef } from 'react'

interface Props {
  record: MaintenanceWithClient
  onStatusChange: (id: string, status: MaintenanceStatus, record: MaintenanceWithClient) => void
}

export function MaintenanceCard({ record, onStatusChange }: Props) {
  const [showActions, setShowActions] = useState(false)
  const actionsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!showActions) return
    const closeOutside = (event: PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) setShowActions(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [showActions])
  const overdue = isOverdue(record.due_date, record.status)
  const client = record.client

  const nextStatuses: MaintenanceStatus[] = (() => {
    switch (record.status) {
      case 'pending':   return ['scheduled', 'completed', 'cancelled']
      case 'scheduled': return ['scheduled', 'completed', 'cancelled', 'pending']
      case 'cancelled': return ['pending']
      default:          return []
    }
  })()

  return (
    <div className={`relative space-y-3 rounded-xl border bg-white p-4 ${showActions ? 'z-30' : ''} ${
      overdue ? 'border-red-200 dark:border-red-800/50' : ''
    }`}>
      {/* Row 1: nombre + badge */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">{client.full_name}</p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{shortAddress(client.address)}</p>
        </div>
        <StatusBadge status={record.status} overdue={overdue} />
      </div>

      <GoogleSyncBadge record={record} />

      {/* Row 2: datos */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 dark:text-gray-400">
        <span className="flex items-center gap-1">
          <Calendar className="h-3.5 w-3.5" />
          {formatDateES(record.due_date)}
        </span>
        {record.price !== null && <span className="font-medium text-gray-700 dark:text-gray-300">${record.price.toFixed(2)}</span>}
        <span className="flex items-center gap-1">
          <Wrench className="h-3.5 w-3.5" />
          {client.equipment_count} {client.equipment_count === 1 ? 'aire' : 'aires'}
        </span>
      </div>

      {record.scheduled_at && <p className="text-xs text-gray-600 dark:text-gray-400">Llegada: {new Date(record.scheduled_at).toLocaleTimeString('es-PR', {timeZone:'America/Puerto_Rico',hour:'2-digit',minute:'2-digit'})} · {record.duration_hours ?? 1} h</p>}
      {!record.scheduled_at && record.status === 'pending' && <p className="text-xs text-yellow-700 dark:text-yellow-500">Sin hora asignada · en Google aparece en «Todo el día» cuando está sincronizada.</p>}
      {/* Row 3: acciones */}
      <div className="flex items-center gap-2 pt-1">
        {/* Llamar */}
        <a
          href={telHref(client.phone)}
          className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8"
        >
          <Phone className="h-3.5 w-3.5" />
          Llamar
        </a>

        {/* WhatsApp */}
        <a
          href={whatsappHref(client.phone)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          WhatsApp
        </a>

        {/* Cambiar estado */}
        {nextStatuses.length > 0 && (
          <div ref={actionsRef} className="relative ml-auto" onKeyDown={event => { if (event.key === 'Escape') setShowActions(false) }}>
            <button
              aria-expanded={showActions}
              onClick={() => setShowActions(!showActions)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-600 text-xs font-medium text-white hover:bg-primary-700"
            >
              Estado <ChevronDown className="w-3 h-3" />
            </button>

            {showActions && (
              <>
                <div className="absolute right-0 top-full z-20 mt-1 min-w-52 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-[#0f1c2e]">
                  {nextStatuses.map(s => (
                    <button
                      key={s}
                      onClick={() => {
                        setShowActions(false)
                        onStatusChange(record.id, s, record)
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/8"
                    >
                      {s === 'scheduled' && record.status === 'scheduled' ? 'Cambiar fecha y hora' : STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
