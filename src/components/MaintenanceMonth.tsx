import type { MaintenanceWithClient } from '@/types'
import { monthName } from '@/utils/format'

export function MaintenanceMonth({ year, month, records }: {
  year: number; month: number; records: MaintenanceWithClient[]
}) {
  const days = new Date(year, month, 0).getDate()
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' })
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => i - offset + 1)
  return (
    <section aria-label="Calendario mensual de mantenimientos" className="bg-white rounded-xl border border-gray-100 p-5">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Un vistazo al mes</p>
      <h2 className="mt-2 text-lg font-extrabold capitalize text-gray-900 dark:text-white">{monthName(month)} <span className="font-medium text-gray-400 dark:text-gray-500">{year}</span></h2>
      <div className="mt-5 grid grid-cols-7 gap-y-1 text-center">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((day, i) => <span key={i} className="pb-2 text-[10px] font-bold text-gray-400 dark:text-gray-500">{day}</span>)}
        {cells.map(day => {
          if (day < 1 || day > days) return <span key={day} />
          const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const visits = records.filter(record => record.due_date === date)
          const statuses = [...new Set(visits.map(visit => visit.status))]
          return (
            <div key={day} title={`${day}: ${visits.length} mantenimientos`}
              aria-current={date === today ? 'date' : undefined}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-xs ${date === today ? 'calendar-today bg-primary-50 font-extrabold text-primary-600' : 'text-gray-700 dark:text-gray-300'}`}>
              {day}
              <span className="absolute bottom-1 flex gap-0.5" aria-hidden="true">
                {statuses.map(status => <span key={status} className={`h-1 w-1 rounded-full ${status === 'pending' ? 'bg-status-pending' : status === 'scheduled' ? 'bg-status-scheduled' : status === 'completed' ? 'bg-status-completed' : 'bg-status-cancelled'}`} />)}
              </span>
            </div>
          )
        })}
      </div>
      <p className="mt-4 border-t border-gray-100 dark:border-white/5 pt-4 text-xs leading-relaxed text-gray-500 dark:text-gray-400">Los puntos indican las fechas de mantenimiento de tus clientes.</p>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2 text-[10px] text-gray-600 dark:text-gray-400">
        <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-status-pending" />Pendiente</span>
        <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-status-scheduled" />Confirmado</span>
        <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-status-completed" />Realizado</span>
      </div>
    </section>
  )
}
