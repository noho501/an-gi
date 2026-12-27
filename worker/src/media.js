import { HttpError } from './foodsRepo.js';
import { slugifyVietnamese } from './validators.js';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_MEDIA_KEY_PATTERNS = [
  /^foods\/[a-z0-9-]+\.(webp|jpg|jpeg|png)$/,
  /^icons\/[a-z0-9-]+\.svg$/,
  /^logo\.svg$/,
  /^mascot-chef\.svg$/,
];

const HASHED_FOOD_IMAGE_PATTERN = /^foods\/[a-z0-9-]+-[a-f0-9]{6,12}\.(webp|jpg|jpeg|png)$/;

export function isAllowedMediaKey(key) {
  if (typeof key !== 'string' || !key || key.includes('..') || key.startsWith('/')) {
    return false;
  }
  return ALLOWED_MEDIA_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

export function getContentTypeForKey(key) {
  const lower = String(key || '').toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  return 'application/octet-stream';
}

/**
 * Inspects binary magic bytes (never trusts file extensions or Content-Type headers).
 * Rejects SVG/HTML/XML/EXE/ZIP — only allows WebP, PNG, JPEG.
 */
export function detectRasterImageType(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
    && bytes[4] === 0x0d
    && bytes[5] === 0x0a
    && bytes[6] === 0x1a
    && bytes[7] === 0x0a
  ) {
    return { ext: 'png', contentType: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52
    && bytes[1] === 0x49
    && bytes[2] === 0x46
    && bytes[3] === 0x46
    && bytes[8] === 0x57
    && bytes[9] === 0x45
    && bytes[10] === 0x42
    && bytes[11] === 0x50
  ) {
    return { ext: 'webp', contentType: 'image/webp' };
  }

  return null;
}

async function computeShortHash(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 4)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function decodeBase64ToBytes(base64) {
  const clean = String(base64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function handleMediaRequest(request, env, url) {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (!env.MEDIA_BUCKET) {
    return new Response('Media bucket not configured', { status: 500 });
  }

  const rawKey = decodeURIComponent(url.pathname.slice('/media/'.length));
  if (!isAllowedMediaKey(rawKey)) {
    return new Response('Not Found', { status: 404 });
  }

  const object = method === 'HEAD'
    ? await env.MEDIA_BUCKET.head(rawKey)
    : await env.MEDIA_BUCKET.get(rawKey);

  if (!object) {
    return new Response('Not Found', { status: 404 });
  }

  const etag = object.httpEtag || `"${object.etag || rawKey}"`;
  const ifNoneMatch = request.headers.get('If-None-Match');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': buildMediaCacheControl(rawKey, env),
      },
    });
  }

  const contentType = object.httpMetadata?.contentType || getContentTypeForKey(rawKey);
  const headers = new Headers({
    'Content-Type': contentType,
    ETag: etag,
    'Cache-Control': buildMediaCacheControl(rawKey, env),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  });

  if (rawKey.endsWith('.svg')) {
    headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }

  if (Number.isFinite(object.size)) {
    headers.set('Content-Length', String(object.size));
  }

  return new Response(method === 'HEAD' ? null : object.body, {
    status: 200,
    headers,
  });
}

function buildMediaCacheControl(key, env) {
  if (String(env.APP_ENV || '').toLowerCase() === 'local') {
    return 'no-cache';
  }
  if (!key.startsWith('foods/') || HASHED_FOOD_IMAGE_PATTERN.test(key)) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=86400, stale-while-revalidate=604800';
}

