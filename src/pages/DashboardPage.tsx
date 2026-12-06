import { useEffect, useRef, useState } from 'react'
import { Users, Wrench, AlertCircle, Calendar as CalIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { useDashboardStats, useMaintenanceActions } from '@/hooks/useMaintenanceRecords'
import { useClients } from '@/hooks/useClients'
import { useSettings } from '@/hooks/useSettings'
import { MaintenanceCard } from '@/components/MaintenanceCard'
import { StatusModal } from '@/components/StatusModal'
import ScheduleModal from '@/components/ScheduleModal'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { MaintenanceMonth } from '@/components/MaintenanceMonth'
import { ensurePendingEvent, syncPendingMaintenances, createCalendarEvent, updateCalendarEvent, updateCalendarEventColor } from '@/services/calendarService'
import { GCAL_COLOR_BY_STATUS } from '@/types'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'
import { monthName } from '@/utils/format'
import { addDurationToDateTime, calendarEventAction } from '@/utils/calendar'

export function DashboardPage() {
  const now = new Date()
  const [year, setYear]   = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [filterStatus, setFilterStatus] = useState<MaintenanceStatus | 'all'>('all')
  const [modal, setModal] = useState<{ record: MaintenanceWithClient; target: MaintenanceStatus } | null>(null)
  const [scheduleTarget, setScheduleTarget] = useState<MaintenanceWithClient | null>(null)

  const { stats, records, loading, error, refresh } = useDashboardStats(year, month)
  const { clients } = useClients()
  const { settings } = useSettings()
  const actions = useMaintenanceActions()
  const { linkCalendarEvent } = actions
  const syncingPending = useRef(new Set<string>())
  const [syncError, setSyncError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const calendarId = settings?.selected_calendar_id
    if (!calendarId) return
    const missingEvents = records.filter(record => record.status === 'pending' && !record.google_event_id && !syncingPending.current.has(record.id))
    if (!missingEvents.length) return
    missingEvents.forEach(record => syncingPending.current.add(record.id))
    void Promise.all(missingEvents.map(async record => {
      try {
        const event = await ensurePendingEvent(record, calendarId)
        if (!event.eventId) throw new Error(event.error ?? 'No se pudo crear la cita pendiente.')
        const result = await linkCalendarEvent(record.id, event.eventId, calendarId)
        if (result.error) throw new Error('La cita existe en Google, pero no se pudo guardar el enlace. Reintenta para recuperar la misma cita.')
        return true
      } catch (error) { setSyncError(error instanceof Error ? error.message : 'No se pudo sincronizar.'); return false }
    })).then(results => { if (results.some(Boolean)) void refresh() })
  }, [records, refresh, linkCalendarEvent, settings?.selected_calendar_id, retry])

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
    const calendarId = settings?.selected_calendar_id
    const eventCalendarId = scheduleTarget.google_calendar_id ?? calendarId
    if (!eventCalendarId) {
      throw new Error('Conecta Google Calendar antes de confirmar este mantenimiento.')
    }
    const end = addDurationToDateTime(scheduledAt, durationHours)
    const eventData = {
      calendarId: eventCalendarId,
      maintenanceId: scheduleTarget.id,
      title: `Mantenimiento - ${scheduleTarget.client.full_name}`,
      description: `Mantenimiento de aire acondicionado\nDirección: ${scheduleTarget.client.address}`,
      location: scheduleTarget.client.address,
      startDateTime: scheduledAt,
      endDateTime: end,
      colorId: GCAL_COLOR_BY_STATUS.scheduled,
    }
    const eventAction = calendarEventAction(scheduleTarget.google_event_id, eventCalendarId)
    let eventId = scheduleTarget.google_event_id
    if (eventAction === 'update') {
      const result = await updateCalendarEvent({ ...eventData, eventId: eventId! })
      if (!result.ok) {
        throw new Error(result.error ?? 'No se pudo actualizar el evento en Google Calendar.')
      }
    } else {
      const result = await createCalendarEvent(eventData)
      if (result.error || !result.eventId) {
        throw new Error(result.error ?? 'No se pudo crear el evento en Google Calendar.')
      }
      eventId = result.eventId
      setScheduleTarget(previous => previous ? {...previous,google_event_id:eventId,google_calendar_id:eventCalendarId} : null)
    }

    const { error } = await actions.scheduleRecord(scheduleTarget.id, scheduledAt, eventId!, eventCalendarId, price, durationHours)
    if (error) throw new Error('Google actualizó la cita, pero no se pudo guardar en la app. Reintenta para guardar la misma cita sin duplicarla.')
    setScheduleTarget(null)
    refresh()
  }

  async function handleModalConfirm(extra?: { reason?: string }) {
    if (!modal) return
    async function restoreColor() {
      if (modal?.record.google_event_id && modal.record.google_calendar_id) {
        const restored = await updateCalendarEventColor(modal.record.google_calendar_id,modal.record.google_event_id,GCAL_COLOR_BY_STATUS[modal.record.status])
        if (!restored) throw new Error('No se guardó el estado y no se pudo restaurar el color. Revisa la conexión y vuelve a intentarlo.')
      }
    }
    if (modal.record.google_event_id && modal.record.google_calendar_id) {
      const calendarUpdated = await updateCalendarEventColor(
        modal.record.google_calendar_id,
        modal.record.google_event_id,
        GCAL_COLOR_BY_STATUS[modal.target],
      )
      if (!calendarUpdated) throw new Error('No se pudo actualizar el color en Google Calendar.')
    }

    if (modal.target === 'cancelled') {
      const result = await actions.cancelRecord(modal.record.id, extra?.reason)
      if (result.error) { await restoreColor(); throw new Error('No se guardó el cambio. Inténtalo de nuevo.') }
    } else {
      const result = await actions.updateStatus(modal.record.id, modal.target)
      if (result.error) { await restoreColor(); throw new Error('No se guardó el cambio. Inténtalo de nuevo.') }
      if (result.warning) setSyncError(result.warning)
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
        <div><p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-secondary">Panel de operaciones</p><h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">Tu negocio, al día.</h1><p className="mt-2 text-sm text-gray-500">Cada cliente. Cada visita. Todo bajo control.</p></div>
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-1 text-sm">
          <button aria-label="Mes anterior" onClick={prevMonth} className="p-2.5 rounded-lg hover:bg-gray-100"><ChevronLeft size={17} /></button>
          <span className="font-medium capitalize">
            {monthName(month)} {year}
          </span>
          <button aria-label="Mes siguiente" onClick={nextMonth} className="p-2.5 rounded-lg hover:bg-gray-100"><ChevronRight size={17} /></button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
      )}

      {syncError && <div role="alert" className="rounded-2xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">{syncError}<button className="ml-3 underline" onClick={() => { if (settings?.selected_calendar_id) void syncPendingMaintenances(settings.selected_calendar_id).then(() => { syncingPending.current.clear(); setSyncError(null); setRetry(value => value + 1); void refresh() }).catch(error => setSyncError(error.message)) }}>Reintentar sincronización</button></div>}
      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Clientes activos" value={clients.length} Icon={Users} color="text-primary-600" />
        <StatCard label="Mantenimientos" value={stats.total} Icon={CalIcon} color="text-gray-600" />
        <StatCard label="Aires este mes" value={stats.totalEquipment} Icon={Wrench} color="text-gray-600" />
        <StatCard label="Vencidos" value={stats.overdue} Icon={AlertCircle} color="text-red-500" />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_290px]">
      <div className="min-w-0 space-y-6">
      {/* Estado breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="Pendientes"  value={stats.pending}   color="text-yellow-600" bg="bg-yellow-50" />
        <MiniStat label="Confirmados" value={stats.scheduled} color="text-blue-600"   bg="bg-blue-50" />
        <MiniStat label="Completados" value={stats.completed} color="text-green-600"  bg="bg-green-50" />
        <MiniStat label="Cancelados"  value={stats.cancelled} color="text-red-600"    bg="bg-red-50" />
      </div>

      {/* Barra de progreso */}
      <div className="bg-white rounded-xl border border-gray-100 p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">Progreso del mes</span>
          <span className="text-sm font-bold text-primary-600">{completionPct}%</span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-2.5">
          <div
            className="bg-green-500 h-2.5 rounded-full transition-all"
            style={{ width: `${completionPct}%` }}
          />
        </div>
        <p className="text-xs text-gray-400 mt-1.5">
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
                ? 'bg-primary-600 text-white border-primary-600'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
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
          <div className="py-12 text-center text-gray-400">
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
        <section className="rounded-2xl border border-primary-200 bg-primary-50 p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-secondary">Servicios realizados</p>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-gray-900">${stats.totalRevenue.toFixed(2)}</p>
          <p className="mt-2 text-xs leading-relaxed text-gray-500">Total de servicios completados del período seleccionado.</p>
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

function StatCard({ label, value, Icon, color }: {
  label: string; value: number; Icon: React.ElementType; color: string
}) {
  return (
    <div className="stat-card bg-white rounded-xl border border-gray-100 p-4 sm:p-5">
      <div className={`${color} mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-gray-50`}><Icon className="w-5 h-5" /></div>
      <p className="text-3xl font-extrabold tracking-tight text-gray-900">{value}</p>
      <p className="text-xs font-medium text-gray-500 mt-1.5">{label}</p>
    </div>
  )
}

function MiniStat({ label, value, color, bg }: {
  label: string; value: number; color: string; bg: string
}) {
  return (
    <div className={`${bg} rounded-xl px-3 py-2.5`}>
      <p className={`text-lg font-bold ${color}`}>{value}</p>
      <p className="text-xs text-gray-600">{label}</p>
    </div>
  )
}
