import { useEffect, useRef, useState } from 'react'
import { Users, Wrench, AlertCircle, Calendar as CalIcon } from 'lucide-react'
import { useDashboardStats, useMaintenanceActions } from '@/hooks/useMaintenanceRecords'
import { useClients } from '@/hooks/useClients'
import { useSettings } from '@/hooks/useSettings'
import { MaintenanceCard } from '@/components/MaintenanceCard'
import { StatusModal } from '@/components/StatusModal'
import ScheduleModal from '@/components/ScheduleModal'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { createAllDayCalendarEvent, createCalendarEvent, updateCalendarEvent, updateCalendarEventColor } from '@/services/calendarService'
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
  const syncingPending = useRef(new Set<string>())

  useEffect(() => {
    const calendarId = settings?.selected_calendar_id
    if (!calendarId) return
    const missingEvents = records.filter(record => record.status === 'pending' && !record.google_event_id)
    for (const record of missingEvents) {
      if (syncingPending.current.has(record.id)) continue
      syncingPending.current.add(record.id)
      void (async () => {
        const event = await createAllDayCalendarEvent({
          calendarId,
          title: `Mantenimiento - ${record.client.full_name}`,
          description: `Mantenimiento de aire acondicionado\nDirección: ${record.client.address}`,
          location: record.client.address,
          date: record.due_date,
          colorId: GCAL_COLOR_BY_STATUS.pending,
        })
        if (event.eventId) {
          await actions.linkCalendarEvent(record.id, event.eventId, calendarId)
          await refresh()
        }
      })()
    }
  }, [actions, records, refresh, settings?.selected_calendar_id])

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
    }

    const { error } = await actions.scheduleRecord(scheduleTarget.id, scheduledAt, eventId!, eventCalendarId, price)
    if (error) throw new Error(error)
    setScheduleTarget(null)
    refresh()
  }

  async function handleModalConfirm(extra?: { reason?: string }) {
    if (!modal) return
    if (modal.record.google_event_id && modal.record.google_calendar_id) {
      const calendarUpdated = await updateCalendarEventColor(
        modal.record.google_calendar_id,
        modal.record.google_event_id,
        GCAL_COLOR_BY_STATUS[modal.target],
      )
      if (!calendarUpdated) throw new Error('No se pudo actualizar el color en Google Calendar.')
    }

    if (modal.target === 'cancelled') {
      await actions.cancelRecord(modal.record.id, extra?.reason)
    } else {
      await actions.updateStatus(modal.record.id, modal.target)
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
    <div className="max-w-2xl mx-auto p-4 pb-24 md:pb-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">Inicio</h1>
        <div className="flex items-center gap-2 text-sm">
          <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-gray-100">‹</button>
          <span className="font-medium capitalize">
            {monthName(month)} {year}
          </span>
          <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-gray-100">›</button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
      )}

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Clientes activos" value={clients.length} Icon={Users} color="text-primary-600" />
        <StatCard label="Mantenimientos" value={stats.total} Icon={CalIcon} color="text-gray-600" />
        <StatCard label="Aires este mes" value={stats.totalEquipment} Icon={Wrench} color="text-gray-600" />
        <StatCard label="Vencidos" value={stats.overdue} Icon={AlertCircle} color="text-red-500" />
      </div>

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
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['all', 'pending', 'scheduled', 'completed', 'cancelled'] as const).map(s => (
          <button
            key={s}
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
    <div className="bg-white rounded-xl border border-gray-100 p-4">
      <div className={`${color} mb-2`}><Icon className="w-5 h-5" /></div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500 mt-0.5">{label}</p>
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
