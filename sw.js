importScripts('./js/version.js');

const {
  STATIC_CACHE_NAME: CACHE_NAME,
  IMAGE_CACHE_NAME,
  API_CACHE_NAME = 'an-gi-api-v1',
} = self.AN_GI_VERSIONS;

const MAX_CACHED_IMAGES = 150;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  '/media/logo.svg',
  '/media/mascot-chef.svg',
  './js/version.js',
  './js/icons.js',
  './js/app.js',
  './js/filter.js',
  './js/foodData.js',
  './js/foodVisuals.js',
  './js/historyUtils.js',
  './js/mealPeriods.js',
  './js/reactionData.js',
  './js/ReactionEngine.js',
  './js/recommendationEngine.js',
  './js/storage.js',
  './js/tinder.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const activeCaches = new Set([CACHE_NAME, IMAGE_CACHE_NAME, API_CACHE_NAME]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !activeCaches.has(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache Admin UI or Admin APIs — always Network-Only
  if (
    url.pathname === '/admin'
    || url.pathname.startsWith('/admin/')
    || url.pathname.startsWith('/api/admin/')
  ) {
    return;
  }

  // Public foods API — Network-First with offline cache fallback
  if (url.pathname === '/api/foods') {
    event.respondWith(handlePublicFoodsRequest(event.request));
    return;
  }

  if (url.pathname.startsWith('/media/foods/') || url.pathname.includes('/assets/foods/')) {
    event.respondWith(handleFoodImageRequest(event.request));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }

        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return response;
      });
    })
  );
});

async function handlePublicFoodsRequest(request) {
  const cache = await caches.open(API_CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.status === 200) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

async function handleFoodImageRequest(request) {
  const cache = await caches.open(IMAGE_CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.status === 200 && response.type === 'basic') {
    await cache.put(request, response.clone());
    trimImageCache(cache);
  }
  return response;
}

async function trimImageCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_CACHED_IMAGES) return;

  const excess = keys.length - MAX_CACHED_IMAGES;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}
