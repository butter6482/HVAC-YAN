import type { MaintenanceStatus } from '@/types'
import { STATUS_LABELS, STATUS_COLORS } from '@/types'

interface Props {
  status: MaintenanceStatus
  overdue?: boolean
  size?: 'sm' | 'md'
}

export function StatusBadge({ status, overdue = false, size = 'md' }: Props) {
  const sizeClass = size === 'sm' ? 'text-xs px-1.5 py-0.5' : 'text-xs px-2.5 py-1'

  if (overdue && (status === 'pending' || status === 'scheduled')) {
    return (
      <span className={`inline-flex items-center gap-1 rounded-full border font-medium ${sizeClass} bg-red-100 text-red-800 border-red-300`}>
        <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
        Vencido
      </span>
    )
  }

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border font-medium ${sizeClass} ${STATUS_COLORS[status]}`}>
      <span className={`w-1.5 h-1.5 rounded-full inline-block ${
        status === 'pending'   ? 'bg-yellow-500' :
        status === 'scheduled' ? 'bg-blue-500'   :
        status === 'completed' ? 'bg-green-500'  :
                                  'bg-red-500'
      }`} />
      {STATUS_LABELS[status]}
    </span>
  )
}
