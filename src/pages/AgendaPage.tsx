import { useState } from 'react'
import { ChevronLeft, ChevronRight, Phone, MessageCircle, Clock, Wrench } from 'lucide-react'
import { useMaintenanceByMonth } from '@/hooks/useMaintenanceRecords'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { StatusBadge } from '@/components/StatusBadge'
import { monthName } from '@/utils/format'
import { isOverdue } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import type { MaintenanceWithClient } from '@/types'

const DAY_LABELS = ['D', 'L', 'M', 'X', 'J', 'V', 'S']

function formatTimeAMPM(iso: string | null): string {
  if (!iso) return 'Sin hora'
  const d = new Date(iso)
  return d.toLocaleTimeString('es-PR', { timeZone: 'America/Puerto_Rico', hour: '2-digit', minute: '2-digit' })
}

function formatDayHeader(year: number, month: number, day: number): string {
  const d = new Date(year, month - 1, day)
  return d.toLocaleDateString('es-PR', { weekday: 'short', day: 'numeric' })
}

export function AgendaPage() {
  const now = new Date()
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' })

  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [selectedDay, setSelectedDay] = useState<number>(
    () => Number(todayStr.slice(8, 10))
  )

  const { records, loading } = useMaintenanceByMonth(year, month)

  const daysInMonth = new Date(year, month, 0).getDate()
  // Semana empieza en domingo
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const cells = Array.from({ length: Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7 }, (_, i) => i - firstDayOfWeek + 1)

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
    <div className="page-content max-w-5xl mx-auto p-4 sm:p-8 pb-28 md:pb-8">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-secondary mb-1">Tu agenda</p>
      <h1 className="text-2xl font-extrabold text-gray-900 mb-6">Calendario</h1>

      <div className="flex flex-col lg:flex-row gap-5">
        {/* ── Columna izquierda: mes ──────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 p-5 lg:w-72 shrink-0">
          {/* Navegación de mes */}
          <div className="flex items-center justify-between mb-4">
            <button aria-label="Mes anterior" onClick={prevMonth} className="p-2 rounded-lg hover:bg-gray-100">
              <ChevronLeft className="w-4 h-4 text-gray-600" />
            </button>
            <span className="text-sm font-bold text-gray-900 capitalize">
              {monthName(month)} {year}
            </span>
            <button aria-label="Mes siguiente" onClick={nextMonth} className="p-2 rounded-lg hover:bg-gray-100">
              <ChevronRight className="w-4 h-4 text-gray-600" />
            </button>
          </div>

          {/* Grid días */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {DAY_LABELS.map((d, i) => (
              <span key={i} className="pb-2 text-[10px] font-bold text-gray-400">{d}</span>
            ))}
            {cells.map((day, i) => {
              if (day < 1 || day > daysInMonth) return <span key={i} />
              const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const isToday = date === todayStr
              const isSelected = day === selectedDay
              const dots = dotColors(day)
              return (
                <button
                  key={i}
                  onClick={() => setSelectedDay(day)}
                  aria-label={`${day} de ${monthName(month)}`}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  className="relative flex flex-col items-center gap-0.5 py-1 rounded-xl text-xs font-medium transition-colors hover:bg-gray-100 w-full"
                >
                  {/* Número del día — nunca tapado por el indicador */}
                  <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors
                    ${isSelected
                      ? 'bg-gray-900 text-white ring-2 ring-gray-900 ring-offset-1'
                      : isToday
                        ? 'bg-primary-100 text-primary-700 font-extrabold'
                        : 'text-gray-700'}`}>
                    {day}
                  </span>
                  {/* Dots debajo del número */}
                  <span className="flex gap-0.5 h-1.5" aria-hidden="true">
                    {dots.slice(0, 3).map((color, j) => (
                      <span key={j} style={{ background: color }} className="h-1 w-1 rounded-full" />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Leyenda */}
          <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-gray-100 pt-4 text-[10px] text-gray-500">
            <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-yellow-400" />Pendiente</span>
            <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-blue-500" />Confirmado</span>
            <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-green-500" />Completado</span>
          </div>
        </div>

        {/* ── Columna derecha: día seleccionado ──────────── */}
        <div className="flex-1 min-w-0">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold capitalize text-gray-900">
              {formatDayHeader(year, month, selectedDay)}
            </h2>
            <span className="text-xs text-gray-400">
              {dayRecords.length === 0 ? 'Sin visitas' : `${dayRecords.length} visita${dayRecords.length > 1 ? 's' : ''}`}
            </span>
          </div>

          {dayRecords.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-300">
              <Clock className="w-10 h-10 mb-3" />
              <p className="text-sm">No hay visitas este día</p>
            </div>
          ) : (
            <div className="space-y-3">
              {dayRecords.map(r => <DayRecord key={r.id} record={r} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function DayRecord({ record }: { record: MaintenanceWithClient }) {
  const time = formatTimeAMPM(record.scheduled_at)
  const overdue = isOverdue(record.due_date, record.status)
  const phone = record.client?.phone

  return (
    <div className={`bg-white rounded-2xl border p-4 ${overdue ? 'border-red-200' : 'border-gray-100'}`}>
      <div className="flex items-start gap-3">
        {/* Hora */}
        <div className="shrink-0 w-16 text-right">
          <span className={`text-sm font-semibold ${record.scheduled_at ? 'text-primary-600' : 'text-gray-300'}`}>
            {time}
          </span>
        </div>

        {/* Línea vertical */}
        <div className="flex flex-col items-center pt-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${record.scheduled_at ? 'bg-primary-500' : 'bg-gray-200'}`} />
          <span className="mt-1 w-px flex-1 bg-gray-100" style={{ minHeight: 32 }} />
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0 pb-2">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <p className="font-semibold text-gray-900 text-sm">{record.client?.full_name}</p>
              {record.client?.address && (
                <p className="text-xs text-gray-500 mt-0.5 truncate">{record.client.address}</p>
              )}
              <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-500">
                <span className="flex items-center gap-1"><Wrench className="w-3 h-3" />{record.client?.equipment_count} equipo{(record.client?.equipment_count ?? 0) > 1 ? 's' : ''}</span>
                {record.price !== null && <span className="font-medium text-gray-700">${record.price.toFixed(2)}</span>}
              </div>
            </div>
            <StatusBadge status={record.status} overdue={overdue} size="sm" />
          </div>

          {/* Acciones rápidas */}
          {phone && (
            <div className="flex gap-2 mt-3">
              <a href={telHref(phone)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50">
                <Phone className="w-3 h-3" /> Llamar
              </a>
              <a href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50">
                <MessageCircle className="w-3 h-3" /> WhatsApp
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
