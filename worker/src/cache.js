const PUBLIC_FOODS_CACHE_TTL_SECONDS = 300; // 5 minutes at Edge (always purged immediately on Admin writes)

function getCanonicalCacheRequest(requestUrl) {
  const url = new URL(requestUrl);
  return new Request(`${url.origin}/api/foods`, { method: 'GET' });
}

function isLocalMode(env) {
  return String(env?.APP_ENV || '').toLowerCase() === 'local';
}

export async function getCachedPublicFoods(request, env) {
  if (isLocalMode(env) || typeof caches === 'undefined' || !caches.default) {
    return null;
  }
  try {
    const cacheKey = getCanonicalCacheRequest(request.url);
    return await caches.default.match(cacheKey);
  } catch {
    return null;
  }
}

export async function putCachedPublicFoods(request, env, response) {
  if (isLocalMode(env) || typeof caches === 'undefined' || !caches.default) {
    return;
  }
  try {
    const cacheKey = getCanonicalCacheRequest(request.url);
    const toStore = new Response(response.clone().body, response);
    toStore.headers.set('Cache-Control', `public, max-age=60, s-maxage=${PUBLIC_FOODS_CACHE_TTL_SECONDS}`);
    await caches.default.put(cacheKey, toStore);
  } catch {
    // ignore cache write errors
  }
}

export async function purgePublicFoodsCache(requestUrl, env) {
  if (typeof caches === 'undefined' || !caches.default) {
    return false;
  }
  try {
    const cacheKey = getCanonicalCacheRequest(requestUrl);
    return await caches.default.delete(cacheKey);
  } catch {
    return false;
  }
}
