const CACHE_PREFIX = 'lifepacs-cache-';
const CACHE_NAME = 'lifepacs-cache-v46';

const APP_SHELL = [
    './',
    './index.html',
    './account-crypto.js?v=1',
    './manifest.webmanifest',
    './icons/icon.svg',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/apple-touch-icon.png'
];

// Hosts dinâmicos (Firebase, APIs de cotações e RSS) nunca devem ser interceptados pelo cache offline
const BYPASS_HOSTS = [
    'firestore.googleapis.com',
    'identitytoolkit.googleapis.com',
    'securetoken.googleapis.com',
    'firebase.googleapis.com',
    'firebaseinstallations.googleapis.com',
    'firebaseapp.com',
    'apis.google.com',
    'cloudfunctions.net',
    'web.app',
    'brapi.dev',
    'api.rss2json.com',
    'query1.finance.yahoo.com',
    'query2.finance.yahoo.com',
    'generativelanguage.googleapis.com',
    'api.openalex.org',
    'api.crossref.org',
    'pt.wikipedia.org',
    'eutils.ncbi.nlm.nih.gov',
    'docs.google.com',
    'sheets.googleapis.com',
    'script.google.com',
    'script.googleusercontent.com',
    'api.open-meteo.com',
    'geocoding-api.open-meteo.com',
    'get.geojs.io',
    'api.bigdatacloud.net',
    'api.allorigins.win',
    'economia.awesomeapi.com.br',
    'api.frankfurter.app',
    'open.er-api.com',
    'api.bcb.gov.br'
];

// CDNs de assets estáticos (CSS, ícones, fontes, Chart.js) elegíveis para cache stale-while-revalidate
const CACHEABLE_CDN_HOSTS = [
    'cdn.tailwindcss.com',
    'cdn.jsdelivr.net',
    'cdnjs.cloudflare.com',
    'fonts.googleapis.com',
    'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    let url;
    try {
        url = new URL(req.url);
    } catch {
        return;
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    if (BYPASS_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) {
        return;
    }

    // 1. Navegação (HTML): Network-first para pegar atualizações rápido, com fallback offline
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
                    }
                    return res;
                })
                .catch(() => caches.match('./index.html'))
        );
        return;
    }

    // 2. Arquivos locais e CDNs estáticos: Stale-while-revalidate
    const isSameOrigin = url.origin === self.location.origin;
    const isStaticCdn = CACHEABLE_CDN_HOSTS.includes(url.hostname);

    if (isSameOrigin || isStaticCdn) {
        event.respondWith(
            caches.open(CACHE_NAME).then((cache) =>
                cache.match(req).then((cached) => {
                    const networkPromise = fetch(req)
                        .then((res) => {
                            if (res && (res.status === 200 || res.type === 'opaque')) {
                                cache.put(req, res.clone());
                            }
                            return res;
                        })
                        .catch(() => cached);

                    return cached || networkPromise;
                })
            )
        );
    }
});

// Clique em notificação local do PWA: foca a janela aberta na aba certa ou abre o app
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetTab = (event.notification && event.notification.data && event.notification.data.tab) || 'overview';
    const targetUrl = `./index.html?tab=${encodeURIComponent(targetTab)}`;

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if (client.url && client.url.includes('/LIFEPACS/') && 'focus' in client) {
                    client.postMessage({ type: 'OPEN_TAB', tab: targetTab });
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
            return null;
        })
    );
});
