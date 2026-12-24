/* Athletics Pro — service worker.
   RONDA 4.6: cache v4-6 y estrategia NETWORK-FIRST para los archivos
   locales (antes, 4.1, era cache-first y las navegaciones servian siempre
   el Index.html cacheado: el movil de Victor seguia sirviendo el app.js
   viejo aunque GitHub ya tuviera la 4.5).
   REGLA PARA CADA RONDA FUTURA: subir la version de CACHE aqui (v4-7,
   v4-8...) y la marca APP_VERSION de app.js; si no, el movil puede
   seguir sirviendo la version anterior aunque el codigo nuevo este en
   GitHub. El SW nuevo se activa sin esperar (skipWaiting + clients.claim)
   y la app recarga sola al tomar el control el SW nuevo (ver Index.html).
   Cache SOLO de los archivos locales de la app. Firebase, los CDN
   (Tailwind, Chart.js, Lucide, Google Fonts) y cualquier otra peticion
   pasan siempre por la red: nunca se cachea autenticacion ni datos. */
const CACHE = 'athletics-pro-v4-33';
const LOCAL_FILES = ['./index.html', './app.js?v=4.33', './styles.css?v=4.33', './manifest.json', './icon.svg'];
// Carga diferida: no se precachea, pero una vez pedido queda en cache.
const LAZY_FILES = ['./antropometria-guias.js', './rank-body.js', './technique-squat.js', './technique-bench.js', './technique-remo.js', './technique-dominadas.js', './technique-press-militar.js', './technique-peso-muerto.js', './technique-bulgara.js', './technique-elevaciones-laterales.js', './technique-extension-triceps.js', './technique-hip-thrust.js', './technique-prensa-piernas.js', './technique-plancha.js', './technique-jalon-pecho.js', './technique-curl-biceps.js', './technique-fondos.js', './technique-face-pull.js', './technique-curl-martillo.js', './technique-extension-cuadriceps.js', './technique-peso-muerto-rumano.js', './technique-press-frances.js', './technique-curl-femoral.js', './technique-zancadas.js', './technique-press-mancuernas.js', './technique-remo-polea.js', './technique-plancha-lateral.js', './technique-crunch.js', './technique-abductores.js', './technique-aductores.js', './technique-powerclean.js', './technique-gemelos.js', './technique-tiron-corto.js', './technique-aperturas.js', './technique-hollow-hold.js', './technique-rueda-abdominal.js', './technique-kettlebell-swing.js', './technique-burpees.js', './technique-arranque.js', './guia-jabalina.js', './guia-velocidad.js', './guia-vallas.js', './guia-medio-fondo.js', './guia-marcha.js', './guia-longitud.js', './guia-triple.js', './guia-altura.js', './guia-pertiga.js', './guia-peso.js', './guia-disco.js', './guia-martillo.js'];
const REST_NOTIF_TAG = 'athletics-pro-rest';

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(LOCAL_FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(caches.keys().then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim()));
});

// RONDA 4.6: network-first con fallback a cache. Se intenta la red
// primero; solo se guarda en cache una respuesta OK (nunca un error:
// un 404/500 cacheado dejaria la app rota hasta la siguiente ronda).
// Sin red, la app sigue funcionando con la ultima version cacheada.
async function networkFirst(request, cacheKey) {
    try {
        // 4.19: no-store para saltar la cache HTTP de Pages (10 min):
        // sin esto, network-first podia servir el app.js de la ronda
        // anterior mezclado con el index nuevo.
        const resp = await fetch(request, { cache: 'no-store' });
        if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE).then((cache) => cache.put(cacheKey, copy)).catch(() => {});
        }
        return resp;
    } catch (e) {
        const cached = await caches.match(cacheKey);
        if (cached) return cached;
        throw e;
    }
}

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    if (event.request.mode === 'navigate') {
        event.respondWith(networkFirst(event.request, './index.html').catch(() => caches.match('./index.html')));
        return;
    }
    const isLocal = url.origin === self.location.origin &&
        LOCAL_FILES.concat(LAZY_FILES).some((f) => url.pathname.endsWith(f.replace('./', '').split('?')[0]));
    if (!isLocal) return; // Firebase / CDN / resto: red, sin cache.
    event.respondWith(networkFirst(event.request, event.request));
});

// RONDA 4.6: mensajes de la app para la notificacion de descanso.
// 'rest-notify' {remaining, exercise, paused} -> notificacion con el
// tiempo restante (mismo tag: reemplaza la anterior).
// 'rest-done' {exercise} -> aviso de fin. 'rest-clear' -> cerrarla.
self.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'skip-waiting') { self.skipWaiting(); return; }
    if (data.type === 'rest-clear') {
        event.waitUntil(self.registration.getNotifications({ tag: REST_NOTIF_TAG })
            .then((list) => list.forEach((n) => n.close())));
        return;
    }
    if (data.type === 'rest-done') {
        event.waitUntil(self.registration.showNotification('¡Descanso terminado!', {
            tag: REST_NOTIF_TAG, icon: './icon.svg', badge: './icon.svg',
            body: `Siguiente serie de ${data.exercise || 'Descanso'}`,
            requireInteraction: true, renotify: true, vibrate: [200, 100, 200]
        }));
        return;
    }
    if (data.type === 'rest-notify') {
        const rem = Math.max(0, Math.round(data.remaining || 0));
        const mmss = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
        event.waitUntil(self.registration.showNotification(
            data.paused ? `Descanso en pausa: ${mmss}` : `Descanso: ${mmss} restantes`,
            { tag: REST_NOTIF_TAG, icon: './icon.svg', badge: './icon.svg', body: `${data.exercise || 'Descanso'} · la cuenta exacta está en la app`, silent: true }
        ));
    }
});

// Tocar la notificacion abre (o trae al frente) la app.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
        for (const client of list) {
            if ('focus' in client) return client.focus();
        }
        return clients.openWindow('./index.html');
    }));
});

// Cerrar la notificacion a mano no hace nada mas: la barra de la app
// sigue contando; al terminar, el aviso de fin vuelve a aparecer.
self.addEventListener('notificationclose', () => {});
