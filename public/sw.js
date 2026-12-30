// Newest version first; the saved copy only when the network is missing or slow.
// Other games share this address, so only this game's own cache is ever touched.
const CACHE = 'wyrmlight-1', FILES = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-mask.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || r.url.includes('version.json')) return;
  const page = r.mode === 'navigate', key = page ? './' : r;
  const fresh = fetch(page ? new Request(r.url, { cache: 'no-cache' }) : r).then(async a => { if (a.ok) await (await caches.open(CACHE)).put(key, a.clone()); return a; });
  e.waitUntil(fresh.catch(() => {}));
  const kept = async () => (await caches.open(CACHE)).match(key);
  e.respondWith((async () => { const slow = new Promise(f => setTimeout(f, 5000)).then(kept); const a = await Promise.race([fresh.catch(() => null), slow]); return a || (await kept()) || fresh; })());
});
