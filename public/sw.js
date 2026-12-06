const CACHE = 'hvac-v2'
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

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  if (event.request.url.includes('/functions/v1/')) return // No cachear edge functions

  // El HTML y los bundles cambian en cada deploy. Nunca sirvas una versión
  // vieja del shell de la app, porque puede apuntar a un asset inexistente.
  if (['document', 'script', 'style'].includes(event.request.destination)) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(() => caches.match(OFFLINE_URL))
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
