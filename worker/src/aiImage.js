import { HttpError } from './foodsRepo.js';

export const AI_STYLE_PRESETS = Object.freeze([
  {
    id: 'clean-menu',
    label: 'Menu tối giản (Sạch sẽ)',
    description: '1 dĩa/tô trắng đặt chính giữa trên nền sáng sạch, ánh sáng studio mềm đều (kiểu Sủi cảo khô).',
    promptSuffix:
      'served cleanly on a simple round white ceramic plate or white porcelain bowl centered on a pure bright minimal white studio surface, soft even diffused daylight studio lighting, subtle soft natural contact shadow beneath the dish, crisp sharp focus on the food, editorial menu photography',
  },
  {
    id: 'warm-promo',
    label: 'Quảng cáo ấm áp (Bắt mắt)',
    description: 'Cận cảnh góc nghiêng, ánh sáng vàng ấm rực rỡ, nền bokeh chiều sâu sống động (kiểu Chân gà sả tắc).',
    promptSuffix:
      'dynamic appetizing commercial food photography at a 38-degree close-up angle, warm golden-amber studio rim lighting, rich warm softly blurred bokeh background, glistening fresh appetizing textures, subtle wisp of warm steam if served hot, shallow depth of field, vibrant appetizing colors',
  },
  {
    id: 'authentic-table',
    label: 'Bàn ăn tự nhiên (Gần gũi)',
    description: 'Đặt trên bàn gỗ/đá quán ăn Việt sạch đẹp, ánh sáng tự nhiên ban ngày, chân thật.',
    promptSuffix:
      'placed neatly on a clean warm wooden Vietnamese dining table, natural soft window daylight from the side, authentic Vietnamese restaurant plating with matching small dipping sauce bowl or fresh herbs neatly beside it if traditional, realistic candid editorial food photography',
  },
  {
    id: 'top-down',
    label: 'Góc chụp từ trên (Flat-lay)',
    description: 'Góc chụp 90° thẳng từ trên xuống, thấy rõ toàn bộ mặt tô/dĩa và topping.',
    promptSuffix:
      'direct 90-degree overhead top-down flat-lay food photography, single dish perfectly centered in frame showcasing every colorful topping and garnish clearly, balanced soft studio daylight, clean neutral light matte tabletop background',
  },
]);

const STYLE_MAP = new Map(AI_STYLE_PRESETS.map((preset) => [preset.id, preset]));
const DEFAULT_AI_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const ANTI_ARTIFACT_RULES =
  'single recognizable portion of food as the hero subject, 4:3 horizontal composition, ultra-sharp appetizing real photography, strictly NO text, NO letters, NO watermark, NO logo, NO price tag, NO badge, NO sticker, NO border, NO hands, NO people, NO collage';

export function resolveStylePreset(styleId) {
  return STYLE_MAP.get(String(styleId || '').trim()) || STYLE_MAP.get('clean-menu');
}

function getVesselHint(category, style) {
  if (category === 'Đồ uống') {
    return 'a clear glass cup or tall beverage glass with condensation';
  }
  if (style === 'Món nước') {
    return 'a ceramic soup bowl filled with flavorful broth, noodles or main ingredients, and fresh herbs';
  }
  if (category === 'Ăn vặt') {
    return 'a neat serving plate or small food dish';
  }
  return 'a neat round serving plate or ceramic dish';
}

export function buildFallbackEnglishPrompt({ name, category, style, tags = [], stylePreset, extraHint = '' }) {
  const preset = resolveStylePreset(stylePreset);
  const vessel = getVesselHint(category, style);
  const tagText = Array.isArray(tags) && tags.length ? ` (${tags.slice(0, 6).join(', ')})` : '';
  const extra = String(extraHint || '').trim();

  const parts = [
    `Photorealistic commercial Vietnamese food photograph of "${name}"${tagText}`,
    `presented in ${vessel}, clearly showing its signature freshly prepared ingredients and appetizing garnishes so viewers recognize the dish immediately`,
    extra ? `additional visual details: ${extra}` : '',
    preset.promptSuffix,
    ANTI_ARTIFACT_RULES,
  ].filter(Boolean);

  return parts.join(', ');
}

function buildGeminiEndpoints(apiKey, model) {
  const encodedKey = encodeURIComponent(apiKey);
  const aiStudio = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodedKey}`;
  const vertexExpress = `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodedKey}`;
  return apiKey.startsWith('AQ.') ? [aiStudio, vertexExpress] : [aiStudio];
}

async function translateDishPromptWithGemini(env, { name, category, style, tags = [], stylePreset, extraHint = '' }) {
  const apiKey = String(env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const preset = resolveStylePreset(stylePreset);
  const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  const instruction = [
    'You are an expert Vietnamese culinary food photographer and prompt writer for FLUX image generation.',
    'Given a Vietnamese dish name, category, dish style, tags, and optional extra note, write ONE concise, vivid English visual description (40-75 words) describing exactly what the finished plated Vietnamese dish looks like.',
    'Include the exact vessel (bowl/plate/glass), authentic Vietnamese ingredients, colors, textures, and toppings so anyone immediately recognizes the exact dish.',
    'Do NOT include any brand names, text, Vietnamese words inside signs, watermarks, or markdown formatting. Return plain English description text only.',
  ].join(' ');

  const userPrompt = [
    `Dish name: ${name}`,
    `Category: ${category || 'Ăn no'}`,
    `Style: ${style || 'Món khô'}`,
    Array.isArray(tags) && tags.length ? `Tags: ${tags.join(', ')}` : '',
    extraHint ? `Extra visual note from editor: ${extraHint}` : '',
    `Target photo style: ${preset.label}`,
  ]
    .filter(Boolean)
    .join('\n');

  for (const model of models) {
    const endpoints = buildGeminiEndpoints(apiKey, model);
    for (const endpoint of endpoints) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${instruction}\n\n${userPrompt}` }] }],
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 160,
            },
          }),
        });
        if (!res.ok) continue;
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts
          ?.map((p) => p?.text || '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (text && text.length >= 20) {
          return {
            prompt: `${text}, ${preset.promptSuffix}, ${ANTI_ARTIFACT_RULES}`,
            translatorUsed: `gemini:${model}`,
          };
        }
      } catch {
        // try next endpoint/model
      }
    }
  }

  return null;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function detectDataUrlMime(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    return 'image/webp';
  }
  return 'image/jpeg';
}

