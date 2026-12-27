// ForgeSync service worker — offline app shell + web-push display.
// API/AI/auth requests are never cached (care data must not sit in a shared
// cache). Push payloads must stay de-identified (no participant names or
// health detail on a lock screen): title/body/url/tag only — the sender is
// responsible for that, this worker just renders what it is given and
// refuses cross-origin click targets.
const CACHE = 'forgesync-shell-v5'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/') || url.hostname.includes('supabase')) return
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/index.html')))
    return
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok && url.origin === location.origin) {
      const copy = res.clone()
      caches.open(CACHE).then((c) => c.put(e.request, copy))
    }
    return res
  }).catch(() => hit)))
})

// --- Web push ---------------------------------------------------------------
// Expected payload (JSON): { title, body, url?, tag?, urgency? }
// url must be a same-origin path; anything else falls back to '/'.
function safeTargetPath(value) {
  if (typeof value !== 'string') return '/'
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/'
  return value
}

self.addEventListener('push', (e) => {
  let payload = {}
  if (e.data) {
    try {
      payload = e.data.json()
    } catch {
      payload = { title: 'ForgeSync', body: e.data.text() }
    }
  }
  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title.trim().slice(0, 120)
    : 'ForgeSync'
  const body = typeof payload.body === 'string' ? payload.body.slice(0, 500) : 'You have a new update.'
  const options = {
    body,
    icon: 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/698d38df04fe7972e8dde764/e16e90c46_Designer.png',
    badge: '/icon.svg',
    tag: typeof payload.tag === 'string' && payload.tag ? payload.tag.slice(0, 64) : 'forgesync',
    renotify: false,
    // Critical alerts stay until dismissed; everything else is passive.
    requireInteraction: payload.urgency === 'critical',
    data: { url: safeTargetPath(payload.url) },
  }
  e.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const target = safeTargetPath(e.notification.data && e.notification.data.url)
  e.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      const clientUrl = new URL(client.url)
      if (clientUrl.origin === location.origin && 'focus' in client) {
        if ('navigate' in client) {
          try { await client.navigate(target) } catch { /* focus alone is fine */ }
        }
        return client.focus()
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(target)
    return undefined
  })())
})

// Browsers may rotate/expire a subscription. Re-subscribe with the same
// applicationServerKey where possible and tell open pages so the app can
// persist the new endpoint to push_subscriptions (own-row RLS) — the worker
// itself has no auth token and must not write care data unauthenticated.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    let subscription = null
    try {
      const key = e.oldSubscription && e.oldSubscription.options
        ? e.oldSubscription.options.applicationServerKey
        : null
      if (key) {
        subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        })
      }
    } catch { /* page-side re-subscribe on next visit is the fallback */ }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      client.postMessage({
        type: 'push-subscription-changed',
        subscription: subscription ? subscription.toJSON() : null,
      })
    }
  })())
})
