const cacheName = 'sol-app-v1'
const shell = new URL('/', self.location.origin)

async function saveShell(cache, response) {
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return
  const html = await response.clone().text()
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1])
  await cache.addAll([...new Set(assets)])
  await cache.put(shell, response)
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await saveShell(cache, await fetch(shell, { cache: 'reload' }))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName)
      try {
        const response = await fetch(request)
        if (url.pathname === '/') await saveShell(cache, response.clone()).catch(() => undefined)
        return response
      } catch {
        return (await cache.match(shell)) ?? Response.error()
      }
    })())
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match(request)) ?? fetch(request)
    })())
  }
})