async function normalizeAiOutputToDataUrl(rawResult) {
  if (!rawResult) {
    throw new Error('Workers AI không trả về dữ liệu ảnh.');
  }

  // flux-1-schnell returns { image: "<base64>" }
  if (typeof rawResult === 'object' && typeof rawResult.image === 'string' && rawResult.image.length > 50) {
    const b64 = rawResult.image.trim();
    if (b64.startsWith('data:image/')) return b64;
    const prefix = b64.slice(0, 12);
    const mime = prefix.startsWith('iVBOR')
      ? 'image/png'
      : prefix.startsWith('UklGR')
        ? 'image/webp'
        : 'image/jpeg';
    return `data:${mime};base64,${b64}`;
  }

  if (rawResult instanceof Uint8Array) {
    return `data:${detectDataUrlMime(rawResult)};base64,${bytesToBase64(rawResult)}`;
  }

  if (rawResult instanceof ArrayBuffer) {
    const bytes = new Uint8Array(rawResult);
    return `data:${detectDataUrlMime(bytes)};base64,${bytesToBase64(bytes)}`;
  }

  if (typeof rawResult?.getReader === 'function') {
    const bytes = new Uint8Array(await new Response(rawResult).arrayBuffer());
    return `data:${detectDataUrlMime(bytes)};base64,${bytesToBase64(bytes)}`;
  }

  throw new Error('Định dạng ảnh trả về từ Workers AI không được hỗ trợ.');
}

async function runWorkersAiRestFallback(env, model, payload) {
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!accountId || !apiToken) {
    return null;
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = (await res.text()).slice(0, 260);
    throw new HttpError(502, `Cloudflare Workers AI REST trả lỗi HTTP ${res.status}: ${errText}`);
  }

  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const json = await res.json();
    const imageBase64 = json?.result?.image || json?.image;
    return normalizeAiOutputToDataUrl({ image: imageBase64 });
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  return normalizeAiOutputToDataUrl(bytes);
}

export async function generateDishImage(env, input = {}) {
  const name = String(input.name || '').trim();
  if (name.length < 2) {
    throw new HttpError(400, 'Vui lòng nhập tên món ăn (tối thiểu 2 ký tự) trước khi tạo ảnh AI.');
  }

  const preset = resolveStylePreset(input.stylePreset);
  const extraHint = String(input.extraHint || '').trim().slice(0, 180);
  const seed = Number.isInteger(Number(input.seed)) && Number(input.seed) > 0
    ? Number(input.seed)
    : Math.floor(Math.random() * 2_000_000_000) + 1;

  const translated = await translateDishPromptWithGemini(env, {
    name,
    category: input.category,
    style: input.style,
    tags: input.tags,
    stylePreset: preset.id,
    extraHint,
  });

  const promptUsed = translated?.prompt || buildFallbackEnglishPrompt({
    name,
    category: input.category,
    style: input.style,
    tags: input.tags,
    stylePreset: preset.id,
    extraHint,
  });
  const translatorUsed = translated?.translatorUsed || 'template-fallback';

  const model = String(env.AI_IMAGE_MODEL || DEFAULT_AI_MODEL).trim() || DEFAULT_AI_MODEL;
  const steps = Math.min(8, Math.max(2, Number.parseInt(env.AI_IMAGE_STEPS || '4', 10) || 4));
  const aiPayload = {
    prompt: promptUsed,
    num_steps: steps,
    width: 768,
    height: 576,
    seed,
  };

  let imageDataUrl = null;
  let bindingError = null;

  if (env.AI && typeof env.AI.run === 'function') {
    try {
      const raw = await env.AI.run(model, aiPayload);
      imageDataUrl = await normalizeAiOutputToDataUrl(raw);
    } catch (error) {
      bindingError = error;
    }
  }

  if (!imageDataUrl) {
    const restUrl = await runWorkersAiRestFallback(env, model, aiPayload);
    if (restUrl) {
      imageDataUrl = restUrl;
    } else if (bindingError) {
      throw new HttpError(
        502,
        `Không thể gọi Cloudflare Workers AI (${bindingError.message}). Khi chạy local, hãy chạy "npx wrangler login" hoặc cấu hình CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN trong .dev.vars.`,
      );
    } else {
      throw new HttpError(
        500,
        'Cloudflare Workers AI chưa được cấu hình (thiếu binding "AI" trong wrangler.jsonc hoặc CLOUDFLARE_ACCOUNT_ID/CLOUDFLARE_API_TOKEN).',
      );
    }
  }

  return {
    ok: true,
    imageDataUrl,
    promptUsed,
    stylePreset: preset.id,
    styleLabel: preset.label,
    seed,
    model,
    translatorUsed,
  };
}
