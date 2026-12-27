import { AI_STYLE_PRESETS, generateDishImage } from './aiImage.js';
import {
  authenticateAdmin,
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  changeAdminPassword,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionToken,
  getClientIp,
  recordLoginFailure,
  requireAdmin,
} from './auth.js';
import {
  getCachedPublicFoods,
  purgePublicFoodsCache,
  putCachedPublicFoods,
} from './cache.js';
import {
  createFood,
  deleteFood,
  findSimilarFoodsInDb,
  getFoodById,
  getHealthReport,
  getPublicFoods,
  getUsedImagesMap,
  HttpError,
  listAdminFoods,
  listAuditLogs,
  setFoodStatus,
  updateFood,
  writeAuditLog,
} from './foodsRepo.js';
import {
  cleanupUnusedR2FoodImage,
  handleAdminUploadImage,
  handleMediaRequest,
  listR2FoodImages,
} from './media.js';
import { validateFoodInput } from './validators.js';

const MAX_JSON_BODY_BYTES = 64 * 1024;

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      ...extraHeaders,
    },
  });
}

function adminNoStoreHeaders(extra = {}) {
  return {
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Frame-Options': 'DENY',
    ...extra,
  };
}

async function readJsonBody(request) {
  const contentLength = Number.parseInt(request.headers.get('Content-Length') || '0', 10);
  if (contentLength > MAX_JSON_BODY_BYTES) {
    throw new HttpError(413, 'Dữ liệu gửi lên vượt quá giới hạn cho phép.');
  }

  let text = '';
  try {
    text = await request.text();
  } catch {
    throw new HttpError(400, 'Không thể đọc nội dung request.');
  }

  if (text.length > MAX_JSON_BODY_BYTES) {
    throw new HttpError(413, 'Dữ liệu gửi lên vượt quá giới hạn cho phép.');
  }

  if (!text.trim()) return {};

  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Not an object');
    }
    return parsed;
  } catch {
    throw new HttpError(400, 'Body JSON không hợp lệ.');
  }
}

function parseFoodId(raw) {
  if (!/^\d+$/.test(String(raw || ''))) {
    throw new HttpError(400, 'ID món ăn không hợp lệ.');
  }
  const id = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(400, 'ID món ăn không hợp lệ.');
  }
  return id;
}

async function handlePublicFoods(request, env, ctx) {
  const cached = await getCachedPublicFoods(request, env);
  if (cached) {
    const ifNoneMatch = request.headers.get('If-None-Match');
    const cachedEtag = cached.headers.get('ETag');
    if (ifNoneMatch && cachedEtag && ifNoneMatch === cachedEtag) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: cachedEtag,
          'Cache-Control': 'public, max-age=60',
        },
      });
    }
    return cached;
  }

  const { items, etag } = await getPublicFoods(env.DB);
  const ifNoneMatch = request.headers.get('If-None-Match');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'public, max-age=60',
      },
    });
  }

  const response = jsonResponse(items, 200, {
    ETag: etag,
    'Cache-Control': String(env.APP_ENV || '').toLowerCase() === 'local'
      ? 'no-cache'
      : 'public, max-age=60, s-maxage=300',
  });

  if (ctx?.waitUntil) {
    ctx.waitUntil(putCachedPublicFoods(request, env, response));
  } else {
    await putCachedPublicFoods(request, env, response);
  }

  return response;
}

