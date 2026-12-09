import { useState } from 'react'
import { Users, Wrench, AlertCircle, Calendar as CalIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { useDashboardStats, useMaintenanceActions } from '@/hooks/useMaintenanceRecords'
import { useClients } from '@/hooks/useClients'
import { MaintenanceCard } from '@/components/MaintenanceCard'
import { StatusModal } from '@/components/StatusModal'
import ScheduleModal from '@/components/ScheduleModal'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { MaintenanceMonth } from '@/components/MaintenanceMonth'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'
import { monthName } from '@/utils/format'

export function DashboardPage() {
  const now = new Date()
  const [year, setYear]   = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [filterStatus, setFilterStatus] = useState<MaintenanceStatus | 'all'>('all')
  const [modal, setModal] = useState<{ record: MaintenanceWithClient; target: MaintenanceStatus } | null>(null)
  const [scheduleTarget, setScheduleTarget] = useState<MaintenanceWithClient | null>(null)

  const { stats, records, loading, error, refresh } = useDashboardStats(year, month)
  const { clients } = useClients()
  const actions = useMaintenanceActions()
  const filtered = filterStatus === 'all'
    ? records
    : records.filter(r => r.status === filterStatus)

  async function handleStatusChange(_id: string, target: MaintenanceStatus, record: MaintenanceWithClient) {
    if (target === 'scheduled') {
      setScheduleTarget(record)
      return
    }
    setModal({ record, target })
  }

  async function handleScheduleConfirm(scheduledAt: string, durationHours: number, price: number | null) {
    if (!scheduleTarget) return
    const { error } = await actions.scheduleRecord(scheduleTarget.id, scheduledAt, price, durationHours)
    if (error) throw new Error('No se pudo guardar la cita. Inténtalo de nuevo.')
    setScheduleTarget(null)
    refresh()
  }

  async function handleModalConfirm(extra?: { reason?: string }) {
    if (!modal) return
    if (modal.target === 'cancelled') {
      const result = await actions.cancelRecord(modal.record.id, extra?.reason)
      if (result.error) { throw new Error('No se guardó el cambio. Inténtalo de nuevo.') }
    } else {
      const result = await actions.updateStatus(modal.record.id, modal.target)
      if (result.error) { throw new Error('No se guardó el cambio. Inténtalo de nuevo.') }
    }
    setModal(null)
    refresh()
  }

  const prevMonth = () => {
    if (month === 1) { setYear(y => y - 1); setMonth(12) }
    else setMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (month === 12) { setYear(y => y + 1); setMonth(1) }
    else setMonth(m => m + 1)
  }

  const completionPct = stats.total > 0
    ? Math.round((stats.completed / stats.total) * 100)
    : 0

  if (loading) return <LoadingSpinner />

  return (
    <div className="page-content max-w-6xl mx-auto p-4 sm:p-8 pb-28 sm:pb-28 md:pb-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-secondary">Panel de operaciones</p><h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white">Tu negocio, al día.</h1><p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Cada cliente. Cada visita. Todo bajo control.</p></div>
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-1 text-sm dark:border-white/10">
          <button aria-label="Mes anterior" onClick={prevMonth} className="p-2.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/8 dark:text-gray-300"><ChevronLeft size={17} /></button>
          <span className="font-medium capitalize dark:text-white">
            {monthName(month)} {year}
          </span>
          <button aria-label="Mes siguiente" onClick={nextMonth} className="p-2.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/8 dark:text-gray-300"><ChevronRight size={17} /></button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
      )}

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Clientes activos"  value={clients.length}       Icon={Users}      color="text-primary-600" glow="rgb(0 157 255 / 0.4)" />
        <StatCard label="Mantenimientos"    value={stats.total}          Icon={CalIcon}    color="text-gray-600" />
        <StatCard label="Aires este mes"    value={stats.totalEquipment} Icon={Wrench}     color="text-gray-600" />
        <StatCard label="Vencidos"          value={stats.overdue}        Icon={AlertCircle} color="text-red-500" glow="rgb(239 68 68 / 0.4)" />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_290px]">
      <div className="min-w-0 space-y-6">
      {/* Estado breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="Pendientes"  value={stats.pending}   color="text-yellow-600" borderColor="border-l-yellow-400" />
        <MiniStat label="Confirmados" value={stats.scheduled} color="text-blue-600"   borderColor="border-l-blue-500" />
        <MiniStat label="Completados" value={stats.completed} color="text-green-600"  borderColor="border-l-green-500" />
        <MiniStat label="Cancelados"  value={stats.cancelled} color="text-red-600"    borderColor="border-l-red-400" />
      </div>

      {/* Barra de progreso */}
      <div className="bg-white rounded-2xl border border-glass-border p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Progreso del mes</span>
          <span className="text-sm font-extrabold text-primary-600">{completionPct}%</span>
        </div>
        <div className="w-full bg-gray-100 dark:bg-white/10 rounded-full h-3 overflow-hidden">
          <div
            className="h-3 rounded-full transition-all duration-700"
            style={{
              width: `${completionPct}%`,
              background: completionPct >= 75
                ? 'linear-gradient(90deg, #22c55e, #16a34a)'
                : completionPct >= 40
                  ? 'linear-gradient(90deg, #009DFF, #0070C0)'
                  : 'linear-gradient(90deg, #FFAA00, #F97316)',
            }}
          />
        </div>
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
          {stats.completed} de {stats.total} completados
        </p>
      </div>

      {/* Filtro por estado */}
      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtrar mantenimientos">
        {(['all', 'pending', 'scheduled', 'completed', 'cancelled'] as const).map(s => (
          <button
            key={s}
            aria-pressed={filterStatus === s}
            onClick={() => setFilterStatus(s)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              filterStatus === s
                ? 'bg-primary-700 text-white border-primary-700'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50 dark:text-gray-300 dark:border-white/10'
            }`}
          >
            {s === 'all' ? 'Todos' :
             s === 'pending' ? 'Pendientes' :
             s === 'scheduled' ? 'Confirmados' :
             s === 'completed' ? 'Completados' : 'Cancelados'}
          </button>
        ))}
      </div>

      {/* Lista de mantenimientos */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-gray-400 dark:text-gray-500">
            <CalIcon className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No hay mantenimientos para este mes</p>
          </div>
        ) : (
          filtered.map(r => (
            <MaintenanceCard
              key={r.id}
              record={r}
              onStatusChange={handleStatusChange}
            />
          ))
        )}
      </div>

      </div>
      <div className="space-y-5">
        <MaintenanceMonth year={year} month={month} records={records} />
        <section
          className="rounded-2xl border border-glass-border p-5 relative overflow-hidden"
          style={{ background: 'linear-gradient(135deg, rgb(var(--primary-soft)) 0%, rgb(var(--surface)) 100%)' }}
        >
          <div className="absolute right-0 top-0 h-24 w-24 rounded-full opacity-20" style={{ background: 'radial-gradient(circle, #FFAA00, transparent)', transform: 'translate(30%, -30%)' }} aria-hidden="true" />
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-secondary">Ingresos del período</p>
          <p className="mt-2 text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white">${stats.totalRevenue.toFixed(2)}</p>
          <p className="mt-1.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">Servicios completados · {monthName(month)} {year}</p>
        </section>
      </div>
      </div>

      {/* Modal de estado */}
      {modal && (
        <StatusModal
          record={modal.record}
          targetStatus={modal.target}
          onConfirm={handleModalConfirm}
          onCancel={() => setModal(null)}
        />
      )}

      {/* Modal de programar con Google Calendar */}
      {scheduleTarget && (
        <ScheduleModal
          record={scheduleTarget}
          onConfirm={handleScheduleConfirm}
          onClose={() => setScheduleTarget(null)}
        />
      )}
    </div>
  )
}

function StatCard({ label, value, Icon, color, glow }: {
  label: string; value: number; Icon: React.ElementType; color: string; glow?: string
}) {
  return (
    <div className="stat-card bg-white rounded-2xl border border-glass-border p-4 sm:p-5">
      <div
        className={`${color} mb-4 flex h-10 w-10 items-center justify-center rounded-xl`}
        style={{ background: 'rgb(var(--primary-soft))', boxShadow: glow ? `0 4px 14px -4px ${glow}` : undefined }}
      >
        <Icon className="w-5 h-5" />
      </div>
      <p className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">{value}</p>
      <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mt-1.5">{label}</p>
    </div>
  )
}

function MiniStat({ label, value, color, borderColor }: {
  label: string; value: number; color: string; borderColor: string
}) {
  return (
    <div className={`bg-white rounded-xl border-l-4 ${borderColor} border border-glass-border px-3 py-2.5`}>
      <p className={`text-lg font-bold ${color}`}>{value}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
    </div>
  )
}
