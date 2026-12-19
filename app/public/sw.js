/* Service worker do app (PWA). Só é registrado em build de produção (ver src/pwa.ts).
 * - Navegação: rede primeiro; offline cai no shell do app já visitado.
 * - Demais GET do mesmo domínio: responde do cache e atualiza em segundo plano.
 * - Nunca intercepta POST (verificação Gemini), outros domínios nem requisições com Range (vídeos).
 * Para forçar atualização do cache em todos os aparelhos, aumente CACHE_VERSION.
 */
const CACHE_VERSION = 'v4'
const CACHE_NAME = `zero-ao-topo-${CACHE_VERSION}`
const SCOPE = self.registration.scope
const PRECACHE = [
  SCOPE,
  `${SCOPE}manifest.webmanifest`,
  `${SCOPE}icons/icon-192.png`,
  `${SCOPE}icons/icon-512.png`,
  `${SCOPE}icons/icon-maskable-512.png`,
  `${SCOPE}icons/apple-touch-icon.png`,
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('zero-ao-topo-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

async function navigationResponse(request) {
  const cache = await caches.open(CACHE_NAME)
  try {
    const fresh = await fetch(request)
    if (fresh.ok) cache.put(SCOPE, fresh.clone())
    return fresh
  } catch {
    const cached = await cache.match(SCOPE)
    if (cached) return cached
    throw new Error('offline')
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(request)
  const network = fetch(request)
    .then((res) => {
      if (res.ok && res.type === 'basic') cache.put(request, res.clone())
      return res
    })
    .catch(() => null)
  if (cached) {
    network.catch(() => null)
    return cached
  }
  const res = await network
  if (res) return res
  return Response.error()
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  if (request.headers.has('range')) return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.includes('/api/')) return

  // Só o documento principal do app; iframes (jogos embutidos) usam o cache normal.
  if (request.mode === 'navigate' && request.destination === 'document') {
    event.respondWith(navigationResponse(request))
    return
  }
  event.respondWith(staleWhileRevalidate(request))
})

/* Push (preparado para Web Push com VAPID; só recebe se o backend enviar — ver docs/NOTIFICACOES.md)
 * e clique em qualquer notificação do app: foca/abre o app. */
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'O seu Melhor'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'Tem uma carta esperando por você.',
      icon: `${SCOPE}icons/icon-192.png`,
      tag: data.tag || 'zat-push',
      data: { url: data.url || SCOPE },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data && event.notification.data.url) || SCOPE
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(SCOPE) && 'focus' in client) return client.focus()
      }
      return self.clients.openWindow ? self.clients.openWindow(target) : undefined
    }),
  )
})