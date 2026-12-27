/**
 * Vietnamese dish name similarity & fuzzy duplicate detector (Worker runtime).
 * Independent of tools/food-crawler (shares specification only, zero cross-imports).
 */

const CORE_STOPWORDS = new Set([
  'mon', 'an', 'nuoc', 'kho', 'nong', 'da', 'tuoi', 'dac', 'san',
  'truyen', 'thong', 'viet', 'nam', 'sai', 'gon', 'ha', 'noi', 'hue',
  'da', 'nang', 'tay', 'nguyen', 'mien', 'bac', 'trung',
]);

// Regional / dialect synonym phrase pairs (Vietnamese normalized ASCII)
const SYNONYM_PHRASE_GROUPS = [
  ['banh ran', 'banh cam'],
  ['tau hu', 'tao pho', 'dau hu nuoc duong'],
  ['banh giay', 'banh day'],
  ['banh tro', 'banh u tro'],
  ['com ruou', 'ruou nep'],
  ['cha gio', 'nem ran'],
  ['bo bia', 'po pia'],
  ['che troi nuoc', 'banh troi'],
  ['thit kho tau', 'thit kho trung'],
  ['banh bot loc', 'banh loc'],
  ['che do den', 'che dau den'],
  ['che do xanh', 'che dau xanh'],
];

// Single-word regional synonym replacements for canonical comparison
const TOKEN_SYNONYM_MAP = new Map([
  ['nom', 'goi'],
  ['do', 'dau'],
  ['day', 'giay'],
]);

export function normalizeVietnameseAscii(input) {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function canonicalizeForSynonym(ascii) {
  let result = ascii;
  for (const group of SYNONYM_PHRASE_GROUPS) {
    const canonical = group[0];
    for (let i = 1; i < group.length; i += 1) {
      const alt = group[i];
      const pattern = new RegExp(`(^|\\s)${alt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`, 'g');
      result = result.replace(pattern, `$1${canonical}`);
    }
  }
  const tokens = result
    .split(' ')
    .filter(Boolean)
    .map((t) => TOKEN_SYNONYM_MAP.get(t) || t);
  return tokens.join(' ');
}

function tokenize(ascii) {
  return ascii ? ascii.split(' ').filter(Boolean) : [];
}

function getCoreTokens(tokens) {
  const core = tokens.filter((t) => !CORE_STOPWORDS.has(t));
  return core.length ? core : tokens;
}

function getBigrams(str) {
  const compact = str.replace(/\s+/g, '');
  if (compact.length < 2) return compact ? [compact] : [];
  const out = [];
  for (let i = 0; i < compact.length - 1; i += 1) {
    out.push(compact.slice(i, i + 2));
  }
  return out;
}

function diceCoefficient(a, b) {
  const bigramsA = getBigrams(a);
  const bigramsB = getBigrams(b);
  if (!bigramsA.length || !bigramsB.length) return 0;

  const counts = new Map();
  for (const bg of bigramsA) {
    counts.set(bg, (counts.get(bg) || 0) + 1);
  }

  let intersection = 0;
  for (const bg of bigramsB) {
    const c = counts.get(bg) || 0;
    if (c > 0) {
      intersection += 1;
      counts.set(bg, c - 1);
    }
  }
  return (2 * intersection) / (bigramsA.length + bigramsB.length);
}

function jaccardSet(tokensA, tokensB) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  if (!setA.size || !setB.size) return 0;
  let common = 0;
  for (const t of setA) {
    if (setB.has(t)) common += 1;
  }
  return common / (setA.size + setB.size - common);
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 3) return 4;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

