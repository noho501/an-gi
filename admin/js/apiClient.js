export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function requestJson(path, { method = 'GET', body, suppressUnauthorized = false } = {}) {
  const options = {
    method,
    credentials: 'same-origin',
    headers: {},
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(path, options);
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.status === 401 && !suppressUnauthorized && typeof unauthorizedHandler === 'function') {
    unauthorizedHandler();
  }

  if (!response.ok) {
    const message = data?.error || `Lỗi máy chủ (HTTP ${response.status})`;
    throw new ApiError(response.status, message, data);
  }

  return data;
}

export const adminApi = {
  getMe() {
    return requestJson('/api/admin/me', { suppressUnauthorized: true });
  },
  login(username, password) {
    return requestJson('/api/admin/login', {
      method: 'POST',
      body: { username, password },
      suppressUnauthorized: true,
    });
  },
  logout() {
    return requestJson('/api/admin/logout', { method: 'POST', suppressUnauthorized: true });
  },
  changePassword(currentPassword, newPassword) {
    return requestJson('/api/admin/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
  },
  listFoods(params = {}) {
    const qs = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== '') {
        qs.set(key, String(val));
      }
    }
    return requestJson(`/api/admin/foods?${qs.toString()}`);
  },
  getFood(id) {
    return requestJson(`/api/admin/foods/${id}`);
  },
  createFood(payload) {
    return requestJson('/api/admin/foods', { method: 'POST', body: payload });
  },
  checkSimilar(name, excludeId = null) {
    return requestJson('/api/admin/foods/check-similar', {
      method: 'POST',
      body: { name, ...(excludeId ? { excludeId } : {}) },
    });
  },
  updateFood(id, payload) {
    return requestJson(`/api/admin/foods/${id}`, { method: 'PUT', body: payload });
  },
  setFoodStatus(id, isActive) {
    return requestJson(`/api/admin/foods/${id}/status`, {
      method: 'PATCH',
      body: { is_active: Boolean(isActive) },
    });
  },
  deleteFood(id, { permanent = false } = {}) {
    const suffix = permanent ? '?permanent=1' : '';
    return requestJson(`/api/admin/foods/${id}${suffix}`, { method: 'DELETE' });
  },
  getHealth() {
    return requestJson('/api/admin/health');
  },
  getAuditLogs(limit = 40) {
    return requestJson(`/api/admin/audit-logs?limit=${limit}`);
  },
  getImages(q = '') {
    const suffix = q ? `?q=${encodeURIComponent(q)}` : '';
    return requestJson(`/api/admin/images${suffix}`);
  },
  uploadImage({ dataUrl, slug = '' }) {
    return requestJson('/api/admin/upload', {
      method: 'POST',
      body: { dataUrl, slug },
    });
  },
  getAiStyles() {
    return requestJson('/api/admin/ai-styles');
  },
  generateAiImage(payload) {
    return requestJson('/api/admin/generate-image', {
      method: 'POST',
      body: payload,
    });
  },
  purgeCache() {
    return requestJson('/api/admin/cache/purge', { method: 'POST' });
  },
};
