/* Athletics Pro — service worker (MEJORA-V2).
   Cache SOLO de los archivos locales de la app. Firebase, los CDN
   (Tailwind, Chart.js, Lucide, Google Fonts) y cualquier otra peticion
   pasan siempre por la red: nunca se cachea autenticacion ni datos. */
const CACHE = 'athletics-pro-v2';
const LOCAL_FILES = ['./Index.html', './app.js', './styles.css', './manifest.json'];

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(LOCAL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(caches.keys().then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    const isLocal = url.origin === self.location.origin &&
        LOCAL_FILES.some((f) => url.pathname.endsWith(f.replace('./', '')));
    if (!isLocal) return; // Firebase / CDN / resto: red, sin cache.
    event.respondWith(
        caches.match(event.request).then((cached) =>
            cached || fetch(event.request).then((resp) => {
                const copy = resp.clone();
                caches.open(CACHE).then((cache) => cache.put(event.request, copy));
                return resp;
            }).catch(() => caches.match('./Index.html'))
        )
    );
});
