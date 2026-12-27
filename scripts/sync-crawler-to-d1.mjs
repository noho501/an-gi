import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { foods } from '../js/foodData.js';
import { normalizeName, slugifyVietnamese } from './seed-d1.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SELECTIONS_PATH = path.join(REPO_ROOT, 'tools', 'food-crawler', 'data', 'selections.json');
const MIGRATIONS_DIR = path.join(REPO_ROOT, 'migrations');
const WRANGLER_DIR = path.join(REPO_ROOT, '.wrangler');
const DEFAULT_DELTA_PATH = path.join(WRANGLER_DIR, 'crawler-sync-delta.sql');
const MISSING_EXPORT_PATH = path.join(WRANGLER_DIR, 'missing-images-from-d1.json');

function sqlQuote(value) {
  if (value === null || value === undefined || value === '') return 'NULL';
  return `'${String(value).replaceAll("'", "''")}'`;
}

function parseArgs(argv) {
  return {
    remote: argv.includes('--remote'),
    dryRun: argv.includes('--dry-run'),
    writeMigration: argv.includes('--migration'),
    exportMissing: argv.includes('--export-missing'),
  };
}

function getNextMigrationFilename() {
  const files = fs.existsSync(MIGRATIONS_DIR) ? fs.readdirSync(MIGRATIONS_DIR) : [];
  let maxNum = 0;
  for (const name of files) {
    const match = name.match(/^(\d+)_/);
    if (match) {
      maxNum = Math.max(maxNum, Number.parseInt(match[1], 10));
    }
  }
  const nextNum = String(maxNum + 1).padStart(4, '0');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  return `${nextNum}_crawler_sync_${stamp}.sql`;
}

const WRANGLER_BIN = path.join(REPO_ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

function runWrangler(args, capture = false) {
  return execFileSync(process.execPath, [WRANGLER_BIN, ...args], {
    cwd: REPO_ROOT,
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    shell: false,
  });
}

function exportMissingImagesFromD1(remote) {
  const targetFlag = remote ? '--remote' : '--local';
  const raw = runWrangler(
    [
      'd1',
      'execute',
      'an-gi-db',
      targetFlag,
      '--json',
      '--command',
      "SELECT id, name, slug, category, style, meal_json, tags_json FROM foods WHERE is_active = 1 AND (image IS NULL OR trim(image) = '') ORDER BY id ASC",
    ],
    true,
  );

  const parsed = JSON.parse(raw);
  const rows = parsed?.[0]?.results || [];
  const items = rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    slug: row.slug,
    category: row.category,
    style: row.style,
    meal: JSON.parse(row.meal_json || '[]'),
    tags: JSON.parse(row.tags_json || '[]'),
  }));

  fs.mkdirSync(WRANGLER_DIR, { recursive: true });
  fs.writeFileSync(
    MISSING_EXPORT_PATH,
    JSON.stringify({ exportedAt: new Date().toISOString(), total: items.length, items }, null, 2),
    'utf8',
  );
  console.log(`[sync-crawler-to-d1] Exported ${items.length} active dish(es) missing images from D1 (${targetFlag}) -> ${MISSING_EXPORT_PATH}`);
}

