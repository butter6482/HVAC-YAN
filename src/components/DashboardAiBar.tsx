import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Send, Sparkles } from 'lucide-react'
import { useAiChat } from '@/components/AiChatContext'

/** Dashboard entry point to the SAME conversation as the floating chat (shared AiChatContext). */
export function DashboardAiBar() {
  const { setOpen, send, loading, setInlineBar } = useAiChat()
  const [text, setText] = useState('')

  useEffect(() => {
    setInlineBar(true)
    return () => setInlineBar(false)
  }, [setInlineBar])

  function submit(e: FormEvent) {
    e.preventDefault()
    const msg = text.trim()
    if (!msg || loading) return
    setText('')
    void send(msg)
  }

  return (
    <section aria-label="Asistente INNOVA AI"
      className="glass-card glow-blue flex flex-wrap items-center gap-3 rounded-2xl p-3 sm:flex-nowrap sm:gap-4 sm:p-4">
      <button type="button" onClick={() => setOpen(true)} aria-label="Abrir chat de INNOVA AI"
        className="group flex shrink-0 cursor-pointer items-center gap-3 rounded-xl pr-2 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#5CC8FF]">
        <span className="btn-glow-blue flex h-11 w-11 items-center justify-center rounded-full ring-1 ring-[#5CC8FF]/50 transition group-hover:scale-105">
          <Sparkles size={20} className="text-white" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-extrabold leading-tight text-white">INNOVA <span className="text-[#38BDF8]">AI</span></span>
          <span className="block text-xs text-[#94A3B8] transition group-hover:text-white">Asistente inteligente HVAC</span>
        </span>
      </button>

      <form onSubmit={submit} className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-auto">
        <input
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          disabled={loading}
          autoComplete="off"
          aria-label="Pregunta para INNOVA AI"
          placeholder="¿En qué puedo ayudarte hoy? (ej. programar, consultar agenda, clientes...)"
          className="min-w-0 flex-1 rounded-xl border border-[#29435D] bg-[#0A1A2F]/90 px-4 py-3 text-sm text-white outline-none transition placeholder:text-[#94A3B8] focus:border-[#38BDF8] focus:ring-2 focus:ring-[#38BDF8]/40 disabled:opacity-70"
        />
        <button type="submit" disabled={loading} aria-disabled={loading || !text.trim()} aria-label="Enviar mensaje a INNOVA AI"
          className="btn-glow-blue flex h-11 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl text-white outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-50">
          {loading ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
        </button>
      </form>

      <span className="hidden shrink-0 items-center gap-2 rounded-xl border border-[#29435D]/70 bg-[#0A1A2F]/70 px-3 py-2 text-xs font-semibold text-white lg:flex">
        <span className="h-2 w-2 rounded-full bg-green-400 shadow-[0_0_8px_#4ade80]" />Online
      </span>
    </section>
  )
}
