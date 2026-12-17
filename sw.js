// Service worker: síť první, při výpadku cache. Při každém vydání zvyš CACHE.
const CACHE = 'denni-plan-v8';
const ASSETS = ['./', './index.html', './app.js', './style.css', './vendor/htm-preact.js', './data.js', './manifest.webmanifest',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' – vždy čerstvé soubory ze serveru, ne z HTTP cache prohlížeče (GitHub Pages ji drží 10 min).
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Síť první, ale při slabém signálu nečekej: po 3 s vrať uloženou verzi a novou dotáhni na pozadí.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const net = fetch(req, { cache: 'no-cache' }).then((res) => { // ověř u serveru, jestli není novější verze
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  });
  const cached = () => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
  e.waitUntil(net.catch(() => {}));
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const give = (r) => { if (!done && r) { done = true; resolve(r); } };
    const t = setTimeout(() => cached().then(give), 3000);
    net.then((r) => { clearTimeout(t); give(r); }, () => { clearTimeout(t); cached().then((r) => give(r || Response.error())); });
  }));
});
