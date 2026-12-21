import { foods, getFoods } from '../js/foodData.js';
import { QUESTION_FLOW, filterFoods } from '../js/filter.js';
import { MEAL_PERIODS } from '../js/mealPeriods.js';
import { escapeHtml } from '../js/foodVisuals.js';
import {
  buildPaginationTokens,
  formatExactDateTime,
  formatRelativeTime,
  HISTORY_PAGE_SIZE,
  paginateItems,
} from '../js/historyUtils.js';

const VALID_CATEGORIES = new Set(Object.keys(QUESTION_FLOW));
const VALID_STYLES = new Set(['Món nước', 'Món khô']);
const VALID_MEALS = new Set(MEAL_PERIODS.map((period) => period.id));
const MIN_ITEMS_PER_SUBCATEGORY = 5;

const errors = [];
const warnings = [];

// 1. Validate async getter & dataset schema
const asyncFoods = await getFoods();
if (!Array.isArray(asyncFoods) || asyncFoods.length !== foods.length) {
  errors.push('getFoods() did not return the expected foods array.');
}

const seenIds = new Set();
const seenNames = new Set();

for (let index = 0; index < foods.length; index += 1) {
  const item = foods[index];
  const expectedId = index + 1;

  if (item.id !== expectedId) {
    errors.push(`ID không tuần tự ở vị trí ${index}: nhận ${item.id}, kỳ vọng ${expectedId}.`);
  }
  if (seenIds.has(item.id)) {
    errors.push(`Trùng ID: ${item.id}`);
  }
  seenIds.add(item.id);

  const normalizedName = String(item.name || '').trim().toLowerCase();
  if (!normalizedName) {
    errors.push(`Tên rỗng ở ID ${item.id}`);
  } else if (seenNames.has(normalizedName)) {
    errors.push(`Trùng tên món: "${item.name}" (ID ${item.id})`);
  }
  seenNames.add(normalizedName);

  if (String(item.name || '').length > 35) {
    warnings.push(`Tên món dài (>35 ký tự): "${item.name}" (ID ${item.id})`);
  }

  if (!VALID_CATEGORIES.has(item.category)) {
    errors.push(`Category không hợp lệ ở ID ${item.id}: "${item.category}"`);
  }
  if (!VALID_STYLES.has(item.style)) {
    errors.push(`Style không hợp lệ ở ID ${item.id}: "${item.style}"`);
  }
  if (!Array.isArray(item.meal) || !item.meal.length || item.meal.some((meal) => !VALID_MEALS.has(meal))) {
    errors.push(`Meal không hợp lệ ở ID ${item.id}: ${JSON.stringify(item.meal)}`);
  }
  if (!Array.isArray(item.tags) || !item.tags.length) {
    errors.push(`Thiếu tags ở ID ${item.id}`);
  }
}

// 2. Validate coverage across every category × subcategory
for (const [category, questions] of Object.entries(QUESTION_FLOW)) {
  for (const option of questions[0].options) {
    const matched = filterFoods(foods, category, { subcategory: option.id }, 'lunch');
    if (matched.length < MIN_ITEMS_PER_SUBCATEGORY) {
      errors.push(`Subcategory "${category} -> ${option.id}" chỉ có ${matched.length} món (< ${MIN_ITEMS_PER_SUBCATEGORY}).`);
    }
  }
}

// 3. Validate meal-period prioritization when matches > 30
const breakfastAnNo = filterFoods(foods, 'Ăn no', { subcategory: 'any' }, 'breakfast');
const breakfastMatchCount = breakfastAnNo.filter((item) => item.meal.includes('breakfast')).length;
if (breakfastMatchCount < breakfastAnNo.length) {
  errors.push(`Ưu tiên khung giờ sáng thất bại: chỉ ${breakfastMatchCount}/${breakfastAnNo.length} món có tag breakfast.`);
}

// 4. Validate excludeIds removes previously seen dishes
const firstBatch = filterFoods(foods, 'Đồ uống', { subcategory: 'coffee' }, 'breakfast');
const excludedIds = firstBatch.slice(0, 4).map((item) => item.id);
const secondBatch = filterFoods(foods, 'Đồ uống', { subcategory: 'coffee' }, 'breakfast', excludedIds);
const leaked = secondBatch.filter((item) => excludedIds.includes(item.id));
if (leaked.length) {
  errors.push(`excludeIds bị rò rỉ ${leaked.length} món đã loại trừ.`);
}

