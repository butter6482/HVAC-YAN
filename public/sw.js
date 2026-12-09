const CACHE = 'hvac-v4'
const OFFLINE_URL = '/offline.html'

const STATIC_ASSETS = [
  '/offline.html',
]

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(STATIC_ASSETS))
  )
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  )
  self.clients.claim()
})

self.addEventListener('push', event => {
  const data = event.data?.json() ?? {}
  event.waitUntil(
    self.registration.showNotification(data.title ?? '🔧 HVAC Recordatorio', {
      body: data.body ?? '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag ?? 'hvac-reminder',
      data: { url: data.url ?? '/' },
    })
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const existing = list.find(c => c.url.includes(self.location.origin))
      return existing ? existing.focus() : clients.openWindow(event.notification.data?.url ?? '/')
    })
  )
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  if (new URL(event.request.url).origin !== self.location.origin) return
  if (event.request.url.includes('/functions/v1/')) return // No cachear edge functions

  // El HTML y los bundles cambian en cada deploy. Nunca sirvas una versión
  // vieja del shell de la app, porque puede apuntar a un asset inexistente.
  if (['document', 'script', 'style'].includes(event.request.destination)) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(async () =>
        event.request.destination === 'document'
          ? (await caches.match(OFFLINE_URL)) ?? new Response('Sin conexión', { status: 503 })
          : new Response('', { status: 503 })
      )
    )
    return
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached
      return fetch(event.request).catch(() =>
        event.request.destination === 'document'
          ? caches.match(OFFLINE_URL)
          : new Response('', { status: 503 })
      )
    })
  )
})
