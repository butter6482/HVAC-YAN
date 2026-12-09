import { useState } from 'react'
import {
  ChevronLeft, ChevronRight, Phone, MessageCircle, Clock, Wrench,
  CalendarPlus, MapPin, DollarSign, FileText, CheckCircle, XCircle, Edit3, Calendar as CalIcon,
} from 'lucide-react'
import { useMaintenanceByMonth, useMaintenanceActions } from '@/hooks/useMaintenanceRecords'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusModal } from '@/components/StatusModal'
import ScheduleModal from '@/components/ScheduleModal'
import { monthName } from '@/utils/format'
import { isOverdue } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import type { MaintenanceWithClient, MaintenanceStatus } from '@/types'

const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
type ViewMode = 'dia' | 'semana' | 'mes'

function formatTimeAMPM(iso: string | null): string {
  if (!iso) return 'Sin hora'
  return new Date(iso).toLocaleTimeString('es-PR', {
    timeZone: 'America/Puerto_Rico', hour: '2-digit', minute: '2-digit',
  })
}

function formatDayHeader(year: number, month: number, day: number): string {
  return new Date(year, month - 1, day).toLocaleDateString('es-PR', {
    weekday: 'long', day: 'numeric', month: 'long',
  })
}

const STATUS_BORDER: Record<string, string> = {
  pending: '#FFAA00', scheduled: '#009DFF', completed: '#22c55e', cancelled: '#ef4444',
}

