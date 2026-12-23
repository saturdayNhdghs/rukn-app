// Always try the newest app first (so updates show at once); fall back to the saved copy when offline or slow.
const CACHE = 'rukn-v60';
const SHELL = ['./', 'index.html', 'app.js', 'studio.js', 'studio3d.js', 'sealbox.js', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => r.ok && c.put(u, r)).catch(() => 0)))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const net = fetch(e.request, { cache: 'no-store' }).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    const slow = new Promise(res => setTimeout(res, 2500));
    try {
      const r = await Promise.race([net, slow]);
      if (r) return r;
    } catch (_) {}
    const hit = await cache.match(e.request, { ignoreSearch: true });
    return hit || net.catch(() => cache.match('index.html'));
  }));
});
