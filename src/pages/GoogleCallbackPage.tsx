import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { exchangeOAuthCode } from '@/services/calendarService'
import { LoadingSpinner } from '@/components/LoadingSpinner'

// Share one exchange while React StrictMode mounts the callback twice.
const exchanges = new Map<string, Promise<void>>()

export function GoogleCallbackPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const state = params.get('state')
    async function connect() {
      if (params.get('error')) throw new Error('No se autorizó la conexión con Google. Puedes intentarlo otra vez.')
      if (!code || !state) throw new Error('La autorización no está completa. Vuelve a conectar desde Configuración.')
      let request = exchanges.get(code)
      if (!request) {
        if (state !== localStorage.getItem('oauth_state')) throw new Error('No se pudo verificar la autorización. Inicia una nueva conexión desde Configuración.')
        request = (async () => {
          const result = await exchangeOAuthCode(code, `${window.location.origin}/auth/google/callback`)
          if (!result.ok) throw new Error(result.error ?? 'No se pudo conectar Google Calendar.')
          localStorage.removeItem('oauth_state')
        })()
        exchanges.set(code, request)
      }
      await request
      // Select explicitly in Settings; a saved ID alone does not prove credentials work.
      if (active) navigate('/config', {replace:true})
    }
    void connect().catch(err => { if (active) setError(err instanceof Error ? err.message : 'No se pudo conectar Google.') })
    return () => { active = false }
  }, [navigate])
  if (!error) return <LoadingSpinner fullScreen />
  return <div className="page-content mx-auto max-w-lg space-y-4 p-6">
    <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</p>
    <button onClick={() => navigate('/config', {replace:true})} className="text-primary-600 underline">Volver a Configuración</button>
  </div>
}
