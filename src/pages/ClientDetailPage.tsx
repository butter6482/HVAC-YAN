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
        <button aria-label="Volver a clientes" onClick={onBack} className="p-2 rounded-lg hover:bg-gray-100">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <h1 className="text-lg font-bold text-gray-900 flex-1 truncate">{client.full_name}</h1>
        <button
          onClick={() => onEdit(client)}
          className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <Edit className="w-3.5 h-3.5" /> Editar
        </button>
      </div>

      {/* Info card */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <Info label="Teléfono">
            <a href={telHref(client.phone)} className="text-primary-600 font-medium hover:underline">
              {client.phone}
            </a>
          </Info>
          <Info label="WhatsApp">
            <a href={whatsappHref(client.phone)} target="_blank" rel="noopener noreferrer" className="text-green-600 font-medium hover:underline">
              Abrir chat
            </a>
          </Info>
          {client.email && (
            <Info label="Correo">
              <span className="text-gray-700 truncate">{client.email}</span>
            </Info>
          )}
          <Info label="Dirección">
            <span className="text-gray-700">{client.address || 'Sin dirección'}</span>
          </Info>
          <Info label="Frecuencia">
            <span className="text-gray-700">{freqLabel}</span>
          </Info>
          <Info label="Aires acondicionados">
            <span className="text-gray-700 flex items-center gap-1">
              <Wrench className="w-3.5 h-3.5" />
              {client.equipment_count}
            </span>
          </Info>
          <Info label="Último mantenimiento">
            <span className="text-gray-700">{formatDateES(client.last_maintenance_date)}</span>
          </Info>
          <Info label="Próximo mantenimiento">
            <span className="text-primary-700 font-medium">{formatDateES(client.next_maintenance_date)}</span>
          </Info>
        </div>
        {client.notes && (
          <div className="pt-2 border-t border-gray-100">
            <p className="text-xs text-gray-500 mb-0.5">Notas</p>
            <p className="text-sm text-gray-700">{client.notes}</p>
          </div>
        )}
      </div>

      {/* Acciones rápidas */}
      <div className="flex gap-3">
        <a href={telHref(client.phone)} className="flex-1 flex items-center justify-center gap-2 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50">
          <Phone className="w-4 h-4" /> Llamar
        </a>
        <a href={whatsappHref(client.phone)} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-2 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50">
          <MessageCircle className="w-4 h-4" /> WhatsApp
        </a>
      </div>

      {/* Historial */}
      <div>
        <h2 className="text-base font-semibold text-gray-900 mb-3">Historial de mantenimientos</h2>
        {loading ? (
          <LoadingSpinner />
        ) : records.length === 0 ? (
          <div className="py-8 text-center text-gray-400 text-sm">Sin registros de mantenimiento</div>
        ) : (
          <div className="space-y-2">
            {records.map(r => (
              <div key={r.id} className="bg-white rounded-xl border border-gray-100 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{formatDateES(r.due_date)}</p>
                    {r.completed_at && (
                      <p className="text-xs text-gray-400 mt-0.5">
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
      <p className="text-xs text-gray-400 mb-0.5">{label}</p>
      {children}
    </div>
  )
}
