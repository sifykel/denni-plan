// Service worker: síť první, při výpadku cache. Při každém vydání zvyš CACHE.
const CACHE = 'denni-plan-v34';
const ASSETS = ['./', './index.html', './start.js?v=34', './vault.js?v=34', './device.js', './app.js?v=34', './views.js?v=34', './breath.js?v=29', './breath-score.js', './motion.js', './trainer.js', './vendor/icons.js?v=29',
  './recordings.js', './speech.js?v=32', './morning.js', './morning-ui.js?v=32', './guided.js?v=31', './training.js', './progress.js', './progress-chart.js', './progress-ui.js', './progress.css?v=32', './workout.js', './workout-ui.js?v=32', './assets/morning-water.webp', './assets/morning-tea.webp', './assets/coach.webp', './assets/olyl-full.mp3?v=24', './assets/olyl-short.mp3',
  './assets/les.mp3', './assets/ptaci.mp3', './assets/dest.mp3',
  './assets/poses-arms.webp', './assets/poses-hips.webp', './assets/poses-cat.webp',
  './assets/poses-squat.webp', './assets/poses-pushup.webp', './assets/poses-hold.webp',
  './assets/one-life.jpg', './assets/sunrise.webp', './style.css?v=olyl34', './vendor/htm-preact.js', './plan.js', './manifest.webmanifest?v=olyl25',
  './apple-touch-icon.png', './icons/olyl-sunrise-180.png',
  './icons/icon-192.png?v=olyl25', './icons/icon-512.png?v=olyl25', './icons/icon-maskable-512.png?v=olyl25'];

self.addEventListener('install', (e) => {
  // cache: 'reload' – vždy čerstvé soubory ze serveru, ne z HTTP cache prohlížeče (GitHub Pages ji drží 10 min).
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (!/^denni-plan-v\d+$/.test(name) || name===CACHE) continue;
      const old=await caches.open(name);
      // Do prvního odemčení ponech z dřívější instalace pouze lokální zdroj
      // rozvrhu. Nová PWA ho nesmí vracet jako odpověď na webový požadavek.
      const legacy=new URL('./data.js',self.registration.scope).href;
      if (Number(name.split('-v')[1])<=28 && await old.match(legacy)) {
        for (const req of await old.keys()) if (req.url!==legacy && req.url!==new URL('./views.js',self.registration.scope).href) await old.delete(req);
      } else await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
// Síť první, ale při slabém signálu nečekej: po 3 s vrať uloženou verzi a novou dotáhni na pozadí.
// Safari zjišťuje délku a přeskakuje v MP3 pomocí Range. V cache leží
// vždy celá stopa, odpovědi 206 skládáme až při čtení.
async function audioResponse(req) {
  const cache = await caches.open(CACHE);
  const whole = await cache.match(req.url);
  if (!whole) return fetch(req);
  const range = req.headers.get('range');
  if (!range) return whole;
  const parts = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!parts || (!parts[1] && !parts[2])) return whole;
  const audio = await whole.blob();
  const size = audio.size;
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
  const end = parts[1] && parts[2] ? Math.min(Number(parts[2]), size - 1) : size - 1;
  if (start > end || start >= size) {
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */'+size}});
  }
  return new Response(audio.slice(start,end+1), {status:206, headers:{
    'Accept-Ranges':'bytes', 'Content-Type':'audio/mpeg',
    'Content-Range':'bytes '+start+'-'+end+'/'+size, 'Content-Length':String(end-start+1)
  }});
}
// Vedle běžného načtení stránky nemá OLYL žádné serverové API.
// Pro požadavky z kódu povol jen přesné adresy zvuků z offline seznamu.
const audioURLs=new Set(ASSETS.filter(p=>p.includes('.mp3')).map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const deny=()=>e.respondWith(new Response('',{status:403}));
  if (req.method!=='GET' || !req.url.startsWith(self.registration.scope) || new URL(req.url).origin!==location.origin) return deny();
  const path = new URL(req.url).pathname;
  if (/\/(data\.js|pripominky\.ics)$/.test(path)) {
    e.respondWith(new Response('',{status:410})); return;
  }
  if (audioURLs.has(req.url)) {
    // Safari potřebuje Range. Ostatní hlavičky, cookies ani přesměrování nepovoluj.
    const range=req.headers.get('range');
    const headers=range && /^bytes=\d*-\d*$/i.test(range) ? {Range:range} : {};
    e.respondWith(audioResponse(new Request(req.url,{headers,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})));
    return;
  }
  if (req.destination==='' || req.destination==='audio') return deny();
  // Při instalaci se všechny ukázky uloží do nové verze cache.
  // Při změně cviku je ukaž hned i na slabém připojení.
  if (req.url.startsWith(self.registration.scope + 'assets/') && req.url.endsWith('.webp') && !req.headers?.has('range')) {
    e.respondWith(caches.match(req, { cacheName: CACHE }).then((hit) => hit || fetch(req)));
    return;
  }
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
