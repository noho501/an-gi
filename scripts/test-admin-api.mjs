import assert from 'node:assert/strict';

const BASE_URL = (process.env.ADMIN_TEST_BASE_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');
const ADMIN_USER = process.env.TEST_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.TEST_ADMIN_PASS || '';

async function req(pathname, { method = 'GET', body, cookie, headers = {} } = {}) {
  const finalHeaders = { ...headers };
  if (cookie) finalHeaders.Cookie = cookie;
  if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';

  const response = await fetch(`${BASE_URL}${pathname}`, {
    method,
    headers: finalHeaders,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }

  return {
    status: response.status,
    headers: response.headers,
    text,
    json,
  };
}

function extractSessionCookie(headers) {
  const setCookie = headers.get('set-cookie') || '';
  const match = setCookie.match(/angi_admin_session=([^;]+)/);
  return match ? `angi_admin_session=${match[1]}` : '';
}

async function run() {
  if (!ADMIN_PASS) {
    throw new Error(
      'Missing TEST_ADMIN_PASS environment variable. Example (PowerShell): $env:TEST_ADMIN_PASS="<your-admin-password>"; npm run test:admin',
    );
  }

  console.log(`[test-admin-api] Testing against ${BASE_URL}`);

  // 1. Public foods API
  const pub1 = await req('/api/foods');
  assert.equal(pub1.status, 200, 'GET /api/foods should return 200');
  assert.ok(Array.isArray(pub1.json), 'GET /api/foods should return array');
  const initialCount = pub1.json.length;
  assert.ok(initialCount >= 391, `Expected >= 391 foods, got ${initialCount}`);
  console.log(`  [PASS] GET /api/foods (${initialCount} active dishes)`);

  // 1b. Cloudflare R2 media delivery (logo, mascot, icon, food photo)
  for (const mediaPath of [
    '/media/logo.svg',
    '/media/mascot-chef.svg',
    '/media/icons/mood-happy.svg',
    '/media/foods/bun-bo-hue.webp',
  ]) {
    const mRes = await req(mediaPath);
    assert.equal(mRes.status, 200, `R2 media ${mediaPath} should return 200 (got ${mRes.status})`);
    assert.ok(mRes.headers.get('etag'), `R2 media ${mediaPath} should include ETag`);
  }
  const badMedia = await req('/media/foods/../../secret.txt');
  assert.equal(badMedia.status, 404, 'Path traversal on /media/* must return 404');
  console.log('  [PASS] Cloudflare R2 /media/* serves logo, mascot, icons, and food images safely');

  // 2. Unauthenticated admin guard
  const unauthMe = await req('/api/admin/me');
  assert.equal(unauthMe.status, 401, 'GET /api/admin/me without cookie should be 401');
  const unauthFoods = await req('/api/admin/foods');
  assert.equal(unauthFoods.status, 401, 'GET /api/admin/foods without cookie should be 401');
  console.log('  [PASS] Unauthenticated /api/admin/* returns 401');

  // 3. Static asset security (no internal files leaked)
  for (const blockedPath of [
    '/admin/assets-index.json',
    '/worker/src/index.js',
    '/.dev.vars',
    '/migrations/0001_init_schema.sql',
    '/package.json',
  ]) {
    const res = await req(blockedPath);
    assert.equal(res.status, 404, `Internal file ${blockedPath} must NOT be exposed (got ${res.status})`);
  }
  console.log('  [PASS] Internal/sensitive paths return 404');

  // 4. Admin HTML shell headers
  const adminPage = await req('/admin');
  assert.equal(adminPage.status, 200, 'GET /admin should return 200');
  assert.equal(adminPage.headers.get('x-frame-options'), 'DENY');
  assert.ok((adminPage.headers.get('cache-control') || '').includes('no-store'));
  console.log('  [PASS] GET /admin serves HTML with security & no-store headers');

  // 5. Rate-limit test using a disposable probe username
  const probeUser = `probe_${Date.now()}`;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const bad = await req('/api/admin/login', {
      method: 'POST',
      body: { username: probeUser, password: 'wrong-password' },
    });
    assert.equal(bad.status, 401, `Attempt ${attempt} should return 401`);
  }
  const fifth = await req('/api/admin/login', {
    method: 'POST',
    body: { username: probeUser, password: 'wrong-password' },
  });
  assert.equal(fifth.status, 429, '5th failed login should trigger 429 rate-limit');
  const sixth = await req('/api/admin/login', {
    method: 'POST',
    body: { username: probeUser, password: 'wrong-password' },
  });
  assert.equal(sixth.status, 429, '6th login while blocked should remain 429');
  console.log('  [PASS] Login rate-limit blocks after 5 failed attempts (429)');

  // 6. Valid Admin login
  const loginRes = await req('/api/admin/login', {
    method: 'POST',
    body: { username: ADMIN_USER, password: ADMIN_PASS },
  });
  assert.equal(loginRes.status, 200, `Login failed: ${loginRes.text}`);
  const setCookieRaw = loginRes.headers.get('set-cookie') || '';
  assert.ok(setCookieRaw.includes('HttpOnly'), 'Cookie must be HttpOnly');
  assert.ok(setCookieRaw.includes('SameSite=Strict'), 'Cookie must be SameSite=Strict');
  const cookie = extractSessionCookie(loginRes.headers);
  assert.ok(cookie, 'Session cookie must be present');
  console.log('  [PASS] Valid login issues HttpOnly SameSite=Strict cookie');

  // 7. Authenticated /api/admin/me & search without Vietnamese diacritics
  const me = await req('/api/admin/me', { cookie });
  assert.equal(me.status, 200);
  assert.equal(me.json.authenticated, true);

  const searchRes = await req('/api/admin/foods?q=bun+bo', { cookie });
  assert.equal(searchRes.status, 200);
  assert.ok(
    searchRes.json.items.some((item) => item.slug === 'bun-bo-hue'),
    'Diacritic-free search "bun bo" must match Bún bò Huế',
  );
  console.log('  [PASS] Diacritic-free admin search works');

  // 8. Create food + verify immediate visibility on /api/foods + duplicate protection
  const testName = `Trà sữa test tự động ${Date.now()}`;
  const createRes = await req('/api/admin/foods', {
    method: 'POST',
    cookie,
    body: {
      name: testName,
      category: 'Đồ uống',
      style: 'Món nước',
      meal: ['lunch', 'dinner'],
      tags: ['milk-tea', 'drink', 'beverage'],
      image: '',
      is_active: true,
    },
  });
  assert.equal(createRes.status, 201, `Create food failed: ${createRes.text}`);
  const createdId = createRes.json.item.id;

  const dupRes = await req('/api/admin/foods', {
    method: 'POST',
    cookie,
    body: {
      name: `  ${testName.toUpperCase()}  `,
      category: 'Đồ uống',
      style: 'Món nước',
      meal: ['lunch'],
      tags: ['milk-tea'],
    },
  });
  assert.equal(dupRes.status, 409, 'Duplicate normalized dish name must return 409');

  const pubAfterCreate = await req('/api/foods');
  assert.equal(pubAfterCreate.json.length, initialCount + 1);
  assert.ok(pubAfterCreate.json.some((item) => item.id === createdId));
  console.log(`  [PASS] Create food (#${createdId}), duplicate check (409), and instant /api/foods reflection`);

  // 8b. Similar dish warning (409 requiresConfirmation) + forceCreate override + cleanup
  const simCheck = await req('/api/admin/foods/check-similar', {
    method: 'POST',
    cookie,
    body: { name: 'Bún bò' },
  });
  assert.equal(simCheck.status, 200);
  assert.ok(
    Array.isArray(simCheck.json.similarItems) && simCheck.json.similarItems.some((s) => s.slug === 'bun-bo-hue'),
    'check-similar should detect Bún bò Huế for "Bún bò"',
  );

  const similarBlocked = await req('/api/admin/foods', {
    method: 'POST',
    cookie,
    body: {
      name: 'Bún bò',
      category: 'Ăn no',
      style: 'Món nước',
      meal: ['breakfast', 'lunch'],
      tags: ['broth', 'noodle'],
    },
  });
  assert.equal(similarBlocked.status, 409, 'Similar dish without forceCreate must return 409');
  assert.equal(similarBlocked.json?.details?.requiresConfirmation, true);

  const similarForced = await req('/api/admin/foods', {
    method: 'POST',
    cookie,
    body: {
      name: 'Bún bò',
      category: 'Ăn no',
      style: 'Món nước',
      meal: ['breakfast', 'lunch'],
      tags: ['broth', 'noodle'],
      forceCreate: true,
    },
  });
  assert.equal(similarForced.status, 201, `forceCreate should succeed: ${similarForced.text}`);
  const forcedId = similarForced.json.item.id;
  await req(`/api/admin/foods/${forcedId}/status`, { method: 'PATCH', cookie, body: { is_active: false } });
  await req(`/api/admin/foods/${forcedId}?permanent=1`, { method: 'DELETE', cookie });
  console.log('  [PASS] Similar dish check, 409 confirmation gate, and forceCreate work cleanly');

  // 8c. R2 Upload validation (reject fake SVG/HTML bytes, accept valid PNG bytes, verify served + cleaned up)
  const fakeSvgUpload = await req('/api/admin/upload', {
    method: 'POST',
    cookie,
    body: {
      slug: 'fake-xss',
      dataUrl: `data:image/png;base64,${Buffer.from('<svg onload=alert(1)></svg>').toString('base64')}`,
    },
  });
  assert.equal(fakeSvgUpload.status, 400, 'Upload must reject fake PNG with SVG magic bytes');

  // Valid 1x1 PNG binary
  const validPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const uploadOk = await req('/api/admin/upload', {
    method: 'POST',
    cookie,
    body: {
      slug: 'test-upload-r2',
      dataUrl: `data:image/png;base64,${validPngBase64}`,
    },
  });
  assert.equal(uploadOk.status, 201, `R2 upload failed: ${uploadOk.text}`);
  assert.ok(uploadOk.json.path.startsWith('/media/foods/test-upload-r2-'));
  const uploadedMediaRes = await req(uploadOk.json.path);
  assert.equal(uploadedMediaRes.status, 200, 'Uploaded R2 image must be immediately retrievable via /media/foods/*');

  const aiStylesRes = await req('/api/admin/ai-styles', { cookie });
  assert.equal(aiStylesRes.status, 200);
  assert.equal(aiStylesRes.json.styles.length, 4, 'Should expose 4 AI style presets');
  console.log('  [PASS] R2 upload (magic-bytes guard + live serve) and AI style presets verified');

  // 9. Update food (attaches uploaded R2 image, then permanent delete cleans it up!)
  const updatedName = `${testName} (Sửa)`;
  const updateRes = await req(`/api/admin/foods/${createdId}`, {
    method: 'PUT',
    cookie,
    body: {
      name: updatedName,
      category: 'Đồ uống',
      style: 'Món nước',
      meal: ['breakfast', 'lunch'],
      tags: ['milk-tea', 'drink', 'beverage', 'sweet'],
      image: uploadOk.json.path,
      is_active: true,
    },
  });
  assert.equal(updateRes.status, 200, `Update failed: ${updateRes.text}`);
  assert.equal(updateRes.json.item.name, updatedName);
  console.log('  [PASS] Update food succeeds');

  // 10. Safety guard: cannot permanently delete active dish directly
  const unsafeDelete = await req(`/api/admin/foods/${createdId}?permanent=1`, {
    method: 'DELETE',
    cookie,
  });
  assert.equal(unsafeDelete.status, 400, 'Permanent delete on active dish must be blocked with 400');

  // 11. Soft delete -> verify hidden from /api/foods -> restore -> soft delete -> permanent delete
  const hideRes = await req(`/api/admin/foods/${createdId}/status`, {
    method: 'PATCH',
    cookie,
    body: { is_active: false },
  });
  assert.equal(hideRes.status, 200);
  const pubAfterHide = await req('/api/foods');
  assert.equal(pubAfterHide.json.length, initialCount);

  const restoreRes = await req(`/api/admin/foods/${createdId}/status`, {
    method: 'PATCH',
    cookie,
    body: { is_active: true },
  });
  assert.equal(restoreRes.status, 200);
  const pubAfterRestore = await req('/api/foods');
  assert.equal(pubAfterRestore.json.length, initialCount + 1);

  await req(`/api/admin/foods/${createdId}/status`, {
    method: 'PATCH',
    cookie,
    body: { is_active: false },
  });

  const permDel = await req(`/api/admin/foods/${createdId}?permanent=1`, {
    method: 'DELETE',
    cookie,
  });
  assert.equal(permDel.status, 200);
  assert.equal(permDel.json.mode, 'permanent');

  const pubFinal = await req('/api/foods');
  assert.equal(pubFinal.json.length, initialCount);

  const cleanedR2Res = await req(uploadOk.json.path);
  assert.equal(cleanedR2Res.status, 404, 'Unused R2 image should be auto-deleted after permanent food delete');
  console.log('  [PASS] Soft delete, restore, 2-step permanent delete guard & R2 orphan cleanup');

  // 12. Health, images, and audit logs
  const health = await req('/api/admin/health', { cookie });
  assert.equal(health.status, 200);
  assert.equal(health.json.coverage.lowCoverageCount, 0, 'All 23 subcategories should be healthy');

  const images = await req('/api/admin/images', { cookie });
  assert.equal(images.status, 200);
  assert.ok(images.json.total >= 98, `Expected >= 98 food images, got ${images.json.total}`);

  const logs = await req('/api/admin/audit-logs?limit=15', { cookie });
  assert.equal(logs.status, 200);
  const actions = new Set(logs.json.items.map((l) => l.action));
  assert.ok(actions.has('CREATE_FOOD') && actions.has('UPDATE_FOOD') && actions.has('DELETE_FOOD'));
  console.log(`  [PASS] Health (23/23 OK), Images (${images.json.total} WebP), and Audit Logs`);

  // 13. Change password flow (wrong current -> 400, weak -> 400, valid -> old fails 401 & new succeeds 200, then restore original)
  const badPw = await req('/api/admin/change-password', {
    method: 'POST',
    cookie,
    body: { currentPassword: 'WrongPassword!', newPassword: 'NewStrongPass#2026' },
  });
  assert.equal(badPw.status, 400, 'Wrong currentPassword must return 400');

  const weakPw = await req('/api/admin/change-password', {
    method: 'POST',
    cookie,
    body: { currentPassword: ADMIN_PASS, newPassword: '123' },
  });
  assert.equal(weakPw.status, 400, 'Short newPassword (<8 chars) must return 400');

  const tempPass = 'NewStrongPass#2026';
  const changeOk = await req('/api/admin/change-password', {
    method: 'POST',
    cookie,
    body: { currentPassword: ADMIN_PASS, newPassword: tempPass },
  });
  assert.equal(changeOk.status, 200, `Change password failed: ${changeOk.text}`);
  const refreshedCookie = extractSessionCookie(changeOk.headers) || cookie;

  const oldLoginFail = await req('/api/admin/login', {
    method: 'POST',
    body: { username: ADMIN_USER, password: ADMIN_PASS },
  });
  assert.equal(oldLoginFail.status, 401, 'Old password must stop working after change-password');

  const newLoginOk = await req('/api/admin/login', {
    method: 'POST',
    body: { username: ADMIN_USER, password: tempPass },
  });
  assert.equal(newLoginOk.status, 200, 'New password must log in cleanly');

  const revertOk = await req('/api/admin/change-password', {
    method: 'POST',
    cookie: refreshedCookie,
    body: { currentPassword: tempPass, newPassword: ADMIN_PASS },
  });
  assert.equal(revertOk.status, 200, 'Reverting test password should succeed');
  console.log('  [PASS] Change password (validation, D1 override, old rejected, new accepted)');

  // 14. Logout
  const logout = await req('/api/admin/logout', { method: 'POST', cookie: refreshedCookie });
  assert.equal(logout.status, 200);
  console.log('  [PASS] Logout clears cookie');

  console.log('\nALL ADMIN API INTEGRATION TESTS PASSED.');
}

run().catch((err) => {
  console.error('\nADMIN API TEST FAILED:', err);
  process.exit(1);
});
