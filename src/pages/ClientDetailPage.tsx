import { GoogleSyncBadge } from '@/components/GoogleSyncBadge'
import { ArrowLeft, Phone, MessageCircle, Edit, Wrench } from 'lucide-react'
import type { Client } from '@/types'
import { useClientMaintenance } from '@/hooks/useMaintenanceRecords'
import { StatusBadge } from '@/components/StatusBadge'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { formatDateES, formatDateTimeES, isOverdue } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import { FREQUENCY_OPTIONS } from '@/types'

interface Props {
  client: Client
  onBack: () => void
  onEdit: (client: Client) => void
}

export function ClientDetailPage({ client, onBack, onEdit }: Props) {
  const { records, loading } = useClientMaintenance(client.id)

  const freqLabel = FREQUENCY_OPTIONS.find(o => o.value === client.maintenance_frequency_months)?.label
    ?? `Cada ${client.maintenance_frequency_months} meses`

  return (
    <div className="page-content max-w-3xl mx-auto p-4 sm:p-8 pb-28 sm:pb-28 md:pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button aria-label="Volver a clientes" onClick={onBack} className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-white/8">
          <ArrowLeft className="h-5 w-5 text-gray-600 dark:text-gray-400" />
        </button>
        <h1 className="flex-1 truncate text-lg font-bold text-gray-900 dark:text-white">{client.full_name}</h1>
        <button
          onClick={() => onEdit(client)}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8"
        >
          <Edit className="w-3.5 h-3.5" /> Editar
        </button>
      </div>

      {/* Info card */}
      <div className="space-y-3 rounded-xl border bg-white p-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <Info label="Teléfono">
            <a href={telHref(client.phone)} className="font-medium text-primary-600 hover:underline dark:text-sky-400">
              {client.phone}
            </a>
          </Info>
          <Info label="WhatsApp">
            <a href={whatsappHref(client.phone)} target="_blank" rel="noopener noreferrer" className="font-medium text-green-600 hover:underline">
              Abrir chat
            </a>
          </Info>
          {client.email && (
            <Info label="Correo">
              <span className="truncate text-gray-700 dark:text-gray-300">{client.email}</span>
            </Info>
          )}
          <Info label="Dirección">
            <span className="text-gray-700 dark:text-gray-300">{client.address || 'Sin dirección'}</span>
          </Info>
          <Info label="Frecuencia">
            <span className="text-gray-700 dark:text-gray-300">{freqLabel}</span>
          </Info>
          <Info label="Aires acondicionados">
            <span className="flex items-center gap-1 text-gray-700 dark:text-gray-300">
              <Wrench className="h-3.5 w-3.5" />
              {client.equipment_count}
            </span>
          </Info>
          <Info label="Último mantenimiento">
            <span className="text-gray-700 dark:text-gray-300">{formatDateES(client.last_maintenance_date)}</span>
          </Info>
          <Info label="Próximo mantenimiento">
            <span className="font-medium text-primary-700 dark:text-sky-400">{formatDateES(client.next_maintenance_date)}</span>
          </Info>
        </div>
        {client.notes && (
          <div className="border-t border-gray-100 pt-2 dark:border-white/8">
            <p className="mb-0.5 text-xs text-gray-500 dark:text-gray-400">Notas</p>
            <p className="text-sm text-gray-700 dark:text-gray-300">{client.notes}</p>
          </div>
        )}
      </div>

      {/* Acciones rápidas */}
      <div className="flex gap-3">
        <a href={telHref(client.phone)} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8">
          <Phone className="h-4 w-4" /> Llamar
        </a>
        <a href={whatsappHref(client.phone)} target="_blank" rel="noopener noreferrer" className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8">
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </a>
      </div>

      {/* Historial */}
      <div>
        <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-white">Historial de mantenimientos</h2>
        {loading ? (
          <LoadingSpinner />
        ) : records.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-400 dark:text-gray-500">Sin registros de mantenimiento</div>
        ) : (
          <div className="space-y-2">
            {records.map(r => (
              <div key={r.id} className="rounded-xl border bg-white p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{formatDateES(r.due_date)}</p>
                    {r.completed_at && (
                      <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">
                        Completado: {formatDateTimeES(r.completed_at)}
                      </p>
                    )}
                    <GoogleSyncBadge record={r} />
                {r.cancellation_reason && (
                      <p className="text-xs text-red-500 mt-0.5">Motivo: {r.cancellation_reason}</p>
                    )}
                  </div>
                  <StatusBadge
                    status={r.status}
                    overdue={isOverdue(r.due_date, r.status)}
                    size="sm"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-0.5 text-xs text-gray-400 dark:text-gray-500">{label}</p>
      {children}
    </div>
  )
}
