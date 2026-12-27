export const VALID_CATEGORIES = ['Ăn no', 'Ăn nhẹ', 'Ăn vặt', 'Đồ uống'];
export const VALID_STYLES = ['Món nước', 'Món khô'];
export const VALID_MEALS = ['breakfast', 'lunch', 'dinner', 'late-night'];

const CATEGORY_SET = new Set(VALID_CATEGORIES);
const STYLE_SET = new Set(VALID_STYLES);
const MEAL_SET = new Set(VALID_MEALS);

export const SUBCATEGORY_CONFIG = {
  'Ăn no': [
    { id: 'rice', label: 'Cơm', tags: ['rice'], defaultStyle: 'Món khô' },
    { id: 'broth', label: 'Món nước', tags: ['broth', 'soup'], defaultStyle: 'Món nước' },
    { id: 'noodle', label: 'Mì', tags: ['noodle', 'pasta'], defaultStyle: 'Món khô' },
    { id: 'grilled', label: 'Nướng', tags: ['grilled', 'bbq', 'roast'], defaultStyle: 'Món khô' },
    { id: 'hotpot', label: 'Lẩu', tags: ['hotpot', 'broth', 'soup'], defaultStyle: 'Món nước' },
    { id: 'any', label: 'Gì cũng được', tags: [], defaultStyle: 'Món khô' },
  ],
  'Ăn nhẹ': [
    { id: 'healthy', label: 'Healthy', tags: ['healthy', 'salad', 'light'], defaultStyle: 'Món khô' },
    { id: 'bread', label: 'Bánh', tags: ['bread', 'sandwich', 'pastry'], defaultStyle: 'Món khô' },
    { id: 'light', label: 'Nhẹ bụng', tags: ['light', 'soup', 'broth', 'porridge'], defaultStyle: 'Món nước' },
    { id: 'dimsum', label: 'Dimsum', tags: ['dimsum', 'dumpling'], defaultStyle: 'Món khô' },
    { id: 'any', label: 'Gì cũng được', tags: [], defaultStyle: 'Món khô' },
  ],
  'Ăn vặt': [
    { id: 'fried', label: 'Chiên', tags: ['fried'], defaultStyle: 'Món khô' },
    { id: 'grilled', label: 'Nướng', tags: ['grilled', 'bbq'], defaultStyle: 'Món khô' },
    { id: 'sweet', label: 'Ngọt', tags: ['sweet', 'dessert'], defaultStyle: 'Món khô' },
    { id: 'spicy', label: 'Cay', tags: ['spicy'], defaultStyle: 'Món khô' },
    { id: 'mixed', label: 'Trộn / Cuốn', tags: ['mixed', 'roll', 'salad'], defaultStyle: 'Món khô' },
    { id: 'any', label: 'Gì cũng được', tags: [], defaultStyle: 'Món khô' },
  ],
  'Đồ uống': [
    { id: 'coffee', label: 'Coffee', tags: ['coffee'], defaultStyle: 'Món nước' },
    { id: 'milkTea', label: 'Trà sữa', tags: ['milk-tea', 'milk_tea', 'milktea'], defaultStyle: 'Món nước' },
    { id: 'refresh', label: 'Giải khát', tags: ['refreshing', 'tea', 'soda', 'cooler'], defaultStyle: 'Món nước' },
    { id: 'smoothie', label: 'Sinh tố', tags: ['smoothie', 'shake', 'frappe'], defaultStyle: 'Món nước' },
    { id: 'juice', label: 'Nước ép', tags: ['juice'], defaultStyle: 'Món nước' },
    { id: 'any', label: 'Gì cũng được', tags: [], defaultStyle: 'Món nước' },
  ],
};

const LOCAL_IMAGE_PATTERN = /^assets\/foods\/[a-z0-9-]+\.webp$/;
const R2_IMAGE_PATTERN = /^\/media\/foods\/[a-z0-9-]+\.(webp|jpg|jpeg|png)$/i;
const MIN_ITEMS_PER_SUBCATEGORY = 5;

export function cleanName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

export function normalizeName(value) {
  return cleanName(value).toLowerCase();
}

