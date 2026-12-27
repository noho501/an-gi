// Central Semantic Icon Registry for "Ăn Gì?" (67 Warm Kawaii SVG icons served from Cloudflare R2 at /media/icons/)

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
  return `/media/icons/${safeKey}.svg`;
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
  "cat-anno": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M24 66 C26 39 43 29 64 29 C85 29 102 39 104 66 Z\" fill=\"#ffffff\"/> <path d=\"M29 58 C42 62 86 62 99 58 C97 64 90 66 64 66 C38 66 31 64 29 58 Z\" fill=\"#ebe2db\" stroke=\"none\"/> <path d=\"M46 46 C49 44 52 44 54 46 M66 40 C69 38 72 38 74 40 M76 52 C79 50 82 50 84 52 M40 55 C43 53 46 53 48 55\" stroke=\"#dfd3c8\" stroke-width=\"2\"/> <path d=\"M19 66 H109 C106 94 90 107 64 107 C38 107 22 94 19 66 Z\" fill=\"#ff7055\"/> <path d=\"M30 78 C46 84 82 84 98 78\" stroke=\"#ffd4c4\" stroke-width=\"2.2\"/> <path d=\"M46 106 H82 C82 111 78 114 73 114 H55 C50 114 46 111 46 106 Z\" fill=\"#e65b42\"/> </g> </g>",
  "cat-annhe": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <rect x=\"20\" y=\"79\" width=\"88\" height=\"22\" rx=\"10\" fill=\"#f3b768\"/> <rect x=\"24\" y=\"82\" width=\"80\" height=\"14\" rx=\"7\" fill=\"#fff6e6\" stroke=\"none\"/> <path d=\"M24 72 H104 C106 72 107 79 102 81 H26 C21 79 22 72 24 72 Z\" fill=\"#ff7055\"/> <path d=\"M22 63 H106 L98 75 L76 69 L54 76 L32 69 Z\" fill=\"#ffd44d\"/> <path d=\"M18 59 C25 53 33 64 41 58 C49 52 57 64 65 58 C73 52 81 64 89 58 C97 53 104 58 110 60 C110 66 104 68 96 67 C85 68 43 68 24 67 C18 66 17 62 18 59 Z\" fill=\"#6cc26e\"/> <path d=\"M22 44 C22 33 32 28 46 28 H82 C96 28 106 33 106 44 V54 C106 58 102 61 96 61 H32 C26 61 22 58 22 54 Z\" fill=\"#f3b768\"/> <path d=\"M27 45 C27 37 35 33 47 33 H81 C93 33 101 37 101 45 V52 C101 55 98 57 93 57 H35 C30 57 27 55 27 52 Z\" fill=\"#fff8ec\" stroke=\"none\"/> </g> </g>",
  "cat-anvat": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <rect x=\"33\" y=\"24\" width=\"12\" height=\"44\" rx=\"5.5\" fill=\"#ffd44d\" transform=\"rotate(-9 39 46)\"/> <rect x=\"48\" y=\"17\" width=\"12\" height=\"50\" rx=\"5.5\" fill=\"#ffbe3b\" transform=\"rotate(-3 54 42)\"/> <rect x=\"64\" y=\"16\" width=\"12\" height=\"52\" rx=\"5.5\" fill=\"#ffd44d\" transform=\"rotate(3 70 42)\"/> <rect x=\"80\" y=\"23\" width=\"12\" height=\"45\" rx=\"5.5\" fill=\"#ffbe3b\" transform=\"rotate(10 86 45)\"/> <path d=\"M25 56 C38 66 90 66 103 56 L93 108 C92 113 87 116 82 116 H46 C41 116 36 113 35 108 Z\" fill=\"#ff7055\"/> <circle cx=\"64\" cy=\"88\" r=\"10.5\" fill=\"#ffe8c9\"/> </g> </g>",
  "cat-douong": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M84 16 L71 21 L66 44\" stroke-width=\"5.6\"/> <path d=\"M84 16 L71 21 L66 44\" stroke=\"#ff7055\" stroke-width=\"2.6\"/> <path d=\"M35 46 H93 L86 108 C85 113 81 116 76 116 H52 C47 116 43 113 42 108 Z\" fill=\"#ff8f74\"/> <path d=\"M39 68 H89 L86 90 H42 Z\" fill=\"#fffaf2\"/> <rect x=\"29\" y=\"38\" width=\"70\" height=\"10\" rx=\"5\" fill=\"#fffaf2\"/> </g> </g>",
  "sub-rice": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M25 66 C27 40 44 30 64 30 C84 30 101 40 103 66 Z\" fill=\"#ffffff\"/> <path d=\"M46 47 C49 45 52 45 54 47 M66 41 C69 39 72 39 74 41 M76 53 C79 51 82 51 84 53\" stroke=\"#dfd3c8\" stroke-width=\"2\"/> <path d=\"M20 66 H108 C105 94 89 107 64 107 C39 107 23 94 20 66 Z\" fill=\"#ff9774\"/> <path d=\"M46 106 H82 C82 111 78 114 73 114 H55 C50 114 46 111 46 106 Z\" fill=\"#e65b42\"/> </g> </g>",
  "sub-broth": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M36 22 H102 M36 31 H102\" stroke=\"#c77b47\" stroke-width=\"3.8\"/> <path d=\"M45 31 V62 M52 31 V62 M59 31 V62\" stroke=\"#ffbe3b\" stroke-width=\"3.1\"/> <ellipse cx=\"64\" cy=\"64\" rx=\"42\" ry=\"13\" fill=\"#ffcf70\"/> <ellipse cx=\"78\" cy=\"62\" rx=\"8\" ry=\"4.5\" fill=\"#6cc26e\"/> <path d=\"M22 64 C23 93 40 108 64 108 C88 108 105 93 106 64 C94 70 34 70 22 64 Z\" fill=\"#ff7055\"/> <path d=\"M34 79 C48 84 80 84 94 79\" stroke=\"#ffe2cf\" stroke-width=\"2.1\"/> <path d=\"M46 107 H82 C82 112 78 115 73 115 H55 C50 115 46 112 46 107 Z\" fill=\"#e65b42\"/> </g> </g>",
  "sub-noodle": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <ellipse cx=\"64\" cy=\"86\" rx=\"48\" ry=\"22\" fill=\"#fffaf2\"/> <ellipse cx=\"64\" cy=\"86\" rx=\"38\" ry=\"15\" fill=\"#ffe8d6\" stroke=\"#e5c7b3\" stroke-width=\"1.6\"/> <path d=\"M28 84 C30 56 46 46 64 46 C82 46 98 56 100 84 C88 92 40 92 28 84 Z\" fill=\"#ffd44d\"/> <path d=\"M34 74 C44 66 56 76 68 68 C78 62 88 68 95 73 M36 82 C48 75 64 84 78 77 C86 74 92 77 96 80 M44 62 C54 56 68 64 82 58\" stroke=\"#d4891c\" stroke-width=\"2\"/> <path d=\"M46 61 C54 53 74 53 82 61 C84 68 74 74 64 73 C54 74 44 68 46 61 Z\" fill=\"#ff6b57\" stroke=\"none\" opacity=\"0.9\"/> <circle cx=\"54\" cy=\"64\" r=\"6.5\" fill=\"#a84f36\"/> <circle cx=\"72\" cy=\"65\" r=\"6.5\" fill=\"#a84f36\"/> <ellipse cx=\"64\" cy=\"57\" rx=\"6.5\" ry=\"3.5\" fill=\"#6cc26e\"/> <g transform=\"rotate(34 86 38)\"> <path d=\"M84 12 H88 V36 C92 37 93 40 93 45 V52 C93 54 90 54 90 52 V45 H87.5 V52.5 C87.5 54.5 84.5 54.5 84.5 52.5 V45 H82 V52 C82 54 79 54 79 52 V45 C79 40 80 37 84 36 Z\" fill=\"#eef2f6\"/> </g> </g> </g>",
  "sub-grilled": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M64 16 C75 31 94 46 94 72 C94 94 80 110 64 110 C48 110 34 94 34 72 C34 55 43 44 48 36 C49 45 54 49 56 49 C53 36 57 25 64 16 Z\" fill=\"#ff7055\"/> <path d=\"M64 46 C72 58 80 68 80 82 C80 95 72 104 64 104 C56 104 48 95 48 82 C48 70 56 58 64 46 Z\" fill=\"#ffd44d\"/> <path d=\"M64 72 C68 78 71 84 71 90 C71 96 68 100 64 100 C60 100 57 96 57 90 C57 84 60 78 64 72 Z\" fill=\"#fff6d6\" stroke=\"none\"/> </g> </g>",
  "sub-hotpot": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M48 28 C45 22 51 17 48 12 M64 24 C61 18 67 13 64 8 M80 28 C77 22 83 17 80 12\" stroke=\"#f09c67\" stroke-width=\"2.2\"/> <path d=\"M17 62 C17 57 22 56 26 58 M111 62 C111 57 106 56 102 58\" stroke-width=\"3.8\"/> <ellipse cx=\"64\" cy=\"58\" rx=\"38\" ry=\"13\" fill=\"#ff7055\"/> <circle cx=\"50\" cy=\"56\" r=\"5.5\" fill=\"#ffd44d\"/> <ellipse cx=\"66\" cy=\"55\" rx=\"7.5\" ry=\"4\" fill=\"#6cc26e\"/> <circle cx=\"79\" cy=\"57\" r=\"5\" fill=\"#fffaf2\"/> <path d=\"M26 58 V84 C26 100 42 108 64 108 C86 108 102 100 102 84 V58 C90 64 38 64 26 58 Z\" fill=\"#7d5547\"/> <path d=\"M42 113 H86\" stroke=\"#ff7055\" stroke-width=\"3.8\"/> </g> </g>",
  "sub-any-meal": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M14 64 C14 58 20 58 24 60 M114 64 C114 58 108 58 104 60\" stroke-width=\"3.8\"/> <circle cx=\"64\" cy=\"64\" r=\"40\" fill=\"#7d5547\"/> <circle cx=\"64\" cy=\"64\" r=\"32\" fill=\"#ffd466\"/> <circle cx=\"51\" cy=\"56\" r=\"7.5\" fill=\"#ff7055\"/> <ellipse cx=\"75\" cy=\"56\" rx=\"7\" ry=\"4.5\" fill=\"#6cc26e\" transform=\"rotate(20 75 56)\"/> <circle cx=\"63\" cy=\"76\" r=\"7.5\" fill=\"#fffaf2\"/> <circle cx=\"49\" cy=\"74\" r=\"4\" fill=\"#ff9f43\" stroke=\"none\"/> <circle cx=\"78\" cy=\"73\" r=\"4\" fill=\"#ff7055\" stroke=\"none\"/> </g> </g>",
  "sub-healthy": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <circle cx=\"43\" cy=\"53\" r=\"14\" fill=\"#6cc26e\"/> <circle cx=\"64\" cy=\"45\" r=\"16\" fill=\"#88d483\"/> <circle cx=\"85\" cy=\"53\" r=\"14\" fill=\"#6cc26e\"/> <circle cx=\"53\" cy=\"58\" r=\"7\" fill=\"#ff7055\"/> <circle cx=\"75\" cy=\"58\" r=\"7\" fill=\"#ffd44d\"/> <path d=\"M22 64 H106 C102 94 86 108 64 108 C42 108 26 94 22 64 Z\" fill=\"#fffaf2\"/> <path d=\"M36 80 C52 84 76 84 92 80\" stroke=\"#cde8c6\" stroke-width=\"3.8\"/> </g> </g>",
  "sub-bread": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <g transform=\"rotate(-34 64 64)\"> <rect x=\"16\" y=\"42\" width=\"96\" height=\"44\" rx=\"22\" fill=\"#f5b864\"/> <path d=\"M38 45 C36 52 34 57 32 62 M58 43 C56 50 54 57 52 63 M78 45 C76 52 74 57 72 62\" stroke=\"#c97a26\" stroke-width=\"2.6\"/> <path d=\"M26 70 C46 77 82 77 102 70\" stroke=\"#ffe7bd\" stroke-width=\"2.2\"/> </g> </g> </g>",
  "sub-light": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M52 28 C49 23 55 18 52 13 M68 25 C65 20 71 15 68 10\" stroke=\"#f09c67\" stroke-width=\"2.1\"/> <path d=\"M90 28 L76 60\" stroke-width=\"5.4\"/> <path d=\"M90 28 L76 60\" stroke=\"#eef2f6\" stroke-width=\"2.5\"/> <ellipse cx=\"64\" cy=\"62\" rx=\"40\" ry=\"13\" fill=\"#fff1d6\"/> <circle cx=\"52\" cy=\"61\" r=\"3.6\" fill=\"#6cc26e\" stroke=\"none\"/> <circle cx=\"64\" cy=\"64\" r=\"3.6\" fill=\"#ff9478\" stroke=\"none\"/> <circle cx=\"74\" cy=\"60\" r=\"3\" fill=\"#ffd44d\" stroke=\"none\"/> <path d=\"M24 62 C25 91 41 107 64 107 C87 107 103 91 104 62 C92 68 36 68 24 62 Z\" fill=\"#a8d8a2\"/> <path d=\"M47 106 H81 C81 111 77 114 72 114 H56 C51 114 47 111 47 106 Z\" fill=\"#82bd7d\"/> </g> </g>",
  "sub-dimsum": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M20 82 C20 50 40 34 64 34 C88 34 108 50 108 82 C108 92 94 98 64 98 C34 98 20 92 20 82 Z\" fill=\"#fff7e8\"/> <path d=\"M28 83 C40 91 88 91 100 83 C95 93 80 96 64 96 C48 96 33 93 28 83 Z\" fill=\"#ecd8be\" stroke=\"none\"/> <path d=\"M22 76 C24 58 34 46 44 43 C47 47 50 51 53 54 M44 43 C50 39 57 37 64 37 C64 43 64 48 64 52 M64 37 C71 37 78 39 84 43 C81 47 78 51 75 54 M84 43 C94 46 104 58 106 76\" stroke=\"#d9b48a\" stroke-width=\"2.1\"/> <path d=\"M32 62 C36 64 41 66 45 68 M96 62 C92 64 87 66 83 68\" stroke=\"#d9b48a\" stroke-width=\"1.9\"/> </g> </g>",
  "sub-fried": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M25 103 L103 25\" stroke=\"#c78348\" stroke-width=\"4\"/> <path d=\"M37 81 L54 71 L58 90 Z\" fill=\"#f5b858\"/> <ellipse cx=\"67\" cy=\"61\" rx=\"14\" ry=\"11.5\" fill=\"#ff9461\" transform=\"rotate(-45 67 61)\"/> <circle cx=\"86\" cy=\"42\" r=\"12.5\" fill=\"#ffd44d\"/> </g> </g>",
  "sub-grilled-snack": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M18 84 C21 47 44 34 64 34 C84 34 107 47 110 84 Z\" fill=\"#ffd44d\"/> <path d=\"M26 73 C36 62 47 70 57 62 C67 54 79 68 91 60 C98 56 102 62 104 71\" stroke=\"#6cc26e\" stroke-width=\"4.6\"/> <circle cx=\"51\" cy=\"69\" r=\"5\" fill=\"#ff7055\" stroke=\"none\"/> <circle cx=\"76\" cy=\"68\" r=\"5\" fill=\"#ff7055\" stroke=\"none\"/> <path d=\"M18 84 C23 70 44 66 64 66 C84 66 105 70 110 84 C105 95 86 99 64 99 C42 99 23 95 18 84 Z\" fill=\"#f5b449\"/> </g> </g>",
  "sub-sweet": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M25 103 L103 25\" stroke=\"#c78348\" stroke-width=\"4\"/> <circle cx=\"47\" cy=\"81\" r=\"13.5\" fill=\"#a8e09e\"/> <circle cx=\"67\" cy=\"61\" r=\"13.5\" fill=\"#fffaf2\"/> <circle cx=\"87\" cy=\"41\" r=\"13.5\" fill=\"#ffa8ba\"/> </g> </g>",
  "sub-spicy": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M84 26 C86 18 94 14 100 16\" stroke=\"#57ad5c\" stroke-width=\"4\"/> <path d=\"M82 28 C96 34 97 58 84 78 C70 98 44 107 26 103 C22 102 22 97 28 93 C44 86 58 72 64 52 C68 38 74 26 82 28 Z\" fill=\"#ff5447\"/> <path d=\"M74 44 C72 56 64 70 50 82\" stroke=\"#ffa196\" stroke-width=\"2.2\"/> </g> </g>",
  "sub-mixed": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <g transform=\"rotate(-24 64 64)\"> <rect x=\"26\" y=\"42\" width=\"76\" height=\"44\" rx=\"18\" fill=\"#fffaf2\"/> <ellipse cx=\"48\" cy=\"64\" rx=\"10\" ry=\"13\" fill=\"#ff8466\"/> <ellipse cx=\"72\" cy=\"64\" rx=\"11\" ry=\"13\" fill=\"#6cc26e\"/> <path d=\"M84 52 C92 56 92 72 84 76\" stroke=\"#ff9a8e\" stroke-width=\"3\"/> </g> </g> </g>",
  "sub-coffee": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M46 30 C43 24 49 19 46 14 M64 26 C61 20 67 15 64 10\" stroke=\"#c98e63\" stroke-width=\"2.2\"/> <path d=\"M86 54 H98 C106 54 110 60 110 68 C110 76 105 82 97 82 H86\" fill=\"none\" stroke-width=\"3.6\"/> <path d=\"M26 44 H88 V84 C88 100 76 110 57 110 C38 110 26 100 26 84 Z\" fill=\"#fffaf2\"/> <ellipse cx=\"57\" cy=\"48\" rx=\"28\" ry=\"6.5\" fill=\"#9c5e3c\"/> <path d=\"M22 108 C32 114 82 114 92 108\" stroke-width=\"2.5\"/> </g> </g>",
  "sub-milk-tea": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M72 14 L66 42\" stroke=\"#e0638c\" stroke-width=\"6.2\"/> <path d=\"M36 44 H92 L84 109 C83 113 79 116 75 116 H53 C49 116 45 113 44 109 Z\" fill=\"#f3c596\"/> <rect x=\"30\" y=\"38\" width=\"68\" height=\"10\" rx=\"5\" fill=\"#fffaf2\"/> <circle cx=\"52\" cy=\"96\" r=\"5.2\" fill=\"#4e2112\" stroke=\"none\"/> <circle cx=\"65\" cy=\"103\" r=\"5.2\" fill=\"#4e2112\" stroke=\"none\"/> <circle cx=\"77\" cy=\"95\" r=\"5.2\" fill=\"#4e2112\" stroke=\"none\"/> <circle cx=\"63\" cy=\"86\" r=\"4.8\" fill=\"#4e2112\" stroke=\"none\"/> </g> </g>",
  "sub-refresh": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M76 16 L68 46\" stroke=\"#ff7055\" stroke-width=\"4.4\"/> <circle cx=\"88\" cy=\"42\" r=\"13.5\" fill=\"#ffd44d\"/> <path d=\"M36 44 H92 L85 109 C84 113 80 116 76 116 H52 C48 116 44 113 43 109 Z\" fill=\"#8ce0ff\"/> <rect x=\"48\" y=\"60\" width=\"13.5\" height=\"13.5\" rx=\"3.5\" fill=\"#ffffff\" opacity=\"0.78\" transform=\"rotate(-10 55 67)\"/> <rect x=\"65\" y=\"72\" width=\"13.5\" height=\"13.5\" rx=\"3.5\" fill=\"#ffffff\" opacity=\"0.78\" transform=\"rotate(12 72 79)\"/> </g> </g>",
  "sub-smoothie": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M74 14 L66 44\" stroke=\"#6cc26e\" stroke-width=\"4.4\"/> <path d=\"M38 48 C38 30 50 24 64 24 C78 24 90 30 90 48 Z\" fill=\"#fffaf2\"/> <path d=\"M36 48 H92 L84 109 C83 113 79 116 75 116 H53 C49 116 45 113 44 109 Z\" fill=\"#ffbe42\"/> <path d=\"M40 68 C54 62 74 74 88 68\" stroke=\"#ffe599\" stroke-width=\"3\"/> </g> </g>",
  "sub-juice": "<g transform=\"scale(2)\"> <g stroke=\"#4e2112\" stroke-width=\"2.15\" stroke-linecap=\"round\" stroke-linejoin=\"round\"> <path d=\"M76 16 L68 46\" stroke=\"#ff7055\" stroke-width=\"4.4\"/> <circle cx=\"42\" cy=\"44\" r=\"13\" fill=\"#ff9754\"/> <path d=\"M36 44 H92 L85 109 C84 113 80 116 76 116 H52 C48 116 44 113 43 109 Z\" fill=\"#ff8f6b\"/> <ellipse cx=\"64\" cy=\"44\" rx=\"28\" ry=\"6\" fill=\"#ffd4b5\"/> </g> </g>"
};

