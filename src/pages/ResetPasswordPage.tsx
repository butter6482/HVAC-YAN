import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'

export function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (password !== confirm) { setError('Las contraseñas no coinciden.'); return }
    setBusy(true); setError('')
    try {
      const {error} = await supabase.auth.updateUser({password})
      if (error) throw error
      navigate('/config', {replace:true})
    } catch { setError('No se pudo actualizar. Solicita un enlace nuevo si el anterior expiró.') }
    finally { setBusy(false) }
  }
  return <form onSubmit={submit} className="page-content mx-auto my-8 max-w-md space-y-5 rounded-2xl border border-gray-100 bg-white p-6">
    <h1 className="text-xl font-bold text-gray-900">Nueva contraseña</h1>
    <label className="block text-sm">Contraseña (mínimo 8 caracteres)<input type="password" className="input mt-2" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /></label>
    <label className="block text-sm">Repite la contraseña<input type="password" className="input mt-2" autoComplete="new-password" required minLength={8} value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button disabled={busy} className="w-full rounded-xl bg-primary-600 p-3 text-sm font-semibold text-white">{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
  </form>
}
