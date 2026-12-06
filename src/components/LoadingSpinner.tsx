interface Props {
  message?: string
  fullScreen?: boolean
}

export function LoadingSpinner({ message = 'Cargando…', fullScreen = false }: Props) {
  const wrapper = fullScreen
    ? 'fixed inset-0 flex items-center justify-center bg-white z-50'
    : 'flex items-center justify-center py-12'

  return (
    <div className={wrapper} role="status" aria-label={message}>
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
        <p className="text-sm text-gray-500">{message}</p>
      </div>
    </div>
  )
}
