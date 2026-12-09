import { useState } from 'react'
import {
  Users, Wrench, ChevronLeft, ChevronRight, CalendarPlus,
  Bell, TrendingUp, Calendar as CalIcon, Clock, Phone, MessageCircle, Sparkles,
} from 'lucide-react'
import { useDashboardStats, useMaintenanceActions, useMaintenanceByMonth } from '@/hooks/useMaintenanceRecords'
import { useClients } from '@/hooks/useClients'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusModal } from '@/components/StatusModal'
import ScheduleModal from '@/components/ScheduleModal'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { useAuth } from '@/hooks/useAuth'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'
import { monthName } from '@/utils/format'
import { isOverdue } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'

const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function formatTimeAMPM(iso: string | null): string {
  if (!iso) return '--:--'
  return new Date(iso).toLocaleTimeString('es-PR', {
    timeZone: 'America/Puerto_Rico', hour: '2-digit', minute: '2-digit',
  })
}

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Buenos días 👋'
  if (h < 19) return 'Buenas tardes 👋'
  return 'Buenas noches 👋'
}

export function DashboardPage() {
  const now = new Date()
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' })
  const todayDay = Number(todayStr.slice(8, 10))

  const [year, setYear]     = useState(now.getFullYear())
  const [month, setMonth]   = useState(now.getMonth() + 1)
  const [selectedDay, setSelectedDay] = useState(todayDay)
  const [modal, setModal]   = useState<{ record: MaintenanceWithClient; target: MaintenanceStatus } | null>(null)
  const [scheduleTarget, setScheduleTarget] = useState<MaintenanceWithClient | null>(null)

  const { stats, loading, refresh } = useDashboardStats(year, month)
  const { records }   = useMaintenanceByMonth(year, month)
  const { clients }   = useClients()
  const actions       = useMaintenanceActions()
  const { user }      = useAuth()

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1
  const daysInMonth    = new Date(year, month, 0).getDate()
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const cells = Array.from(
    { length: Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7 },
    (_, i) => i - firstDayOfWeek + 1
  )

  const selectedDate = `${year}-${String(month).padStart(2,'0')}-${String(selectedDay).padStart(2,'0')}`
  const dayRecords   = records
    .filter(r => r.due_date === selectedDate)
    .sort((a, b) => {
      if (!a.scheduled_at && !b.scheduled_at) return 0
      if (!a.scheduled_at) return 1
      if (!b.scheduled_at) return -1
      return new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()
    })

  const todayRecords = records.filter(r => r.due_date === todayStr)
  const totalRevenue = records.filter(r => r.status === 'completed' && r.price != null)
    .reduce((s, r) => s + (r.price ?? 0), 0)

  function dotColors(day: number): string[] {
    const date = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`
    return [...new Set(records.filter(r => r.due_date === date).map(r => r.status))].map(s =>
      s === 'pending' ? '#FFAA00' : s === 'scheduled' ? '#009DFF' : s === 'completed' ? '#22c55e' : '#ef4444'
    )
  }

  async function handleScheduleConfirm(scheduledAt: string, durationHours: number, price: number | null) {
    if (!scheduleTarget) return
    await actions.scheduleRecord(scheduleTarget.id, scheduledAt, price, durationHours)
    setScheduleTarget(null)
    refresh()
  }

  async function handleModalConfirm(extra?: { reason?: string }) {
    if (!modal) return
    if (modal.target === 'cancelled') await actions.cancelRecord(modal.record.id, extra?.reason)
    else await actions.updateStatus(modal.record.id, modal.target)
    setModal(null)
    refresh()
  }

  if (loading) return <LoadingSpinner />

  const dateLabel = now.toLocaleDateString('es-PR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    timeZone: 'America/Puerto_Rico',
  })

  const initials = user?.email?.slice(0, 2).toUpperCase() ?? 'YN'

  return (
    <div className="page-content min-h-screen p-3 pb-24 sm:p-4 sm:pb-24 md:pb-5 lg:p-5">

      {/* ── Desktop Header ───────────────────────── */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#009DFF]">{getGreeting()}</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white lg:text-3xl"
            aria-label="Tu negocio, al día.">
            INNOVA AIR CONDITION
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#142437] px-3 py-2 sm:flex">
            <CalIcon size={14} className="text-[#009DFF]" />
            <span className="text-xs font-medium capitalize text-[#94A3B8]">{dateLabel}</span>
          </div>
          <button className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#142437] text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
            <Bell size={16} />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-gradient-to-br from-[#003B70] to-[#005A9E] text-sm font-bold text-white">
            {initials}
          </div>
        </div>
      </div>

      {/* ── KPI Row ─────────────────────────────── */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Mantenimientos hoy"
          value={todayRecords.length}
          icon={<CalIcon size={20} />}
          accent="#009DFF"
          sub={`+${todayRecords.filter(r => r.status === 'scheduled').length} confirmados`}
        />
        <KpiCard
          label="Pendientes"
          value={stats.pending}
          icon={<Clock size={20} />}
          accent="#FFAA00"
          sub={stats.overdue > 0 ? `${stats.overdue} vencidos` : 'Sin vencidos'}
        />
        <KpiCard
          label="Clientes activos"
          value={clients.length}
          icon={<Users size={20} />}
          accent="#009DFF"
          sub="En el sistema"
        />
        <KpiCard
          label="Ingresos del mes"
          value={`$${totalRevenue.toFixed(0)}`}
          icon={<TrendingUp size={20} />}
          accent="#FFAA00"
          sub="Servicios completados"
          valueClass="text-[#FFAA00]"
        />
      </div>

      {/* ── Calendar + Agenda ────────────────────── */}
      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px]">

        {/* Calendar */}
        <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm lg:p-5">
          <div className="mb-4 flex items-center justify-between">
            <button onClick={() => { if (month === 1) { setYear(y => y-1); setMonth(12) } else setMonth(m => m-1) }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
              <ChevronLeft size={18} />
            </button>
            <h2 className="text-base font-extrabold capitalize tracking-tight text-white">
              {monthName(month)} <span className="text-[#009DFF]">{year}</span>
            </h2>
            <button onClick={() => { if (month === 12) { setYear(y => y+1); setMonth(1) } else setMonth(m => m+1) }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Day labels */}
          <div className="mb-2 grid grid-cols-7 text-center">
            {DAY_LABELS.map((d, i) => (
              <span key={i} className="pb-2 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70">{d.slice(0,1)}</span>
            ))}
          </div>

          {/* Grid */}
          <div className="grid grid-cols-7 gap-y-0.5">
            {cells.map((day, i) => {
              if (day < 1 || day > daysInMonth) return <span key={i} className="h-12" />
              const date  = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`
              const isToday    = date === todayStr && isCurrentMonth
              const isSelected = day === selectedDay
              const dots = dotColors(day)
              return (
                <button key={i} onClick={() => setSelectedDay(day)}
                  aria-label={`${day} de ${monthName(month)}`}
                  aria-pressed={isSelected}
                  className="group flex flex-col items-center gap-0.5 rounded-xl py-1 transition-colors hover:bg-[#009DFF]/8">
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-sm font-semibold transition-all
                    ${isSelected
                      ? 'bg-gradient-to-br from-[#009DFF] to-[#003B70] text-white shadow-[0_0_0_2px_#009DFF,0_6px_18px_-6px_rgb(0_157_255_/_0.6)]'
                      : isToday
                        ? 'bg-[#FFAA00]/15 font-extrabold text-[#FFAA00] ring-1 ring-[#FFAA00]'
                        : 'text-[#94A3B8] group-hover:text-white'
                    }`}>
                    {day}
                  </span>
                  <span className="flex h-2 gap-0.5" aria-hidden="true">
                    {dots.slice(0, 3).map((color, j) => (
                      <span key={j} style={{ background: color }} className="h-1.5 w-1.5 rounded-full" />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-[#29435D]/40 pt-3 text-[10px] text-[#94A3B8]">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#009DFF]" aria-hidden="true"/>Confirmado ({stats.scheduled})</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#FFAA00]" aria-hidden="true"/>Pendiente ({stats.pending})</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-green-400" aria-hidden="true"/>Completado ({stats.completed})</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-red-400" aria-hidden="true"/>Cancelado ({stats.cancelled})</span>
          </div>
        </div>

        {/* Agenda del día */}
        <div className="flex flex-col gap-3">
          {/* Day header */}
          <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#009DFF]">Agenda del</p>
                <h3 className="mt-0.5 text-sm font-extrabold capitalize text-white">
                  {new Date(year, month-1, selectedDay).toLocaleDateString('es-PR', { weekday: 'long', day: 'numeric', month: 'long' })}
                </h3>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                dayRecords.length === 0
                  ? 'bg-[#29435D]/60 text-[#94A3B8]'
                  : 'bg-[#009DFF]/15 text-[#009DFF]'
              }`}>
                {dayRecords.length === 0 ? 'Sin visitas' : `${dayRecords.length} visita${dayRecords.length > 1 ? 's' : ''}`}
              </span>
            </div>
          </div>

          {/* Records */}
          <div className="flex-1 space-y-2 overflow-y-auto">
            {dayRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#29435D]/40 bg-[#142437]/60 py-12 text-[#94A3B8]">
                <Clock className="mb-3 h-10 w-10 opacity-30" />
                <p className="text-sm">No hay visitas este día</p>
              </div>
            ) : (
              dayRecords.map(r => <DayItem key={r.id} record={r} />)
            )}
          </div>

          {/* CTA */}
          <button
            className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white transition-all hover:scale-[1.02] active:scale-[0.98]"
            style={{
              background: 'linear-gradient(135deg, #FFAA00 0%, #FF8C00 100%)',
              boxShadow: '0 8px 24px -8px rgb(255 170 0 / 0.5)',
            }}
          >
            <CalendarPlus size={16} />
            Programar Mantenimiento
          </button>
        </div>
      </div>

      {/* ── AI Bar ──────────────────────────────── */}
      <div className="rounded-2xl border border-[#009DFF]/25 bg-[#142437]/80 p-3 backdrop-blur-sm sm:p-4"
        style={{ boxShadow: '0 0 0 1px rgb(0 157 255 / 0.1), 0 8px 32px -12px rgb(0 157 255 / 0.2)' }}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#009DFF] to-[#003B70] shadow-[0_4px_14px_-4px_rgb(0_157_255_/_0.5)]">
            <Sparkles size={18} className="text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white">INNOVA AI</p>
            <p className="text-[10px] text-[#94A3B8]">Asistente inteligente HVAC</p>
          </div>
          <div className="hidden flex-1 items-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] px-3 py-2 sm:flex">
            <span className="flex-1 text-xs text-[#94A3B8]/70">¿En qué puedo ayudarte hoy? (ej. programar, consultar agenda...)</span>
          </div>
          <span className="flex h-2 w-2 rounded-full bg-green-400 shadow-[0_0_6px_#4ade80]" />
          <span className="hidden text-[10px] font-semibold text-green-400 sm:block">Online</span>
        </div>
      </div>

      {/* Modals */}
      {modal && (
        <StatusModal record={modal.record} targetStatus={modal.target}
          onConfirm={handleModalConfirm} onCancel={() => setModal(null)} />
      )}
      {scheduleTarget && (
        <ScheduleModal record={scheduleTarget}
          onConfirm={handleScheduleConfirm} onClose={() => setScheduleTarget(null)} />
      )}
    </div>
  )
}

