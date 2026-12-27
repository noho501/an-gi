import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(REPO_ROOT, '.wrangler-assets');

const WHITELIST_FILES = [
  'index.html',
  'manifest.json',
  'sw.js',
];

const WHITELIST_DIRS = [
  'css',
  'js',
  'assets',
  'admin',
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyFileIfChanged(src, dest) {
  ensureDir(path.dirname(dest));
  if (fs.existsSync(dest)) {
    const srcStat = fs.statSync(src);
    const destStat = fs.statSync(dest);
    if (srcStat.size === destStat.size && Math.abs(srcStat.mtimeMs - destStat.mtimeMs) < 1000) {
      return false;
    }
  }
  fs.copyFileSync(src, dest);
  return true;
}

function syncDirectory(srcDir, destDir, expectedRelPaths, baseRel = '') {
  if (!fs.existsSync(srcDir)) return 0;
  ensureDir(destDir);

  let copied = 0;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'Thumbs.db') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const relPath = baseRel ? `${baseRel}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      copied += syncDirectory(srcPath, destPath, expectedRelPaths, relPath);
    } else if (entry.isFile()) {
      expectedRelPaths.add(relPath);
      if (copyFileIfChanged(srcPath, destPath)) {
        copied += 1;
      }
    }
  }
  return copied;
}

function pruneStaleFiles(dirPath, expectedRelPaths, baseRel = '') {
  if (!fs.existsSync(dirPath)) return 0;
  let removed = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    const relPath = baseRel ? `${baseRel}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      removed += pruneStaleFiles(fullPath, expectedRelPaths, relPath);
      const remaining = fs.readdirSync(fullPath);
      if (remaining.length === 0) {
        fs.rmdirSync(fullPath);
      }
    } else if (!expectedRelPaths.has(relPath)) {
      fs.unlinkSync(fullPath);
      removed += 1;
    }
  }
  return removed;
}

function buildFoodAssetsIndex(expectedRelPaths) {
  const foodsDir = path.join(REPO_ROOT, 'assets', 'foods');
  const images = [];

  if (fs.existsSync(foodsDir)) {
    const entries = fs.readdirSync(foodsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.webp')) continue;
      const fullPath = path.join(foodsDir, entry.name);
      const stat = fs.statSync(fullPath);
      images.push({
        name: entry.name,
        slug: entry.name.replace(/\.webp$/i, ''),
        path: `assets/foods/${entry.name}`,
        sizeBytes: stat.size,
      });
    }
  }

  images.sort((a, b) => a.name.localeCompare(b.name));

  const indexRel = 'admin/assets-index.json';
  const indexDest = path.join(OUTPUT_DIR, 'admin', 'assets-index.json');
  ensureDir(path.dirname(indexDest));

  const payload = JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      total: images.length,
      images,
    },
    null,
    2,
  );

  expectedRelPaths.add(indexRel);
  const existing = fs.existsSync(indexDest) ? fs.readFileSync(indexDest, 'utf8') : '';
  const normalizeForCompare = (raw) => raw.replace(/"generatedAt": "[^"]*"/, '');
  if (normalizeForCompare(existing) !== normalizeForCompare(payload)) {
    fs.writeFileSync(indexDest, payload, 'utf8');
  }

  return images.length;
}

function main() {
  ensureDir(OUTPUT_DIR);
  const expectedRelPaths = new Set();
  let copied = 0;

  for (const fileName of WHITELIST_FILES) {
    const src = path.join(REPO_ROOT, fileName);
    if (!fs.existsSync(src)) continue;
    expectedRelPaths.add(fileName);
    if (copyFileIfChanged(src, path.join(OUTPUT_DIR, fileName))) {
      copied += 1;
    }
  }

  for (const dirName of WHITELIST_DIRS) {
    copied += syncDirectory(
      path.join(REPO_ROOT, dirName),
      path.join(OUTPUT_DIR, dirName),
      expectedRelPaths,
      dirName,
    );
  }

  const imageCount = buildFoodAssetsIndex(expectedRelPaths);
  const removed = pruneStaleFiles(OUTPUT_DIR, expectedRelPaths);

  console.log(
    `[prepare-assets] Synced ${expectedRelPaths.size} public asset(s) to .wrangler-assets/ (updated=${copied}, removed=${removed}, foodWebp=${imageCount}).`,
  );
}

main();
