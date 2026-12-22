// Central Semantic Icon Registry for "Ăn Gì?" (67 Warm Kawaii SVG icons in assets/icons/)

export const ICON_META = {
  // 24 Chef-Cat Mood Icons
  'mood-happy': 'Vui vẻ',
  'mood-grin': 'Cười tươi',
  'mood-drool': 'Thèm ăn',
  'mood-yummy-bowl': 'Ăn ngon',
  'mood-excited': 'Phấn khích',
  'mood-love': 'Yêu thích',
  'mood-celebrate': 'Ăn mừng',
  'mood-chill': 'Thoải mái',
  'mood-smirk': 'Tinh nghịch',
  'mood-thinking': 'Suy nghĩ',
  'mood-nervous': 'Hồi hộp',
  'mood-joy': 'Cười lăn',
  'mood-determined': 'Quyết tâm',
  'mood-worried': 'Lo lắng',
  'mood-crying': 'Khóc òa',
  'mood-rofl': 'Cười ngất',
  'mood-dead': 'Hết ý tưởng',
  'mood-facepalm': 'Bất lực',
  'mood-sad': 'Buồn rầu',
  'mood-victory': 'Chiến thắng',
  'mood-delicious': 'Ngon quá',
  'mood-spot-on': 'Đúng gu',
  'mood-cheer': 'Cố lên',
  'mood-ready': 'Sẵn sàng',

  // 4 Meal Period Icons
  'meal-breakfast': 'Bữa sáng',
  'meal-lunch': 'Bữa trưa',
  'meal-dinner': 'Bữa tối',
  'meal-late-night': 'Ăn khuya',

  // 4 Category Icons
  'cat-anno': 'Ăn no',
  'cat-annhe': 'Ăn nhẹ',
  'cat-anvat': 'Ăn vặt',
  'cat-douong': 'Đồ uống',

  // 20 Subcategory Icons
  'sub-rice': 'Cơm',
  'sub-broth': 'Món nước',
  'sub-noodle': 'Mì',
  'sub-grilled': 'Nướng',
  'sub-hotpot': 'Lẩu',
  'sub-any-meal': 'Gì cũng được',
  'sub-healthy': 'Healthy',
  'sub-bread': 'Bánh',
  'sub-light': 'Nhẹ bụng',
  'sub-dimsum': 'Dimsum',
  'sub-fried': 'Chiên',
  'sub-grilled-snack': 'Nướng ăn vặt',
  'sub-sweet': 'Ngọt',
  'sub-spicy': 'Cay',
  'sub-mixed': 'Trộn / Cuốn',
  'sub-coffee': 'Coffee',
  'sub-milk-tea': 'Trà sữa',
  'sub-refresh': 'Giải khát',
  'sub-smoothie': 'Sinh tố',
  'sub-juice': 'Nước ép',

  // 15 UI & Action Icons
  'ui-rocket': 'Bắt đầu',
  'ui-history': 'Lịch sử',
  'ui-calendar': 'Ngày giờ',
  'ui-trash': 'Xóa',
  'ui-dice': 'Ngẫu nhiên',
  'ui-check': 'Chọn',
  'ui-close': 'Đóng',
  'ui-close-x': 'Đóng',
  'ui-back': 'Quay lại',
  'ui-party': 'Chúc mừng',
  'ui-thumbs-up': 'Chốt',
  'ui-sparkle': 'Lấp lánh',
  'ui-empty-plate': 'Chưa có món',
  'ui-theme-moon': 'Chế độ tối',
  'ui-theme-sun': 'Chế độ sáng',
};

export const ICON_KEYS = Object.freeze(Object.keys(ICON_META));

const DEFAULT_ICON_KEY = 'mood-chill';
const MAX_ICON_SIZE = 60;

// Defensive fallback map for stale cached module transitions (never replaces primary semantic keys)
const LEGACY_EMOJI_FALLBACK = {
  '🍳': 'meal-breakfast',
  '☀️': 'meal-lunch',
  '☀': 'meal-lunch',
  '🌙': 'meal-dinner',
  '🌃': 'meal-late-night',
};

export function hasIcon(key) {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(ICON_META, key);
}

export function resolveIconKey(key, fallback = DEFAULT_ICON_KEY) {
  if (hasIcon(key)) return key;
  if (typeof key === 'string' && Object.prototype.hasOwnProperty.call(LEGACY_EMOJI_FALLBACK, key)) {
    return LEGACY_EMOJI_FALLBACK[key];
  }
  return hasIcon(fallback) ? fallback : DEFAULT_ICON_KEY;
}

export function getIconUrl(key, fallback = DEFAULT_ICON_KEY) {
  const safeKey = resolveIconKey(key, fallback);
  return `./assets/icons/${safeKey}.svg`;
}

export function renderIcon(key, { size = 22, className = '', label = '', decorative = true } = {}) {
  const safeKey = resolveIconKey(key);
  const clampedSize = Math.min(Math.max(Number(size) || 22, 14), MAX_ICON_SIZE);
  const classes = ['app-icon', className].filter(Boolean).join(' ');
  const safeAlt = decorative ? '' : escapeAttr(label || ICON_META[safeKey] || '');
  const ariaAttr = decorative ? ' aria-hidden="true"' : '';

  return `<img class="${escapeAttr(classes)}" src="${getIconUrl(safeKey)}" width="${clampedSize}" height="${clampedSize}" style="--icon-size:${clampedSize}px" alt="${safeAlt}" decoding="async" draggable="false"${ariaAttr} />`;
}