export function slugifyVietnamese(input) {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeTag(tag) {
  return String(tag ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const result = [];
  for (const raw of tags) {
    const clean = normalizeTag(raw);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

export function normalizeMeals(meals) {
  if (!Array.isArray(meals)) return [];
  const seen = new Set();
  for (const raw of meals) {
    const clean = String(raw ?? '').trim().toLowerCase();
    if (MEAL_SET.has(clean)) {
      seen.add(clean);
    }
  }
  return VALID_MEALS.filter((meal) => seen.has(meal));
}

export function validateImageValue(rawImage) {
  if (rawImage === undefined || rawImage === null) {
    return { ok: true, value: null };
  }
  const value = String(rawImage).trim();
  if (!value) {
    return { ok: true, value: null };
  }
  if (value.length > 500) {
    return { ok: false, error: 'Đường dẫn ảnh tối đa 500 ký tự.' };
  }
  if (LOCAL_IMAGE_PATTERN.test(value) || R2_IMAGE_PATTERN.test(value)) {
    return { ok: true, value };
  }

  if (value.startsWith('https://')) {
    try {
      const parsed = new URL(value);
      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol === 'https:'
        && host
        && host !== 'localhost'
        && !host.startsWith('127.')
        && !host.startsWith('10.')
        && !host.startsWith('192.168.')
        && host !== '::1'
      ) {
        return { ok: true, value: parsed.toString() };
      }
    } catch {
      // fall through to invalid
    }
    return { ok: false, error: 'URL ảnh https:// không hợp lệ hoặc trỏ tới địa chỉ nội bộ.' };
  }

  return {
    ok: false,
    error: 'Đường dẫn ảnh phải là assets/foods/<slug>.webp, /media/foods/<slug>.webp hoặc URL https:// hợp lệ.',
  };
}

export function validateFoodInput(payload = {}) {
  const errors = [];

  const name = cleanName(payload.name);
  if (name.length < 2 || name.length > 60) {
    errors.push('Tên món phải từ 2 đến 60 ký tự.');
  }

  const category = String(payload.category ?? '').trim();
  if (!CATEGORY_SET.has(category)) {
    errors.push(`Danh mục không hợp lệ. Chỉ chấp nhận: ${VALID_CATEGORIES.join(', ')}.`);
  }

  const style = String(payload.style ?? '').trim();
  if (!STYLE_SET.has(style)) {
    errors.push(`Kiểu món không hợp lệ. Chỉ chấp nhận: ${VALID_STYLES.join(', ')}.`);
  }

  const meal = normalizeMeals(payload.meal);
  if (!meal.length) {
    errors.push('Phải chọn ít nhất 1 khung giờ ăn hợp lệ (breakfast, lunch, dinner, late-night).');
  }

  const tags = normalizeTags(payload.tags);
  if (!tags.length) {
    errors.push('Phải có ít nhất 1 tag hợp lệ để bộ lọc hoạt động.');
  } else if (tags.length > 20) {
    errors.push('Tối đa 20 tags cho mỗi món.');
  }

  const imgCheck = validateImageValue(payload.image);
  if (!imgCheck.ok) {
    errors.push(imgCheck.error);
  }

  const isActive = payload.is_active === undefined
    ? 1
    : (payload.is_active === false || payload.is_active === 0 || payload.is_active === '0' ? 0 : 1);

  if (errors.length) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      name,
      name_normalized: normalizeName(name),
      slugBase: slugifyVietnamese(name) || 'mon-an',
      category,
      style,
      meal,
      tags,
      image: imgCheck.value,
      is_active: isActive,
    },
  };
}

export function evaluateSubcategoryCoverage(activeFoods) {
  const results = [];
  const lowCoverage = [];

  for (const [category, subcategories] of Object.entries(SUBCATEGORY_CONFIG)) {
    const categoryFoods = activeFoods.filter((food) => food.category === category);

    for (const sub of subcategories) {
      let count = 0;
      if (sub.id === 'any') {
        count = categoryFoods.length;
      } else {
        const expected = sub.tags.map(normalizeTag);
        count = categoryFoods.filter((food) => {
          const foodTags = new Set((food.tags || []).map(normalizeTag));
          return expected.some((tag) => foodTags.has(tag));
        }).length;
      }

      const entry = {
        category,
        subcategoryId: sub.id,
        label: sub.label,
        count,
        healthy: count >= MIN_ITEMS_PER_SUBCATEGORY,
      };
      results.push(entry);
      if (!entry.healthy) {
        lowCoverage.push(entry);
      }
    }
  }

  return {
    minRequired: MIN_ITEMS_PER_SUBCATEGORY,
    totalSubcategories: results.length,
    lowCoverageCount: lowCoverage.length,
    lowCoverage,
    subcategories: results,
  };
}