export async function handleAdminUploadImage(request, env, sessionUser) {
  if (!env.MEDIA_BUCKET) {
    throw new HttpError(500, 'MEDIA_BUCKET (Cloudflare R2) chưa được cấu hình trong wrangler.jsonc.');
  }

  const contentTypeHeader = String(request.headers.get('Content-Type') || '').toLowerCase();
  let bytes = null;
  let rawSlug = '';

  if (contentTypeHeader.includes('multipart/form-data')) {
    const formData = await request.formData();
    const file = formData.get('file');
    rawSlug = String(formData.get('slug') || formData.get('name') || '');

    if (!file || typeof file === 'string') {
      throw new HttpError(400, 'Thiếu file ảnh tải lên (trường "file").');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new HttpError(413, 'Ảnh tải lên vượt quá giới hạn tối đa 2 MB.');
    }
    bytes = new Uint8Array(await file.arrayBuffer());
  } else if (contentTypeHeader.includes('application/json')) {
    const text = await request.text();
    if (text.length > MAX_UPLOAD_BYTES * 1.45) {
      throw new HttpError(413, 'Dữ liệu ảnh tải lên vượt quá giới hạn 2 MB.');
    }
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      throw new HttpError(400, 'Body JSON upload ảnh không hợp lệ.');
    }
    rawSlug = String(body?.slug || body?.name || '');
    const dataUrl = String(body?.dataUrl || '').trim();
    const match = dataUrl.match(/^data:image\/(webp|png|jpeg|jpg);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      throw new HttpError(400, 'Định dạng dataUrl không hợp lệ (chỉ chấp nhận WebP, PNG, JPEG).');
    }
    try {
      bytes = decodeBase64ToBytes(match[2]);
    } catch {
      throw new HttpError(400, 'Không thể giải mã dữ liệu ảnh base64.');
    }
  } else {
    throw new HttpError(415, 'Content-Type phải là multipart/form-data hoặc application/json.');
  }

  if (!bytes || bytes.byteLength < 32) {
    throw new HttpError(400, 'File ảnh rỗng hoặc quá nhỏ.');
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new HttpError(413, 'Ảnh tải lên vượt quá giới hạn tối đa 2 MB.');
  }

  const detected = detectRasterImageType(bytes);
  if (!detected) {
    throw new HttpError(400, 'Định dạng file không hợp lệ. Chỉ chấp nhận ảnh WebP, PNG hoặc JPEG (chặn SVG/HTML/EXE).');
  }

  const safeBase = (slugifyVietnamese(rawSlug) || 'mon-an').slice(0, 64);
  const shortHash = await computeShortHash(bytes);
  const key = `foods/${safeBase}-${shortHash}.${detected.ext}`;

  await env.MEDIA_BUCKET.put(key, bytes, {
    httpMetadata: {
      contentType: detected.contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      uploadedBy: String(sessionUser?.username || 'admin'),
      uploadedAt: new Date().toISOString(),
    },
  });

  return {
    ok: true,
    key,
    path: `/media/${key}`,
    bytes: bytes.byteLength,
    contentType: detected.contentType,
  };
}

export async function listR2FoodImages(env) {
  if (!env.MEDIA_BUCKET) return [];

  const images = [];
  let cursor = undefined;

  do {
    const listed = await env.MEDIA_BUCKET.list({
      prefix: 'foods/',
      limit: 500,
      cursor,
    });

    for (const obj of listed.objects || []) {
      const key = obj.key;
      if (!isAllowedMediaKey(key)) continue;
      const name = key.slice('foods/'.length);
      const slug = name.replace(/\.(webp|jpg|jpeg|png)$/i, '');
      images.push({
        name,
        slug,
        path: `/media/${key}`,
        sizeBytes: Number(obj.size || 0),
        uploaded: obj.uploaded ? new Date(obj.uploaded).toISOString() : null,
      });
    }

    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  images.sort((a, b) => a.name.localeCompare(b.name));
  return images;
}

export async function cleanupUnusedR2FoodImage(env, db, oldImagePath, { excludeFoodId = null } = {}) {
  if (!env.MEDIA_BUCKET || typeof oldImagePath !== 'string') return false;
  const trimmed = oldImagePath.trim();
  if (!trimmed.startsWith('/media/foods/')) return false;

  const key = trimmed.slice('/media/'.length);
  if (!isAllowedMediaKey(key)) return false;

  const refRow = excludeFoodId
    ? await db.prepare('SELECT COUNT(*) AS cnt FROM foods WHERE image = ? AND id != ?').bind(trimmed, excludeFoodId).first()
    : await db.prepare('SELECT COUNT(*) AS cnt FROM foods WHERE image = ?').bind(trimmed).first();

  if (Number(refRow?.cnt || 0) > 0) {
    return false;
  }

  try {
    await env.MEDIA_BUCKET.delete(key);
    return true;
  } catch (error) {
    console.warn(`[r2 cleanup] failed to delete ${key}:`, error?.message || error);
    return false;
  }
}
