const CACHE_NAME = 'bilim-yoli-v2';
const RUNTIME_CACHE = 'bilim-yoli-runtime-v2';
const CORE_ASSETS = [
    './index.html', './index.js', './manifest.json', './icon-192.png', './icon-512.png',
    'https://cdn.tailwindcss.com',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => { })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== RUNTIME_CACHE).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

// Network-first for the app shell (so updates are picked up quickly when online),
// falling back to cache when offline. Everything else (fonts, CDN libs, images)
// uses cache-first with a runtime cache so the app keeps working with no connection
// once assets have been visited once.
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    const isAppShell = url.origin === self.location.origin &&
        (url.pathname.endsWith('/') || url.pathname.endsWith('index.html') || url.pathname.endsWith('index.js'));

    if (isAppShell) {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => { });
                    return response;
                })
                .catch(() => caches.match(event.request))
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then((cached) => {
            if (cached) return cached;
            return fetch(event.request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(RUNTIME_CACHE).then((cache) => cache.put(event.request, copy)).catch(() => { });
                    return response;
                })
                .catch(() => cached);
        })
    );
});

// Lets the page ask the SW to pre-cache a URL it just fetched (used for offline
// video/topic assets referenced dynamically).
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'CACHE_URLS' && Array.isArray(event.data.urls)) {
        caches.open(RUNTIME_CACHE).then((cache) => cache.addAll(event.data.urls)).catch(() => { });
    }
});