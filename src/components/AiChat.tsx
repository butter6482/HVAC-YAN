import { useState, useRef, useEffect } from 'react'
import { Bot, X, Send, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const EDGE_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

interface Message { role: 'user' | 'assistant'; text: string }

async function askAI(message: string): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return 'Tu sesión expiró. Vuelve a iniciar sesión.'

  const res = await fetch(`${EDGE_BASE}/ai-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ message }),
  })

  if (!res.ok) return 'No pude procesar tu pregunta. Inténtalo de nuevo.'
  const data = await res.json() as { reply: string }
  return data.reply ?? 'Sin respuesta.'
}

export function AiChat() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: '¡Hola! Soy tu asistente HVAC. Puedo decirte cuándo tienes citas, qué días tienes libres, o ayudarte a revisar tu agenda. ¿En qué te ayudo?' }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  async function send() {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setMessages(prev => [...prev, { role: 'user', text }])
    setLoading(true)
    const reply = await askAI(text)
    setMessages(prev => [...prev, { role: 'assistant', text: reply }])
    setLoading(false)
  }

  return (
    <>
      {/* Botón flotante */}
      <button
        aria-label={open ? 'Cerrar asistente IA' : 'Abrir asistente IA'}
        onClick={() => setOpen(o => !o)}
        className="fixed bottom-24 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-gray-900 text-white shadow-lg hover:bg-gray-700 transition-colors md:bottom-6"
      >
        {open ? <X size={22} /> : <Bot size={22} />}
      </button>

      {/* Panel de chat */}
      {open && (
        <div
          role="dialog"
          aria-label="Asistente IA"
          className="fixed bottom-44 right-4 z-50 w-80 sm:w-96 rounded-2xl border border-gray-200 bg-white shadow-2xl flex flex-col md:bottom-24"
          style={{ maxHeight: '70vh' }}
        >
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-900">
              <Bot size={16} className="text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">Asistente HVAC</p>
              <p className="text-xs text-gray-400">Con acceso a tu agenda</p>
            </div>
          </div>

          {/* Mensajes */}
          <div className="flex-1 overflow-y-auto space-y-3 p-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                  m.role === 'user'
                    ? 'bg-gray-900 text-white rounded-br-sm'
                    : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                }`}>
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 rounded-2xl rounded-bl-sm px-3 py-2">
                  <Loader2 size={16} className="text-gray-400 animate-spin" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="border-t border-gray-100 p-3 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && void send()}
              placeholder="¿Qué días tengo libres en enero?"
              className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400"
              disabled={loading}
            />
            <button
              onClick={() => void send()}
              disabled={loading || !input.trim()}
              aria-label="Enviar"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-900 text-white disabled:opacity-40"
            >
              <Send size={15} />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
