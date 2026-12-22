/* Simple offline-first service worker for Workout Log (GitHub Pages friendly) */
const VERSION = 'v1.2.3';
const CACHE_NAME = 'workout-log-' + VERSION;
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/db.js',
  './js/state.js',
  './js/i18n.js',
  './js/ui.js',
  './js/timer.js',
  './js/exercises.js',
  './js/anatomy.js',
  './js/data/exercises.js',
  './js/data/aliases.js',
  './icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // cache app shell; ignore failures for individual items
    await Promise.allSettled(APP_SHELL.map(url => cache.add(url).catch(()=>{})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('workout-log-') && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Only handle same-origin and the exercise images from GitHub raw
  const isSameOrigin = url.origin === self.location.origin;
  const isExerciseImage = url.origin === 'https://raw.githubusercontent.com' && (url.pathname.startsWith('/yuhonas/free-exercise-db/') || url.pathname.startsWith('/hasaneyldrm/exercises-dataset/'));

  if (!isSameOrigin && !isExerciseImage) return;

  // App shell / static assets: cache-first, then network
  if (isSameOrigin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) {
        // update in background
        event.waitUntil(fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
        }).catch(()=>{}));
        return cached;
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      } catch (err) {
        // fallback to index for navigation
        if (req.mode === 'navigate') {
          const fallback = await cache.match('./index.html');
          if (fallback) return fallback;
        }
        throw err;
      }
    })());
    return;
  }

  // Exercise images: cache-first (they don't change), fallback to network
  if (isExerciseImage) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
  }
});




