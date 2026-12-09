import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Users, Wrench, ChevronLeft, ChevronRight, CalendarPlus,
  Bell, TrendingUp, Calendar as CalIcon, Clock,
} from 'lucide-react'
import { useDashboardStats, useMaintenanceActions } from '@/hooks/useMaintenanceRecords'
import { useClients } from '@/hooks/useClients'
import { StatusModal } from '@/components/StatusModal'
import ScheduleModal from '@/components/ScheduleModal'
import { MaintenanceCard } from '@/components/MaintenanceCard'
import { DashboardAiBar } from '@/components/DashboardAiBar'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { useAuth } from '@/hooks/useAuth'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'
import { monthName } from '@/utils/format'

const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

const STATUS_ACCENT: Record<string, string> = {
  pending: '#FFAA00', scheduled: '#009DFF', completed: '#22c55e', cancelled: '#ef4444',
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

  const { stats, records, loading, error, refresh } = useDashboardStats(year, month)
  const navigate = useNavigate()
  const userPicked = useRef(false)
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

  const upcoming = dayRecords.length ? [] : records
    .filter(r => r.status === 'pending' || r.status === 'scheduled')
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 5)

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
    const { error } = await actions.scheduleRecord(scheduleTarget.id, scheduledAt, price, durationHours)
    if (error) throw new Error('No se pudo guardar la cita. Inténtalo de nuevo.')
    setScheduleTarget(null)
    refresh()
  }

  async function handleModalConfirm(extra?: { reason?: string }) {
    if (!modal) return
    const result = modal.target === 'cancelled'
      ? await actions.cancelRecord(modal.record.id, extra?.reason)
      : await actions.updateStatus(modal.record.id, modal.target)
    if (result.error) throw new Error('No se guardó el cambio. Inténtalo de nuevo.')
    setModal(null)
    refresh()
  }

  useEffect(() => { userPicked.current = false }, [year, month])

  useEffect(() => {
    if (userPicked.current || records.length === 0) return
    if (records.some(r => r.due_date === selectedDate)) return
    const prefix = `${year}-${String(month).padStart(2,'0')}`
    const filtered = records.filter(r => r.due_date.startsWith(prefix))
    if (filtered.length === 0) return
    const days = filtered.map(r => Number(r.due_date.slice(8,10)))
    setSelectedDay(days.reduce((best, d) => Math.abs(d - selectedDay) < Math.abs(best - selectedDay) ? d : best))
  }, [records, year, month])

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
          <button aria-label="Notificaciones" className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#142437] text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
            <Bell size={16} aria-hidden="true" />
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-gradient-to-br from-[#003B70] to-[#005A9E] text-sm font-bold text-white">
            {initials}
          </div>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      {/* ── KPI Row ─────────────────────────────── */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Mantenimientos hoy"
          value={todayRecords.length}
          icon={<CalIcon size={20} />}
          accent="#38BDF8" glow="blue"
          sub={`+${todayRecords.filter(r => r.status === 'scheduled').length} confirmados`}
        />
        <KpiCard
          label="Pendientes"
          value={stats.pending}
          icon={<Clock size={20} />}
          accent="#FFAA00" glow="orange"
          sub={stats.overdue > 0 ? `${stats.overdue} vencidos` : 'Sin vencidos'}
        />
        <KpiCard
          label="Clientes activos"
          value={clients.length}
          icon={<Users size={20} />}
          accent="#22D3EE" glow="cyan"
          sub="En el sistema"
        />
        <KpiCard
          label="Ingresos del mes"
          value={`$${totalRevenue.toFixed(0)}`}
          icon={<TrendingUp size={20} />}
          accent="#FFB81C" glow="orange"
          sub="Servicios completados"
          valueClass="text-[#FFAA00]"
        />
      </div>

      {/* ── Calendar + Agenda ────────────────────── */}
      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px]">

        {/* Calendar */}
        <div className="glass-card glow-blue rounded-2xl p-4 lg:p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#009DFF]/10 text-[#5CC8FF]" aria-hidden="true">
              <CalIcon size={20} />
            </span>
            <h2 className="text-lg font-extrabold tracking-tight text-white">Calendario de Mantenimientos</h2>
          </div>
          <div className="mb-3 flex items-center justify-between">
            <button onClick={() => { if (month === 1) { setYear(y => y-1); setMonth(12) } else setMonth(m => m-1) }}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#29435D]/70 bg-[#0A1A2F] text-[#CBD5E1] transition hover:border-[#38BDF8]/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              aria-label="Mes anterior">
              <ChevronLeft size={18} />
            </button>
            <h3 className="text-base font-extrabold capitalize tracking-tight text-white">
              {monthName(month)} <span className="text-[#38BDF8]">{year}</span>
            </h3>
            <button onClick={() => { if (month === 12) { setYear(y => y+1); setMonth(1) } else setMonth(m => m+1) }}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#29435D]/70 bg-[#0A1A2F] text-[#CBD5E1] transition hover:border-[#38BDF8]/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              aria-label="Mes siguiente">
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#29435D]/70 bg-[#29435D]/40">
            <div className="grid grid-cols-7 gap-px">
              {DAY_LABELS.map(d => (
                <span key={d} className="bg-[#0C1B2E]/95 py-2 text-center text-xs font-bold text-[#CBD5E1]">{d}</span>
              ))}
              {cells.map((day, i) => {
                if (day < 1 || day > daysInMonth) {
                  return (
                    <span key={i} aria-hidden="true" className="flex h-12 items-start justify-center bg-[#08121F]/70 pt-1.5 text-sm text-[#94A3B8]/45 sm:h-[3.6rem]">
                      {new Date(year, month - 1, day).getDate()}
                    </span>
                  )
                }
                const date  = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`
                const isToday    = date === todayStr && isCurrentMonth
                const isSelected = day === selectedDay
                const dots = dotColors(day)
                return (
                  <button key={i} onClick={() => { userPicked.current = true; setSelectedDay(day) }}
                    aria-label={`${day} de ${monthName(month)}`}
                    aria-pressed={isSelected}
                    className={`group relative flex h-12 cursor-pointer flex-col items-center justify-start gap-1 pt-1.5 outline-none transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#38BDF8] sm:h-[3.6rem] ${
                      isSelected
                        ? 'z-[1] bg-gradient-to-b from-[#0A84FF]/45 to-[#0A5FD0]/25 shadow-[inset_0_0_0_2px_#38BDF8,0_0_22px_-4px_rgb(56_189_248_/_0.7)]'
                        : 'bg-[#0A1A2F]/85 hover:bg-[#12304F]/90'
                    }`}>
                    <span className={`text-sm font-bold transition ${
                      isSelected ? 'text-white'
                        : isToday ? 'rounded-md bg-[#FFAA00]/20 px-1.5 text-[#FFB81C] ring-1 ring-[#FFAA00]'
                        : 'text-white/90 group-hover:text-white'
                    }`}>{day}</span>
                    <span className="flex h-2 gap-1" aria-hidden="true">
                      {dots.slice(0, 3).map((color, j) => (
                        <span key={j} style={{ background: color, boxShadow: `0 0 6px ${color}` }} className="h-2 w-2 rounded-full" />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[#CBD5E1]">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#009DFF] shadow-[0_0_6px_#009DFF]" aria-hidden="true"/>Confirmado ({stats.scheduled})</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#FFAA00] shadow-[0_0_6px_#FFAA00]" aria-hidden="true"/>Pendiente ({stats.pending})</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-green-400 shadow-[0_0_6px_#4ade80]" aria-hidden="true"/>Completado ({stats.completed})</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-red-400 shadow-[0_0_6px_#f87171]" aria-hidden="true"/>Cancelado ({stats.cancelled})</span>
          </div>
        </div>

        {/* Agenda del día */}
        <div className="flex flex-col gap-3">
          {/* Day header */}
          <div className="glass-card glow-blue rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-extrabold leading-tight text-white">Agenda del Día</p>
                <h3 className="mt-0.5 text-sm capitalize text-[#CBD5E1]">
                  {new Date(year, month-1, selectedDay).toLocaleDateString('es-PR', { weekday: 'long', day: 'numeric', month: 'long' })}
                </h3>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                dayRecords.length === 0
                  ? 'bg-[#29435D]/60 text-[#94A3B8]'
                  : 'border border-[#38BDF8]/40 bg-[#009DFF]/15 text-[#7DD3FC]'
              }`}>
                {dayRecords.length === 0 ? 'Sin visitas' : `${dayRecords.length} mantenimiento${dayRecords.length > 1 ? 's' : ''}`}
              </span>
            </div>
          </div>

          {/* Records */}
          <div className="flex-1 space-y-2 overflow-y-auto">
            {dayRecords.length === 0 && (
              <div className={`flex flex-col items-center justify-center rounded-2xl border border-[#29435D]/40 bg-[#142437]/60 text-[#94A3B8] ${upcoming.length ? 'py-5' : 'py-12'}`}>
                <Clock className="mb-3 h-10 w-10 opacity-30" />
                <p className="text-sm">No hay visitas este día</p>
              </div>
            )}
            {dayRecords.length === 0 && upcoming.length > 0 && (
              <p className="pt-1 text-xs font-bold uppercase tracking-widest text-[#009DFF]">Próximas visitas</p>
            )}
            {(dayRecords.length ? dayRecords : upcoming).map(r => (
              <div key={r.id} className="relative rounded-2xl"
                style={{ boxShadow: `0 0 26px -14px ${STATUS_ACCENT[r.status] ?? '#29435D'}` }}>
                <span aria-hidden="true" className="absolute bottom-3 left-0 top-3 z-10 w-1 rounded-full"
                  style={{ background: STATUS_ACCENT[r.status] ?? '#29435D', boxShadow: `0 0 12px ${STATUS_ACCENT[r.status] ?? '#29435D'}` }} />
                <MaintenanceCard record={r}
                  onStatusChange={(_id, status, rec) => {
                    if (status === 'scheduled') setScheduleTarget(rec)
                    else setModal({ record: rec, target: status })
                  }} />
              </div>
            ))}
          </div>

          {/* CTA */}
          <button
            onClick={() => navigate('/clientes')}
            className="btn-glow-orange flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-extrabold text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <CalendarPlus size={16} />
            Programar Mantenimiento
          </button>
        </div>
      </div>

      {/* ── AI Bar ──────────────────────────────── */}
      <DashboardAiBar />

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

function KpiCard({ label, value, icon, accent, glow, sub, valueClass }: {
  label: string; value: string | number; icon: React.ReactNode
  accent: string; glow: 'blue' | 'orange' | 'cyan' | 'green'; sub: string; valueClass?: string
}) {
  return (
    <div className={`glass-card glow-${glow} overflow-hidden rounded-2xl p-4`}>
      <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full opacity-25 blur-2xl"
        style={{ background: accent }} aria-hidden="true" />
      <div className="relative flex flex-col items-start gap-2 sm:flex-row sm:gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
          style={{ background: `${accent}1F`, color: accent, borderColor: `${accent}55`, boxShadow: `0 0 16px -4px ${accent}88` }}>
          {icon}
        </div>
        <div className="min-w-0 max-w-full">
          <p className="text-sm font-semibold text-[#E2E8F0] sm:truncate">{label}</p>
          <p className={`break-words text-2xl font-extrabold sm:text-3xl leading-tight tracking-tight text-white ${valueClass ?? ''}`}>{value}</p>
        </div>
      </div>
      {sub && (
        <p className="relative mt-2 flex items-center gap-1 text-xs font-semibold" style={{ color: accent }}>
          <Wrench size={11} className="shrink-0" aria-hidden="true" />{sub}
        </p>
      )}
    </div>
  )
}
