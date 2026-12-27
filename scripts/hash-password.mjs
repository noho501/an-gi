import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DEV_VARS_PATH = path.join(REPO_ROOT, '.dev.vars');

const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password) {
  const salt = crypto.webcrypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const keyMaterial = await crypto.webcrypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.webcrypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS,
  );

  return `pbkdf2_sha256$${ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

export function generateSessionSecret() {
  return bytesToHex(crypto.webcrypto.getRandomValues(new Uint8Array(32)));
}

function sqlQuote(value) {
  return `'${String(value ?? '').replaceAll("'", "''")}'`;
}

function parseArgs(argv) {
  const result = {
    initDevVars: false,
    force: false,
    username: 'admin',
    password: '',
    sqlUser: false,
    role: 'editor',
    displayName: '',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--init-dev-vars') {
      result.initDevVars = true;
    } else if (arg === '--force') {
      result.force = true;
    } else if (arg === '--sql-user') {
      result.sqlUser = true;
    } else if (arg.startsWith('--username=')) {
      result.username = arg.slice('--username='.length).trim();
    } else if (arg.startsWith('--password=')) {
      result.password = arg.slice('--password='.length);
    } else if (arg.startsWith('--role=')) {
      result.role = arg.slice('--role='.length).trim();
    } else if (arg.startsWith('--display-name=')) {
      result.displayName = arg.slice('--display-name='.length).trim();
    } else if (!arg.startsWith('--') && !result.password) {
      result.password = arg;
    }
  }

  return result;
}

async function promptPassword() {
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question('Nhập mật khẩu Admin (tối thiểu 6 ký tự): ');
    return answer.trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let password = args.password;

  if (!password) {
    password = await promptPassword();
  }

  if (password.length < 6) {
    console.error('Lỗi: Mật khẩu phải có ít nhất 6 ký tự.');
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);

  if (args.initDevVars) {
    if (fs.existsSync(DEV_VARS_PATH) && !args.force) {
      console.error('File .dev.vars đã tồn tại. Thêm --force để ghi đè.');
      process.exit(1);
    }
    const sessionSecret = generateSessionSecret();
    const content = [
      'APP_ENV=local',
      `ADMIN_USERNAME=${args.username || 'admin'}`,
      `ADMIN_PASSWORD_HASH=${passwordHash}`,
      `SESSION_SECRET=${sessionSecret}`,
      '',
    ].join('\n');
    fs.writeFileSync(DEV_VARS_PATH, content, 'utf8');
    console.log(`Đã tạo .dev.vars thành công cho tài khoản "${args.username || 'admin'}".`);
    return;
  }

  if (args.sqlUser) {
    const role = args.role === 'super_admin' ? 'super_admin' : 'editor';
    const username = (args.username || '').trim().toLowerCase();
    if (!username || !/^[a-z0-9._-]{2,40}$/.test(username)) {
      console.error('Lỗi: --username phải từ 2-40 ký tự (chữ thường, số, ., _, -).');
      process.exit(1);
    }
    const safeFilePart = username.replace(/[^a-z0-9_-]/g, '-');
    const relSqlPath = `.wrangler/add-user-${safeFilePart}.sql`;
    const absSqlPath = path.join(REPO_ROOT, '.wrangler', `add-user-${safeFilePart}.sql`);

    const now = new Date().toISOString();
    const displayName = args.displayName || username;
    const sql = `INSERT INTO admin_users (username, password_hash, display_name, role, is_active, created_at, updated_at) VALUES (${sqlQuote(username)}, ${sqlQuote(passwordHash)}, ${sqlQuote(displayName)}, ${sqlQuote(role)}, 1, ${sqlQuote(now)}, ${sqlQuote(now)}) ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash, display_name = excluded.display_name, role = excluded.role, is_active = 1, updated_at = excluded.updated_at;\n`;

    fs.mkdirSync(path.dirname(absSqlPath), { recursive: true });
    fs.writeFileSync(absSqlPath, sql, 'utf8');

    console.log(`\nĐã tạo file SQL sẵn tại: ${relSqlPath}`);
    console.log('\n1. Chạy cho D1 Local:');
    console.log(`   npx --no-install wrangler d1 execute an-gi-db --local --file=${relSqlPath}`);
    console.log('\n2. Chạy cho D1 Remote (Cloudflare Staging / Production):');
    console.log(`   npx --no-install wrangler d1 execute an-gi-db --remote --file=${relSqlPath}`);
    console.log('\n3. Xóa file SQL tạm sau khi chạy xong:');
    console.log(`   Remove-Item ${relSqlPath}`);
    return;
  }

  console.log('\nADMIN_PASSWORD_HASH (dán vào .dev.vars hoặc nạp bằng `npx wrangler secret put ADMIN_PASSWORD_HASH`):');
  console.log(passwordHash);
  console.log('\nSESSION_SECRET gợi ý (dán vào .dev.vars hoặc nạp bằng `npx wrangler secret put SESSION_SECRET`):');
  console.log(generateSessionSecret());
}

if (import.meta.url === new URL(process.argv[1] || '', 'file://').href || process.argv[1]?.endsWith('hash-password.mjs')) {
  await main();
}
