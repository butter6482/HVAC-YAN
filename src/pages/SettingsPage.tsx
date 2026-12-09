import { useState } from 'react'
import {
  Save, Calendar, Building2, LogOut, ExternalLink, RefreshCw, Bell,
  User, Palette, Sparkles, ChevronRight,
} from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'
import type { Theme } from '@/components/ThemeProvider'
import { useSettings } from '@/hooks/useSettings'
import { useCalendarSyncJobs } from '@/hooks/useCalendarSyncJobs'
import { useAuth } from '@/hooks/useAuth'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { listCalendars, revokeGoogleAccess, syncCalendar, processCalendarOutbox, nudgeCalendarOutbox } from '@/services/calendarService'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import type { GoogleCalendar, SettingsUpdate } from '@/types'

type Section = 'perfil' | 'negocio' | 'notificaciones' | 'calendario' | 'ai' | 'apariencia'

const SECTIONS: { key: Section; label: string; Icon: React.ElementType }[] = [
  { key: 'perfil',         label: 'Perfil',         Icon: User         },
  { key: 'negocio',        label: 'Negocio',         Icon: Building2    },
  { key: 'notificaciones', label: 'Notificaciones',  Icon: Bell         },
  { key: 'calendario',     label: 'Calendario',      Icon: Calendar     },
  { key: 'ai',             label: 'AI Assistant',    Icon: Sparkles     },
  { key: 'apariencia',     label: 'Apariencia',      Icon: Palette      },
]

