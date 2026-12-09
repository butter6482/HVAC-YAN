import { useState } from 'react'
import { Printer, ChevronLeft, ChevronRight, Filter } from 'lucide-react'
import { useMaintenanceByMonth } from '@/hooks/useMaintenanceRecords'
import { useClients } from '@/hooks/useClients'
import { StatusBadge } from '@/components/StatusBadge'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import type { MaintenanceStatus } from '@/types'
import { formatDateES, isOverdue } from '@/utils/maintenance'
import { monthName, yearOptions } from '@/utils/format'
import { completedRevenue } from '@/utils/clients'
import { puertoRicoDate } from '../../supabase/functions/_shared/report'

export function ReportsPage() {
  const now = new Date()
  const [year, setYear]   = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [filterStatus, setFilterStatus] = useState<MaintenanceStatus | 'all'>('all')

  const { records, loading, error } = useMaintenanceByMonth(year, month)
  const { clients } = useClients()

  const today = puertoRicoDate(new Date())

  const filtered = filterStatus === 'all'
    ? records
    : records.filter(r => r.status === filterStatus)

  const stats = {
    total:     records.length,
    pending:   records.filter(r => r.status === 'pending').length,
    scheduled: records.filter(r => r.status === 'scheduled').length,
    completed: records.filter(r => r.status === 'completed').length,
    cancelled: records.filter(r => r.status === 'cancelled').length,
    overdue:   records.filter(r => (r.status === 'pending' || r.status === 'scheduled') && r.due_date < today).length,
    totalEquipment: records.reduce((s, r) => s + (r.client?.equipment_count ?? 0), 0),
    totalRevenue: completedRevenue(records),
  }

  const prevMonth = () => {
    if (month === 1) { setYear(y => y - 1); setMonth(12) }
    else setMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (month === 12) { setYear(y => y + 1); setMonth(1) }
    else setMonth(m => m + 1)
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="page-content max-w-5xl mx-auto p-4 sm:p-8 pb-28 sm:pb-28 md:pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">Reporte mensual</h1>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8"
        >
          <Printer className="w-4 h-4" /> Imprimir / PDF
        </button>
      </div>

      {/* Navegación de mes */}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">No se pudo cargar el reporte: {error}</p>}
      <div className="flex items-center justify-between rounded-xl border bg-white p-3">
        <button aria-label="Mes anterior" onClick={prevMonth} className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-white/8">
          <ChevronLeft className="h-4 w-4 text-gray-600 dark:text-gray-400" />
        </button>
        <div className="flex items-center gap-3">
          <span className="font-semibold capitalize text-gray-900 dark:text-white">
            {monthName(month)} {year}
          </span>
          <select
            aria-label="Año del reporte"
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            className="rounded-lg border border-gray-200 px-2 py-1 text-sm dark:border-white/10 dark:text-gray-300"
          >
            {yearOptions().map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <button aria-label="Mes siguiente" onClick={nextMonth} className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-white/8">
          <ChevronRight className="h-4 w-4 text-gray-600 dark:text-gray-400" />
        </button>
      </div>

      {/* Resumen */}
      <div className="rounded-xl border bg-white p-4 print-section">
        <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-white">
          Resumen — {monthName(month)} {year}
        </h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <SummaryRow label="Clientes activos"       value={clients.length} />
          <SummaryRow label="Total mantenimientos"   value={stats.total} />
          <SummaryRow label="Total aires"            value={stats.totalEquipment} />
          <SummaryRow label="Pendientes"  value={stats.pending}   color="text-yellow-700" />
          <SummaryRow label="Confirmados" value={stats.scheduled} color="text-blue-700" />
          <SummaryRow label="Completados" value={stats.completed} color="text-green-700" />
          <SummaryMoneyRow label="Servicios realizados" value={stats.totalRevenue} />
          <SummaryRow label="Cancelados"  value={stats.cancelled} color="text-red-700" />
          {stats.overdue > 0 && (
            <SummaryRow label="Vencidos" value={stats.overdue} color="text-red-700" />
          )}
        </div>
      </div>

      {/* Filtro */}
      <div className="flex items-center gap-2 overflow-x-auto">
        <Filter className="w-4 h-4 text-gray-400 shrink-0" />
        {(['all', 'pending', 'scheduled', 'completed', 'cancelled'] as const).map(s => (
          <button
            key={s}
            aria-pressed={filterStatus === s}
            onClick={() => setFilterStatus(s)}
            className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border ${
              filterStatus === s
                ? 'bg-primary-600 text-white border-primary-600'
                : 'bg-white text-gray-600 border-gray-200 dark:text-gray-300 dark:border-white/10'
            }`}
          >
            {s === 'all' ? 'Todos' :
             s === 'pending' ? 'Pendientes' :
             s === 'scheduled' ? 'Confirmados' :
             s === 'completed' ? 'Completados' : 'Cancelados'}
          </button>
        ))}
      </div>

      {/* Tabla / lista */}
      <div className="space-y-2 print-section">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-gray-400 text-sm">
            No hay registros para este período
          </div>
        ) : (
          filtered.map(r => {
            const overdue = isOverdue(r.due_date, r.status)
            return (
              <div
                key={r.id}
                className={`rounded-xl border bg-white p-3 ${overdue ? 'border-red-200 dark:border-red-800/50' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{r.client?.full_name}</p>
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">{r.client?.address}</p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{r.client?.phone}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {r.client?.equipment_count} aires · {formatDateES(r.due_date)}
                    </p>
                    {r.price !== null && <p className="text-xs font-medium text-gray-700 dark:text-gray-300">${r.price.toFixed(2)}</p>}
                  </div>
                  <StatusBadge status={r.status} overdue={overdue} size="sm" />
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

function SummaryRow({ label, value, color = 'text-gray-900' }: {
  label: string; value: number; color?: string
}) {
  return (
    <div className="flex items-center justify-between border-b border-gray-50 py-1 last:border-0 dark:border-white/5">
      <span className="text-gray-600 dark:text-gray-400">{label}</span>
      <span className={`font-semibold ${color}`}>{value}</span>
    </div>
  )
}

function SummaryMoneyRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between border-b border-gray-50 py-1 last:border-0 dark:border-white/5">
      <span className="text-gray-600 dark:text-gray-400">{label}</span>
      <span className="font-semibold text-green-700">${value.toFixed(2)}</span>
    </div>
  )
}
