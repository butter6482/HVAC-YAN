import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'

export function Modal({ title, children, onClose, busy = false }: {
  title: string; children: React.ReactNode; onClose: () => void; busy?: boolean
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const busyRef = useRef(busy)
  busyRef.current = busy
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busyRef.current) close.current()
      if (event.key !== 'Tab') return
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]') ?? []).filter(el => el.getClientRects().length)
      const first = items[0], last = items[items.length - 1]
      if (!first) { event.preventDefault(); return }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel.current)) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); previous?.focus() }
  }, [])
  return <div className="modal-backdrop fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={busy} className="modal-panel w-full max-w-lg overflow-y-auto rounded-3xl">
      <div className="modal-heading flex items-center justify-between gap-3 border-b p-5">
        <h2 id={titleId} className="text-lg font-bold text-gray-900 dark:text-white">{title}</h2>
        <button type="button" disabled={busy} aria-label="Cerrar ventana" onClick={onClose} className="rounded-xl p-2 hover:bg-gray-100 dark:hover:bg-white/8 dark:text-gray-400"><X size={20} /></button>
      </div>
      {children}
    </div>
  </div>
}
