/* Athletics Pro — service worker (RONDA 4.1: cache v4-1).
   Cache SOLO de los archivos locales de la app. Firebase, los CDN
   (Tailwind, Chart.js, Lucide, Google Fonts) y cualquier otra peticion
   pasan siempre por la red: nunca se cachea autenticacion ni datos. */
const CACHE = 'athletics-pro-v4-1';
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
    // RONDA 4.1 (bug 8): las navegaciones (incluida la raiz /) sirven
    // siempre el shell cacheado; nunca se cachea una respuesta de error.
    if (event.request.mode === 'navigate') {
        event.respondWith(
            caches.match('./Index.html').then((cached) =>
                cached || fetch(event.request).then((resp) => {
                    if (resp.ok) {
                        const copy = resp.clone();
                        caches.open(CACHE).then((cache) => cache.put('./Index.html', copy));
                    }
                    return resp;
                }).catch(() => caches.match('./Index.html'))
            )
        );
        return;
    }
    const isLocal = url.origin === self.location.origin &&
        LOCAL_FILES.some((f) => url.pathname.endsWith(f.replace('./', '')));
    if (!isLocal) return; // Firebase / CDN / resto: red, sin cache.
    event.respondWith(
        caches.match(event.request).then((cached) =>
            cached || fetch(event.request).then((resp) => {
                if (resp.ok) {
                    const copy = resp.clone();
                    caches.open(CACHE).then((cache) => cache.put(event.request, copy));
                }
                return resp;
            }).catch(() => caches.match('./Index.html'))
        )
    );
});
