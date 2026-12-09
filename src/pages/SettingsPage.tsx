import { useState } from 'react'
import { Save, Calendar, Building2, LogOut, ExternalLink, RefreshCw, Bell } from 'lucide-react'
import { useSettings } from '@/hooks/useSettings'
import { useCalendarSyncJobs } from '@/hooks/useCalendarSyncJobs'
import { useAuth } from '@/hooks/useAuth'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { ThemeToggle } from '@/components/ThemeToggle'
import { listCalendars, revokeGoogleAccess, syncCalendar, processCalendarOutbox, nudgeCalendarOutbox } from '@/services/calendarService'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import type { GoogleCalendar, SettingsUpdate } from '@/types'

export function SettingsPage() {
  const { settings, loading, error: loadError, updateSettings, refresh } = useSettings()
  const push = usePushNotifications()
  const { user, signOut } = useAuth()
  const {jobs,error:queueError,refresh:refreshJobs} = useCalendarSyncJobs(user?.id)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState<SettingsUpdate>({})
  const [calendars, setCalendars] = useState<GoogleCalendar[] | null>(null)
  const [verified, setVerified] = useState(false)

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
      return items.length ? 'Conexión verificada. Elige el calendario que también ves en tu teléfono.' : 'Google no devolvió calendarios con permiso de escritura.'
    })
  }
  function connect() {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) { setError('La conexión con Google no está disponible. Contacta al administrador.'); return }
    try {
      const state = crypto.randomUUID()
      localStorage.setItem('oauth_state', state)
      const params = new URLSearchParams({client_id:clientId,redirect_uri:`${window.location.origin}/auth/google/callback`,response_type:'code',
        scope:'https://www.googleapis.com/auth/calendar',access_type:'offline',prompt:'consent',state})
      window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`)
    } catch { setError('El navegador bloqueó el almacenamiento necesario para conectar Google.') }
  }
  if (loading) return <LoadingSpinner />
  if (!settings) return <div className="p-6"><p role="alert">{loadError || 'No se pudo cargar la configuración.'}</p><button onClick={() => void refresh()} className="text-primary-600 underline">Reintentar</button></div>
  const value = <K extends keyof SettingsUpdate>(field: K) => field in form ? form[field] : settings[field]
  return <div className="page-content mx-auto max-w-3xl space-y-6 p-4 pb-28 sm:p-8">
    <div><p className="text-xs font-semibold uppercase tracking-widest text-secondary">A tu manera</p><h1 className="mt-2 text-3xl font-extrabold text-gray-900 dark:text-white">Configuración</h1></div>
    {error && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm text-gray-700">{message}</p>}
    <form onSubmit={event => { event.preventDefault(); void run(async () => {
      const result = await updateSettings(form)
      if (result.error) throw new Error('No se guardaron los cambios. Revisa tu conexión e inténtalo de nuevo.')
      setForm({}); return 'Cambios guardados.'
    }) }} className="space-y-6">
      <Section title="Negocio" Icon={Building2}>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nombre del negocio<input required maxLength={200} className="input mt-2" value={String(value('business_name') ?? '')} onChange={e => setForm(prev => ({...prev,business_name:e.target.value}))} /></label>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Correo para reportes<input type="email" className="input mt-2" value={String(value('report_email') ?? '')} onChange={e => setForm(prev => ({...prev,report_email:e.target.value || null}))} placeholder="tu@correo.com" /></label>
        <label className="flex min-h-11 items-center gap-3 text-sm text-gray-700 dark:text-gray-300"><input type="checkbox" checked={Boolean(value('monthly_report_enabled'))} onChange={e => setForm(prev => ({...prev,monthly_report_enabled:e.target.checked}))} />Recibir el resumen del mes anterior por correo</label>
        <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">Programado para el día 1 a las 7 a. m. de Puerto Rico. El envío requiere que el administrador configure el proveedor de correo.</p>
      </Section>
      <button disabled={busy} className="flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"><Save size={17} />{busy ? 'Guardando…' : 'Guardar cambios'}</button>
    </form>
    <Section title="Google Calendar" Icon={Calendar}>
      <p className="text-sm text-gray-600 dark:text-gray-400">Tus cambios se guardan aquí y se envían automáticamente, aunque cierres la app. Si falla Google, se reintenta sin perder tu trabajo.</p>
      {queueError && <p role="alert" className="text-sm text-red-700">{queueError}</p>}
      <div aria-label="Estado de envíos a Google" className="flex flex-wrap gap-3 text-xs text-gray-700 dark:text-gray-300">
        <span>Sincronizadas: {jobs.filter(job => job.state === 'synced').length}</span>
        <span>Pendientes de enviar: {jobs.filter(job => job.state === 'pending').length}</span>
        <span>Necesitan atención: {jobs.filter(job => job.state === 'needs_attention').length}</span>
      </div>
      {jobs.filter(job => job.state !== 'synced').map(job => <div key={job.id} className="rounded-xl border border-gray-200 dark:border-white/10 p-3 text-xs text-gray-600 dark:text-gray-400">
        <p className="font-medium">{job.operation === 'delete' ? 'Borrado de cita' : 'Actualización de cita'} · {job.state === 'needs_attention' ? 'Necesita atención' : 'Pendiente de enviar'}</p>
        {job.last_error && <p className="mt-1 break-words">{job.last_error}</p>}
        <p className="mt-1">Intentos: {job.attempts}{job.state === 'pending' && job.next_attempt_at ? ` · Próximo intento: ${new Date(job.next_attempt_at).toLocaleString('es-PR',{timeZone:'America/Puerto_Rico'})}` : ''}</p>
      </div>)}
      <button disabled={busy} className="text-sm text-primary-600 underline" onClick={() => void run(async () => {
        const result = await processCalendarOutbox(true)
        await refreshJobs()
        return `Envío revisado: ${result.synced} sincronizadas, ${result.pending} pendientes y ${result.needs_attention} necesitan atención.`
      })}>Reintentar envíos a Google</button>
      <p className="rounded-xl bg-primary-50 p-3 text-sm text-gray-700">{verified ? 'Conexión verificada en esta sesión' : settings.selected_calendar_id ? 'Calendario guardado · conexión sin verificar' : 'Sin calendario seleccionado'}</p>
      {settings.selected_calendar_id && <p className="break-all text-xs text-gray-500">Calendario actual: {settings.selected_calendar_id}</p>}
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} onClick={() => void loadCalendars()} className="flex items-center gap-2 rounded-xl border border-gray-300 dark:border-white/15 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/8 transition-colors"><RefreshCw size={16} />Verificar / elegir calendario</button>
        <button disabled={busy} onClick={connect} className="flex items-center gap-2 rounded-xl border border-gray-300 dark:border-white/15 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/8 transition-colors"><ExternalLink size={16} />Conectar otra vez</button>
      </div>
      {calendars && <label className="block text-sm font-medium text-gray-700">Calendario para nuevas citas
        <select className="input mt-2" value={settings.selected_calendar_id ?? ''} disabled={busy} onChange={event => {
          const id = event.target.value
          if (!id) return
          void run(async () => {
            const result = await updateSettings({selected_calendar_id:id})
            if (result.error) throw new Error('No se pudo guardar el calendario.')
            nudgeCalendarOutbox()
            return 'Calendario guardado. Las citas se enviarán en segundo plano; las enlazadas conservan su calendario original.'
          })
        }}><option value="" disabled>Selecciona un calendario</option>{calendars.map(item => <option key={item.id} value={item.id}>{item.summary}{item.primary ? ' (principal)' : ''}</option>)}</select>
      </label>}
      <p className="text-xs leading-relaxed text-gray-500">Pendiente: amarillo · Confirmado: azul · Completado: verde. En tu teléfono activa la misma cuenta y el mismo calendario. Las citas pendientes sin hora aparecen como eventos de día completo.</p>
      <p className="text-xs leading-relaxed text-gray-500">Recordatorios: las citas se guardan en Google Calendar con correo y aviso 7 días antes. El correo llega a la cuenta de Google conectada, no al correo para reportes. Para recibir el aviso en el celular, activa las notificaciones de Google Calendar y sincroniza esa cuenta. No son SMS ni WhatsApp. Si faltan menos de 7 días al crear una cita, ese aviso ya no puede enviarse con una semana de anticipación.</p>
      {settings.selected_calendar_id && <div className="flex flex-wrap gap-3">
        <button disabled={busy} className="text-sm text-primary-600 underline" onClick={() => void run(async () => { const result = await syncCalendar(); return `Sincronización terminada: ${result.synced} cambios y ${result.missing} eventos eliminados en Google.` })}>Traer cambios de Google</button>
        <button disabled={busy} className="text-sm text-red-600 underline" onClick={() => void run(async () => {
          if (!await revokeGoogleAccess()) throw new Error('No se pudo desconectar Google. Inténtalo otra vez.')
          setVerified(false); setCalendars(null); await refresh(); return 'Google desconectado. Los eventos existentes no se borraron.'
        })}>Desconectar Google</button>
      </div>}
    </Section>
    <Section title="Notificaciones" Icon={Bell}>
      <p className="text-sm text-gray-600 dark:text-gray-400">Recibe un aviso en tu teléfono 7 días antes de cada mantenimiento, aunque la app esté cerrada.</p>
      {push.status === 'unsupported' && <p className="text-xs text-gray-400 dark:text-gray-500">Tu navegador no soporta notificaciones push. Instala la app como PWA para activarlas.</p>}
      {push.status === 'denied' && <p className="text-xs text-red-600">Bloqueaste las notificaciones. Ve a la configuración del navegador y permite las notificaciones para esta app.</p>}
      {push.error && <p role="alert" className="text-xs text-red-600">{push.error}</p>}
      {push.status !== 'unsupported' && push.status !== 'denied' && (
        <div className="flex items-center gap-4">
          <div className={`flex h-6 w-11 cursor-pointer items-center rounded-full transition-colors ${push.status === 'subscribed' ? 'bg-primary-600' : 'bg-gray-200'}`}
            role="switch" aria-checked={push.status === 'subscribed'} tabIndex={0}
            onClick={() => push.status === 'subscribed' ? void push.unsubscribe() : void push.subscribe()}
            onKeyDown={e => e.key === 'Enter' && (push.status === 'subscribed' ? void push.unsubscribe() : void push.subscribe())}>
            <span className={`mx-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${push.status === 'subscribed' ? 'translate-x-5' : ''}`} />
          </div>
          <span className="text-sm text-gray-700">{push.busy ? 'Procesando…' : push.status === 'subscribed' ? 'Activadas — recibirás avisos 7 días antes' : 'Desactivadas'}</span>
        </div>
      )}
    </Section>
    <Section title="Apariencia" Icon={Building2}><p className="text-sm text-gray-500 dark:text-gray-400">Ice Glass de día, Midnight Glass de noche o según tu dispositivo.</p><ThemeToggle /></Section>
    <Section title="Tu cuenta" Icon={LogOut}><p className="break-all text-sm text-gray-700 dark:text-gray-300">{user?.email}</p><button className="text-sm text-red-600 dark:text-red-400 underline" onClick={() => void run(async () => { await signOut(); return '' })}>Cerrar sesión</button></Section>
  </div>
}

function Section({title, Icon, children}: {title:string; Icon:React.ElementType; children:React.ReactNode}) {
  return <section className="space-y-4 rounded-2xl border bg-white p-5 sm:p-6"><h2 className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white"><Icon size={18} className="text-primary-600 dark:text-sky-400" />{title}</h2>{children}</section>
}
