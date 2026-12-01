/* Service Worker — متابع حفظ القرآن (يعمل بدون إنترنت) */
const VER = 'v1';
const SHELL = 'quran-shell-' + VER;
const AUDIO = 'quran-audio-v1';   // يملؤه addon.js ولا يُحذف عند التحديث
const DATA  = 'quran-data-v1';
const AUDIO_RE = /mp3quran\.net\/.+\.mp3$/i;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c =>
    Promise.all(['./', 'index.html', 'addon.js'].map(u => c.add(u).catch(() => {})))
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith('quran-shell-') && k !== SHELL).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

async function serveAudio(req) {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(req.url);
  if (!hit) return fetch(req);
  const blob = await hit.blob(), size = blob.size;
  const type = hit.headers.get('content-type') || 'audio/mpeg';
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes' };
  if (!m) return new Response(blob, { status: 200, headers: { ...base, 'Content-Length': size } });
  let s, e;
  if (m[1] === '') { s = Math.max(0, size - +m[2]); e = size - 1; }
  else { s = +m[1]; e = m[2] ? Math.min(+m[2], size - 1) : size - 1; }
  if (s >= size) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  return new Response(blob.slice(s, e + 1), { status: 206,
    headers: { ...base, 'Content-Range': `bytes ${s}-${e}/${size}`, 'Content-Length': e - s + 1 } });
}

async function networkFirst(req, name, opts) {
  const cache = await caches.open(name);
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, opts);
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || Response.error();
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (AUDIO_RE.test(req.url)) { e.respondWith(serveAudio(req)); return; }

  if (url.hostname === 'api.alquran.cloud') { e.respondWith(networkFirst(req, DATA)); return; }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(staleWhileRevalidate(req, DATA)); return;
  }

  if (url.origin === location.origin) {
    if (req.mode === 'navigate') {
      e.respondWith(networkFirst(req, SHELL, { ignoreSearch: true })
        .catch(() => caches.match('./', { ignoreSearch: true }).then(r => r || caches.match('index.html', { ignoreSearch: true }))));
    } else {
      e.respondWith(staleWhileRevalidate(req, SHELL));
    }
  }
});
