// ══════════════════════════════════════════════════════
// SERVICE WORKER — Sable Láser PWA
// Estrategia: Cache-First para assets estáticos
// ══════════════════════════════════════════════════════

const CACHE_NAME    = 'sable-laser-v1';
const CACHE_TIMEOUT = 5000; // ms antes de caer a red

// Recursos a pre-cachear en la instalación
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  // Fuentes de Google (se cachean en tiempo de ejecución)
];

// ── INSTALL: pre-cachear assets esenciales ──────────────
self.addEventListener('install', event => {
  console.log('[SW] Instalando v1...');
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(PRECACHE_ASSETS);
    }).then(() => {
      console.log('[SW] Pre-caché completado');
      return self.skipWaiting(); // Activar inmediatamente
    })
  );
});

// ── ACTIVATE: limpiar caches antiguas ───────────────────
self.addEventListener('activate', event => {
  console.log('[SW] Activado');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => {
            console.log('[SW] Eliminando caché antigua:', key);
            return caches.delete(key);
          })
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH: Cache-First con fallback a red ───────────────
self.addEventListener('fetch', event => {
  // Ignorar peticiones no-GET y extensiones de Chrome
  if (event.request.method !== 'GET') return;
  if (event.request.url.startsWith('chrome-extension://')) return;
  // Ignorar peticiones BLE / API externas (solo cachear assets locales)
  if (!event.request.url.startsWith(self.location.origin)) {
    // Para fuentes de Google: red primero, caché de respaldo
    if (event.request.url.includes('fonts.googleapis.com') ||
        event.request.url.includes('fonts.gstatic.com')) {
      event.respondWith(
        fetch(event.request)
          .then(response => {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
            return response;
          })
          .catch(() => caches.match(event.request))
      );
    }
    return;
  }

  // Assets locales: caché primero, red como respaldo
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(response => {
        // Cachear la respuesta válida
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Sin red y sin caché → fallback a index.html
        if (event.request.destination === 'document') {
          return caches.match('./index.html');
        }
      });
    })
  );
});

// ── MENSAJE: forzar actualización desde la UI ───────────
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
