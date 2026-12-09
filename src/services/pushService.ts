import { supabase } from '@/lib/supabase'

export type PushStatus = 'unsupported' | 'denied' | 'subscribed' | 'unsubscribed'

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  return new Uint8Array([...raw].map(c => c.charCodeAt(0)))
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  return sub ? 'subscribed' : 'unsubscribed'
}

export async function subscribePush(): Promise<{ error: string | null }> {
  try {
    const key = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
    if (!key) return { error: 'Las notificaciones push no están configuradas en este servidor.' }

    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return { error: 'Permiso denegado. Actívalo en la configuración del navegador.' }

    const reg = await navigator.serviceWorker.ready
    const existing = await reg.pushManager.getSubscription()
    if (existing) await existing.unsubscribe()

    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    })

    const json = sub.toJSON()
    // getSession() triggers auto-refresh if the access token is near expiry,
    // ensuring auth.uid() is non-null in the subsequent PostgREST request.
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' }

    const p256dh = json.keys?.p256dh
    const auth = json.keys?.auth
    if (!p256dh || !auth) return { error: 'El navegador no devolvió las claves de cifrado necesarias.' }

    const { error } = await supabase.from('push_subscriptions').upsert(
      { user_id: session.user.id, endpoint: json.endpoint!, p256dh, auth },
      { onConflict: 'user_id,endpoint' }
    )
    return { error: error?.message ?? null }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'No se pudo activar las notificaciones.' }
  }
}

export async function unsubscribePush(): Promise<{ error: string | null }> {
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      await sub.unsubscribe()
    }
    return { error: null }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'No se pudo desactivar las notificaciones.' }
  }
}
