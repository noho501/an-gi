const CATEGORY_VISUALS = {
  'Ăn no': { emoji: '🍜', start: '#ff8a65', end: '#ff7043' },
  'Ăn nhẹ': { emoji: '🥪', start: '#4fc3f7', end: '#26a69a' },
  'Ăn vặt': { emoji: '🍟', start: '#f6d365', end: '#fda085' },
  'Đồ uống': { emoji: '🥤', start: '#9575cd', end: '#5c6bc0' },
};

const imageCache = new Map();
const imagePromiseCache = new Map();

export function getFoodImage(food) {
  if (!food) return '';

  if (!imageCache.has(food.id)) {
    imageCache.set(food.id, createIllustration(food));
  }

  return imageCache.get(food.id);
}

export function preloadFoodImages(foods) {
  return Promise.all(foods.filter(Boolean).map((food) => loadFoodImage(food)));
}

export function loadFoodImage(food) {
  if (!food) return Promise.resolve('');

  if (!imagePromiseCache.has(food.id)) {
    const src = getFoodImage(food);
    const image = new Image();
    image.decoding = 'async';
    image.loading = 'eager';
    image.src = src;

    const ready = (typeof image.decode === 'function' ? image.decode().catch(() => undefined) : Promise.resolve())
      .then(() => src);

    imagePromiseCache.set(food.id, ready);
  }

  return imagePromiseCache.get(food.id);
}

function createIllustration(food) {
  const visual = CATEGORY_VISUALS[food.category] || CATEGORY_VISUALS['Ăn no'];
  const lines = wrapText(food.name, 14, 2);
  const longestLine = Math.max(...lines.map((line) => line.length), 1);
  const titleFontSize = longestLine > 12 ? 54 : longestLine > 10 ? 62 : 70;
  const style = escapeHtml(food.style);
  const category = escapeHtml(food.category);
  const pillWidth = Math.min(468, Math.max(190, String(food.style || '').length * 18 + 72));
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" role="img" aria-label="${escapeHtml(food.name)}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${visual.start}" />
          <stop offset="100%" stop-color="${visual.end}" />
        </linearGradient>
      </defs>
      <rect width="600" height="900" rx="48" fill="url(#bg)" />
      <circle cx="495" cy="116" r="82" fill="rgba(255,255,255,0.14)" />
      <circle cx="116" cy="170" r="54" fill="rgba(255,255,255,0.12)" />
      <text x="66" y="176" font-size="100">${visual.emoji}</text>
      <text x="66" y="576" font-size="${titleFontSize}" font-weight="800" fill="#fff" font-family="system-ui, sans-serif">${escapeHtml(lines[0] || food.name)}</text>
      ${lines[1] ? `<text x="66" y="${576 + Math.round(titleFontSize * 1.18)}" font-size="${titleFontSize}" font-weight="800" fill="#fff" font-family="system-ui, sans-serif">${escapeHtml(lines[1])}</text>` : ''}
      <rect x="66" y="720" width="${pillWidth}" height="58" rx="29" fill="rgba(255,255,255,0.2)" />
      <text x="94" y="758" font-size="28" font-weight="700" fill="#fff" font-family="system-ui, sans-serif">${style}</text>
      <text x="66" y="826" font-size="30" fill="rgba(255,255,255,0.88)" font-family="system-ui, sans-serif">${category}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function wrapText(text, maxLength, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxLength) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(1, maxLength - 1))}…`;
        return lines;
      }
    }
    current = word;
  }

  if (current) {
    lines.push(current.length > maxLength ? `${current.slice(0, Math.max(1, maxLength - 1))}…` : current);
  }
  return lines.slice(0, maxLines);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
