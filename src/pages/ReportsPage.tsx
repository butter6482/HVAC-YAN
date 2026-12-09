import { useState, useMemo } from 'react'
import { Download, TrendingUp, Users, Wrench, DollarSign, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMaintenanceByMonth } from '@/hooks/useMaintenanceRecords'
import { useClients } from '@/hooks/useClients'
import { StatusBadge } from '@/components/StatusBadge'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { isOverdue } from '@/utils/maintenance'
import { monthName } from '@/utils/format'
import { completedRevenue } from '@/utils/clients'
import { puertoRicoDate } from '../../supabase/functions/_shared/report'

type Period = '1' | '3' | '6' | '12'

const PERIOD_LABELS: Record<Period, string> = {
  '1': 'Este mes', '3': 'Últimos 3 meses', '6': '6 meses', '12': 'Año',
}

function getMonthsBack(count: number): { year: number; month: number }[] {
  const result = []
  const now = new Date()
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    result.push({ year: d.getFullYear(), month: d.getMonth() + 1 })
  }
  return result
}

export function ReportsPage() {
  const now    = new Date()
  const [year, setYear]   = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [period, setPeriod] = useState<Period>('1')

  const { records, loading, error } = useMaintenanceByMonth(year, month)
  const { clients: _clients } = useClients()
  const today = puertoRicoDate(new Date())

  const stats = useMemo(() => ({
    total:     records.length,
    pending:   records.filter(r => r.status === 'pending').length,
    scheduled: records.filter(r => r.status === 'scheduled').length,
    completed: records.filter(r => r.status === 'completed').length,
    cancelled: records.filter(r => r.status === 'cancelled').length,
    overdue:   records.filter(r => (r.status === 'pending' || r.status === 'scheduled') && r.due_date < today).length,
    totalRevenue:  completedRevenue(records),
    avgTicket:     records.filter(r => r.status === 'completed' && r.price != null).length > 0
      ? completedRevenue(records) / records.filter(r => r.status === 'completed' && r.price != null).length
      : 0,
    activeClients: new Set(records.map(r => r.client_id)).size,
  }), [records, today])

  const prevMonth = () => { if (month === 1) { setYear(y => y-1); setMonth(12) } else setMonth(m => m-1) }
  const nextMonth = () => { if (month === 12) { setYear(y => y+1); setMonth(1) } else setMonth(m => m+1) }

  // Build bar chart data for the selected period
  const barMonths = getMonthsBack(Number(period))

  if (loading) return <LoadingSpinner />

  const recentRecords = [...records]
    .sort((a, b) => b.due_date.localeCompare(a.due_date))
    .slice(0, 10)

  return (
    <div className="page-content min-h-screen p-3 pb-24 sm:p-4 sm:pb-24 md:pb-5 lg:p-5">

      {/* ── Header ───────────────────────────── */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#009DFF]">Análisis</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white" aria-label="Reporte mensual">Reportes</h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">Analiza el rendimiento de tu negocio</p>
        </div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-2xl border border-[#FFAA00]/30 bg-[#FFAA00]/10 px-4 py-2.5 text-sm font-bold text-[#FFAA00] transition hover:bg-[#FFAA00]/20"
        >
          <Download size={15} /> Exportar reporte
        </button>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      {/* ── Date filter + Period ──────────────── */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        {/* Period selector */}
        <div className="flex rounded-xl border border-[#29435D]/60 bg-[#142437] p-1">
          {(Object.entries(PERIOD_LABELS) as [Period, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setPeriod(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                period === k
                  ? 'bg-gradient-to-r from-[#009DFF] to-[#003B70] text-white shadow-[0_0_12px_-2px_rgb(0_157_255_/_0.5)]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}>
              {label}
            </button>
          ))}
        </div>

        {/* Month nav */}
        <div className="flex items-center gap-1 rounded-xl border border-[#29435D]/60 bg-[#142437] px-2 py-1.5">
          <button onClick={prevMonth} className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94A3B8] hover:text-white">
            <ChevronLeft size={16} />
          </button>
          <span className="px-2 text-xs font-bold capitalize text-white">{monthName(month)} {year}</span>
          <button onClick={nextMonth} className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94A3B8] hover:text-white">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* ── KPI Row ─────────────────────────── */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ReportKpi label="Ingresos" value={`$${stats.totalRevenue.toFixed(0)}`} icon={<DollarSign size={18}/>} accent="#FFAA00"
          sub={`${stats.completed} completados`} />
        <ReportKpi label="Servicios completados" value={stats.completed} icon={<Wrench size={18}/>} accent="#009DFF"
          sub={`de ${stats.total} totales`} />
        <ReportKpi label="Ticket promedio" value={`$${stats.avgTicket.toFixed(0)}`} icon={<TrendingUp size={18}/>} accent="#FFAA00"
          sub="por servicio" />
        <ReportKpi label="Clientes atendidos" value={stats.activeClients} icon={<Users size={18}/>} accent="#009DFF"
          sub="este período" />
      </div>

      {/* ── Charts row ──────────────────────── */}
      <div className="mb-4 grid gap-4 xl:grid-cols-[1fr_320px]">

        {/* Bar chart: ingresos por período */}
        <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm lg:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]/70">Ingresos por período</p>
              <p className="mt-0.5 text-sm font-extrabold text-white">
                {monthName(month)} {year}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="flex items-center gap-1.5 text-[#94A3B8]">
                <span className="h-2 w-4 rounded-sm bg-[#009DFF]" />Ingresos
              </span>
            </div>
          </div>
          <BarChart months={barMonths} currentMonth={{ year, month, revenue: stats.totalRevenue }} />
        </div>

        {/* Donut chart: estado */}
        <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm">
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#94A3B8]/70">Estado de servicios</p>
          <p className="mb-4 text-sm font-extrabold text-white">{stats.total} servicios</p>
          <DonutChart
            completed={stats.completed}
            pending={stats.pending}
            scheduled={stats.scheduled}
            cancelled={stats.cancelled}
          />
        </div>
      </div>

      {/* ── Detail table ─────────────────────── */}
      <div className="rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm">
        <p className="mb-4 text-sm font-extrabold text-white">Detalle de servicios</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#29435D]/40">
                <th className="pb-2.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70">Fecha</th>
                <th className="pb-2.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70">Cliente</th>
                <th className="hidden pb-2.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70 sm:table-cell">Equipos</th>
                <th className="pb-2.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70">Estado</th>
                <th className="pb-2.5 text-right text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70">Precio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#29435D]/30">
              {recentRecords.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-sm text-[#94A3B8]">No hay registros</td></tr>
              ) : (
                recentRecords.map(r => {
                  const over = isOverdue(r.due_date, r.status)
                  return (
                    <tr key={r.id} className="transition hover:bg-[#29435D]/10">
                      <td className="py-2.5 text-xs text-[#94A3B8]">{r.due_date}</td>
                      <td className="py-2.5">
                        <p className="text-xs font-semibold text-white">{r.client?.full_name}</p>
                        {r.client?.address && <p className="text-[10px] text-[#94A3B8]">{r.client.address}</p>}
                      </td>
                      <td className="hidden py-2.5 text-xs text-[#94A3B8] sm:table-cell">{r.client?.equipment_count}</td>
                      <td className="py-2.5">
                        <StatusBadge status={r.status} overdue={over} size="sm" />
                      </td>
                      <td className="py-2.5 text-right text-xs font-semibold text-[#94A3B8]">
                        {r.price != null ? `$${r.price.toFixed(2)}` : '—'}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function ReportKpi({ label, value, icon, accent, sub }: {
  label: string; value: string | number; icon: React.ReactNode; accent: string; sub: string
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm">
      <div className="absolute right-2 top-2 h-14 w-14 rounded-full opacity-10"
        style={{ background: `radial-gradient(circle, ${accent}, transparent)` }} aria-hidden="true" />
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl"
        style={{ background: `${accent}18`, color: accent }}>
        {icon}
      </div>
      <p className="text-2xl font-extrabold tracking-tight text-white">{value}</p>
      <p className="mt-0.5 text-xs font-semibold text-[#94A3B8]">{label}</p>
      <p className="mt-1 flex items-center gap-1 text-[10px]" style={{ color: accent }}>
        <TrendingUp size={9} />{sub}
      </p>
    </div>
  )
}

function BarChart({ months, currentMonth }: {
  months: { year: number; month: number }[]
  currentMonth: { year: number; month: number; revenue: number }
}) {
  // For now show the current month's data as a single bar with historical placeholder
  const data = months.map((m, i) => {
    const isCurrent = m.year === currentMonth.year && m.month === currentMonth.month
    return {
      label: monthName(m.month).slice(0, 3),
      value: isCurrent ? currentMonth.revenue : 0,
      isCurrent,
      index: i,
    }
  })

  const maxVal = Math.max(...data.map(d => d.value), 1)
  const H = 160, BAR_W = 24, GAP = 8

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${data.length * (BAR_W + GAP)} ${H + 32}`}
        className="w-full"
        aria-label="Gráfico de ingresos"
      >
        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map(pct => (
          <line key={pct}
            x1={0} y1={H - pct * H}
            x2={data.length * (BAR_W + GAP)} y2={H - pct * H}
            stroke="#29435D" strokeWidth={0.5} strokeDasharray="4 4" opacity={0.6} />
        ))}

        {data.map((d, i) => {
          const x  = i * (BAR_W + GAP)
          const h  = d.value > 0 ? Math.max((d.value / maxVal) * H, 4) : 4
          const y  = H - h

          return (
            <g key={i}>
              {/* Bar */}
              <rect x={x} y={y} width={BAR_W} height={h} rx={4}
                fill={d.isCurrent && d.value > 0
                  ? 'url(#barGrad)'
                  : d.value > 0 ? '#1e3a5f' : '#1e3a5f80'}
              />
              {/* Value label */}
              {d.value > 0 && (
                <text x={x + BAR_W/2} y={y - 4} textAnchor="middle"
                  fill="#009DFF" fontSize={8} fontWeight="bold">
                  ${d.value.toFixed(0)}
                </text>
              )}
              {/* Month label */}
              <text x={x + BAR_W/2} y={H + 14} textAnchor="middle"
                fill="#94A3B8" fontSize={9}>
                {d.label}
              </text>
            </g>
          )
        })}

        <defs>
          <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#009DFF" />
            <stop offset="100%" stopColor="#003B70" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  )
}

function DonutChart({ completed, pending, scheduled, cancelled }: {
  completed: number; pending: number; scheduled: number; cancelled: number
}) {
  const total = completed + pending + scheduled + cancelled || 1
  const segments = [
    { value: completed, color: '#22c55e', label: 'Completados' },
    { value: pending,   color: '#FFAA00', label: 'Pendientes'  },
    { value: scheduled, color: '#009DFF', label: 'Confirmados' },
    { value: cancelled, color: '#ef4444', label: 'Cancelados'  },
  ]

  const R = 60, r = 36, cx = 80, cy = 80
  let startAngle = -Math.PI / 2

  const arcs = segments.map(seg => {
    const angle = (seg.value / total) * 2 * Math.PI
    const x1 = cx + R * Math.cos(startAngle)
    const y1 = cy + R * Math.sin(startAngle)
    const x2 = cx + R * Math.cos(startAngle + angle)
    const y2 = cy + R * Math.sin(startAngle + angle)
    const x3 = cx + r * Math.cos(startAngle + angle)
    const y3 = cy + r * Math.sin(startAngle + angle)
    const x4 = cx + r * Math.cos(startAngle)
    const y4 = cy + r * Math.sin(startAngle)
    const large = angle > Math.PI ? 1 : 0
    const path = seg.value === 0 ? '' :
      `M ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${r} ${r} 0 ${large} 0 ${x4} ${y4} Z`
    startAngle += angle
    return { ...seg, path }
  })

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <svg viewBox="0 0 160 160" className="h-32 w-32 shrink-0">
        {arcs.map((arc, i) => arc.path && (
          <path key={i} d={arc.path} fill={arc.color} className="opacity-90" />
        ))}
        <text x={cx} y={cy - 6} textAnchor="middle" fill="white" fontSize={18} fontWeight="800">{total}</text>
        <text x={cx} y={cy + 10} textAnchor="middle" fill="#94A3B8" fontSize={9}>Servicios</text>
      </svg>
      <div className="flex flex-col gap-2">
        {segments.map((s, i) => (
          <div key={i} className="flex items-center justify-between gap-6">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              <span className="text-xs text-[#94A3B8]">{s.label}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">{s.value}</span>
              <span className="text-[10px] text-[#94A3B8]">{Math.round((s.value / total) * 100)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