function hasAnyFoodTag(tagSet, candidates) {
  return candidates.some((tag) => tagSet.has(tag));
}

export function resolveFoodArtworkKey(food) {
  if (!food) return 'cat-anno';
  const category = food.category || '';
  const style = food.style || '';
  const tagSet = new Set((food.tags || []).map((t) => String(t || '').trim().toLowerCase()));

  if (category === 'Ăn no') {
    if (hasAnyFoodTag(tagSet, ['hotpot'])) return 'sub-hotpot';
    if (hasAnyFoodTag(tagSet, ['noodle', 'pasta'])) return 'sub-noodle';
    if (hasAnyFoodTag(tagSet, ['grilled', 'bbq', 'roast'])) return 'sub-grilled';
    if (hasAnyFoodTag(tagSet, ['broth', 'soup']) || style === 'Món nước') return 'sub-broth';
    if (hasAnyFoodTag(tagSet, ['rice'])) return 'sub-rice';
    return 'cat-anno';
  }
  if (category === 'Ăn nhẹ') {
    if (hasAnyFoodTag(tagSet, ['dimsum', 'dumpling'])) return 'sub-dimsum';
    if (hasAnyFoodTag(tagSet, ['healthy', 'salad'])) return 'sub-healthy';
    if (hasAnyFoodTag(tagSet, ['bread', 'sandwich', 'pastry'])) return 'sub-bread';
    if (hasAnyFoodTag(tagSet, ['light', 'soup', 'broth', 'porridge']) || style === 'Món nước') return 'sub-light';
    return 'cat-annhe';
  }
  if (category === 'Ăn vặt') {
    if (hasAnyFoodTag(tagSet, ['sweet', 'dessert'])) return 'sub-sweet';
    if (hasAnyFoodTag(tagSet, ['spicy'])) return 'sub-spicy';
    if (hasAnyFoodTag(tagSet, ['mixed', 'roll', 'salad'])) return 'sub-mixed';
    if (hasAnyFoodTag(tagSet, ['grilled', 'bbq'])) return 'sub-grilled-snack';
    if (hasAnyFoodTag(tagSet, ['fried'])) return 'sub-fried';
    return 'cat-anvat';
  }
  if (category === 'Đồ uống') {
    if (hasAnyFoodTag(tagSet, ['coffee'])) return 'sub-coffee';
    if (hasAnyFoodTag(tagSet, ['milk-tea', 'milk_tea', 'milktea'])) return 'sub-milk-tea';
    if (hasAnyFoodTag(tagSet, ['smoothie', 'shake', 'frappe'])) return 'sub-smoothie';
    if (hasAnyFoodTag(tagSet, ['juice'])) return 'sub-juice';
    if (hasAnyFoodTag(tagSet, ['refreshing', 'tea', 'soda', 'cooler'])) return 'sub-refresh';
    return 'cat-douong';
  }
  return 'cat-anno';
}

export function getFoodArtworkSvg(food) {
  const key = resolveFoodArtworkKey(food);
  return FALLBACK_ARTWORK_256[key] || FALLBACK_ARTWORK_256['cat-anno'];
}

export function getCategoryArtworkSvg(category, style = '') {
  return getFoodArtworkSvg({ category, style, tags: [] });
}

function escapeAttr(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