function KpiCard({ label, value, icon, accent, sub, valueClass }: {
  label: string; value: string | number; icon: React.ReactNode
  accent: string; sub: string; valueClass?: string
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm transition hover:border-[#29435D]"
      style={{ boxShadow: `0 0 0 1px ${accent}08` }}>
      <div className="absolute right-3 top-3 h-16 w-16 rounded-full opacity-10"
        style={{ background: `radial-gradient(circle, ${accent}, transparent)` }} aria-hidden="true" />
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl"
        style={{ background: `${accent}18`, color: accent }}>
        {icon}
      </div>
      <p className={`text-2xl font-extrabold tracking-tight text-white ${valueClass ?? ''}`}>{value}</p>
      <p className="mt-0.5 text-xs font-semibold text-[#94A3B8]">{label}</p>
      {sub && (
        <p className="mt-1.5 flex items-center gap-1 text-[10px] font-medium" style={{ color: accent }}>
          <Wrench size={10} className="shrink-0" />{sub}
        </p>
      )}
    </div>
  )
}

function DayItem({ record }: { record: MaintenanceWithClient }) {
  const time  = formatTimeAMPM(record.scheduled_at)
  const over  = isOverdue(record.due_date, record.status)
  const phone = record.client?.phone

  const borderMap: Record<string, string> = {
    pending: '#FFAA00', scheduled: '#009DFF', completed: '#22c55e', cancelled: '#ef4444',
  }

  return (
    <div className="rounded-2xl border border-[#29435D]/60 bg-[#0A1A2F]/80 p-3 transition hover:border-[#29435D]"
      style={{ borderLeftWidth: 3, borderLeftColor: borderMap[record.status] ?? '#29435D' }}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0 text-xs font-bold text-[#009DFF]">{time}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-sm font-bold text-white">{record.client?.full_name}</p>
            <StatusBadge status={record.status} overdue={over} size="sm" />
          </div>
          {record.client?.address && (
            <p className="truncate text-[11px] text-[#94A3B8]">{record.client.address}</p>
          )}
          <div className="mt-1 flex items-center gap-3 text-[11px] text-[#94A3B8]">
            <span>{record.client?.equipment_count} equipo{(record.client?.equipment_count ?? 0) !== 1 ? 's' : ''}</span>
            {record.price != null && <span className="font-semibold text-[#94A3B8]">${record.price.toFixed(0)}</span>}
          </div>
          {phone && (
            <div className="mt-2 flex gap-2">
              <a href={telHref(phone)} className="flex items-center gap-1 rounded-lg border border-[#29435D]/60 px-2 py-1 text-[10px] font-semibold text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
                <Phone size={10} /> Llamar
              </a>
              <a href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 rounded-lg border border-[#29435D]/60 px-2 py-1 text-[10px] font-semibold text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
                <MessageCircle size={10} /> WhatsApp
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
