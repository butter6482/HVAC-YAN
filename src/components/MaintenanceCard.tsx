import { Phone, MessageCircle, Calendar, Wrench, ChevronDown } from 'lucide-react'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'
import { STATUS_LABELS } from '@/types'
import { StatusBadge } from './StatusBadge'
import { formatDateES, isOverdue, shortAddress } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import { useState } from 'react'

interface Props {
  record: MaintenanceWithClient
  onStatusChange: (id: string, status: MaintenanceStatus, record: MaintenanceWithClient) => void
}

export function MaintenanceCard({ record, onStatusChange }: Props) {
  const [showActions, setShowActions] = useState(false)
  const overdue = isOverdue(record.due_date, record.status)
  const client = record.client

  const nextStatuses: MaintenanceStatus[] = (() => {
    switch (record.status) {
      case 'pending':   return ['scheduled', 'completed', 'cancelled']
      case 'scheduled': return ['completed', 'cancelled', 'pending']
      case 'cancelled': return ['pending']
      default:          return []
    }
  })()

  return (
    <div className={`bg-white rounded-xl border p-4 space-y-3 ${
      overdue ? 'border-red-200 bg-red-50/30' : 'border-gray-100'
    }`}>
      {/* Row 1: nombre + badge */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-gray-900 text-sm">{client.full_name}</p>
          <p className="text-xs text-gray-500 mt-0.5">{shortAddress(client.address)}</p>
        </div>
        <StatusBadge status={record.status} overdue={overdue} />
      </div>

      {/* Row 2: datos */}
      <div className="flex items-center gap-4 text-xs text-gray-600">
        <span className="flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5" />
          {formatDateES(record.due_date)}
        </span>
        {record.price !== null && <span className="font-medium text-gray-700">${record.price.toFixed(2)}</span>}
        <span className="flex items-center gap-1">
          <Wrench className="w-3.5 h-3.5" />
          {client.equipment_count} {client.equipment_count === 1 ? 'aire' : 'aires'}
        </span>
      </div>

      {/* Row 3: acciones */}
      <div className="flex items-center gap-2 pt-1">
        {/* Llamar */}
        <a
          href={telHref(client.phone)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Phone className="w-3.5 h-3.5" />
          Llamar
        </a>

        {/* WhatsApp */}
        <a
          href={whatsappHref(client.phone)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          WhatsApp
        </a>

        {/* Cambiar estado */}
        {nextStatuses.length > 0 && (
          <div className="relative ml-auto">
            <button
              onClick={() => setShowActions(!showActions)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-600 text-xs font-medium text-white hover:bg-primary-700"
            >
              Estado <ChevronDown className="w-3 h-3" />
            </button>

            {showActions && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowActions(false)} />
                <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden min-w-36">
                  {nextStatuses.map(s => (
                    <button
                      key={s}
                      onClick={() => {
                        setShowActions(false)
                        onStatusChange(record.id, s, record)
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700"
                    >
                      {STATUS_LABELS[s]}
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