export function AgendaPage() {
  const now        = new Date()
  const todayStr   = now.toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' })
  const todayDay   = Number(todayStr.slice(8, 10))

  const [year, setYear]           = useState(now.getFullYear())
  const [month, setMonth]         = useState(now.getMonth() + 1)
  const [selectedDay, setSelectedDay] = useState(todayDay)
  const [view, setView]           = useState<ViewMode>('dia')
  const [selected, setSelected]   = useState<MaintenanceWithClient | null>(null)
  const [modal, setModal]         = useState<{ record: MaintenanceWithClient; target: MaintenanceStatus } | null>(null)
  const [scheduleTarget, setScheduleTarget] = useState<MaintenanceWithClient | null>(null)

  const { records, loading, refresh } = useMaintenanceByMonth(year, month)
  const actions = useMaintenanceActions()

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

  const dayCounts = {
    pending:   dayRecords.filter(r => r.status === 'pending').length,
    scheduled: dayRecords.filter(r => r.status === 'scheduled').length,
    completed: dayRecords.filter(r => r.status === 'completed').length,
    cancelled: dayRecords.filter(r => r.status === 'cancelled').length,
  }

  function dotColors(day: number): string[] {
    const date = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`
    return [...new Set(records.filter(r => r.due_date === date).map(r => r.status))].map(s =>
      s === 'pending' ? '#FFAA00' : s === 'scheduled' ? '#009DFF' : s === 'completed' ? '#22c55e' : '#ef4444'
    )
  }

  function prevMonth() { if (month === 1) { setYear(y => y-1); setMonth(12) } else setMonth(m => m-1); setSelectedDay(1) }
  function nextMonth() { if (month === 12) { setYear(y => y+1); setMonth(1) } else setMonth(m => m+1); setSelectedDay(1) }

  async function handleStatusAction(record: MaintenanceWithClient, target: MaintenanceStatus) {
    if (target === 'scheduled') { setScheduleTarget(record); return }
    setModal({ record, target })
  }

  async function handleModalConfirm(extra?: { reason?: string }) {
    if (!modal) return
    if (modal.target === 'cancelled') await actions.cancelRecord(modal.record.id, extra?.reason)
    else await actions.updateStatus(modal.record.id, modal.target)
    setModal(null)
    setSelected(prev => prev?.id === modal.record.id ? { ...prev, status: modal.target } : prev)
    refresh()
  }

  async function handleScheduleConfirm(scheduledAt: string, durationHours: number, price: number | null) {
    if (!scheduleTarget) return
    await actions.scheduleRecord(scheduleTarget.id, scheduledAt, price, durationHours)
    setScheduleTarget(null)
    refresh()
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="page-content min-h-screen p-3 pb-24 sm:p-4 sm:pb-24 md:pb-5 lg:p-5">

      {/* ── Header ──────────────────────────── */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#009DFF]">Tu agenda</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">Agenda</h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">Organiza y administra tus mantenimientos</p>
        </div>
        <button
          className="flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-white transition-all hover:scale-105 active:scale-95"
          style={{ background: 'linear-gradient(135deg, #FFAA00, #FF8C00)', boxShadow: '0 6px 20px -6px rgb(255 170 0 / 0.5)' }}
        >
          <CalendarPlus size={15} />+ Programar mantenimiento
        </button>
      </div>

      {/* ── View selector + date nav ─────────── */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {/* View selector */}
        <div className="flex rounded-xl border border-[#29435D]/60 bg-[#142437] p-1">
          {(['dia', 'semana', 'mes'] as ViewMode[]).map(v => (
            <button key={v} onClick={() => setView(v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition-all ${
                view === v
                  ? 'bg-gradient-to-r from-[#009DFF] to-[#003B70] text-white shadow-[0_0_12px_-2px_rgb(0_157_255_/_0.5)]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}>
              {v === 'dia' ? 'Día' : v === 'semana' ? 'Semana' : 'Mes'}
            </button>
          ))}
        </div>

        {/* Date nav */}
        <div className="flex items-center gap-1 rounded-xl border border-[#29435D]/60 bg-[#142437] px-2 py-1.5">
          <button onClick={prevMonth} className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94A3B8] transition hover:bg-[#29435D]/60 hover:text-white">
            <ChevronLeft size={16} />
          </button>
          <div className="flex items-center gap-2 px-1">
            <CalIcon size={14} className="text-[#009DFF]" />
            <span className="text-xs font-bold capitalize text-white">
              {view === 'dia'
                ? `${view === 'dia' ? formatDayHeader(year, month, selectedDay) : ''}`
                : `${monthName(month)} ${year}`}
            </span>
          </div>
          <button onClick={nextMonth} className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94A3B8] transition hover:bg-[#29435D]/60 hover:text-white">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* ── Day summary ──────────────────────── */}
      <div className="mb-4 rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-white">Hoy</p>
            <p className="text-[11px] text-[#94A3B8]">
              {dayRecords.length} mantenimiento{dayRecords.length !== 1 ? 's' : ''} programado{dayRecords.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusChip label="Pendiente" count={dayCounts.pending} color="#FFAA00" />
            <StatusChip label="Confirmado" count={dayCounts.scheduled} color="#009DFF" />
            <StatusChip label="Completado" count={dayCounts.completed} color="#22c55e" />
            <StatusChip label="Cancelado" count={dayCounts.cancelled} color="#ef4444" />
          </div>
        </div>
      </div>

      {/* ── Main area: Timeline + Detail ────── */}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_380px]">

        {/* Left: Month calendar (mes view) or Timeline (dia/semana) */}
        {view === 'mes' ? (
          <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm lg:p-5">
            <div className="mb-4 flex items-center justify-between">
              <button onClick={prevMonth} className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] text-[#94A3B8] hover:text-white">
                <ChevronLeft size={18} />
              </button>
              <h2 className="text-base font-extrabold capitalize text-white">
                {monthName(month)} <span className="text-[#009DFF]">{year}</span>
              </h2>
              <button onClick={nextMonth} className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] text-[#94A3B8] hover:text-white">
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="mb-2 grid grid-cols-7 text-center">
              {DAY_LABELS.map((d, i) => (
                <span key={i} className="pb-2 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70">{d.slice(0,1)}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {cells.map((day, i) => {
                if (day < 1 || day > daysInMonth) return <span key={i} className="h-12" />
                const date = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`
                const isToday    = date === todayStr && isCurrentMonth
                const isSelected = day === selectedDay
                const dots = dotColors(day)
                return (
                  <button key={i} onClick={() => { setSelectedDay(day); setView('dia') }}
                    className="group flex flex-col items-center gap-0.5 rounded-xl py-1 hover:bg-[#009DFF]/8">
                    <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-sm font-semibold transition-all
                      ${isSelected
                        ? 'bg-gradient-to-br from-[#009DFF] to-[#003B70] text-white shadow-[0_0_0_2px_#009DFF]'
                        : isToday
                          ? 'font-extrabold text-[#FFAA00] ring-1 ring-[#FFAA00]'
                          : 'text-[#94A3B8] group-hover:text-white'
                      }`}>
                      {day}
                    </span>
                    <span className="flex h-2 gap-0.5">
                      {dots.slice(0,3).map((color, j) => (
                        <span key={j} style={{ background: color }} className="h-1.5 w-1.5 rounded-full" />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-[#29435D]/40 pt-3 text-[10px] text-[#94A3B8]">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#009DFF]"/>Confirmado</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#FFAA00]"/>Pendiente</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-green-400"/>Completado</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-red-400"/>Cancelado</span>
            </div>
          </div>
        ) : (
          /* Timeline view */
          <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm lg:p-5">
            <h3 className="mb-4 text-sm font-extrabold capitalize text-white">
              {formatDayHeader(year, month, selectedDay)}
            </h3>
            {dayRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-[#94A3B8]">
                <Clock className="mb-3 h-10 w-10 opacity-30" />
                <p className="text-sm">No hay visitas este día</p>
                <p className="mt-1 text-xs text-[#94A3B8]/60">Selecciona otro día o programa un mantenimiento</p>
              </div>
            ) : (
              <div className="relative">
                {/* Timeline line */}
                <div className="absolute left-[3.25rem] top-0 h-full w-px bg-[#29435D]/60" />
                <div className="space-y-3">
                  {dayRecords.map(r => (
                    <TimelineCard
                      key={r.id}
                      record={r}
                      isSelected={selected?.id === r.id}
                      onClick={() => setSelected(prev => prev?.id === r.id ? null : r)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Right: Detail panel */}
        {selected ? (
          <DetailPanel
            record={selected}
            onAction={handleStatusAction}
            onClose={() => setSelected(null)}
          />
        ) : (
          <div className="hidden flex-col items-center justify-center rounded-2xl border border-[#29435D]/40 bg-[#142437]/60 py-16 text-[#94A3B8] lg:flex">
            <CalIcon className="mb-3 h-10 w-10 opacity-20" />
            <p className="text-sm">Selecciona un mantenimiento</p>
            <p className="mt-1 text-xs text-[#94A3B8]/60">para ver el detalle</p>
          </div>
        )}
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

function StatusChip({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-[#29435D]/40 bg-[#0A1A2F] px-2.5 py-1.5">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      <span className="text-[11px] font-bold text-white">{count}</span>
      <span className="text-[10px] text-[#94A3B8]">{label}</span>
    </div>
  )
}

function TimelineCard({ record, isSelected, onClick }: {
  record: MaintenanceWithClient; isSelected: boolean; onClick: () => void
}) {
  const time = formatTimeAMPM(record.scheduled_at)
  const over = isOverdue(record.due_date, record.status)
  const borderColor = STATUS_BORDER[record.status] ?? '#29435D'

  return (
    <button onClick={onClick}
      className={`relative flex w-full items-start gap-4 rounded-2xl border p-4 text-left transition-all ${
        isSelected
          ? 'border-[#009DFF]/40 bg-[#009DFF]/8 shadow-[0_0_0_1px_rgb(0_157_255_/_0.2)]'
          : 'border-[#29435D]/60 bg-[#0A1A2F]/80 hover:border-[#29435D] hover:bg-[#0A1A2F]'
      }`}
      style={{ borderLeftWidth: 3, borderLeftColor: borderColor }}>
      {/* Time */}
      <div className="w-12 shrink-0 text-right">
        <span className={`text-sm font-bold ${record.scheduled_at ? 'text-[#009DFF]' : 'text-[#94A3B8]/50'}`}>
          {time}
        </span>
      </div>

      {/* Dot on timeline */}
      <div className="absolute left-[3rem] top-1/2 z-10 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-[#142437]"
        style={{ background: borderColor }} />

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="font-bold text-white">{record.client?.full_name}</p>
          <StatusBadge status={record.status} overdue={over} size="sm" />
        </div>
        {record.client?.address && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#94A3B8]">
            <MapPin size={10} className="shrink-0" />{record.client.address}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
          <span className="flex items-center gap-1">
            <Wrench size={11} />{record.client?.equipment_count} equipo{(record.client?.equipment_count ?? 0) !== 1 ? 's' : ''}
          </span>
          {record.price != null && (
            <span className="flex items-center gap-1 font-semibold text-[#94A3B8]">
              <DollarSign size={10} />${record.price.toFixed(0)}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

function DetailPanel({ record, onAction, onClose }: {
  record: MaintenanceWithClient
  onAction: (r: MaintenanceWithClient, t: MaintenanceStatus) => void
  onClose: () => void
}) {
  const over  = isOverdue(record.due_date, record.status)
  const phone = record.client?.phone

  return (
    <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm lg:sticky lg:top-5">
      {/* Header */}
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#009DFF]">Detalle del Mantenimiento</p>
          <StatusBadge status={record.status} overdue={over} size="md" />
        </div>
        <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#29435D]/60 text-[#94A3B8] transition hover:text-white">
          ×
        </button>
      </div>

      {/* Client */}
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-[#29435D]/40 bg-[#0A1A2F] p-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#003B70] to-[#005A9E] text-sm font-bold text-white">
          {record.client?.full_name.slice(0,2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="font-bold text-white">{record.client?.full_name}</p>
          {phone && <p className="text-xs text-[#94A3B8]">{phone}</p>}
        </div>
      </div>

      {/* Detail fields */}
      <div className="mb-4 grid grid-cols-2 gap-2">
        <DetailField icon={<CalIcon size={13} />} label="Fecha" value={record.due_date} />
        <DetailField icon={<Clock size={13} />} label="Hora" value={formatTimeAMPM(record.scheduled_at)} />
        <DetailField icon={<Wrench size={13} />} label="Equipos" value={`${record.client?.equipment_count ?? '-'}`} />
        <DetailField icon={<DollarSign size={13} />} label="Precio" value={record.price != null ? `$${record.price.toFixed(2)}` : '—'} />
        {record.client?.address && (
          <div className="col-span-2">
            <DetailField icon={<MapPin size={13} />} label="Dirección" value={record.client.address} />
          </div>
        )}
        {record.notes && (
          <div className="col-span-2">
            <DetailField icon={<FileText size={13} />} label="Notas" value={record.notes} />
          </div>
        )}
      </div>

      {/* Contact */}
      {phone && (
        <div className="mb-3 flex gap-2">
          <a href={telHref(phone)} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] py-2.5 text-xs font-semibold text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
            <Phone size={13} /> Llamar
          </a>
          <a href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer" className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] py-2.5 text-xs font-semibold text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
            <MessageCircle size={13} /> WhatsApp
          </a>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2">
        {record.status === 'pending' && (
          <button onClick={() => onAction(record, 'scheduled')}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#009DFF] py-2.5 text-sm font-bold text-white transition hover:bg-[#007ACC]">
            <CheckCircle size={15} /> Confirmar
          </button>
        )}
        {(record.status === 'pending' || record.status === 'scheduled') && (
          <button onClick={() => onAction(record, 'completed')}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 py-2.5 text-sm font-bold text-white transition hover:bg-green-700">
            <CheckCircle size={15} /> Completar
          </button>
        )}
        {record.status !== 'cancelled' && record.status !== 'completed' && (
          <button onClick={() => onAction(record, 'cancelled')}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 py-2.5 text-sm font-bold text-red-400 transition hover:bg-red-500/20">
            <XCircle size={15} /> Cancelar
          </button>
        )}
        <button onClick={() => onAction(record, 'scheduled')}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] py-2.5 text-sm font-semibold text-[#94A3B8] transition hover:border-[#29435D] hover:text-white">
          <Edit3 size={13} /> Reprogramar
        </button>
      </div>
    </div>
  )
}

function DetailField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#29435D]/40 bg-[#0A1A2F] p-2.5">
      <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#94A3B8]/70">
        <span className="text-[#009DFF]">{icon}</span>{label}
      </p>
      <p className="text-xs font-semibold text-white">{value}</p>
    </div>
  )
}