export function SettingsPage() {
  const [activeSection, setActiveSection] = useState<Section>('perfil')
  const { settings, loading, error: loadError, updateSettings, refresh } = useSettings()
  const push = usePushNotifications()
  const { user, signOut } = useAuth()
  const { jobs, error: queueError, refresh: refreshJobs } = useCalendarSyncJobs(user?.id)
  const [busy, setBusy]     = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError]   = useState('')
  const [form, setForm]     = useState<SettingsUpdate>({})
  const [calendars, setCalendars] = useState<GoogleCalendar[] | null>(null)
  const [_verified, setVerified]  = useState(false)

  async function run(action: () => Promise<string>) {
    setBusy(true); setError(''); setMessage('')
    try { setMessage(await action()) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo completar. Revisa tu conexión.') }
    finally { setBusy(false) }
  }

  async function loadCalendars() {
    await run(async () => {
      const items = await listCalendars()
      setCalendars(items); setVerified(true)
      return items.length
        ? 'Conexión verificada. Elige el calendario que también ves en tu teléfono.'
        : 'Google no devolvió calendarios con permiso de escritura.'
    })
  }

  function connect() {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) { setError('La conexión con Google no está disponible.'); return }
    try {
      const state = crypto.randomUUID()
      localStorage.setItem('oauth_state', state)
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: `${window.location.origin}/auth/google/callback`,
        response_type: 'code',
        scope: 'https://www.googleapis.com/auth/calendar',
        access_type: 'offline',
        prompt: 'consent',
        state,
      })
      window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`)
    } catch { setError('El navegador bloqueó el almacenamiento necesario para conectar Google.') }
  }

  function goTo(key: Section) {
    setActiveSection(key)
    document.getElementById(key)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (loading) return <LoadingSpinner />
  if (!settings) return (
    <div className="p-6 text-white">
      <p role="alert">{loadError || 'No se pudo cargar la configuración.'}</p>
      <button onClick={() => void refresh()} className="mt-2 text-[#009DFF] underline">Reintentar</button>
    </div>
  )

  const value = <K extends keyof SettingsUpdate>(field: K) =>
    field in form ? form[field] : settings[field]

  const initials = user?.email?.slice(0, 2).toUpperCase() ?? 'YN'
  const isConnected = !!settings.selected_calendar_id

  return (
    <div className="page-content min-h-screen p-3 pb-24 sm:p-4 sm:pb-24 md:pb-5 lg:p-5">

      {/* ── Header ───────────────────────── */}
      <div className="mb-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#009DFF]">Sistema</p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">Configuración</h1>
        <p className="mt-0.5 text-sm text-[#94A3B8]">Personaliza INNOVA AIR CONDITION</p>
      </div>

      {/* ── Toast messages ───────────────── */}
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-xl border border-[#009DFF]/30 bg-[#009DFF]/10 p-3 text-sm text-[#009DFF]">{message}</p>}

      <div className="flex flex-col lg:flex-row lg:gap-4">

        {/* ── Inner nav ────────────────────── */}
        <div className="hidden w-48 shrink-0 flex-col gap-1 lg:flex">
          {SECTIONS.map(({ key, label, Icon }) => (
            <button key={key} onClick={() => goTo(key)}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-left transition-all ${
                activeSection === key
                  ? 'bg-gradient-to-r from-[#009DFF]/20 to-[#003B70]/30 text-[#009DFF] ring-1 ring-[#009DFF]/25'
                  : 'text-[#94A3B8] hover:bg-[#142437] hover:text-white'
              }`}>
              <Icon size={16} className={activeSection === key ? 'text-[#009DFF]' : ''} />
              {label}
              {activeSection === key && <ChevronRight size={14} className="ml-auto" />}
            </button>
          ))}
        </div>

        {/* ── Mobile section tabs ──────────── */}
        <div className="mb-4 flex min-w-0 max-w-full gap-1.5 overflow-x-auto lg:hidden">
          {SECTIONS.map(({ key, label }) => (
            <button key={key} onClick={() => goTo(key)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                activeSection === key
                  ? 'bg-[#009DFF]/20 text-[#009DFF]'
                  : 'border border-[#29435D]/60 bg-[#142437] text-[#94A3B8]'
              }`}>
              {label}
            </button>
          ))}
        </div>

        {/* ── Content area ─────────────────── */}
        <div className="min-w-0 flex-1">

          {/* Grid de cards */}
          <div className="grid gap-4 md:grid-cols-2">

            {/* Perfil */}
            {(
              <>
                <GlassCard id="perfil" title="Perfil de usuario" icon={<User size={16} />} className="col-span-full md:col-span-1">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#003B70] to-[#005A9E] text-lg font-extrabold text-white">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <p className="break-all font-bold text-white">{user?.email}</p>
                      <p className="text-xs text-[#94A3B8]">Administrador</p>
                    </div>
                  </div>
                  <FieldLabel>Correo electrónico</FieldLabel>
                  <p className="rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] px-3 py-2.5 text-sm break-all text-[#94A3B8]">{user?.email}</p>
                </GlassCard>

                <GlassCard title="Tu cuenta" icon={<LogOut size={16} />} className="col-span-full md:col-span-1">
                  <p className="mb-4 text-sm text-[#94A3B8]">Sesión activa como administrador.</p>
                  <button
                    className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-400 transition hover:bg-red-500/20"
                    onClick={() => void run(async () => { await signOut(); return '' })}>
                    <LogOut size={15} /> Cerrar sesión
                  </button>
                </GlassCard>
              </>
            )}

            {/* Negocio */}
            {(
              <GlassCard id="negocio" title="Información del negocio" icon={<Building2 size={16} />} className="col-span-full">
                <form onSubmit={e => { e.preventDefault(); void run(async () => {
                  const result = await updateSettings(form)
                  if (result.error) throw new Error('No se guardaron los cambios.')
                  setForm({}); return 'Cambios guardados.'
                }) }} className="space-y-4">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#29435D]/60 bg-[#0A1A2F]">
                      <img src="/innova-logo.png" alt="INNOVA" className="h-10 w-10 object-contain" />
                    </div>
                    <div>
                      <p className="font-bold text-white">INNOVA AIR CONDITION</p>
                      <p className="text-xs text-[#94A3B8]">Logo del negocio</p>
                    </div>
                  </div>
                  <label className="block">
                    <FieldLabel>Nombre del negocio</FieldLabel>
                    <input required maxLength={200} className="innova-input"
                      value={String(value('business_name') ?? '')}
                      onChange={e => setForm(p => ({...p, business_name: e.target.value}))} />
                  </label>
                  <label className="block">
                    <FieldLabel>Correo para reportes</FieldLabel>
                    <input type="email" className="innova-input" placeholder="tu@correo.com"
                      value={String(value('report_email') ?? '')}
                      onChange={e => setForm(p => ({...p, report_email: e.target.value || null}))} />
                  </label>
                  <label className="flex items-center gap-3 text-sm text-[#94A3B8]">
                    <input type="checkbox"
                      checked={Boolean(value('monthly_report_enabled'))}
                      onChange={e => setForm(p => ({...p, monthly_report_enabled: e.target.checked}))} />
                    Recibir resumen mensual por correo
                  </label>
                  <button disabled={busy}
                    className="flex items-center gap-2 rounded-xl bg-[#009DFF] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#007ACC] disabled:opacity-50">
                    <Save size={15} />{busy ? 'Guardando…' : 'Guardar cambios'}
                  </button>
                </form>
              </GlassCard>
            )}

            {/* Notificaciones */}
            {(
              <GlassCard id="notificaciones" title="Push Notifications" icon={<Bell size={16} />} className="col-span-full">
                <p className="mb-4 text-sm text-[#94A3B8]">Recibe un aviso en tu teléfono 7 días antes de cada mantenimiento, aunque la app esté cerrada.</p>
                {push.status === 'unsupported' && (
                  <p className="text-xs text-[#94A3B8]">Tu navegador no soporta notificaciones push. Instala la app como PWA para activarlas.</p>
                )}
                {push.status === 'denied' && (
                  <p className="text-xs text-red-400">Bloqueaste las notificaciones. Ve a la configuración del navegador y permítelas.</p>
                )}
                {push.error && <p role="alert" className="text-xs text-red-400">{push.error}</p>}
                {push.status !== 'unsupported' && push.status !== 'denied' && (
                  <div className="flex items-center justify-between rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] p-4">
                    <div>
                      <p className="text-sm font-semibold text-white">Recordatorio de mantenimiento</p>
                      <p className="text-xs text-[#94A3B8]">Enviar notificación 7 días antes</p>
                    </div>
                    <button
                      role="switch" aria-checked={push.status === 'subscribed'}
                      onClick={() => push.status === 'subscribed' ? void push.unsubscribe() : void push.subscribe()}
                      className={`relative flex h-6 w-11 items-center rounded-full transition-colors ${
                        push.status === 'subscribed' ? 'bg-[#009DFF]' : 'bg-[#29435D]'
                      }`}>
                      <span className={`mx-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        push.status === 'subscribed' ? 'translate-x-5' : ''
                      }`} />
                    </button>
                  </div>
                )}
                <div className="mt-3 flex items-center justify-between rounded-lg border border-[#29435D]/40 px-3 py-2">
                  <span className="text-xs text-[#94A3B8]">Estado</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    push.status === 'subscribed'
                      ? 'bg-green-500/15 text-green-400'
                      : 'bg-[#29435D]/60 text-[#94A3B8]'
                  }`}>
                    {push.busy ? 'Procesando…' : push.status === 'subscribed' ? 'ACTIVADO' : 'DESACTIVADO'}
                  </span>
                </div>
              </GlassCard>
            )}

            {/* Calendario */}
            {(
              <GlassCard id="calendario" title="Google Calendar" icon={<Calendar size={16} />} className="col-span-full">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-sm text-[#94A3B8]">Sincroniza tus mantenimientos con Google Calendar.</p>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                    isConnected
                      ? 'bg-green-500/15 text-green-400'
                      : 'bg-[#29435D]/60 text-[#94A3B8]'
                  }`}>
                    {isConnected ? '● CONNECTED' : '○ NOT CONNECTED'}
                  </span>
                </div>

                {queueError && <p role="alert" className="mb-3 text-sm text-red-400">{queueError}</p>}

                <div className="mb-4 grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: 'Sincronizadas', count: jobs.filter(j => j.state === 'synced').length },
                    { label: 'Pendientes', count: jobs.filter(j => j.state === 'pending').length },
                    { label: 'Con error', count: jobs.filter(j => j.state === 'needs_attention').length },
                  ].map(stat => (
                    <div key={stat.label} className="rounded-xl border border-[#29435D]/40 bg-[#0A1A2F] p-2">
                      <p className="text-lg font-extrabold text-white">{stat.count}</p>
                      <p className="text-[10px] text-[#94A3B8]">{stat.label}</p>
                    </div>
                  ))}
                </div>

                {jobs.filter(j => j.state !== 'synced').map(job => (
                  <div key={job.id} className="mb-2 rounded-xl border border-[#29435D]/40 bg-[#0A1A2F] p-3 text-xs text-[#94A3B8]">
                    <p className="font-medium text-white">{job.operation === 'delete' ? 'Borrado de cita' : 'Actualización de cita'} · {job.state === 'needs_attention' ? 'Necesita atención' : 'Pendiente de enviar'}</p>
                    {job.last_error && <p className="mt-1 break-words">{job.last_error}</p>}
                    <p className="mt-1">Intentos: {job.attempts}{job.state === 'pending' && job.next_attempt_at ? ` · Próximo intento: ${new Date(job.next_attempt_at).toLocaleString('es-PR', { timeZone: 'America/Puerto_Rico' })}` : ''}</p>
                  </div>
                ))}

                {settings.selected_calendar_id && (
                  <p className="mb-3 break-all rounded-xl border border-[#29435D]/40 bg-[#0A1A2F] px-3 py-2 text-xs text-[#94A3B8]">
                    Calendario: {settings.selected_calendar_id}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} onClick={() => void loadCalendars()}
                    className="flex items-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] px-4 py-2.5 text-sm font-semibold text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white disabled:opacity-50">
                    <RefreshCw size={14} /> Verificar / elegir calendario
                  </button>
                  <button disabled={busy} onClick={() => void run(async () => {
                    const result = await processCalendarOutbox(true)
                    await refreshJobs()
                    return `Envío revisado: ${result.synced} sincronizadas, ${result.pending} pendientes y ${result.needs_attention} necesitan atención.`
                  })}
                    className="flex items-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] px-4 py-2.5 text-sm font-semibold text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white disabled:opacity-50">
                    <RefreshCw size={14} /> Reintentar envíos a Google
                  </button>
                  <button disabled={busy} onClick={connect}
                    className="flex items-center gap-2 rounded-xl border border-[#29435D]/60 bg-[#0A1A2F] px-4 py-2.5 text-sm font-semibold text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white disabled:opacity-50">
                    <ExternalLink size={14} /> Reconectar
                  </button>
                </div>

                {calendars && (
                  <label className="mt-3 block">
                    <FieldLabel>Calendario para nuevas citas</FieldLabel>
                    <select className="innova-input" value={settings.selected_calendar_id ?? ''} disabled={busy}
                      onChange={e => {
                        const id = e.target.value
                        if (!id) return
                        void run(async () => {
                          const result = await updateSettings({ selected_calendar_id: id })
                          if (result.error) throw new Error('No se pudo guardar el calendario.')
                          nudgeCalendarOutbox()
                          return 'Calendario guardado.'
                        })
                      }}>
                      <option value="" disabled>Selecciona un calendario</option>
                      {calendars.map(c => <option key={c.id} value={c.id}>{c.summary}{c.primary ? ' (principal)' : ''}</option>)}
                    </select>
                  </label>
                )}

                {settings.selected_calendar_id && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button disabled={busy} className="text-sm text-[#009DFF] underline"
                      onClick={() => void run(async () => {
                        const result = await syncCalendar()
                        return `Sincronización: ${result.synced} cambios, ${result.missing} eliminados.`
                      })}>Traer cambios de Google</button>
                    <button disabled={busy} className="text-sm text-red-400 underline"
                      onClick={() => void run(async () => {
                        if (!await revokeGoogleAccess()) throw new Error('No se pudo desconectar Google.')
                        setVerified(false); setCalendars(null); await refresh()
                        return 'Google desconectado.'
                      })}>Desconectar Google</button>
                  </div>
                )}
              </GlassCard>
            )}

            {/* AI Assistant */}
            {(
              <GlassCard id="ai" title="AI Assistant" icon={<Sparkles size={16} />} className="col-span-full">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#009DFF] to-[#003B70] shadow-[0_6px_18px_-6px_rgb(0_157_255_/_0.5)]">
                    <Sparkles size={20} className="text-white" />
                  </div>
                  <div>
                    <p className="font-bold text-white">INNOVA AI</p>
                    <p className="text-xs text-[#94A3B8]">Asistente inteligente HVAC</p>
                  </div>
                  <span className="ml-auto flex items-center gap-1.5 rounded-full bg-green-500/15 px-2.5 py-1 text-xs font-bold text-green-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-400" />Online
                  </span>
                </div>
                <div className="space-y-2">
                  <AiInfoRow label="Proveedor principal" value="Groq" />
                  <AiInfoRow label="Modelo" value="Llama 3 / GPT-OSS" />
                  <AiInfoRow label="Fallback (respaldo)" value="OpenRouter" />
                </div>
                <p className="mt-4 text-xs leading-relaxed text-[#94A3B8]">
                  Las claves API se almacenan de forma segura en Supabase y nunca se exponen al navegador.
                </p>
              </GlassCard>
            )}

            {/* Apariencia */}
            {(
              <GlassCard id="apariencia" title="Apariencia" icon={<Palette size={16} />} className="col-span-full md:col-span-1">
                <AppearanceSection />
              </GlassCard>
            )}

          </div>
        </div>
      </div>
    </div>
  )
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme()
  const THEMES: { value: Theme; label: string; emoji: string; desc: string }[] = [
    { value: 'dark',   label: 'Oscuro',  emoji: '🌙', desc: 'Tema oscuro (recomendado)' },
    { value: 'light',  label: 'Claro',   emoji: '☀️', desc: 'Tema claro' },
    { value: 'system', label: 'Sistema', emoji: '🖥️', desc: 'Sigue el sistema operativo' },
  ]
  return (
    <div>
      <p className="mb-3 text-sm text-[#94A3B8]">Tema visual de la aplicación.</p>
      <div className="space-y-2">
        {THEMES.map(t => (
          <button key={t.value} onClick={() => setTheme(t.value)}
            className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all ${
              theme === t.value
                ? 'border-[#009DFF]/40 bg-[#009DFF]/10 ring-1 ring-[#009DFF]/25'
                : 'border-[#29435D]/60 bg-[#0A1A2F] hover:border-[#29435D]'
            }`}>
            <span className="text-lg">{t.emoji}</span>
            <div>
              <p className="text-sm font-bold text-white">{t.label}</p>
              <p className="text-xs text-[#94A3B8]">{t.desc}</p>
            </div>
            {theme === t.value && (
              <div className="ml-auto flex h-5 w-5 items-center justify-center rounded-full bg-[#009DFF]">
                <span className="h-2 w-2 rounded-full bg-white" />
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

function GlassCard({ id, title, icon, children, className = '' }: {
  id?: string; title: string; icon: React.ReactNode; children: React.ReactNode; className?: string
}) {
  return (
    <div id={id} className={`scroll-mt-4 rounded-2xl border border-[#29435D]/60 bg-[#142437]/80 p-4 backdrop-blur-sm lg:p-5 ${className}`}>
      <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-white">
        <span className="text-[#009DFF]">{icon}</span>{title}
      </h2>
      {children}
    </div>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#94A3B8]/70">{children}</span>
}

function AiInfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#29435D]/40 bg-[#0A1A2F] px-3 py-2.5">
      <span className="text-xs text-[#94A3B8]">{label}</span>
      <span className="text-xs font-bold text-white">{value}</span>
    </div>
  )
}
