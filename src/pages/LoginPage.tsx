import { useState } from 'react'
import { Wrench } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { ThemeToggle } from '@/components/ThemeToggle'

type View = 'login' | 'reset'

export function LoginPage() {
  const { signIn, resetPassword } = useAuth()
  const [view, setView] = useState<View>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const { error } = await signIn(email, password)
      if (error) setError('No se pudo entrar. Verifica tus credenciales y conexión.')
    } catch { setError('No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.') }
    finally { setLoading(false) }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await resetPassword(email)
    if (error) {
      setError('No se pudo enviar el correo. Verifica la dirección.')
    } else {
      setSuccess('Revisa tu correo para restablecer tu contraseña.')
    }
    setLoading(false)
  }

  return (
    <div className="login-shell min-h-screen flex items-center justify-center p-4">
      <div className="absolute top-5 right-5"><ThemeToggle /></div>
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 w-full max-w-sm p-8">
        {/* Logo */}
        <div className="flex items-center gap-2 mb-8">
          <div className="brand-mark w-10 h-10 rounded-xl flex items-center justify-center">
            <Wrench className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900">HVAC Manager</h1>
            <p className="text-xs text-gray-400">Mantenimientos</p>
          </div>
        </div>

        {view === 'login' ? (
          <>
            <h2 className="text-xl font-semibold text-gray-900 mb-6">Iniciar sesión</h2>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 mb-1">
                  Correo electrónico
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="admin@ejemplo.com"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-gray-700 mb-1">
                  Contraseña
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 rounded-xl text-sm font-semibold text-white mt-2"
              >
                {loading ? 'Entrando…' : 'Entrar'}
              </button>
            </form>

            <button
              onClick={() => { setView('reset'); setError(null) }}
              className="mt-4 text-sm text-primary-600 hover:underline w-full text-center"
            >
              Olvidé mi contraseña
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => { setView('login'); setError(null); setSuccess(null) }}
              className="text-sm text-gray-500 hover:text-gray-900 mb-4 flex items-center gap-1"
            >
              ← Volver
            </button>
            <h2 className="text-xl font-semibold text-gray-900 mb-6">Recuperar contraseña</h2>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {error}
              </div>
            )}
            {success && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">
                {success}
              </div>
            )}

            {!success && (
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label htmlFor="reset-email" className="block text-sm font-medium text-gray-700 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 rounded-xl text-sm font-semibold text-white"
                >
                  {loading ? 'Enviando…' : 'Enviar correo de recuperación'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  )
}