async function handleAdminLogin(request, env) {
  const body = await readJsonBody(request);
  const username = String(body.username || '').trim();
  const password = String(body.password || '');

  if (!username || !password) {
    return jsonResponse(
      { error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' },
      400,
      adminNoStoreHeaders(),
    );
  }

  if (!String(env.SESSION_SECRET || '').trim()) {
    return jsonResponse(
      { error: 'Server chưa cấu hình SESSION_SECRET. Vui lòng kiểm tra .dev.vars hoặc Worker Secrets.' },
      500,
      adminNoStoreHeaders(),
    );
  }

  const ip = getClientIp(request);
  const rateCheck = await checkLoginRateLimit(env.DB, ip, username);
  if (rateCheck.blocked) {
    const minutes = Math.ceil(rateCheck.retryAfterSeconds / 60);
    return jsonResponse(
      {
        error: `Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau khoảng ${minutes} phút.`,
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
      429,
      adminNoStoreHeaders({ 'Retry-After': String(rateCheck.retryAfterSeconds) }),
    );
  }

  const user = await authenticateAdmin(env, username, password);
  if (!user) {
    const failure = await recordLoginFailure(env.DB, ip, username);
    if (failure.blocked) {
      const minutes = Math.ceil(failure.retryAfterSeconds / 60);
      return jsonResponse(
        {
          error: `Sai thông tin đăng nhập quá 5 lần. Tài khoản tạm khóa trong ${minutes} phút.`,
          retryAfterSeconds: failure.retryAfterSeconds,
        },
        429,
        adminNoStoreHeaders({ 'Retry-After': String(failure.retryAfterSeconds) }),
      );
    }

    return jsonResponse(
      {
        error: `Tài khoản hoặc mật khẩu không đúng (còn ${failure.remainingAttempts} lần thử).`,
        remainingAttempts: failure.remainingAttempts,
      },
      401,
      adminNoStoreHeaders(),
    );
  }

  await clearLoginRateLimit(env.DB, ip, username);
  const token = await createSessionToken(user, String(env.SESSION_SECRET).trim());
  await writeAuditLog(env.DB, user.username, 'LOGIN', null, `Đăng nhập quản trị (${ip})`);

  return jsonResponse(
    {
      authenticated: true,
      user: {
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
    },
    200,
    adminNoStoreHeaders({
      'Set-Cookie': buildSessionCookieHeader(token, request, env),
    }),
  );
}

async function handleAdminLogout(request, env) {
  return jsonResponse(
    { ok: true },
    200,
    adminNoStoreHeaders({
      'Set-Cookie': buildClearSessionCookieHeader(request, env),
    }),
  );
}

async function handleAdminChangePassword(request, env, sessionUser) {
  const body = await readJsonBody(request);
  const currentPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');

  if (!currentPassword || !newPassword) {
    return jsonResponse(
      { error: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.' },
      400,
      adminNoStoreHeaders(),
    );
  }

  if (newPassword.length < 8 || newPassword.length > 128) {
    return jsonResponse(
      { error: 'Mật khẩu mới phải từ 8 đến 128 ký tự.' },
      400,
      adminNoStoreHeaders(),
    );
  }

  if (currentPassword === newPassword) {
    return jsonResponse(
      { error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' },
      400,
      adminNoStoreHeaders(),
    );
  }

  const ip = getClientIp(request);
  const rateUser = `pwchange::${sessionUser.username}`;
  const rateCheck = await checkLoginRateLimit(env.DB, ip, rateUser);
  if (rateCheck.blocked) {
    const minutes = Math.ceil(rateCheck.retryAfterSeconds / 60);
    return jsonResponse(
      { error: `Nhập sai mật khẩu hiện tại quá nhiều lần. Vui lòng thử lại sau ${minutes} phút.` },
      429,
      adminNoStoreHeaders({ 'Retry-After': String(rateCheck.retryAfterSeconds) }),
    );
  }

  const result = await changeAdminPassword(env, sessionUser, currentPassword, newPassword);
  if (!result.ok) {
    await recordLoginFailure(env.DB, ip, rateUser);
    return jsonResponse({ error: result.error }, result.status || 400, adminNoStoreHeaders());
  }

  await clearLoginRateLimit(env.DB, ip, rateUser);
  const freshToken = await createSessionToken(result.user, String(env.SESSION_SECRET).trim());
  await writeAuditLog(env.DB, result.user.username, 'CHANGE_PASSWORD', null, 'Đổi mật khẩu quản trị thành công');

  return jsonResponse(
    { ok: true, message: 'Đổi mật khẩu thành công.' },
    200,
    adminNoStoreHeaders({
      'Set-Cookie': buildSessionCookieHeader(freshToken, request, env),
    }),
  );
}

async function handleAdminImages(request, env, url) {
  let rawImages = [];

  if (env.MEDIA_BUCKET) {
    rawImages = await listR2FoodImages(env);
  } else if (env.ASSETS) {
    try {
      const assetReq = new Request(`${url.origin}/admin/assets-index.json`, { method: 'GET' });
      const assetRes = await env.ASSETS.fetch(assetReq);
      if (assetRes.ok) {
        const indexData = await assetRes.json();
        rawImages = indexData.images || [];
      }
    } catch {
      // keep empty fallback
    }
  }

  const usedMap = await getUsedImagesMap(env.DB);
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();

  let images = rawImages.map((img) => ({
    ...img,
    usedBy: usedMap.get(img.path) || [],
  }));

  if (q) {
    images = images.filter(
      (img) => img.name.toLowerCase().includes(q)
        || img.slug.toLowerCase().includes(q)
        || img.usedBy.some((u) => u.name.toLowerCase().includes(q)),
    );
  }

  return jsonResponse(
    {
      total: images.length,
      storage: env.MEDIA_BUCKET ? 'r2' : 'assets',
      images,
    },
    200,
    adminNoStoreHeaders(),
  );
}

async function handleAdminApi(request, env, url) {
  const { pathname } = url;
  const method = request.method.toUpperCase();

  if (pathname === '/api/admin/login' && method === 'POST') {
    return handleAdminLogin(request, env);
  }

  if (pathname === '/api/admin/logout' && method === 'POST') {
    return handleAdminLogout(request, env);
  }

  const sessionUser = await requireAdmin(request, env);

  if (pathname === '/api/admin/me' && method === 'GET') {
    if (!sessionUser) {
      return jsonResponse({ authenticated: false }, 401, adminNoStoreHeaders());
    }
    return jsonResponse(
      { authenticated: true, user: sessionUser },
      200,
      adminNoStoreHeaders(),
    );
  }

  if (!sessionUser) {
    return jsonResponse(
      { error: 'Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập.' },
      401,
      adminNoStoreHeaders(),
    );
  }

  if (pathname === '/api/admin/foods' && method === 'GET') {
    const data = await listAdminFoods(env.DB, {
      q: url.searchParams.get('q') || '',
      category: url.searchParams.get('category') || '',
      style: url.searchParams.get('style') || '',
      meal: url.searchParams.get('meal') || '',
      hasImage: url.searchParams.get('hasImage') || 'all',
      status: url.searchParams.get('status') || 'active',
      sort: url.searchParams.get('sort') || 'updated_desc',
      page: url.searchParams.get('page') || '1',
      pageSize: url.searchParams.get('pageSize') || '20',
    });
    return jsonResponse(data, 200, adminNoStoreHeaders());
  }

  if (pathname === '/api/admin/foods/check-similar' && method === 'POST') {
    const body = await readJsonBody(request);
    const name = String(body.name || '').trim();
    const excludeId = body.excludeId ? parseFoodId(body.excludeId) : null;
    const result = await findSimilarFoodsInDb(env.DB, name, { excludeId, maxResults: 5 });
    return jsonResponse(result, 200, adminNoStoreHeaders());
  }

  if (pathname === '/api/admin/foods' && method === 'POST') {
    const body = await readJsonBody(request);
    const validated = validateFoodInput(body);
    if (!validated.ok) {
      return jsonResponse(
        { error: validated.errors[0], errors: validated.errors },
        400,
        adminNoStoreHeaders(),
      );
    }
    const created = await createFood(env.DB, validated.data, sessionUser.username, {
      forceCreate: Boolean(body.forceCreate),
    });
    await purgePublicFoodsCache(request.url, env);
    return jsonResponse({ item: created }, 201, adminNoStoreHeaders());
  }

  const statusMatch = pathname.match(/^\/api\/admin\/foods\/([^/]+)\/status$/);
  if (statusMatch && method === 'PATCH') {
    const id = parseFoodId(statusMatch[1]);
    const body = await readJsonBody(request);
    if (typeof body.is_active !== 'boolean') {
      throw new HttpError(400, 'Trường is_active phải là kiểu boolean (true/false).');
    }
    const updated = await setFoodStatus(env.DB, id, body.is_active, sessionUser.username);
    await purgePublicFoodsCache(request.url, env);
    return jsonResponse({ item: updated }, 200, adminNoStoreHeaders());
  }

  const itemMatch = pathname.match(/^\/api\/admin\/foods\/([^/]+)$/);
  if (itemMatch) {
    const id = parseFoodId(itemMatch[1]);

    if (method === 'GET') {
      const item = await getFoodById(env.DB, id);
      if (!item) {
        throw new HttpError(404, `Không tìm thấy món ăn ID #${id}.`);
      }
      return jsonResponse({ item }, 200, adminNoStoreHeaders());
    }

    if (method === 'PUT') {
      const body = await readJsonBody(request);
      const validated = validateFoodInput(body);
      if (!validated.ok) {
        return jsonResponse(
          { error: validated.errors[0], errors: validated.errors },
          400,
          adminNoStoreHeaders(),
        );
      }
      const before = await getFoodById(env.DB, id);
      const updated = await updateFood(env.DB, id, validated.data, sessionUser.username);
      if (before?.image && before.image !== updated?.image) {
        await cleanupUnusedR2FoodImage(env, env.DB, before.image, { excludeFoodId: id });
      }
      await purgePublicFoodsCache(request.url, env);
      return jsonResponse({ item: updated }, 200, adminNoStoreHeaders());
    }

    if (method === 'DELETE') {
      const permanent = url.searchParams.get('permanent') === '1' || url.searchParams.get('permanent') === 'true';
      const before = permanent ? await getFoodById(env.DB, id) : null;
      const result = await deleteFood(
        env.DB,
        id,
        { permanent, userRole: sessionUser.role },
        sessionUser.username,
      );
      if (permanent && before?.image) {
        await cleanupUnusedR2FoodImage(env, env.DB, before.image);
      }
      await purgePublicFoodsCache(request.url, env);
      return jsonResponse(result, 200, adminNoStoreHeaders());
    }
  }

  if (pathname === '/api/admin/upload' && method === 'POST') {
    const uploaded = await handleAdminUploadImage(request, env, sessionUser);
    return jsonResponse(uploaded, 201, adminNoStoreHeaders());
  }

  if (pathname === '/api/admin/ai-styles' && method === 'GET') {
    return jsonResponse(
      {
        styles: AI_STYLE_PRESETS.map(({ id, label, description }) => ({ id, label, description })),
      },
      200,
      adminNoStoreHeaders(),
    );
  }

  if (pathname === '/api/admin/generate-image' && method === 'POST') {
    const body = await readJsonBody(request);
    const result = await generateDishImage(env, body);
    return jsonResponse(result, 200, adminNoStoreHeaders());
  }

  if (pathname === '/api/admin/health' && method === 'GET') {
    const report = await getHealthReport(env.DB);
    return jsonResponse(report, 200, adminNoStoreHeaders());
  }

  if (pathname === '/api/admin/audit-logs' && method === 'GET') {
    const logs = await listAuditLogs(env.DB, url.searchParams.get('limit') || '40');
    return jsonResponse({ items: logs }, 200, adminNoStoreHeaders());
  }

  if (pathname === '/api/admin/images' && method === 'GET') {
    return handleAdminImages(request, env, url);
  }

  if (pathname === '/api/admin/change-password' && method === 'POST') {
    return handleAdminChangePassword(request, env, sessionUser);
  }

  if (pathname === '/api/admin/cache/purge' && method === 'POST') {
    const purged = await purgePublicFoodsCache(request.url, env);
    await writeAuditLog(env.DB, sessionUser.username, 'PURGE_CACHE', null, 'Làm mới cache /api/foods thủ công');
    return jsonResponse({ ok: true, purged }, 200, adminNoStoreHeaders());
  }

  return jsonResponse({ error: 'Endpoint không tồn tại.' }, 404, adminNoStoreHeaders());
}

async function handleAdminStatic(request, env, url) {
  if (!env.ASSETS) {
    return new Response('Assets binding not configured', { status: 500 });
  }

  // Block unauthenticated direct access to generated assets-index.json
  if (url.pathname === '/admin/assets-index.json') {
    return new Response('Not Found', { status: 404 });
  }

  let targetUrl = url.toString();
  if (url.pathname === '/admin' || url.pathname === '/admin/') {
    targetUrl = `${url.origin}/admin/index.html`;
  }

  const assetRes = await env.ASSETS.fetch(new Request(targetUrl, {
    method: request.method,
    headers: request.headers,
  }));

  const headers = new Headers(assetRes.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'same-origin');
  if (url.pathname === '/admin' || url.pathname === '/admin/' || url.pathname.endsWith('.html')) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  }

  return new Response(assetRes.body, {
    status: assetRes.status,
    statusText: assetRes.statusText,
    headers,
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    try {
      if (url.pathname === '/api/foods' && request.method.toUpperCase() === 'GET') {
        return await handlePublicFoods(request, env, ctx);
      }

      if (url.pathname.startsWith('/api/admin/')) {
        return await handleAdminApi(request, env, url);
      }

      if (url.pathname.startsWith('/api/')) {
        return jsonResponse({ error: 'API endpoint không tồn tại.' }, 404);
      }

      if (url.pathname.startsWith('/media/')) {
        return await handleMediaRequest(request, env, url);
      }

      if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
        return await handleAdminStatic(request, env, url);
      }

      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }

      return new Response('Not Found', { status: 404 });
    } catch (error) {
      if (error instanceof HttpError) {
        return jsonResponse(
          { error: error.message, ...(error.details ? { details: error.details } : {}) },
          error.status,
          url.pathname.startsWith('/api/admin/') ? adminNoStoreHeaders() : {},
        );
      }

      console.error('[worker error]', error);
      return jsonResponse(
        { error: 'Lỗi máy chủ nội bộ. Vui lòng thử lại.' },
        500,
        url.pathname.startsWith('/api/admin/') ? adminNoStoreHeaders() : {},
      );
    }
  },
};
