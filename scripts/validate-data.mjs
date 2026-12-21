import { foods, getFoods } from '../js/foodData.js';
import { QUESTION_FLOW, filterFoods } from '../js/filter.js';
import { MEAL_PERIODS } from '../js/mealPeriods.js';
import { escapeHtml } from '../js/foodVisuals.js';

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
