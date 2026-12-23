const CACHE_NAME = 'an-gi-static-v14';
const IMAGE_CACHE_NAME = 'an-gi-images-v1';
const MAX_CACHED_IMAGES = 150;
const NETWORK_TIMEOUT_MS = 2500;

const ICON_ASSETS = [
  'cat-annhe',
  'cat-anno',
  'cat-anvat',
  'cat-douong',
  'meal-breakfast',
  'meal-dinner',
  'meal-late-night',
  'meal-lunch',
  'mood-celebrate',
  'mood-cheer',
  'mood-chill',
  'mood-crying',
  'mood-dead',
  'mood-delicious',
  'mood-determined',
  'mood-drool',
  'mood-excited',
  'mood-facepalm',
  'mood-grin',
  'mood-happy',
  'mood-joy',
  'mood-love',
  'mood-nervous',
  'mood-ready',
  'mood-rofl',
  'mood-sad',
  'mood-smirk',
  'mood-spot-on',
  'mood-thinking',
  'mood-victory',
  'mood-worried',
  'mood-yummy-bowl',
  'sub-any-meal',
  'sub-bread',
  'sub-broth',
  'sub-coffee',
  'sub-dimsum',
  'sub-fried',
  'sub-grilled-snack',
  'sub-grilled',
  'sub-healthy',
  'sub-hotpot',
  'sub-juice',
  'sub-light',
  'sub-milk-tea',
  'sub-mixed',
  'sub-noodle',
  'sub-refresh',
  'sub-rice',
  'sub-smoothie',
  'sub-spicy',
  'sub-sweet',
  'ui-back',
  'ui-calendar',
  'ui-check',
  'ui-close-x',
  'ui-close',
  'ui-dice',
  'ui-empty-plate',
  'ui-history',
  'ui-party',
  'ui-rocket',
  'ui-sparkle',
  'ui-theme-moon',
  'ui-theme-sun',
  'ui-thumbs-up',
  'ui-trash',
].map((name) => `./assets/icons/${name}.svg`);

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './assets/logo.svg',
  './assets/mascot-chef.svg',
  ...ICON_ASSETS,
  './js/app.js',
  './js/filter.js',
  './js/foodData.js',
  './js/foodVisuals.js',
  './js/historyUtils.js',
  './js/icons.js',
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
  const activeCaches = new Set([CACHE_NAME, IMAGE_CACHE_NAME]);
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

  if (url.pathname.includes('/assets/foods/')) {
    event.respondWith(handleFoodImageRequest(event.request));
    return;
  }

  const isCodeAsset =
    event.request.mode === 'navigate'
    || /\.(?:html|js|css|json)$/i.test(url.pathname)
    || url.pathname.endsWith('/');

  if (isCodeAsset) {
    event.respondWith(handleNetworkFirst(event.request));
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

async function handleNetworkFirst(request) {
  const cached = await caches.match(request);

  const networkPromise = fetch(new Request(request, { cache: 'no-cache' })).then(async (response) => {
    if (response && response.status === 200 && response.type === 'basic') {
      const copy = response.clone();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, copy);
    }
    return response;
  });

  if (!cached) {
    return networkPromise;
  }

  let timerId = 0;
  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => resolve(cached), NETWORK_TIMEOUT_MS);
  });

  try {
    return await Promise.race([
      networkPromise.catch(() => cached),
      timeoutPromise,
    ]);
  } finally {
    clearTimeout(timerId);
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
