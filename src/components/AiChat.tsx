import { useState, useRef, useEffect } from 'react'
import { X, Send, Loader2, Sparkles, ChevronDown, Wrench, Calendar, Users, Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const EDGE_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

interface Message {
  role: 'user' | 'assistant'
  text: string
  toolsUsed?: string[]
  pending?: boolean
}

const SUGGESTED = [
  { icon: Calendar,  label: '¿Qué días tengo libres esta semana?' },
  { icon: Wrench,    label: '¿Cuántas citas tengo este mes?' },
  { icon: Users,     label: '¿Quién es el próximo cliente?' },
  { icon: Search,    label: '¿Qué citas tiene García?' },
]

async function askAI(
  message: string,
  history: { role: string; content: string }[],
  signal: AbortSignal,
): Promise<{ reply: string; toolsUsed?: string[] }> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { reply: 'Tu sesión expiró. Vuelve a iniciar sesión.' }

  const res = await fetch(`${EDGE_BASE}/ai-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ message, history }),
    signal,
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { error?: string }
    return { reply: err.error ?? 'No pude procesar tu pregunta. Inténtalo de nuevo.' }
  }
  const data = await res.json() as { reply: string; toolsUsed?: string[] }
  return { reply: data.reply ?? 'Sin respuesta.', toolsUsed: data.toolsUsed }
}

function ToolBadge({ tools }: { tools: string[] }) {
  if (!tools.length) return null
  const labels: Record<string, string> = {
    buscar_citas: 'Agenda',
    consultar_cliente: 'Clientes',
    cancelar_cita: 'Canceló cita',
    reprogramar_cita: 'Reprogramó cita',
    verificar_disponibilidad: 'Disponibilidad',
  }
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {tools.map(t => (
        <span key={t} className="inline-flex items-center gap-0.5 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
          <Sparkles size={9} />
          {labels[t] ?? t}
        </span>
      ))}
    </div>
  )
}

export function AiChat() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
      setTimeout(() => inputRef.current?.focus(), 150)
    }
  }, [messages, open])

  async function send(text?: string) {
    const msg = (text ?? input).trim()
    if (!msg || loading) return
    setInput('')

    const userMsg: Message = { role: 'user', text: msg }
    const thinkingMsg: Message = { role: 'assistant', text: '', pending: true }

    setMessages(prev => [...prev, userMsg, thinkingMsg])
    setLoading(true)

    const controller = new AbortController()
    // 32s client timeout — slightly longer than the backend 25s, so backend error wins
    const timer = setTimeout(() => controller.abort(), 32_000)

    try {
      const history = messages.map(m => ({ role: m.role, content: m.text }))
      const { reply, toolsUsed } = await askAI(msg, history, controller.signal)
      setMessages(prev => [
        ...prev.slice(0, -1),
        { role: 'assistant', text: reply, toolsUsed: toolsUsed ?? [] },
      ])
    } catch (e) {
      const isAbort = (e as Error)?.name === 'AbortError'
      setMessages(prev => [
        ...prev.slice(0, -1),
        { role: 'assistant', text: isAbort ? 'Tiempo de espera agotado. Intenta de nuevo.' : 'Error de conexión. Verifica tu red e inténtalo de nuevo.' },
      ])
    } finally {
      clearTimeout(timer)
      setLoading(false)
    }
  }

  const hasMessages = messages.length > 0

  return (
    <>
      {/* FAB */}
      <button
        aria-label={open ? 'Cerrar asistente IA' : 'Abrir asistente INNOVA IA'}
        onClick={() => setOpen(o => !o)}
        className="innova-fab fixed bottom-24 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-all hover:scale-105 active:scale-95 md:bottom-6"
      >
        {open
          ? <ChevronDown size={22} className="text-white" />
          : <Sparkles size={22} className="text-white" />}
      </button>

      {/* Panel */}
      {open && (
        <div
          role="dialog"
          aria-label="Asistente INNOVA IA"
          className="innova-chat-panel fixed bottom-44 right-4 z-50 flex w-[22rem] flex-col sm:w-[26rem] md:bottom-24"
        >
          {/* Header */}
          <div className="innova-chat-header flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="innova-chat-avatar flex h-9 w-9 items-center justify-center rounded-xl">
                <Sparkles size={18} className="text-white" />
              </div>
              <div>
                <p className="text-sm font-bold text-white leading-tight">INNOVA AI</p>
                <p className="text-[10px] text-sky-200/70 uppercase tracking-widest">Asistente inteligente</p>
              </div>
            </div>
            <button
              aria-label="Cerrar"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X size={16} />
            </button>
          </div>

          {/* Body */}
          <div className="innova-chat-body flex-1 overflow-y-auto space-y-3 p-4" style={{ maxHeight: '55vh', minHeight: '15rem' }}>
            {!hasMessages && (
              <div className="space-y-4">
                <p className="text-xs text-gray-500 text-center">
                  Consulta tu agenda, cancela citas o pregunta por tus clientes.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SUGGESTED.map(({ icon: Icon, label }) => (
                    <button
                      key={label}
                      onClick={() => void send(label)}
                      className="innova-suggestion flex flex-col gap-1.5 rounded-xl p-2.5 text-left transition-colors"
                    >
                      <Icon size={14} className="text-sky-500 shrink-0" />
                      <span className="text-xs text-gray-600 leading-snug">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {m.role === 'assistant' && (
                  <div className="mr-2 mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15">
                    <Sparkles size={11} className="text-sky-500" />
                  </div>
                )}
                <div className={`max-w-[82%] ${m.role === 'user' ? '' : 'flex-1 min-w-0'}`}>
                  <div className={`rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'innova-user-bubble text-white rounded-br-sm'
                      : 'innova-ai-bubble text-gray-800 rounded-bl-sm'
                  }`}>
                    {m.pending
                      ? <span className="flex gap-1 items-center h-4">
                          <span className="innova-dot" style={{ animationDelay: '0ms' }} />
                          <span className="innova-dot" style={{ animationDelay: '160ms' }} />
                          <span className="innova-dot" style={{ animationDelay: '320ms' }} />
                        </span>
                      : <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span>
                    }
                  </div>
                  {m.toolsUsed && m.toolsUsed.length > 0 && <ToolBadge tools={m.toolsUsed} />}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="innova-chat-footer flex gap-2 p-3">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && void send()}
              placeholder="Pregunta algo sobre tu agenda…"
              className="innova-chat-input flex-1 rounded-xl px-3 py-2.5 text-sm"
              disabled={loading}
            />
            <button
              onClick={() => void send()}
              disabled={loading || !input.trim()}
              aria-label="Enviar"
              className="innova-send-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-40"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