// 5. Validate explicit answers.subcategory lookup regardless of extra answer keys
const withExtraKey = filterFoods(foods, 'Đồ uống', { mood: 'cold', subcategory: 'milkTea' }, 'lunch');
if (!withExtraKey.length || !withExtraKey.every((item) => item.tags.includes('milk-tea'))) {
  errors.push('getSelectedSubcategory() không đọc đúng answers.subcategory khi có thêm key khác trong answers.');
}

// 6. Validate escapeHtml safety
const escaped = escapeHtml('<img src="x" onerror=\'alert(1)\'>&');
if (escaped.includes('<') || escaped.includes('>') || escaped.includes('"') || escaped.includes("'")) {
  errors.push(`escapeHtml() chưa escape đầy đủ: ${escaped}`);
}

// 7. Validate history relative time & exact datetime formatting
const baseNow = new Date(2026, 11, 21, 19, 30, 0).getTime();
const timeCases = [
  [baseNow - 20 * 1000, 'Vừa xong'],
  [baseNow - 60 * 1000, '1 phút trước'],
  [baseNow - 5 * 60 * 1000, '5 phút trước'],
  [baseNow - 23 * 60 * 60 * 1000, '23 giờ trước'],
  [baseNow - 3 * 24 * 60 * 60 * 1000, '3 ngày trước'],
  [baseNow - 14 * 24 * 60 * 60 * 1000, '2 tuần trước'],
  [baseNow - 62 * 24 * 60 * 60 * 1000, '2 tháng trước'],
  [baseNow - 365 * 24 * 60 * 60 * 1000, '1 năm trước'],
];
for (const [ts, expected] of timeCases) {
  const actual = formatRelativeTime(ts, baseNow);
  if (actual !== expected) {
    errors.push(`formatRelativeTime mismatch: expected "${expected}", got "${actual}"`);
  }
}
const exactStr = formatExactDateTime(baseNow);
if (exactStr !== '21/12/2026 · 19:30') {
  errors.push(`formatExactDateTime mismatch: got "${exactStr}"`);
}

// 8. Validate pagination slicing & smooth ellipsis token algorithm
const sampleItems = Array.from({ length: 45 }, (_, i) => i + 1);
const page1 = paginateItems(sampleItems, 1, HISTORY_PAGE_SIZE);
const page3 = paginateItems(sampleItems, 3, HISTORY_PAGE_SIZE);
const pageOverflow = paginateItems(sampleItems, 99, HISTORY_PAGE_SIZE);
if (page1.totalPages !== 3 || page1.items.length !== 20 || page3.items.length !== 5 || pageOverflow.currentPage !== 3) {
  errors.push('paginateItems() slicing/clamping failed.');
}

const tokenCases = [
  [1, 1, []],
  [1, 5, [1, 2, 3, 4, 5]],
  [1, 7, [1, 2, 3, 'ellipsis-right', 7]],
  [4, 7, [1, 2, 3, 4, 5, 6, 7]],
  [1, 10, [1, 2, 3, 'ellipsis-right', 10]],
  [2, 10, [1, 2, 3, 'ellipsis-right', 10]],
  [3, 10, [1, 2, 3, 4, 'ellipsis-right', 10]],
  [4, 10, [1, 2, 3, 4, 5, 'ellipsis-right', 10]],
  [5, 10, [1, 'ellipsis-left', 4, 5, 6, 'ellipsis-right', 10]],
  [7, 10, [1, 'ellipsis-left', 6, 7, 8, 9, 10]],
  [9, 10, [1, 'ellipsis-left', 8, 9, 10]],
  [10, 10, [1, 'ellipsis-left', 8, 9, 10]],
];
for (const [curr, total, expected] of tokenCases) {
  const actual = buildPaginationTokens(curr, total);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    errors.push(`buildPaginationTokens(${curr}, ${total}) expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

console.log(`Validated ${foods.length} dishes across ${VALID_CATEGORIES.size} categories.`);
if (warnings.length) {
  console.warn(`Warnings (${warnings.length}):`);
  warnings.forEach((warning) => console.warn(`  - ${warning}`));
}

if (errors.length) {
  console.error(`FAILED with ${errors.length} error(s):`);
  errors.forEach((error) => console.error(`  - ${error}`));
  process.exit(1);
}

console.log('ALL CHECKS PASSED.');
