import { useState } from 'react'
import { ChevronLeft, ChevronRight, Phone, MessageCircle, Clock, Wrench, CalendarPlus } from 'lucide-react'
import { useMaintenanceByMonth } from '@/hooks/useMaintenanceRecords'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { StatusBadge } from '@/components/StatusBadge'
import { monthName } from '@/utils/format'
import { isOverdue } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import type { MaintenanceWithClient } from '@/types'

const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function formatTimeAMPM(iso: string | null): string {
  if (!iso) return 'Sin hora'
  const d = new Date(iso)
  return d.toLocaleTimeString('es-PR', { timeZone: 'America/Puerto_Rico', hour: '2-digit', minute: '2-digit' })
}

function formatDayHeader(year: number, month: number, day: number): string {
  const d = new Date(year, month - 1, day)
  return d.toLocaleDateString('es-PR', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function AgendaPage() {
  const now = new Date()
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' })
  const todayDay = Number(todayStr.slice(8, 10))

  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [selectedDay, setSelectedDay] = useState<number>(() => todayDay)

  const { records, loading } = useMaintenanceByMonth(year, month)

  const daysInMonth = new Date(year, month, 0).getDate()
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const cells = Array.from(
    { length: Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7 },
    (_, i) => i - firstDayOfWeek + 1
  )

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1

  function goToday() {
    setYear(now.getFullYear())
    setMonth(now.getMonth() + 1)
    setSelectedDay(todayDay)
  }
  function prevMonth() {
    if (month === 1) { setYear(y => y - 1); setMonth(12) } else setMonth(m => m - 1)
    setSelectedDay(1)
  }
  function nextMonth() {
    if (month === 12) { setYear(y => y + 1); setMonth(1) } else setMonth(m => m + 1)
    setSelectedDay(1)
  }

  const selectedDate = `${year}-${String(month).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`
  const dayRecords = records
    .filter(r => r.due_date === selectedDate)
    .sort((a, b) => {
      if (!a.scheduled_at && !b.scheduled_at) return 0
      if (!a.scheduled_at) return 1
      if (!b.scheduled_at) return -1
      return new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()
    })

  function dotColors(day: number): string[] {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const statuses = [...new Set(records.filter(r => r.due_date === date).map(r => r.status))]
    return statuses.map(s =>
      s === 'pending' ? '#f59e0b' : s === 'scheduled' ? '#3b82f6' : s === 'completed' ? '#22c55e' : '#ef4444'
    )
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="page-content max-w-7xl mx-auto p-3 sm:p-6 pb-28 md:pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-secondary mb-0.5">Tu agenda</p>
          <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Calendario</h1>
        </div>
        <button
          onClick={goToday}
          className="agenda-today-btn flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:scale-105 active:scale-95"
          style={{ background: 'linear-gradient(135deg, #FFAA00, #FF8C00)', boxShadow: '0 6px 16px -6px rgb(255 170 0 / 0.6)' }}
        >
          <CalendarPlus size={15} />
          Hoy
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-4">
        {/* ── Columna izquierda: Calendario ──────────────────────────── */}
        <div className="lg:flex-[3] bg-white rounded-2xl border border-glass-border p-5 min-w-0">
          {/* Navegación de mes */}
          <div className="flex items-center justify-between mb-5">
            <button
              aria-label="Mes anterior"
              onClick={prevMonth}
              className="p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/8 text-gray-600 dark:text-gray-400 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base font-extrabold text-gray-900 dark:text-white capitalize tracking-tight">
              {monthName(month)} <span className="text-secondary">{year}</span>
            </h2>
            <button
              aria-label="Mes siguiente"
              onClick={nextMonth}
              className="p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/8 text-gray-600 dark:text-gray-400 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Encabezados de días */}
          <div className="grid grid-cols-7 gap-y-1 text-center mb-2">
            {DAY_LABELS.map((d, i) => (
              <span key={i} className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider pb-2">{d.slice(0,1)}</span>
            ))}
          </div>

          {/* Grid días */}
          <div className="grid grid-cols-7 gap-y-1">
            {cells.map((day, i) => {
              if (day < 1 || day > daysInMonth) return <span key={i} className="h-12" />
              const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const isToday = date === todayStr && isCurrentMonth
              const isSelected = day === selectedDay
              const dots = dotColors(day)
              return (
                <button
                  key={i}
                  onClick={() => setSelectedDay(day)}
                  aria-label={`${day} de ${monthName(month)}`}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  className="relative flex flex-col items-center gap-0.5 py-1 rounded-xl transition-colors hover:bg-gray-100 dark:hover:bg-white/8 group"
                >
                  <span className={`agenda-day-cell inline-flex h-9 w-9 items-center justify-center rounded-xl text-sm font-semibold transition-all
                    ${isSelected
                      ? 'agenda-day-selected'
                      : isToday
                        ? 'agenda-day-today'
                        : 'text-gray-700 dark:text-gray-300 group-hover:text-gray-900 dark:group-hover:text-white'
                    }`}
                  >
                    {day}
                  </span>
                  <span className="flex gap-0.5 h-2" aria-hidden="true">
                    {dots.slice(0, 3).map((color, j) => (
                      <span key={j} style={{ background: color }} className="h-1.5 w-1.5 rounded-full" />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Leyenda */}
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-glass-border pt-4 text-[10px] text-gray-500 dark:text-gray-400">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-yellow-400" aria-hidden="true" />Pendiente</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-blue-500" aria-hidden="true" />Confirmado</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />Completado</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />Cancelado</span>
          </div>
        </div>

        {/* ── Columna derecha: Agenda del día ────────────────────────── */}
        <div className="lg:flex-[2] flex flex-col min-w-0 gap-4">
          {/* Header de agenda */}
          <div className="bg-white rounded-2xl border border-glass-border p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-secondary uppercase tracking-widest">Agenda del</p>
                <h3 className="mt-0.5 text-base font-extrabold capitalize text-gray-900 dark:text-white">
                  {formatDayHeader(year, month, selectedDay)}
                </h3>
              </div>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                dayRecords.length === 0
                  ? 'bg-gray-100 dark:bg-white/8 text-gray-400 dark:text-gray-500'
                  : 'bg-primary-50 text-primary-600'
              }`}>
                {dayRecords.length === 0 ? 'Sin visitas' : `${dayRecords.length} visita${dayRecords.length > 1 ? 's' : ''}`}
              </span>
            </div>
          </div>

          {/* Lista de registros */}
          <div className="flex-1 space-y-3 overflow-y-auto">
            {dayRecords.length === 0 ? (
              <div className="bg-white rounded-2xl border border-glass-border flex flex-col items-center justify-center py-16 text-gray-300 dark:text-gray-600">
                <Clock className="w-10 h-10 mb-3 opacity-40" />
                <p className="text-sm text-gray-400 dark:text-gray-500">No hay visitas este día</p>
              </div>
            ) : (
              dayRecords.map(r => <DayRecord key={r.id} record={r} />)
            )}
          </div>

          {/* CTA Programar */}
          <button
            className="agenda-cta-btn w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold text-white transition-all hover:scale-[1.02] active:scale-[0.98]"
            style={{
              background: 'linear-gradient(135deg, #FFAA00 0%, #FF8C00 100%)',
              boxShadow: '0 8px 24px -8px rgb(255 170 0 / 0.65)',
            }}
          >
            <CalendarPlus size={16} />
            Programar Nuevo Mantenimiento
          </button>
        </div>
      </div>
    </div>
  )
}

function DayRecord({ record }: { record: MaintenanceWithClient }) {
  const time = formatTimeAMPM(record.scheduled_at)
  const overdue = isOverdue(record.due_date, record.status)
  const phone = record.client?.phone

  const statusBorder = {
    pending: 'border-l-yellow-400',
    scheduled: 'border-l-blue-500',
    completed: 'border-l-green-500',
    cancelled: 'border-l-red-400',
  }[record.status] ?? 'border-l-gray-300'

  return (
    <div className={`day-record-card bg-white rounded-2xl border border-glass-border border-l-4 p-4 transition-all hover:shadow-glass ${statusBorder} ${overdue ? 'opacity-90' : ''}`}>
      <div className="flex items-start gap-3">
        {/* Hora */}
        <div className="shrink-0 text-right min-w-[3.5rem]">
          <span className={`text-sm font-bold ${record.scheduled_at ? 'text-primary-600' : 'text-gray-300 dark:text-gray-600'}`}>
            {time}
          </span>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <p className="font-bold text-gray-900 dark:text-white text-sm leading-tight">{record.client?.full_name}</p>
              {record.client?.address && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate max-w-[180px]">{record.client.address}</p>
              )}
              <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                <span className="flex items-center gap-1">
                  <Wrench className="w-3 h-3" />
                  {record.client?.equipment_count} equipo{(record.client?.equipment_count ?? 0) > 1 ? 's' : ''}
                </span>
                {record.price !== null && (
                  <span className="font-semibold text-gray-700 dark:text-gray-300">${record.price.toFixed(2)}</span>
                )}
              </div>
            </div>
            <StatusBadge status={record.status} overdue={overdue} size="sm" />
          </div>

          {phone && (
            <div className="flex gap-2 mt-3">
              <a
                href={telHref(phone)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-glass-border text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/8 transition-colors dark:border-white/10"
              >
                <Phone className="w-3 h-3" /> Llamar
              </a>
              <a
                href={whatsappHref(phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-glass-border text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/8 transition-colors dark:border-white/10"
              >
                <MessageCircle className="w-3 h-3" /> WhatsApp
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