function buildSyncSql() {
  const now = new Date().toISOString();
  const lines = [
    '-- Safe UPSERT sync from tools/food-crawler & js/foodData.js into D1 SQLite',
    '-- Rule: Insert new dishes if missing, update ONLY image path by slug, NEVER overwrite manual Admin edits.',
    '',
  ];

  let insertStatements = 0;
  let imageUpdateStatements = 0;
  let skippedImageClears = 0;

  for (const food of foods) {
    const name = String(food.name || '').trim().replace(/\s+/g, ' ');
    const nameNormalized = normalizeName(name);
    const rawImage = typeof food.image === 'string' ? food.image.trim() : '';
    const r2Match = rawImage.match(/^\/media\/foods\/([a-z0-9-]+)\.(webp|jpg|jpeg|png)$/i);
    const localMatch = rawImage.match(/^assets\/foods\/([a-z0-9-]+)\.webp$/);

    const hasValidImage = Boolean(
      r2Match || (localMatch && fs.existsSync(path.join(REPO_ROOT, rawImage))),
    );

    const slug = r2Match
      ? r2Match[1]
      : (localMatch ? localMatch[1] : (slugifyVietnamese(name) || `dish-${food.id}`));

    const mealJson = JSON.stringify(Array.isArray(food.meal) ? food.meal : []);
    const tagsJson = JSON.stringify(Array.isArray(food.tags) ? food.tags : []);
    const imageVal = hasValidImage
      ? (r2Match ? rawImage : `/media/foods/${localMatch[1]}.webp`)
      : null;

    // 1. Insert new dish ONLY if neither name_normalized nor slug already exists in D1
    lines.push(
      `INSERT OR IGNORE INTO foods (name, name_normalized, slug, category, style, meal_json, tags_json, image, is_active, created_at, updated_at) VALUES (${sqlQuote(name)}, ${sqlQuote(nameNormalized)}, ${sqlQuote(slug)}, ${sqlQuote(food.category)}, ${sqlQuote(food.style)}, ${sqlQuote(mealJson)}, ${sqlQuote(tagsJson)}, ${sqlQuote(imageVal)}, 1, ${sqlQuote(now)}, ${sqlQuote(now)});`,
    );
    insertStatements += 1;

    // 2. For existing dishes in D1, update ONLY the image field when a live WebP/R2 image exists
    if (hasValidImage) {
      lines.push(
        `UPDATE foods SET image = ${sqlQuote(imageVal)}, updated_at = ${sqlQuote(now)} WHERE (slug = ${sqlQuote(slug)} OR name_normalized = ${sqlQuote(nameNormalized)}) AND (image IS NULL OR image != ${sqlQuote(imageVal)});`,
      );
      imageUpdateStatements += 1;
    }
  }

  // 3. Clear image on D1 if crawler Review UI explicitly marked a slug as `skipped`
  if (fs.existsSync(SELECTIONS_PATH)) {
    try {
      const selections = JSON.parse(fs.readFileSync(SELECTIONS_PATH, 'utf8'));
      for (const [slug, entry] of Object.entries(selections || {})) {
        if (entry?.status === 'skipped' && /^[a-z0-9-]+$/.test(slug)) {
          const legacyPath = `assets/foods/${slug}.webp`;
          const r2Path = `/media/foods/${slug}.webp`;
          lines.push(
            `UPDATE foods SET image = NULL, updated_at = ${sqlQuote(now)} WHERE slug = ${sqlQuote(slug)} AND image IN (${sqlQuote(legacyPath)}, ${sqlQuote(r2Path)});`,
          );
          skippedImageClears += 1;
        }
      }
    } catch {
      // ignore malformed selections.json
    }
  }

  lines.push('');
  return {
    sql: lines.join('\n'),
    insertStatements,
    imageUpdateStatements,
    skippedImageClears,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.exportMissing) {
    exportMissingImagesFromD1(args.remote);
    return;
  }

  const { sql, insertStatements, imageUpdateStatements, skippedImageClears } = buildSyncSql();
  const outputPath = args.writeMigration
    ? path.join(MIGRATIONS_DIR, getNextMigrationFilename())
    : DEFAULT_DELTA_PATH;

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, sql, 'utf8');

  console.log(
    `[sync-crawler-to-d1] Prepared ${outputPath} (insertCheck=${insertStatements}, imageUpserts=${imageUpdateStatements}, skippedClears=${skippedImageClears}).`,
  );

  if (args.dryRun) {
    console.log('[sync-crawler-to-d1] Dry-run enabled — skipped D1 execution.');
    return;
  }

  const targetFlag = args.remote ? '--remote' : '--local';
  runWrangler(['d1', 'execute', 'an-gi-db', targetFlag, `--file=${outputPath}`]);
  console.log(`[sync-crawler-to-d1] Successfully synced to D1 (${targetFlag}).`);
}

main();
