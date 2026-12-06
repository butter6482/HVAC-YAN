import { Wind } from 'lucide-react'

interface Props {
  message?: string
  fullScreen?: boolean
}

export function LoadingSpinner({ message = 'Cargando…', fullScreen = false }: Props) {
  const wrapper = fullScreen
    ? 'loading-screen fixed inset-0 flex items-center justify-center z-50 p-6'
    : 'flex items-center justify-center py-12'

  return (
    <div className={wrapper} role="status" aria-live="polite" aria-label={message}>
      <div className="glass-panel flex flex-col items-center gap-4 rounded-3xl px-9 py-8">
        <div aria-hidden="true" className="relative flex h-14 w-14 items-center justify-center text-secondary">
          <span className="loading-ring absolute inset-0 rounded-full border-2 border-primary-200 border-t-accent animate-spin" />
          <Wind size={25} strokeWidth={1.6} />
        </div>
        <p className="text-sm font-medium text-gray-600">{message}</p>
      </div>
    </div>
  )
}
