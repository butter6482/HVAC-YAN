import { useState } from 'react'
import { Save, Calendar, Bell, Building2, LogOut, ExternalLink } from 'lucide-react'
import { useSettings } from '@/hooks/useSettings'
import { useAuth } from '@/hooks/useAuth'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import type { SettingsUpdate } from '@/types'

export function SettingsPage() {
  const { settings, loading, updateSettings } = useSettings()
  const { user, signOut } = useAuth()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [form, setForm] = useState<SettingsUpdate>({})

  if (loading) return <LoadingSpinner />
  if (!settings) return null

  const val = (field: keyof typeof settings) =>
    (form[field as keyof SettingsUpdate] ?? settings[field]) as string | boolean | null

  const setField = (field: keyof SettingsUpdate, value: string | boolean | null) =>
    setForm(prev => ({ ...prev, [field]: value }))

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    await updateSettings(form)
    setSaved(true)
    setSaving(false)
    setTimeout(() => setSaved(false), 2500)
  }

  // Google Calendar OAuth connect
  function handleGoogleConnect() {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) {
      alert('VITE_GOOGLE_CLIENT_ID no configurado. Ver README para instrucciones.')
      return
    }
    const params = new URLSearchParams({
      client_id:     clientId,
      redirect_uri:  `${window.location.origin}/auth/google/callback`,
      response_type: 'code',
      scope:         'https://www.googleapis.com/auth/calendar',
      access_type:   'offline',
      prompt:        'consent',
      state:         crypto.randomUUID(), // CSRF protection
    })
    // Guardar state en sessionStorage para verificar al retornar
    localStorage.setItem('oauth_state', params.get('state')!)
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  }

  const isGoogleConnected = !!settings.selected_calendar_id

  return (
    <div className="page-content max-w-3xl mx-auto p-4 sm:p-8 pb-28 sm:pb-28 md:pb-8 space-y-6">
      <h1 className="text-xl font-bold text-gray-900">Configuración</h1>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Negocio */}
        <Section title="Negocio" Icon={Building2}>
          <Field label="Nombre del negocio">
            <input
              type="text"
              value={String(val('business_name') ?? '')}
              onChange={e => setField('business_name', e.target.value)}
              className="input"
            />
          </Field>
          <Field label="Correo para reportes">
            <input
              type="email"
              value={String(val('report_email') ?? '')}
              onChange={e => setField('report_email', e.target.value || null)}
              placeholder="tu@correo.com"
              className="input"
            />
            <p className="text-xs text-gray-400 mt-1">
              Se usará para enviar el reporte mensual automático.
            </p>
          </Field>
        </Section>

        {/* Recordatorios */}
        <Section title="Recordatorios" Icon={Bell}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-700">Reporte mensual automático</p>
              <p className="text-xs text-gray-400">Se genera el 1ro de cada mes a las 7 a.m.</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(val('monthly_report_enabled'))}
              onChange={e => setField('monthly_report_enabled', e.target.checked)}
              className="w-4 h-4 text-primary-600"
            />
          </div>
        </Section>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 rounded-xl text-sm font-semibold text-white"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Guardando…' : saved ? '✓ Guardado' : 'Guardar cambios'}
          </button>
        </div>
      </form>

      {/* Google Calendar */}
      <Section title="Google Calendar" Icon={Calendar}>
        <div className="space-y-3">
          <div className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg ${
            isGoogleConnected ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'
          }`}>
            <span className={`w-2 h-2 rounded-full ${isGoogleConnected ? 'bg-green-500' : 'bg-yellow-500'}`} />
            {isGoogleConnected ? 'Conectado' : 'No conectado'}
          </div>

          {!isGoogleConnected ? (
            <button
              onClick={handleGoogleConnect}
              className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 w-full justify-center"
            >
              <ExternalLink className="w-4 h-4" />
              Conectar cuenta de Google
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-gray-500">
                Calendario seleccionado: <code className="text-xs bg-gray-100 px-1 py-0.5 rounded">{settings.selected_calendar_id}</code>
              </p>
              <button
                onClick={() => updateSettings({ selected_calendar_id: null })}
                className="text-sm text-red-500 hover:underline"
              >
                Desconectar Google Calendar
              </button>
            </div>
          )}

          <p className="text-xs text-gray-400 mt-2">
            Se necesita configurar Google Cloud Console y OAuth 2.0.{' '}
            <a href="#" className="text-primary-600 hover:underline">Ver instrucciones</a>
          </p>
        </div>
      </Section>

      {/* Cuenta */}
      <div className="bg-white rounded-xl border border-gray-100 p-4">
        <p className="text-xs text-gray-400 mb-1">Sesión activa</p>
        <p className="text-sm text-gray-700 mb-3">{user?.email}</p>
        <button
          onClick={signOut}
          className="flex items-center gap-2 text-sm text-red-500 hover:underline"
        >
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>
    </div>
  )
}

function Section({ title, Icon, children }: {
  title: string
  Icon: React.ElementType
  children: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-4 space-y-4">
      <h2 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
        <Icon className="w-4 h-4 text-primary-600" /> {title}
      </h2>
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  )
}