function hasWordBoundaryContainment(shorter, longer) {
  if (!shorter || !longer || shorter.length >= longer.length) return false;
  const shorterTokens = tokenize(shorter);
  if (shorterTokens.length < 2) return false;
  const escaped = shorter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)${escaped}(?=\\s|$)`).test(longer);
}

/**
 * Compares candidate dish name against a single existing dish record.
 * Returns null if unrelated, or { level: 'exact'|'high'|'medium', score, reason }.
 */
export function evaluateDishNameSimilarity(candidateName, existingName) {
  const rawCand = String(candidateName || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const rawExist = String(existingName || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!rawCand || !rawExist) return null;

  const candAscii = normalizeVietnameseAscii(rawCand);
  const existAscii = normalizeVietnameseAscii(rawExist);
  if (!candAscii || !existAscii) return null;

  // Level 1: Exact match (normalized or accent-stripped identical)
  if (rawCand === rawExist || candAscii === existAscii) {
    return {
      level: 'exact',
      score: 1,
      reason: 'Trùng tên hoàn toàn',
    };
  }

  // Level 2A: Regional synonym match
  const candCanon = canonicalizeForSynonym(candAscii);
  const existCanon = canonicalizeForSynonym(existAscii);
  if (candCanon === existCanon) {
    return {
      level: 'high',
      score: 0.95,
      reason: 'Tên đồng nghĩa vùng miền',
    };
  }

  // Level 2B: Word-boundary phrase containment (e.g., "Bún bò" vs "Bún bò Huế")
  const shorter = candCanon.length <= existCanon.length ? candCanon : existCanon;
  const longer = candCanon.length <= existCanon.length ? existCanon : candCanon;
  if (hasWordBoundaryContainment(shorter, longer)) {
    const ratio = shorter.length / longer.length;
    return {
      level: 'high',
      score: Number(Math.max(0.76, Math.min(0.92, 0.65 + ratio * 0.3)).toFixed(2)),
      reason: 'Chứa trọn tên món kia',
    };
  }

  // Level 2C: Small typo / spelling difference (Levenshtein <= 1 for >=5 chars, <= 2 for >=9 chars)
  const minLen = Math.min(candAscii.length, existAscii.length);
  const editDist = levenshtein(candAscii, existAscii);
  if ((minLen >= 5 && editDist <= 1) || (minLen >= 9 && editDist <= 2)) {
    return {
      level: 'high',
      score: Number((1 - editDist / Math.max(candAscii.length, existAscii.length)).toFixed(2)),
      reason: 'Khác nhau 1–2 ký tự (có thể trùng chính tả)',
    };
  }

  // Token + Bigram combined similarity
  const tokensA = tokenize(candCanon);
  const tokensB = tokenize(existCanon);
  const coreA = getCoreTokens(tokensA);
  const coreB = getCoreTokens(tokensB);

  const jaccard = jaccardSet(tokensA, tokensB);
  const coreJaccard = jaccardSet(coreA, coreB);
  const dice = diceCoefficient(candCanon, existCanon);
  const combined = Number((Math.max(jaccard, coreJaccard) * 0.55 + dice * 0.45).toFixed(2));

  if (combined >= 0.72) {
    return {
      level: 'high',
      score: combined,
      reason: `Rất giống tên món (${Math.round(combined * 100)}%)`,
    };
  }

  // Medium: shares first family token or >= 2 meaningful core tokens and decent combined score
  const coreSetB = new Set(coreB);
  const sharedCoreCount = coreA.filter((t) => coreSetB.has(t)).length;
  const sameFirstWord = tokensA[0] && tokensA[0] === tokensB[0];

  if (combined >= 0.54 && (sharedCoreCount >= 2 || (sameFirstWord && sharedCoreCount >= 1 && coreJaccard >= 0.5))) {
    return {
      level: 'medium',
      score: combined,
      reason: `Tên gần giống (${Math.round(combined * 100)}%)`,
    };
  }

  return null;
}

/**
 * Finds exact and similar dishes from a list of existing food objects.
 */
export function findSimilarDishes(candidateName, existingFoods = [], { excludeId = null, maxResults = 5 } = {}) {
  let exactMatch = null;
  const similarItems = [];

  for (const item of existingFoods) {
    if (!item || !item.name) continue;
    if (excludeId !== null && excludeId !== undefined && Number(item.id) === Number(excludeId)) {
      continue;
    }

    const match = evaluateDishNameSimilarity(candidateName, item.name);
    if (!match) continue;

    const entry = {
      id: item.id ?? null,
      name: item.name,
      slug: item.slug || '',
      category: item.category || '',
      is_active: item.is_active === undefined ? true : Number(item.is_active) === 1 || item.is_active === true,
      level: match.level,
      score: match.score,
      reason: match.reason,
    };

    if (match.level === 'exact') {
      if (!exactMatch) exactMatch = entry;
    } else {
      similarItems.push(entry);
    }
  }

  similarItems.sort((a, b) => {
    const rank = { high: 2, medium: 1 };
    const rankDiff = (rank[b.level] || 0) - (rank[a.level] || 0);
    if (rankDiff !== 0) return rankDiff;
    return b.score - a.score;
  });

  return {
    exactMatch,
    similarItems: similarItems.slice(0, maxResults),
  };
}