// Inline vector artwork (256x256 coordinate space) for data:image/svg+xml food card fallbacks
// (Browsers block external <image href> inside SVG data URIs)
const FALLBACK_ARTWORK_256 = {
  'cat-anno': `
    <g transform="scale(2)" stroke="#4e2112" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M24 66 C26 39 43 29 64 29 C85 29 102 39 104 66 Z" fill="#ffffff"/>
      <path d="M29 58 C42 62 86 62 99 58 C97 64 90 66 64 66 C38 66 31 64 29 58 Z" fill="#ebe2db" stroke="none"/>
      <path d="M46 46 C49 44 52 44 54 46 M66 40 C69 38 72 38 74 40 M76 52 C79 50 82 50 84 52 M40 55 C43 53 46 53 48 55" stroke="#dfd3c8" stroke-width="2"/>
      <path d="M19 66 H109 C106 94 90 107 64 107 C38 107 22 94 19 66 Z" fill="#ff7055"/>
      <path d="M30 78 C46 84 82 84 98 78" stroke="#ffd4c4" stroke-width="2.2"/>
      <path d="M46 106 H82 C82 111 78 114 73 114 H55 C50 114 46 111 46 106 Z" fill="#e65b42"/>
    </g>
  `,
  'sub-broth': `
    <g transform="scale(2)" stroke="#4e2112" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M36 22 H102 M36 31 H102" stroke="#c77b47" stroke-width="3.8"/>
      <path d="M45 31 V62 M52 31 V62 M59 31 V62" stroke="#ffbe3b" stroke-width="3.1"/>
      <ellipse cx="64" cy="64" rx="42" ry="13" fill="#ffcf70"/>
      <ellipse cx="78" cy="62" rx="8" ry="4.5" fill="#6cc26e"/>
      <path d="M22 64 C23 93 40 108 64 108 C88 108 105 93 106 64 C94 70 34 70 22 64 Z" fill="#ff7055"/>
      <path d="M34 79 C48 84 80 84 94 79" stroke="#ffe2cf" stroke-width="2.1"/>
      <path d="M46 107 H82 C82 112 78 115 73 115 H55 C50 115 46 112 46 107 Z" fill="#e65b42"/>
    </g>
  `,
  'cat-annhe': `
    <g transform="scale(2)" stroke="#4e2112" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <rect x="20" y="79" width="88" height="22" rx="10" fill="#f3b768"/>
      <rect x="24" y="82" width="80" height="14" rx="7" fill="#fff6e6" stroke="none"/>
      <path d="M24 72 H104 C106 72 107 79 102 81 H26 C21 79 22 72 24 72 Z" fill="#ff7055"/>
      <path d="M22 63 H106 L98 75 L76 69 L54 76 L32 69 Z" fill="#ffd44d"/>
      <path d="M18 59 C25 53 33 64 41 58 C49 52 57 64 65 58 C73 52 81 64 89 58 C97 53 104 58 110 60 C110 66 104 68 96 67 C85 68 43 68 24 67 C18 66 17 62 18 59 Z" fill="#6cc26e"/>
      <path d="M22 44 C22 33 32 28 46 28 H82 C96 28 106 33 106 44 V54 C106 58 102 61 96 61 H32 C26 61 22 58 22 54 Z" fill="#f3b768"/>
      <path d="M27 45 C27 37 35 33 47 33 H81 C93 33 101 37 101 45 V52 C101 55 98 57 93 57 H35 C30 57 27 55 27 52 Z" fill="#fff8ec" stroke="none"/>
    </g>
  `,
  'cat-anvat': `
    <g transform="scale(2)" stroke="#4e2112" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <rect x="33" y="24" width="12" height="44" rx="5.5" fill="#ffd44d" transform="rotate(-9 39 46)"/>
      <rect x="48" y="17" width="12" height="50" rx="5.5" fill="#ffbe3b" transform="rotate(-3 54 42)"/>
      <rect x="64" y="16" width="12" height="52" rx="5.5" fill="#ffd44d" transform="rotate(3 70 42)"/>
      <rect x="80" y="23" width="12" height="45" rx="5.5" fill="#ffbe3b" transform="rotate(10 86 45)"/>
      <path d="M25 56 C38 66 90 66 103 56 L93 108 C92 113 87 116 82 116 H46 C41 116 36 113 35 108 Z" fill="#ff7055"/>
      <circle cx="64" cy="88" r="10.5" fill="#ffe8c9"/>
    </g>
  `,
  'cat-douong': `
    <g transform="scale(2)" stroke="#4e2112" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M84 16 L71 21 L66 44" stroke-width="5.6"/>
      <path d="M84 16 L71 21 L66 44" stroke="#ff7055" stroke-width="2.6"/>
      <path d="M35 46 H93 L86 108 C85 113 81 116 76 116 H52 C47 116 43 113 42 108 Z" fill="#ff8f74"/>
      <path d="M39 68 H89 L86 90 H42 Z" fill="#fffaf2"/>
      <rect x="29" y="38" width="70" height="10" rx="5" fill="#fffaf2"/>
    </g>
  `,
};

export function getCategoryArtworkSvg(category, style = '') {
  if (category === 'Ăn no') {
    return style === 'Món nước' ? FALLBACK_ARTWORK_256['sub-broth'] : FALLBACK_ARTWORK_256['cat-anno'];
  }
  if (category === 'Ăn nhẹ') return FALLBACK_ARTWORK_256['cat-annhe'];
  if (category === 'Ăn vặt') return FALLBACK_ARTWORK_256['cat-anvat'];
  if (category === 'Đồ uống') return FALLBACK_ARTWORK_256['cat-douong'];
  return FALLBACK_ARTWORK_256['cat-anno'];
}

function escapeAttr(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
