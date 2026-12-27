import { findSimilarDishes } from './similarity.js';
import {
  evaluateSubcategoryCoverage,
  normalizeName,
  slugifyVietnamese,
  VALID_CATEGORIES,
  VALID_MEALS,
  VALID_STYLES,
} from './validators.js';

export class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function safeParseArray(jsonText) {
  try {
    const parsed = JSON.parse(jsonText);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function mapRowToPublicFood(row) {
  const item = {
    id: Number(row.id),
    name: row.name,
    meal: safeParseArray(row.meal_json),
    category: row.category,
    style: row.style,
    tags: safeParseArray(row.tags_json),
  };
  if (row.image) {
    item.image = row.image;
  }
  return item;
}

export function mapRowToAdminFood(row) {
  return {
    ...mapRowToPublicFood(row),
    slug: row.slug,
    image: row.image || '',
    is_active: Number(row.is_active) === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getPublicFoods(db) {
  const { results } = await db
    .prepare(
      `SELECT id, name, category, style, meal_json, tags_json, image, updated_at
       FROM foods
       WHERE is_active = 1
       ORDER BY id ASC`,
    )
    .all();

  let maxUpdatedAt = '';
  const items = results.map((row) => {
    if (row.updated_at && row.updated_at > maxUpdatedAt) {
      maxUpdatedAt = row.updated_at;
    }
    return mapRowToPublicFood(row);
  });

  return {
    items,
    etag: `W/"foods-${items.length}-${maxUpdatedAt || 'empty'}"`,
  };
}

export async function getAdminStats(db) {
  const summary = await db
    .prepare(
      `SELECT
        COUNT(*) AS totalAll,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS totalActive,
        SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS totalInactive,
        SUM(CASE WHEN is_active = 1 AND image IS NOT NULL AND trim(image) != '' THEN 1 ELSE 0 END) AS activeWithImage,
        SUM(CASE WHEN is_active = 1 AND (image IS NULL OR trim(image) = '') THEN 1 ELSE 0 END) AS activeWithoutImage
       FROM foods`,
    )
    .first();

  const { results: catRows } = await db
    .prepare(
      `SELECT category, COUNT(*) AS count
       FROM foods
       WHERE is_active = 1
       GROUP BY category`,
    )
    .all();

  const byCategory = {};
  for (const cat of VALID_CATEGORIES) {
    byCategory[cat] = 0;
  }
  for (const row of catRows) {
    byCategory[row.category] = Number(row.count || 0);
  }

  const totalActive = Number(summary?.totalActive || 0);
  const activeWithImage = Number(summary?.activeWithImage || 0);

  return {
    totalAll: Number(summary?.totalAll || 0),
    totalActive,
    totalInactive: Number(summary?.totalInactive || 0),
    activeWithImage,
    activeWithoutImage: Number(summary?.activeWithoutImage || 0),
    imageCoveragePct: totalActive > 0 ? Number(((activeWithImage / totalActive) * 100).toFixed(1)) : 0,
    byCategory,
  };
}

export async function listAdminFoods(db, params = {}) {
  const whereClauses = [];
  const bindings = [];

  const status = String(params.status || 'active').toLowerCase();
  if (status === 'active') {
    whereClauses.push('is_active = 1');
  } else if (status === 'inactive') {
    whereClauses.push('is_active = 0');
  }

  const category = String(params.category || '').trim();
  if (category && VALID_CATEGORIES.includes(category)) {
    whereClauses.push('category = ?');
    bindings.push(category);
  }

  const style = String(params.style || '').trim();
  if (style && VALID_STYLES.includes(style)) {
    whereClauses.push('style = ?');
    bindings.push(style);
  }

  const meal = String(params.meal || '').trim().toLowerCase();
  if (meal && VALID_MEALS.includes(meal)) {
    whereClauses.push('meal_json LIKE ?');
    bindings.push(`%"${meal}"%`);
  }

  const hasImage = String(params.hasImage || 'all').toLowerCase();
  if (hasImage === 'yes') {
    whereClauses.push("image IS NOT NULL AND trim(image) != ''");
  } else if (hasImage === 'no') {
    whereClauses.push("(image IS NULL OR trim(image) = '')");
  }

  const rawQuery = String(params.q || '').trim();
  if (rawQuery) {
    const qNorm = normalizeName(rawQuery);
    const qSlug = slugifyVietnamese(rawQuery);
    const numericId = /^\d+$/.test(rawQuery) ? Number.parseInt(rawQuery, 10) : null;

    const searchParts = ['name_normalized LIKE ?'];
    bindings.push(`%${qNorm}%`);

    if (qSlug) {
      searchParts.push('slug LIKE ?');
      bindings.push(`%${qSlug}%`);
    }
    if (numericId !== null) {
      searchParts.push('id = ?');
      bindings.push(numericId);
    }
    whereClauses.push(`(${searchParts.join(' OR ')})`);
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const sortMap = {
    updated_desc: 'updated_at DESC, id DESC',
    id_asc: 'id ASC',
    id_desc: 'id DESC',
    name_asc: 'name_normalized ASC, id ASC',
  };
  const orderBy = sortMap[params.sort] || sortMap.updated_desc;

  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.pageSize, 10) || 20));
  const requestedPage = Math.max(1, Number.parseInt(params.page, 10) || 1);

  const countRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM foods ${whereSql}`)
    .bind(...bindings)
    .first();

  const totalItems = Number(countRow?.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const offset = (currentPage - 1) * pageSize;

  const { results } = await db
    .prepare(
      `SELECT id, name, slug, category, style, meal_json, tags_json, image, is_active, created_at, updated_at
       FROM foods
       ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
    )
    .bind(...bindings, pageSize, offset)
    .all();

  const stats = await getAdminStats(db);

  return {
    items: results.map(mapRowToAdminFood),
    pagination: {
      page: currentPage,
      pageSize,
      totalItems,
      totalPages,
    },
    stats,
  };
}

export async function getFoodById(db, id) {
  const row = await db
    .prepare(
      `SELECT id, name, slug, category, style, meal_json, tags_json, image, is_active, created_at, updated_at
       FROM foods
       WHERE id = ?`,
    )
    .bind(id)
    .first();

  return row ? mapRowToAdminFood(row) : null;
}

async function generateUniqueSlug(db, baseSlug, excludeId = null) {
  let candidate = baseSlug || 'mon-an';
  let suffix = 2;

  while (suffix < 500) {
    const existing = excludeId
      ? await db.prepare('SELECT id FROM foods WHERE slug = ? AND id != ?').bind(candidate, excludeId).first()
      : await db.prepare('SELECT id FROM foods WHERE slug = ?').bind(candidate).first();

    if (!existing) return candidate;
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return `${baseSlug}-${Date.now()}`;
}

export async function writeAuditLog(db, actor, action, targetId, summary) {
  await db
    .prepare(
      `INSERT INTO admin_audit_logs (actor, action, target_id, summary, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      String(actor || 'system'),
      String(action),
      targetId ?? null,
      String(summary || ''),
      new Date().toISOString(),
    )
    .run();
}

export async function findSimilarFoodsInDb(db, name, { excludeId = null, maxResults = 5 } = {}) {
  const clean = String(name || '').trim();
  if (clean.length < 2) {
    return { exactMatch: null, similarItems: [] };
  }
  const { results } = await db
    .prepare('SELECT id, name, slug, category, is_active FROM foods ORDER BY id ASC')
    .all();

  return findSimilarDishes(clean, results, { excludeId, maxResults });
}

export async function createFood(db, data, actor, { forceCreate = false } = {}) {
  const existing = await db
    .prepare('SELECT id, name, category, is_active FROM foods WHERE name_normalized = ?')
    .bind(data.name_normalized)
    .first();

  if (existing) {
    const stateLabel = Number(existing.is_active) === 1 ? 'đang hiển thị' : 'đang bị ẩn';
    throw new HttpError(
      409,
      `Món "${existing.name}" đã tồn tại trong danh mục ${existing.category} (ID #${existing.id}, ${stateLabel}).`,
      { code: 'EXACT_DUPLICATE', existing },
    );
  }

  const similarity = await findSimilarFoodsInDb(db, data.name, { maxResults: 5 });
  if (similarity.exactMatch) {
    const ex = similarity.exactMatch;
    const stateLabel = ex.is_active ? 'đang hiển thị' : 'đang bị ẩn';
    throw new HttpError(
      409,
      `Món "${ex.name}" đã tồn tại trong danh mục ${ex.category} (ID #${ex.id}, ${stateLabel}).`,
      { code: 'EXACT_DUPLICATE', existing: ex },
    );
  }

  if (similarity.similarItems.length > 0 && !forceCreate) {
    const namesPreview = similarity.similarItems
      .slice(0, 3)
      .map((item) => `"${item.name}"`)
      .join(', ');
    throw new HttpError(
      409,
      `Phát hiện ${similarity.similarItems.length} món tương tự đã tồn tại (${namesPreview}). Vui lòng xác nhận nếu bạn vẫn muốn thêm món này.`,
      {
        code: 'SIMILAR_FOODS_FOUND',
        requiresConfirmation: true,
        similarItems: similarity.similarItems,
      },
    );
  }

  const slug = await generateUniqueSlug(db, data.slugBase);
  const now = new Date().toISOString();

  const insertResult = await db
    .prepare(
      `INSERT INTO foods (name, name_normalized, slug, category, style, meal_json, tags_json, image, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      data.name,
      data.name_normalized,
      slug,
      data.category,
      data.style,
      JSON.stringify(data.meal),
      JSON.stringify(data.tags),
      data.image,
      data.is_active,
      now,
      now,
    )
    .run();

  const newId = Number(insertResult.meta?.last_row_id);
  const noteSuffix = forceCreate && similarity.similarItems.length > 0
    ? ' (đã xác nhận thêm dù có món tương tự)'
    : '';
  await writeAuditLog(db, actor, 'CREATE_FOOD', newId, `Thêm món "${data.name}" (${data.category})${noteSuffix}`);
  return getFoodById(db, newId);
}

export async function updateFood(db, id, data, actor) {
  const existing = await db
    .prepare('SELECT id, name, name_normalized, slug FROM foods WHERE id = ?')
    .bind(id)
    .first();

  if (!existing) {
    throw new HttpError(404, `Không tìm thấy món ăn ID #${id}.`);
  }

  const duplicate = await db
    .prepare('SELECT id, name, category FROM foods WHERE name_normalized = ? AND id != ?')
    .bind(data.name_normalized, id)
    .first();

  if (duplicate) {
    throw new HttpError(
      409,
      `Tên món "${duplicate.name}" đã trùng với món ID #${duplicate.id} (${duplicate.category}).`,
    );
  }

  const slug = existing.name_normalized === data.name_normalized
    ? existing.slug
    : await generateUniqueSlug(db, data.slugBase, id);

  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE foods
       SET name = ?, name_normalized = ?, slug = ?, category = ?, style = ?,
           meal_json = ?, tags_json = ?, image = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(
      data.name,
      data.name_normalized,
      slug,
      data.category,
      data.style,
      JSON.stringify(data.meal),
      JSON.stringify(data.tags),
      data.image,
      data.is_active,
      now,
      id,
    )
    .run();

  await writeAuditLog(db, actor, 'UPDATE_FOOD', id, `Cập nhật món #${id} "${data.name}" (${data.category})`);
  return getFoodById(db, id);
}

export async function setFoodStatus(db, id, isActive, actor) {
  const existing = await db
    .prepare('SELECT id, name, is_active FROM foods WHERE id = ?')
    .bind(id)
    .first();

  if (!existing) {
    throw new HttpError(404, `Không tìm thấy món ăn ID #${id}.`);
  }

  const nextVal = isActive ? 1 : 0;
  const now = new Date().toISOString();

  await db
    .prepare('UPDATE foods SET is_active = ?, updated_at = ? WHERE id = ?')
    .bind(nextVal, now, id)
    .run();

  const action = nextVal === 1 ? 'RESTORE_FOOD' : 'HIDE_FOOD';
  const verb = nextVal === 1 ? 'Hiển thị lại' : 'Ẩn';
  await writeAuditLog(db, actor, action, id, `${verb} món #${id} "${existing.name}"`);
  return getFoodById(db, id);
}

export async function deleteFood(db, id, { permanent = false, userRole = 'editor' }, actor) {
  const existing = await db
    .prepare('SELECT id, name, is_active FROM foods WHERE id = ?')
    .bind(id)
    .first();

  if (!existing) {
    throw new HttpError(404, `Không tìm thấy món ăn ID #${id}.`);
  }

  if (!permanent) {
    return {
      mode: 'soft',
      food: await setFoodStatus(db, id, false, actor),
    };
  }

  if (userRole !== 'super_admin') {
    throw new HttpError(403, 'Chỉ tài khoản super_admin mới được xóa vĩnh viễn món ăn.');
  }

  if (Number(existing.is_active) === 1) {
    throw new HttpError(
      400,
      'Vui lòng ẩn món ăn trước khi xóa vĩnh viễn để tránh thao tác nhầm.',
    );
  }

  await db.prepare('DELETE FROM foods WHERE id = ?').bind(id).run();
  await writeAuditLog(db, actor, 'DELETE_FOOD', id, `Xóa vĩnh viễn món #${id} "${existing.name}"`);

  return {
    mode: 'permanent',
    deletedId: id,
    deletedName: existing.name,
  };
}

export async function getHealthReport(db) {
  const [{ items: activeFoods }, stats] = await Promise.all([
    getPublicFoods(db),
    getAdminStats(db),
  ]);

  const coverage = evaluateSubcategoryCoverage(activeFoods);
  const longNames = activeFoods
    .filter((food) => String(food.name || '').length > 35)
    .map((food) => ({ id: food.id, name: food.name, length: food.name.length }));

  return {
    stats,
    coverage,
    longNames,
  };
}

export async function listAuditLogs(db, limit = 40) {
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 40));
  const { results } = await db
    .prepare(
      `SELECT id, actor, action, target_id, summary, created_at
       FROM admin_audit_logs
       ORDER BY id DESC
       LIMIT ?`,
    )
    .bind(safeLimit)
    .all();

  return results;
}

export async function getUsedImagesMap(db) {
  const { results } = await db
    .prepare("SELECT id, name, image, is_active FROM foods WHERE image IS NOT NULL AND trim(image) != ''")
    .all();

  const map = new Map();
  for (const row of results) {
    if (!map.has(row.image)) {
      map.set(row.image, []);
    }
    map.get(row.image).push({
      id: Number(row.id),
      name: row.name,
      is_active: Number(row.is_active) === 1,
    });
  }
  return map;
}
