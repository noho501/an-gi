import { getCategoryArtworkSvg } from './icons.js';

const CATEGORY_VISUALS = {
  'Ăn no': { bg: '#ffe9d6', pattern: '#ffd4b5', accent: '#ff7055', ink: '#65301e' },
  'Ăn nhẹ': { bg: '#e9f5e6', pattern: '#cde8c6', accent: '#4ca871', ink: '#2d4d3a' },
  'Ăn vặt': { bg: '#fff2cc', pattern: '#ffe099', accent: '#f08c2e', ink: '#653c16' },
  'Đồ uống': { bg: '#fce8ef', pattern: '#f7cadb', accent: '#e0638c', ink: '#63283d' },
};

const fallbackCache = new Map();
const imagePromiseCache = new Map();

export function hasRealFoodImage(food) {
  return Boolean(food && typeof food.image === 'string' && food.image.trim().length > 0);
}

export function normalizeFoodImageSrc(imagePath) {
  const value = String(imagePath || '').trim();
  if (!value) return '';
  if (/^(data:|https?:\/\/|\.\/|\/)/i.test(value)) {
    return value;
  }
  return `./${value}`;
}

export function getFoodFallbackImage(food) {
  if (!food) return '';

  const cacheKey = `${food.id ?? ''}:${food.name ?? ''}:${food.category ?? ''}:${food.style ?? ''}`;
  if (!fallbackCache.has(cacheKey)) {
    fallbackCache.set(cacheKey, createIllustration(food));
  }

  return fallbackCache.get(cacheKey);
}

export function getFoodImage(food) {
  if (!food) return '';
  if (hasRealFoodImage(food)) {
    return normalizeFoodImageSrc(food.image);
  }
  return getFoodFallbackImage(food);
}

export function applyFoodImageFallback(img, food) {
  if (!img || !food) return;
  if (img.dataset.fallbackApplied === '1') return;

  img.dataset.fallbackApplied = '1';
  img.src = getFoodFallbackImage(food);
  img.closest('.card-media')?.classList.remove('is-loading');
}

export function preloadFoodImages(foods) {
  if (!Array.isArray(foods) || typeof Image === 'undefined') {
    return Promise.resolve([]);
  }
  return Promise.all(foods.filter(Boolean).map((food) => loadFoodImage(food)));
}

export function loadFoodImage(food) {
  if (!food || typeof Image === 'undefined') return Promise.resolve('');

  const src = getFoodImage(food);
  if (!hasRealFoodImage(food)) {
    return Promise.resolve(src);
  }

  if (!imagePromiseCache.has(src)) {
    const image = new Image();
    image.decoding = 'async';
    image.src = src;

    const ready = (typeof image.decode === 'function'
      ? image.decode().catch(() => undefined)
      : new Promise((resolve) => {
          image.onload = () => resolve();
          image.onerror = () => resolve();
        })
    ).then(() => src);

    imagePromiseCache.set(src, ready);
  }

  return imagePromiseCache.get(src);
}

function createIllustration(food) {
  const visual = CATEGORY_VISUALS[food.category] || CATEGORY_VISUALS['Ăn no'];
  const artwork = getCategoryArtworkSvg(food.category, food.style);

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" role="img" aria-label="${escapeHtml(food.name)}">
      <defs>
        <pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="12" r="4" fill="${visual.pattern}" opacity="0.72" />
        </pattern>
      </defs>
      <rect width="800" height="600" fill="${visual.bg}" />
      <rect width="800" height="600" fill="url(#dots)" />

      <!-- Centered warm cream dish emblem (safe for both 4:3 and 1:1 crops) -->
      <circle cx="400" cy="312" r="196" fill="#fffaf2" stroke="${visual.accent}" stroke-width="7" stroke-dasharray="16 11" />
      <circle cx="400" cy="312" r="172" fill="#fffaf2" />
      <g transform="translate(266 178) scale(1.05)">
        ${artwork}
      </g>

      <!-- Cute hand-drawn heart & sparkle rays -->
      <path d="M214 148C214 148 184 128 184 109C184 99 192 92 201 92C207 92 212 96 214 101C216 96 221 92 227 92C236 92 244 99 244 109C244 128 214 148 214 148Z" fill="none" stroke="${visual.accent}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M136 206L164 220M124 252L154 256M138 298L166 290" stroke="${visual.accent}" stroke-width="8" stroke-linecap="round" opacity="0.8" />

      <!-- Subtle sparkle accent bottom-right -->
      <path d="M642 446V482M624 464H660" stroke="${visual.accent}" stroke-width="8" stroke-linecap="round" opacity="0.7" />
      <circle cx="678" cy="414" r="9" fill="${visual.accent}" opacity="0.55" />
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
