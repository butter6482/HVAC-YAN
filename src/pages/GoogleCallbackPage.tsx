import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { LoadingSpinner } from '@/components/LoadingSpinner'

const EDGE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-auth`

// Capture URL params immediately at module load — before Supabase or React
// can strip/modify them. Supabase detectSessionInUrl=false on this path
// (see supabase.ts), but we capture here as an extra safety net.
const _initialSearch = window.location.search
console.log('[OAuth] Module loaded. search=', _initialSearch)

export function GoogleCallbackPage() {
  const navigate = useNavigate()
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    async function handle() {
      console.log('[OAuth] handle() called')
      console.log('[OAuth] _initialSearch=', _initialSearch)
      console.log('[OAuth] window.location.search=', window.location.search)
      console.log('[OAuth] localStorage oauth_state=', localStorage.getItem('oauth_state'))

      const params    = new URLSearchParams(_initialSearch)
      const code      = params.get('code')
      const state     = params.get('state')
      const googleErr = params.get('error')

      console.log('[OAuth] code=', code ? code.substring(0, 20) + '...' : null)
      console.log('[OAuth] state=', state)

      if (googleErr) {
        setErr(`Google rechazó el acceso: ${googleErr}`)
        return
      }

      // CSRF check
      const saved = localStorage.getItem('oauth_state')
      console.log('[OAuth] saved state=', saved)
      console.log('[OAuth] match=', state === saved)
      if (!state || state !== saved) {
        setErr(`Error de seguridad: state recibido="${state}", guardado="${saved}"`)
        return
      }
      localStorage.removeItem('oauth_state')

      if (!code) {
        setErr('No se recibió código de autorización de Google.')
        return
      }

      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        setErr('Sesión expirada. Inicia sesión de nuevo.')
        return
      }

      const res = await fetch(`${EDGE_URL}?action=exchange`, {
        method: 'POST',
        headers: {
          Authorization:  `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code,
          redirect_uri: `${window.location.origin}/auth/google/callback`,
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setErr(data.error ?? `Error al conectar (${res.status})`)
        return
      }

      // Fetch calendar list and auto-select primary (best-effort, 8s timeout)
      try {
        const ctrl = new AbortController()
        const tid = setTimeout(() => ctrl.abort(), 8000)
        const calRes = await fetch(`${EDGE_URL}?action=calendars`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
          signal: ctrl.signal,
        })
        clearTimeout(tid)
        if (calRes.ok) {
          const { calendars } = await calRes.json()
          const primary = calendars?.find((c: { primary?: boolean; id: string }) => c.primary) ?? calendars?.[0]
          if (primary?.id) {
            await supabase.from('settings').update({ selected_calendar_id: primary.id }).eq('user_id', session.user.id)
          }
        }
      } catch {
        // Calendar fetch failed — credentials are saved, user can retry from settings
      }

      navigate('/config', { replace: true })
    }

    handle()
  }, [navigate])

  if (err) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
        <p className="text-red-600 text-center max-w-sm">{err}</p>
        <button
          onClick={() => navigate('/config')}
          className="text-blue-600 hover:underline text-sm"
        >
          Volver a Configuración
        </button>
      </div>
    )
  }

  return <LoadingSpinner fullScreen />
}
