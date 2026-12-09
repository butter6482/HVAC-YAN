import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'

const EDGE_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

export interface AiMessage {
  role: 'user' | 'assistant'
  text: string
  toolsUsed?: string[]
  pending?: boolean
}

interface AiChatValue {
  open: boolean
  setOpen: (open: boolean) => void
  messages: AiMessage[]
  loading: boolean
  send: (text: string) => Promise<void>
  inlineBar: boolean
  setInlineBar: (mounted: boolean) => void
}

const AiChatContext = createContext<AiChatValue | null>(null)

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

export function AiChatProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<AiMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [inlineBar, setInlineBar] = useState(false)
  const messagesRef = useRef<AiMessage[]>([])
  const busy = useRef(false)

  const send = useCallback(async (text: string) => {
    const msg = text.trim()
    if (!msg || busy.current) return
    busy.current = true
    setOpen(true)

    const history = messagesRef.current.map(m => ({ role: m.role, content: m.text }))
    const withUser: AiMessage[] = [
      ...messagesRef.current,
      { role: 'user', text: msg },
      { role: 'assistant', text: '', pending: true },
    ]
    messagesRef.current = withUser
    setMessages(withUser)
    setLoading(true)

    const controller = new AbortController()
    // 32s client timeout — slightly longer than the backend 25s, so backend error wins
    const timer = setTimeout(() => controller.abort(), 32_000)
    let answer: AiMessage
    try {
      const { reply, toolsUsed } = await askAI(msg, history, controller.signal)
      answer = { role: 'assistant', text: reply, toolsUsed: toolsUsed ?? [] }
    } catch (e) {
      const isAbort = (e as Error)?.name === 'AbortError'
      answer = { role: 'assistant', text: isAbort ? 'Tiempo de espera agotado. Intenta de nuevo.' : 'Error de conexión. Verifica tu red e inténtalo de nuevo.' }
    } finally {
      clearTimeout(timer)
    }
    const done = [...messagesRef.current.slice(0, -1), answer]
    messagesRef.current = done
    setMessages(done)
    setLoading(false)
    busy.current = false
  }, [])

  const value = useMemo(
    () => ({ open, setOpen, messages, loading, send, inlineBar, setInlineBar }),
    [open, messages, loading, send, inlineBar],
  )
  return <AiChatContext.Provider value={value}>{children}</AiChatContext.Provider>
}

export function useAiChat() {
  const ctx = useContext(AiChatContext)
  if (!ctx) throw new Error('useAiChat debe usarse dentro de AiChatProvider')
  return ctx
}
