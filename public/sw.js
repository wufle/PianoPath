// PianoPath service worker: lets the installed app open without the internet.
// Pages and code: fresh from the network when online, the saved copy when not.
// Sounds, voices and fonts: the saved copy straight away (they are big), and
// checked for a newer copy in the background once per run.
const APP = 'pianopath-app-v1';
const SOUNDS = 'pianopath-sounds-v1';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const refreshed = new Set();

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP)
      .then((c) => c.addAll(['./', './manifest.webmanifest', './icons/icon-192.png']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== APP && k !== SOUNDS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isSound(url) {
  return /\/(samples|voice)\/.+\.(mp3|ogg|wav|m4a|flac)$/.test(url.pathname) || FONT_HOSTS.includes(url.hostname);
}

async function savedFirst(request) {
  const cache = await caches.open(SOUNDS);
  const fetchAndSave = () =>
    fetch(request).then((res) => {
      if (res.ok || res.type === 'opaque') void cache.put(request, res.clone());
      return res;
    });
  const saved = await cache.match(request);
  if (!saved) return fetchAndSave();
  if (!refreshed.has(request.url)) {
    refreshed.add(request.url);
    fetchAndSave().catch(() => {});
  }
  return saved;
}

async function networkFirst(request) {
  const cache = await caches.open(APP);
  try {
    const res = await fetch(request);
    if (res.ok) void cache.put(request, res.clone());
    return res;
  } catch (err) {
    const saved = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (saved) return saved;
    if (request.mode === 'navigate') {
      const home = await cache.match('./');
      if (home) return home;
    }
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  const sameSite = url.origin === self.location.origin;
  if (!sameSite && !FONT_HOSTS.includes(url.hostname)) return;
  if (sameSite && url.pathname.includes('/api/')) return; // the save file is never cached
  event.respondWith(isSound(url) ? savedFirst(request) : networkFirst(request));
});
