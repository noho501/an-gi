const SESSION_COOKIE_NAME = 'angi_admin_session';
const SESSION_TTL_SECONDS = 24 * 60 * 60; // 24 hours
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_BLOCK_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;
const MAX_IP_FAILED_ATTEMPTS = 20;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 100_000;
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return `pbkdf2_sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.trim().split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;

  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) return false;

  const salt = hexToBytes(parts[2]);
  const expectedHash = hexToBytes(parts[3]);
  if (!salt || !expectedHash || expectedHash.length !== 32) return false;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );

  return constantTimeEqual(new Uint8Array(derivedBits), expectedHash);
}

async function signHmac(message, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return new Uint8Array(sig);
}

export async function createSessionToken(user, secret) {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: user.username,
    role: user.role || 'super_admin',
    name: user.displayName || user.username,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const encodedPayload = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const signatureBytes = await signHmac(encodedPayload, secret);
  const encodedSig = bytesToBase64Url(signatureBytes);
  return `${encodedPayload}.${encodedSig}`;
}

export async function verifySessionToken(token, secret) {
  if (!token || !secret || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const encodedSig = token.slice(dotIdx + 1);
  const providedSig = base64UrlToBytes(encodedSig);
  if (!providedSig) return null;

  const expectedSig = await signHmac(encodedPayload, secret);
  if (!constantTimeEqual(providedSig, expectedSig)) return null;

  const payloadBytes = base64UrlToBytes(encodedPayload);
  if (!payloadBytes) return null;

  try {
    const payload = JSON.parse(decoder.decode(payloadBytes));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload?.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      return null;
    }
    return {
      username: String(payload.sub),
      role: String(payload.role || 'editor'),
      displayName: String(payload.name || payload.sub),
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    cookies[key] = val;
  }
  return cookies;
}

function shouldSetSecureCookie(request, env) {
  const url = new URL(request.url);
  if (url.protocol === 'https:') return true;
  const isLocalHost = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]';
  if (isLocalHost && String(env.APP_ENV || '').toLowerCase() === 'local') {
    return false;
  }
  return true;
}

export function buildSessionCookieHeader(token, request, env) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (shouldSetSecureCookie(request, env)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(request, env) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    'Max-Age=0',
  ];
  if (shouldSetSecureCookie(request, env)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export async function requireAdmin(request, env) {
  const secret = String(env.SESSION_SECRET || '').trim();
  if (!secret) return null;

  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  return verifySessionToken(token, secret);
}

export function getClientIp(request) {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim();
  return '127.0.0.1';
}

function buildRateKeys(ip, username) {
  const cleanUser = String(username || '').trim().toLowerCase().slice(0, 64);
  return {
    userKey: `user::${ip}::${cleanUser}`,
    ipKey: `ip::${ip}`,
  };
}

async function checkSingleRateKey(db, rateKey, nowMs) {
  const row = await db
    .prepare('SELECT failed_count, first_failed_at, blocked_until FROM login_rate_limits WHERE rate_key = ?')
    .bind(rateKey)
    .first();

  if (!row) return { blocked: false, retryAfterSeconds: 0 };

  if (row.blocked_until) {
    const blockedUntilMs = Date.parse(row.blocked_until);
    if (Number.isFinite(blockedUntilMs) && blockedUntilMs > nowMs) {
      return {
        blocked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((blockedUntilMs - nowMs) / 1000)),
      };
    }
  }

  return { blocked: false, retryAfterSeconds: 0 };
}

export async function checkLoginRateLimit(db, ip, username) {
  const nowMs = Date.now();
  const { userKey, ipKey } = buildRateKeys(ip, username);

  const [userCheck, ipCheck] = await Promise.all([
    checkSingleRateKey(db, userKey, nowMs),
    checkSingleRateKey(db, ipKey, nowMs),
  ]);

  if (userCheck.blocked) return userCheck;
  if (ipCheck.blocked) return ipCheck;
  return { blocked: false, retryAfterSeconds: 0 };
}

async function incrementSingleRateKey(db, rateKey, maxAttempts, nowMs) {
  const nowIso = new Date(nowMs).toISOString();
  const row = await db
    .prepare('SELECT failed_count, first_failed_at, blocked_until FROM login_rate_limits WHERE rate_key = ?')
    .bind(rateKey)
    .first();

  let nextCount = 1;
  let firstFailedAt = nowIso;

  if (row) {
    const firstMs = Date.parse(row.first_failed_at);
    const blockedMs = row.blocked_until ? Date.parse(row.blocked_until) : 0;
    const windowExpired = !Number.isFinite(firstMs) || nowMs - firstMs > RATE_WINDOW_MS;
    const blockExpired = blockedMs > 0 && blockedMs <= nowMs;

    if (!windowExpired && !blockExpired) {
      nextCount = Number(row.failed_count || 0) + 1;
      firstFailedAt = row.first_failed_at;
    }
  }

  const blockedUntil = nextCount >= maxAttempts
    ? new Date(nowMs + RATE_BLOCK_MS).toISOString()
    : null;

  await db
    .prepare(
      `INSERT INTO login_rate_limits (rate_key, failed_count, first_failed_at, blocked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(rate_key) DO UPDATE SET
         failed_count = excluded.failed_count,
         first_failed_at = excluded.first_failed_at,
         blocked_until = excluded.blocked_until`,
    )
    .bind(rateKey, nextCount, firstFailedAt, blockedUntil)
    .run();

  return {
    failedCount: nextCount,
    remainingAttempts: Math.max(0, maxAttempts - nextCount),
    blocked: Boolean(blockedUntil),
    retryAfterSeconds: blockedUntil ? Math.ceil(RATE_BLOCK_MS / 1000) : 0,
  };
}

export async function recordLoginFailure(db, ip, username) {
  const nowMs = Date.now();
  const { userKey, ipKey } = buildRateKeys(ip, username);
  const [userRes, ipRes] = await Promise.all([
    incrementSingleRateKey(db, userKey, MAX_FAILED_ATTEMPTS, nowMs),
    incrementSingleRateKey(db, ipKey, MAX_IP_FAILED_ATTEMPTS, nowMs),
  ]);
  return userRes.blocked ? userRes : (ipRes.blocked ? ipRes : userRes);
}

export async function clearLoginRateLimit(db, ip, username) {
  const { userKey } = buildRateKeys(ip, username);
  await db.prepare('DELETE FROM login_rate_limits WHERE rate_key = ?').bind(userKey).run();
}

export async function authenticateAdmin(env, rawUsername, password) {
  const username = String(rawUsername ?? '').trim().toLowerCase();
  if (!username || typeof password !== 'string' || !password) {
    return null;
  }

  // 1. Check DB admin_users first
  const dbUser = await env.DB
    .prepare(
      'SELECT id, username, password_hash, display_name, role, is_active FROM admin_users WHERE lower(username) = ?',
    )
    .bind(username)
    .first();

  if (dbUser) {
    if (Number(dbUser.is_active) !== 1) return null;
    const valid = await verifyPassword(password, dbUser.password_hash);
    if (!valid) return null;

    await env.DB
      .prepare('UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), new Date().toISOString(), dbUser.id)
      .run();

    return {
      username: dbUser.username,
      displayName: dbUser.display_name || dbUser.username,
      role: dbUser.role || 'editor',
      source: 'db',
    };
  }

  // 2. Fallback to Bootstrap Super Admin from Secrets / .dev.vars
  const envUser = String(env.ADMIN_USERNAME || '').trim().toLowerCase();
  const envHash = String(env.ADMIN_PASSWORD_HASH || '').trim();
  if (!envUser || !envHash) return null;
  if (username !== envUser) return null;

  const valid = await verifyPassword(password, envHash);
  if (!valid) return null;

  return {
    username: String(env.ADMIN_USERNAME).trim(),
    displayName: 'Quản trị viên chính',
    role: 'super_admin',
    source: 'secret',
  };
}

export async function changeAdminPassword(env, sessionUser, currentPassword, newPassword) {
  const verified = await authenticateAdmin(env, sessionUser.username, currentPassword);
  if (!verified) {
    return { ok: false, status: 400, error: 'Mật khẩu hiện tại không đúng.' };
  }

  const newHash = await hashPassword(newPassword);
  const now = new Date().toISOString();
  const normalizedUsername = verified.username.trim().toLowerCase();

  await env.DB
    .prepare(
      `INSERT INTO admin_users (username, password_hash, display_name, role, is_active, last_login_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?)
       ON CONFLICT(username) DO UPDATE SET
         password_hash = excluded.password_hash,
         is_active = 1,
         updated_at = excluded.updated_at`,
    )
    .bind(
      normalizedUsername,
      newHash,
      verified.displayName || verified.username,
      verified.role || 'super_admin',
      now,
      now,
      now,
    )
    .run();

  return {
    ok: true,
    user: {
      username: normalizedUsername,
      displayName: verified.displayName || normalizedUsername,
      role: verified.role || 'super_admin',
    },
  };
}
