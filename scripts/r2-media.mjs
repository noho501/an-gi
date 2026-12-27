import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { getPlatformProxy } from 'wrangler';
import { ICON_KEYS } from '../js/icons.js';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(REPO_ROOT, 'assets');
const WRANGLER_BIN = path.join(REPO_ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const DEFAULT_BUCKET = process.env.R2_BUCKET_NAME || 'an-gi-media';
const DEFAULT_DB = process.env.D1_DATABASE_NAME || 'an-gi-db';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(argv) {
  const cmd = argv[0] || 'help';
  const opts = {
    cmd,
    remote: argv.includes('--remote'),
    local: argv.includes('--local') || !argv.includes('--remote'),
    dryRun: argv.includes('--dry-run'),
    updateFoodData: argv.includes('--update-food-data'),
    skipD1: argv.includes('--skip-d1'),
    bucket: DEFAULT_BUCKET,
    baseUrl: '',
    key: '',
    file: '',
    concurrency: 4,
  };

  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--bucket=')) opts.bucket = token.slice('--bucket='.length).trim();
    else if (token.startsWith('--base-url=')) opts.baseUrl = token.slice('--base-url='.length).trim().replace(/\/+$/, '');
    else if (token.startsWith('--key=')) opts.key = token.slice('--key='.length).trim();
    else if (token.startsWith('--file=')) opts.file = token.slice('--file='.length).trim();
    else if (token.startsWith('--concurrency=')) {
      opts.concurrency = Math.min(8, Math.max(1, Number.parseInt(token.slice('--concurrency='.length), 10) || 4));
    }
  }
  return opts;
}

function getContentType(key) {
  const lower = key.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

async function runWrangler(args, { retries = 2 } = {}) {
  let lastError = null;
  const childEnv = {
    ...process.env,
    WRANGLER_HIDE_BANNER: 'true',
  };
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const { stdout, stderr } = await execFileAsync(process.execPath, [WRANGLER_BIN, ...args], {
        cwd: REPO_ROOT,
        maxBuffer: 20 * 1024 * 1024,
        env: childEnv,
      });
      return { stdout: stdout || '', stderr: stderr || '' };
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await sleep(400 * (attempt + 1));
      }
    }
  }
  throw lastError;
}

async function withLocalPlatform(fn) {
  const prevXdg = process.env.XDG_CONFIG_HOME;
  let overrideApplied = false;
  if (!prevXdg) {
    // Only use workspace fallback if default user config dir is not writable (e.g. sandboxed CI)
    const defaultXdg = process.env.APPDATA
      ? path.join(process.env.APPDATA, 'xdg.config')
      : path.join(os.homedir(), '.config');
    try {
      fs.mkdirSync(path.join(defaultXdg, '.wrangler'), { recursive: true });
    } catch {
      const xdgDir = path.join(REPO_ROOT, '.wrangler', 'xdg');
      fs.mkdirSync(xdgDir, { recursive: true });
      process.env.XDG_CONFIG_HOME = xdgDir;
      overrideApplied = true;
    }
  }

  const proxy = await getPlatformProxy({
    configPath: path.join(REPO_ROOT, 'wrangler.jsonc'),
    persist: { path: path.join(REPO_ROOT, '.wrangler', 'state', 'v3') },
    remoteBindings: false,
  });
  try {
    return await fn(proxy.env);
  } finally {
    await proxy.dispose();
    if (overrideApplied) {
      delete process.env.XDG_CONFIG_HOME;
    }
  }
}

async function runPool(items, concurrency, workerFn) {
  let index = 0;
  const results = new Array(items.length);

  async function next() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await workerFn(items[current], current);
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => next());
  await Promise.all(runners);
  return results;
}

