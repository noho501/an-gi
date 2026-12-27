import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { foods } from '../js/foodData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SEED_SQL_PATH = path.join(REPO_ROOT, 'migrations', '0002_seed_foods.sql');

export function normalizeName(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function slugifyVietnamese(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sqlQuote(value) {
  if (value === null || value === undefined || value === '') return 'NULL';
  return `'${String(value).replaceAll("'", "''")}'`;
}

function main() {
  const now = '2026-01-01T00:00:00.000Z';
  const usedSlugs = new Set();

  const lines = [
    '-- 0002_seed_foods.sql',
    `-- Auto-generated seed from js/foodData.js (${foods.length} dishes, preserving IDs 1..${foods.length})`,
    '-- Safe to re-run (INSERT OR IGNORE). Regenerate with `npm run db:seed:gen`.',
    '',
  ];

  for (const food of foods) {
    const name = String(food.name || '').trim().replace(/\s+/g, ' ');
    const nameNormalized = normalizeName(name);

    let slug = '';
    if (typeof food.image === 'string' && /^assets\/foods\/([a-z0-9-]+)\.webp$/.test(food.image)) {
      slug = food.image.match(/^assets\/foods\/([a-z0-9-]+)\.webp$/)[1];
    } else {
      slug = slugifyVietnamese(name) || `dish-${food.id}`;
    }

    if (usedSlugs.has(slug)) {
      slug = `${slug}-${food.id}`;
    }
    usedSlugs.add(slug);

    const mealJson = JSON.stringify(Array.isArray(food.meal) ? food.meal : []);
    const tagsJson = JSON.stringify(Array.isArray(food.tags) ? food.tags : []);
    const image = food.image ? String(food.image).trim() : null;

    lines.push(
      `INSERT OR IGNORE INTO foods (id, name, name_normalized, slug, category, style, meal_json, tags_json, image, is_active, created_at, updated_at) VALUES (${Number(food.id)}, ${sqlQuote(name)}, ${sqlQuote(nameNormalized)}, ${sqlQuote(slug)}, ${sqlQuote(food.category)}, ${sqlQuote(food.style)}, ${sqlQuote(mealJson)}, ${sqlQuote(tagsJson)}, ${sqlQuote(image)}, 1, ${sqlQuote(now)}, ${sqlQuote(now)});`,
    );
  }

  lines.push('');
  fs.writeFileSync(SEED_SQL_PATH, lines.join('\n'), 'utf8');
  console.log(`[seed-d1] Generated ${SEED_SQL_PATH} with ${foods.length} dishes (IDs 1..${foods.length}).`);
}

if (process.argv[1]?.endsWith('seed-d1.mjs')) {
  main();
}