function collectLocalAssetsToMigrate() {
  const entries = [];

  for (const rootFile of ['logo.svg', 'mascot-chef.svg']) {
    const abs = path.join(ASSETS_DIR, rootFile);
    if (fs.existsSync(abs)) {
      entries.push({ key: rootFile, absPath: abs, contentType: getContentType(rootFile) });
    }
  }

  const iconsDir = path.join(ASSETS_DIR, 'icons');
  if (fs.existsSync(iconsDir)) {
    for (const entry of fs.readdirSync(iconsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.svg')) continue;
      const key = `icons/${entry.name}`;
      entries.push({ key, absPath: path.join(iconsDir, entry.name), contentType: 'image/svg+xml' });
    }
  }

  const foodsDir = path.join(ASSETS_DIR, 'foods');
  if (fs.existsSync(foodsDir)) {
    for (const entry of fs.readdirSync(foodsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.(webp|jpg|jpeg|png)$/i.test(entry.name)) continue;
      const key = `foods/${entry.name}`;
      entries.push({ key, absPath: path.join(foodsDir, entry.name), contentType: getContentType(key) });
    }
  }

  entries.sort((a, b) => a.key.localeCompare(b.key));
  return entries;
}

async function putObjectRemote(bucket, key, filePath) {
  const contentType = getContentType(key);
  await runWrangler(
    ['r2', 'object', 'put', `${bucket}/${key}`, '--file', filePath, '--content-type', contentType, '--remote'],
    { retries: 3 },
  );
}

async function deleteObjectRemote(bucket, key) {
  await runWrangler(['r2', 'object', 'delete', `${bucket}/${key}`, '--remote'], { retries: 2 });
}

async function queryD1FoodMediaKeys(remote) {
  if (!remote) {
    return withLocalPlatform(async (env) => {
      try {
        const { results } = await env.DB
          .prepare("SELECT DISTINCT image FROM foods WHERE image LIKE '/media/foods/%' OR image LIKE 'assets/foods/%'")
          .all();
        const keys = new Set();
        for (const row of results || []) {
          const img = String(row.image || '').trim();
          if (img.startsWith('/media/foods/')) keys.add(img.slice('/media/'.length));
          else if (img.startsWith('assets/foods/')) keys.add(img.slice('assets/'.length));
        }
        return Array.from(keys).sort();
      } catch {
        return [];
      }
    });
  }

  try {
    const { stdout } = await runWrangler([
      'd1',
      'execute',
      DEFAULT_DB,
      '--remote',
      '--json',
      '--command',
      "SELECT DISTINCT image FROM foods WHERE image LIKE '/media/foods/%' OR image LIKE 'assets/foods/%'",
    ]);
    const parsed = JSON.parse(stdout);
    const rows = parsed?.[0]?.results || [];
    const keys = new Set();
    for (const row of rows) {
      const img = String(row.image || '').trim();
      if (img.startsWith('/media/foods/')) keys.add(img.slice('/media/'.length));
      else if (img.startsWith('assets/foods/')) keys.add(img.slice('assets/'.length));
    }
    return Array.from(keys).sort();
  } catch (error) {
    console.warn(`[r2-media] Warning: could not query D1 (--remote) for food keys: ${error.message}`);
    return [];
  }
}

function updateFoodDataFileToR2() {
  const foodDataPath = path.join(REPO_ROOT, 'js', 'foodData.js');
  const raw = fs.readFileSync(foodDataPath, 'utf8');
  const next = raw.replace(/"image":\s*"assets\/foods\/([a-z0-9-]+\.webp)"/g, '"image": "/media/foods/$1"');
  if (next !== raw) {
    fs.writeFileSync(foodDataPath, next, 'utf8');
    const count = (next.match(/"image":\s*"\/media\/foods\//g) || []).length;
    console.log(`[r2-media] Updated js/foodData.js fallback paths -> /media/foods/... (${count} dishes).`);
  } else {
    console.log('[r2-media] js/foodData.js already uses /media/foods/... paths.');
  }
}

async function handleMigrate(opts) {
  const targetLabel = opts.remote ? 'REMOTE Cloudflare R2' : 'LOCAL Wrangler R2';
  const entries = collectLocalAssetsToMigrate();

  if (!entries.length) {
    throw new Error('Không tìm thấy file nào trong thư mục assets/ để migrate.');
  }

  console.log(`[r2-media] Migrating ${entries.length} media file(s) -> bucket "${opts.bucket}" (${targetLabel})...`);
  if (opts.dryRun) {
    console.log('[r2-media] Dry-run preview (first 10):');
    entries.slice(0, 10).forEach((e) => console.log(`  - ${e.key} (${e.contentType})`));
    return;
  }

  let uploaded = 0;
  const failures = [];

  if (!opts.remote) {
    await withLocalPlatform(async (env) => {
      for (const entry of entries) {
        try {
          const bytes = fs.readFileSync(entry.absPath);
          await env.MEDIA_BUCKET.put(entry.key, bytes, {
            httpMetadata: { contentType: entry.contentType },
          });
          uploaded += 1;
          if (uploaded % 40 === 0 || uploaded === entries.length) {
            console.log(`  [upload-local] ${uploaded}/${entries.length} completed...`);
          }
        } catch (error) {
          failures.push({ key: entry.key, error: error.message });
        }
      }
    });
  } else {
    await runPool(entries, opts.concurrency, async (entry) => {
      try {
        await putObjectRemote(opts.bucket, entry.key, entry.absPath);
        uploaded += 1;
        if (uploaded % 20 === 0 || uploaded === entries.length) {
          console.log(`  [upload-remote] ${uploaded}/${entries.length} completed...`);
        }
      } catch (error) {
        failures.push({ key: entry.key, error: error.message });
      }
    });
  }

  if (failures.length) {
    console.error(`[r2-media] FAILED ${failures.length} object(s):`);
    failures.slice(0, 10).forEach((f) => console.error(`  - ${f.key}: ${f.error}`));
    process.exit(1);
  }

  console.log(`[r2-media] Successfully uploaded ${uploaded}/${entries.length} objects to ${targetLabel}.`);

  if (!opts.skipD1) {
    const flag = opts.remote ? '--remote' : '--local';
    console.log(`[r2-media] Applying D1 migrations (${flag}) so foods.image points to /media/foods/...`);
    await runWrangler(['d1', 'migrations', 'apply', DEFAULT_DB, flag]);
    console.log(`[r2-media] D1 migrations applied (${flag}).`);
  }

  if (opts.updateFoodData) {
    updateFoodDataFileToR2();
  }
}

async function handleVerify(opts) {
  const targetLabel = opts.remote ? 'REMOTE' : 'LOCAL';
  const expectedKeys = new Set(['logo.svg', 'mascot-chef.svg']);
  for (const iconKey of ICON_KEYS) {
    expectedKeys.add(`icons/${iconKey}.svg`);
  }

  for (const entry of collectLocalAssetsToMigrate()) {
    expectedKeys.add(entry.key);
  }

  for (const key of await queryD1FoodMediaKeys(opts.remote)) {
    expectedKeys.add(key);
  }

  const allKeys = Array.from(expectedKeys).sort();
  console.log(`[r2-media] Verifying ${allKeys.length} object(s) in bucket "${opts.bucket}" (${targetLabel}${opts.baseUrl ? ` via ${opts.baseUrl}` : ''})...`);

  const missing = [];

  if (opts.baseUrl) {
    await runPool(allKeys, 8, async (key) => {
      try {
        const res = await fetch(`${opts.baseUrl}/media/${key}`, { method: 'HEAD' });
        if (!res.ok) missing.push(`${key} (HTTP ${res.status})`);
      } catch (error) {
        missing.push(`${key} (${error.message})`);
      }
    });
  } else if (!opts.remote) {
    await withLocalPlatform(async (env) => {
      for (const key of allKeys) {
        const head = await env.MEDIA_BUCKET.head(key);
        if (!head || Number(head.size || 0) < 20) {
          missing.push(`${key} (not found or empty)`);
        }
      }
    });
  } else {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'an-gi-r2-verify-'));
    let checked = 0;
    try {
      await runPool(allKeys, opts.concurrency, async (key, idx) => {
        const outPath = path.join(tmpDir, `obj-${idx}`);
        try {
          await runWrangler(['r2', 'object', 'get', `${opts.bucket}/${key}`, '--file', outPath, '--remote'], { retries: 2 });
          if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 20) {
            missing.push(`${key} (empty)`);
          }
        } catch {
          missing.push(`${key} (not found)`);
        } finally {
          if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
          checked += 1;
          if (checked % 40 === 0 || checked === allKeys.length) {
            console.log(`  [verify-remote] ${checked}/${allKeys.length} checked...`);
          }
        }
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  if (missing.length) {
    console.error(`[r2-media] VERIFY FAILED — ${missing.length}/${allKeys.length} object(s) missing:`);
    missing.slice(0, 20).forEach((item) => console.error(`  - ${item}`));
    process.exit(1);
  }

  console.log(`[r2-media] VERIFY PASSED — ${allKeys.length}/${allKeys.length} objects OK.`);
}

async function handlePullLocal(opts) {
  const keys = new Set(['logo.svg', 'mascot-chef.svg']);
  for (const iconKey of ICON_KEYS) {
    keys.add(`icons/${iconKey}.svg`);
  }

  for (const key of await queryD1FoodMediaKeys(true)) {
    keys.add(key);
  }

  const allKeys = Array.from(keys).sort();
  console.log(`[r2-media] Pulling ${allKeys.length} object(s) from REMOTE "${opts.bucket}" -> LOCAL Wrangler R2...`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'an-gi-r2-pull-'));
  let pulled = 0;
  const failures = [];

  try {
    const downloaded = [];
    await runPool(allKeys, opts.concurrency, async (key, idx) => {
      const tmpFile = path.join(tmpDir, `pull-${idx}`);
      try {
        await runWrangler(['r2', 'object', 'get', `${opts.bucket}/${key}`, '--file', tmpFile, '--remote'], { retries: 3 });
        downloaded.push({ key, tmpFile });
      } catch (error) {
        failures.push({ key, error: error.message });
      }
    });

    await withLocalPlatform(async (env) => {
      for (const { key, tmpFile } of downloaded) {
        try {
          const bytes = fs.readFileSync(tmpFile);
          await env.MEDIA_BUCKET.put(key, bytes, {
            httpMetadata: { contentType: getContentType(key) },
          });
          pulled += 1;
          if (pulled % 40 === 0 || pulled === allKeys.length) {
            console.log(`  [pull-local] ${pulled}/${allKeys.length} synced to local R2...`);
          }
        } catch (error) {
          failures.push({ key, error: error.message });
        }
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (failures.length) {
    console.error(`[r2-media] Pull completed with ${failures.length} failure(s):`);
    failures.slice(0, 15).forEach((f) => console.error(`  - ${f.key}: ${f.error}`));
    process.exit(1);
  }

  console.log(`[r2-media] Successfully pulled ${pulled}/${allKeys.length} objects into local R2.`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.cmd === 'migrate') {
    await handleMigrate(opts);
  } else if (opts.cmd === 'verify') {
    await handleVerify(opts);
  } else if (opts.cmd === 'pull-local') {
    await handlePullLocal(opts);
  } else if (opts.cmd === 'update-food-data') {
    updateFoodDataFileToR2();
  } else if (opts.cmd === 'put-one') {
    if (!opts.key || !opts.file) throw new Error('Usage: put-one --key=foods/x.webp --file=<path> [--local|--remote]');
    const absFile = path.resolve(opts.file);
    if (!opts.remote) {
      await withLocalPlatform(async (env) => {
        const bytes = fs.readFileSync(absFile);
        await env.MEDIA_BUCKET.put(opts.key, bytes, {
          httpMetadata: { contentType: getContentType(opts.key) },
        });
      });
    } else {
      await putObjectRemote(opts.bucket, opts.key, absFile);
    }
    console.log(`[r2-media] Put ${opts.bucket}/${opts.key} (${opts.remote ? 'remote' : 'local'})`);
  } else if (opts.cmd === 'delete-one') {
    if (!opts.key) throw new Error('Usage: delete-one --key=foods/x.webp [--local|--remote]');
    if (!opts.remote) {
      await withLocalPlatform(async (env) => {
        await env.MEDIA_BUCKET.delete(opts.key);
      });
    } else {
      await deleteObjectRemote(opts.bucket, opts.key);
    }
    console.log(`[r2-media] Deleted ${opts.bucket}/${opts.key} (${opts.remote ? 'remote' : 'local'})`);
  } else {
    console.log(`
Ăn Gì? Cloudflare R2 Media Tool (bucket: ${DEFAULT_BUCKET})

Commands:
  node scripts/r2-media.mjs migrate --local [--skip-d1] [--update-food-data]
  node scripts/r2-media.mjs migrate --remote [--skip-d1] [--update-food-data]
  node scripts/r2-media.mjs verify --local [--base-url=http://127.0.0.1:8787]
  node scripts/r2-media.mjs verify --remote [--base-url=https://an-gi.<subdomain>.workers.dev]
  node scripts/r2-media.mjs pull-local
  node scripts/r2-media.mjs update-food-data
`);
  }
}

main().catch((error) => {
  console.error('[r2-media] Error:', error.message || error);
  process.exit(1);
});
