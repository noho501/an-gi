import { escapeHtml, getFoodFallbackImage } from '/js/foodVisuals.js';
import { adminApi } from './apiClient.js';

export const CATEGORY_SUBCATEGORIES = {
  'Ăn no': {
    baseTags: ['main', 'full-meal', 'real-dish', 'vietnamese'],
    subcategories: [
      { id: 'rice', label: '🍚 Cơm', tags: ['rice'], defaultStyle: 'Món khô' },
      { id: 'broth', label: '🍜 Món nước', tags: ['broth', 'soup'], defaultStyle: 'Món nước' },
      { id: 'noodle', label: '🍝 Mì / Bún / Phở', tags: ['noodle'], defaultStyle: 'Món khô' },
      { id: 'grilled', label: '🔥 Nướng', tags: ['grilled', 'bbq'], defaultStyle: 'Món khô' },
      { id: 'hotpot', label: '🍲 Lẩu', tags: ['hotpot', 'broth', 'soup'], defaultStyle: 'Món nước' },
    ],
  },
  'Ăn nhẹ': {
    baseTags: ['light', 'real-dish', 'vietnamese'],
    subcategories: [
      { id: 'healthy', label: '🥗 Healthy', tags: ['healthy', 'salad'], defaultStyle: 'Món khô' },
      { id: 'bread', label: '🥖 Bánh', tags: ['bread', 'sandwich'], defaultStyle: 'Món khô' },
      { id: 'light', label: '🥣 Nhẹ bụng', tags: ['light', 'soup'], defaultStyle: 'Món nước' },
      { id: 'dimsum', label: '🥟 Dimsum', tags: ['dimsum', 'dumpling'], defaultStyle: 'Món khô' },
    ],
  },
  'Ăn vặt': {
    baseTags: ['snack', 'real-dish', 'vietnamese'],
    subcategories: [
      { id: 'fried', label: '🍢 Chiên', tags: ['fried'], defaultStyle: 'Món khô' },
      { id: 'grilled', label: '🌮 Nướng', tags: ['grilled', 'bbq'], defaultStyle: 'Món khô' },
      { id: 'sweet', label: '🍡 Ngọt', tags: ['sweet', 'dessert'], defaultStyle: 'Món khô' },
      { id: 'spicy', label: '🌶 Cay', tags: ['spicy'], defaultStyle: 'Món khô' },
      { id: 'mixed', label: '🥗 Trộn / Cuốn', tags: ['mixed', 'roll'], defaultStyle: 'Món khô' },
    ],
  },
  'Đồ uống': {
    baseTags: ['drink', 'beverage', 'vietnamese'],
    subcategories: [
      { id: 'coffee', label: '☕ Coffee', tags: ['coffee'], defaultStyle: 'Món nước' },
      { id: 'milkTea', label: '🧋 Trà sữa', tags: ['milk-tea'], defaultStyle: 'Món nước' },
      { id: 'refresh', label: '🥤 Giải khát', tags: ['refreshing', 'tea'], defaultStyle: 'Món nước' },
      { id: 'smoothie', label: '🥭 Sinh tố', tags: ['smoothie'], defaultStyle: 'Món nước' },
      { id: 'juice', label: '🍹 Nước ép', tags: ['juice'], defaultStyle: 'Món nước' },
    ],
  },
};

export function normalizeTagInput(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Center-crops and converts any loaded image source (DataURL or Blob URL) to crisp 640x480 WebP (or JPEG fallback).
 */
async function compressImageToWebpDataUrl(src, { width = 640, height = 480, quality = 0.85 } = {}) {
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh để nén WebP.'));
    el.src = src;
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
  }

  const targetRatio = width / height;
  const sourceRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (sourceRatio > targetRatio) {
    sw = Math.round(img.naturalHeight * targetRatio);
    sx = Math.round((img.naturalWidth - sw) / 2);
  } else if (sourceRatio < targetRatio) {
    sh = Math.round(img.naturalWidth / targetRatio);
    sy = Math.round((img.naturalHeight - sh) / 2);
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);

  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp;base64,')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', 0.86);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh đã chọn.'));
    reader.readAsDataURL(file);
  });
}

export function createFoodFormController({ onSubmit }) {
  const modal = document.querySelector('#food-modal');
  const titleEl = document.querySelector('#food-modal-title');
  const form = document.querySelector('#food-form');
  const errorEl = document.querySelector('#food-form-error');
  const idInput = document.querySelector('#food-id');
  const nameInput = document.querySelector('#food-name');
  const nameCounter = document.querySelector('#food-name-counter');
  const similarInlineBox = document.querySelector('#food-similar-warning');
  const categoryGroup = document.querySelector('#food-category-group');
  const styleGroup = document.querySelector('#food-style-group');
  const subcategoryGroup = document.querySelector('#food-subcategory-group');
  const mealGroup = document.querySelector('#food-meal-group');
  const tagsChips = document.querySelector('#food-tags-chips');
  const tagInput = document.querySelector('#food-tag-input');
  const addTagBtn = document.querySelector('#btn-add-tag');
  const isActiveInput = document.querySelector('#food-is-active');
  const saveBtn = document.querySelector('#btn-save-food');

  const imageModeTabs = Array.from(document.querySelectorAll('[data-image-mode]'));
  const panelAi = document.querySelector('#image-panel-ai');
  const panelUpload = document.querySelector('#image-panel-upload');
  const panelAsset = document.querySelector('#image-panel-asset');
  const panelUrl = document.querySelector('#image-panel-url');
  const panelNone = document.querySelector('#image-panel-none');

  const aiStyleSelect = document.querySelector('#ai-style-select');
  const aiExtraHintInput = document.querySelector('#ai-extra-hint');
  const aiGenerateBtn = document.querySelector('#btn-ai-generate');
  const aiGenStatus = document.querySelector('#ai-gen-status');
  const aiHistoryStrip = document.querySelector('#ai-history-strip');

  const imageFileInput = document.querySelector('#food-image-file');
  const uploadStatusEl = document.querySelector('#food-upload-status');

  const assetSearchInput = document.querySelector('#asset-search-input');
  const assetPickerList = document.querySelector('#asset-picker-list');
  const imageUrlInput = document.querySelector('#food-image-url');
  const previewImg = document.querySelector('#food-image-preview');
  const previewLabel = document.querySelector('#food-image-path-label');

  // Similar dish confirmation modal elements
  const similarModal = document.querySelector('#similar-confirm-modal');
  const similarIntro = document.querySelector('#similar-confirm-intro');
  const similarList = document.querySelector('#similar-confirm-list');
  const similarForceBtn = document.querySelector('#btn-similar-force-add');

  const formState = {
    editingId: null,
    category: 'Ăn no',
    style: 'Món khô',
    meals: new Set(['lunch', 'dinner']),
    tags: [],
    imageMode: 'none',
    selectedAssetPath: '',
    availableAssets: [],
    aiVariants: [], // [{ dataUrl, styleLabel, seed, translatorUsed }]
    selectedAiIndex: -1,
    aiGenerating: false,
    pendingUploadDataUrl: '',
    pendingUploadFilename: '',
    similarCheckTimer: 0,
    similarCheckSeq: 0,
    pendingForcePayload: null,
  };

  // Init category pills
  categoryGroup.innerHTML = Object.keys(CATEGORY_SUBCATEGORIES)
    .map((cat) => `<button type="button" class="pill-choice" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`)
    .join('');

  categoryGroup.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-category]');
    if (!btn) return;
    const nextCat = btn.dataset.category;
    if (nextCat === formState.category) return;
    formState.category = nextCat;

    if (!formState.editingId) {
      formState.tags = [...CATEGORY_SUBCATEGORIES[nextCat].baseTags];
      formState.style = nextCat === 'Đồ uống' ? 'Món nước' : 'Món khô';
    } else {
      addTags(CATEGORY_SUBCATEGORIES[nextCat].baseTags);
    }

    renderFormState();
  });

  styleGroup.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-style]');
    if (!btn) return;
    formState.style = btn.dataset.style;
    renderFormState();
  });

  subcategoryGroup.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-sub-id]');
    if (!btn) return;
    const subId = btn.dataset.subId;
    const config = CATEGORY_SUBCATEGORIES[formState.category];
    const sub = config?.subcategories.find((entry) => entry.id === subId);
    if (!sub) return;

    const alreadyActive = sub.tags.every((t) => formState.tags.includes(t));
    if (alreadyActive) {
      formState.tags = formState.tags.filter((t) => !sub.tags.includes(t));
    } else {
      addTags([...config.baseTags, ...sub.tags]);
      if (sub.defaultStyle) {
        formState.style = sub.defaultStyle;
      }
    }
    renderFormState();
  });

  mealGroup.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-meal]');
    if (!btn) return;
    const meal = btn.dataset.meal;
    if (formState.meals.has(meal)) {
      formState.meals.delete(meal);
    } else {
      formState.meals.add(meal);
    }
    renderFormState();
  });

  tagsChips.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-remove-tag]');
    if (!btn) return;
    const tag = btn.dataset.removeTag;
    formState.tags = formState.tags.filter((t) => t !== tag);
    renderFormState();
  });

  function commitTagInput() {
    const raw = tagInput.value;
    if (!raw.trim()) return;
    const parts = raw.split(',').map(normalizeTagInput).filter(Boolean);
    addTags(parts);
    tagInput.value = '';
    renderFormState();
  }

  addTagBtn.addEventListener('click', commitTagInput);
  tagInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitTagInput();
    }
  });

  nameInput.addEventListener('input', () => {
    updateNameCounter();
    updatePreview();
    scheduleSimilarCheck();
  });

  imageModeTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      formState.imageMode = btn.dataset.imageMode;
      renderImageControls();
      updatePreview();
    });
  });

  aiGenerateBtn.addEventListener('click', handleGenerateAiImage);

  aiHistoryStrip.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-ai-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.aiIdx);
    if (!Number.isInteger(idx) || !formState.aiVariants[idx]) return;
    formState.selectedAiIndex = idx;
    renderAiHistory();
    updatePreview();
  });

  imageFileInput.addEventListener('change', async () => {
    const file = imageFileInput.files?.[0];
    if (!file) {
      formState.pendingUploadDataUrl = '';
      formState.pendingUploadFilename = '';
      uploadStatusEl.textContent = 'Chọn ảnh WebP / PNG / JPEG từ máy — trình duyệt sẽ tự nén về chuẩn WebP 640×480 và tải lên R2 khi bấm Lưu.';
      updatePreview();
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showError('File ảnh quá lớn (tối đa 10 MB trước khi nén).');
      imageFileInput.value = '';
      return;
    }

    try {
      hideError();
      uploadStatusEl.textContent = 'Đang nén ảnh sang WebP 640×480…';
      const rawUrl = await readFileAsDataUrl(file);
      const compressed = await compressImageToWebpDataUrl(rawUrl, { width: 640, height: 480, quality: 0.85 });
      formState.pendingUploadDataUrl = compressed;
      formState.pendingUploadFilename = file.name;
      const approxKb = Math.round((compressed.length * 0.75) / 1024);
      uploadStatusEl.textContent = `Đã nén sẵn "${file.name}" (~${approxKb} KB WebP 640×480) — sẽ lưu lên R2 khi bấm Lưu.`;
      updatePreview();
    } catch (error) {
      showError(error.message || 'Không thể xử lý file ảnh.');
      formState.pendingUploadDataUrl = '';
      formState.pendingUploadFilename = '';
      updatePreview();
    }
  });

  assetSearchInput.addEventListener('input', renderAssetPicker);
  imageUrlInput.addEventListener('input', updatePreview);

  assetPickerList.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-asset-path]');
    if (!btn) return;
    formState.selectedAssetPath = btn.dataset.assetPath;
    renderAssetPicker();
    updatePreview();
  });

  previewImg.addEventListener('error', () => {
    previewImg.src = getFoodFallbackImage({
      id: formState.editingId || 0,
      name: nameInput.value || 'Món ăn',
      category: formState.category,
      style: formState.style,
    });
  });

  similarForceBtn.addEventListener('click', async () => {
    if (!formState.pendingForcePayload) return;
    const payload = { ...formState.pendingForcePayload, forceCreate: true };
    closeSimilarModal();
    await performSave(payload);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    commitTagInput();
    hideError();

    const basePayload = {
      name: nameInput.value.trim(),
      category: formState.category,
      style: formState.style,
      meal: Array.from(formState.meals),
      tags: [...formState.tags],
      image: '',
      is_active: isActiveInput.checked,
    };

    const clientErrors = [];
    if (basePayload.name.length < 2) clientErrors.push('Tên món phải có ít nhất 2 ký tự.');
    if (!basePayload.meal.length) clientErrors.push('Vui lòng chọn ít nhất 1 khung giờ ăn.');
    if (!basePayload.tags.length) clientErrors.push('Vui lòng chọn nhóm con hoặc nhập ít nhất 1 tag.');

    if (formState.imageMode === 'url') {
      const urlVal = imageUrlInput.value.trim();
      if (urlVal && !urlVal.startsWith('https://') && !urlVal.startsWith('/media/foods/') && !urlVal.startsWith('assets/foods/')) {
        clientErrors.push('URL ảnh phải bắt đầu bằng /media/foods/ hoặc https://.');
      }
      basePayload.image = urlVal;
    } else if (formState.imageMode === 'asset') {
      basePayload.image = formState.selectedAssetPath || '';
    } else if (formState.imageMode === 'none') {
      basePayload.image = '';
    }

    if (clientErrors.length) {
      showError(clientErrors.join(' '));
      return;
    }

    await performSave(basePayload);
  });

  async function resolveUploadBeforeSave(payload) {
    if (formState.imageMode === 'ai') {
      const chosen = formState.aiVariants[formState.selectedAiIndex];
      if (!chosen?.dataUrl) {
        return payload.image || '';
      }
      saveBtn.textContent = 'Đang tải ảnh AI lên R2…';
      const compressed = await compressImageToWebpDataUrl(chosen.dataUrl, { width: 640, height: 480, quality: 0.85 });
      const uploaded = await adminApi.uploadImage({ dataUrl: compressed, slug: payload.name });
      return uploaded.path;
    }

    if (formState.imageMode === 'upload') {
      if (!formState.pendingUploadDataUrl) {
        return payload.image || '';
      }
      saveBtn.textContent = 'Đang tải ảnh lên R2…';
      const uploaded = await adminApi.uploadImage({
        dataUrl: formState.pendingUploadDataUrl,
        slug: payload.name,
      });
      return uploaded.path;
    }

    return payload.image;
  }

  async function performSave(payload) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Đang lưu…';
    try {
      const finalPayload = { ...payload };
      if (!finalPayload.forceCreate && (formState.imageMode === 'ai' || formState.imageMode === 'upload')) {
        // Check similar BEFORE uploading new image to R2 when creating a new dish
        if (!formState.editingId) {
          const check = await adminApi.checkSimilar(finalPayload.name);
          if (check?.exactMatch) {
            throw new Error(`Món "${check.exactMatch.name}" đã tồn tại (ID #${check.exactMatch.id}).`);
          }
          if (Array.isArray(check?.similarItems) && check.similarItems.length > 0) {
            openSimilarModal(finalPayload, check.similarItems);
            return;
          }
        }
      }

      if (!finalPayload.image && (formState.imageMode === 'ai' || formState.imageMode === 'upload')) {
        finalPayload.image = await resolveUploadBeforeSave(finalPayload);
      }

      saveBtn.textContent = 'Đang lưu…';
      await onSubmit(formState.editingId, finalPayload);
      close();
    } catch (error) {
      const details = error?.data?.details || error?.data;
      if (!formState.editingId && error?.status === 409 && details?.requiresConfirmation && Array.isArray(details?.similarItems)) {
        openSimilarModal(payload, details.similarItems);
        return;
      }
      showError(error.message || 'Không thể lưu món ăn.');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = formState.editingId ? 'Lưu thay đổi' : 'Thêm món ăn';
    }
  }

  async function handleGenerateAiImage() {
    const name = nameInput.value.trim();
    if (name.length < 2) {
      showError('Vui lòng nhập Tên món ăn (ít nhất 2 ký tự) trước khi bấm Tạo ảnh AI.');
      nameInput.focus();
      return;
    }

    hideError();
    formState.aiGenerating = true;
    aiGenerateBtn.disabled = true;
    aiGenerateBtn.textContent = '⏳ Đang tạo ảnh AI…';
    aiGenStatus.textContent = 'Đang dịch mô tả món (Gemini Free) & vẽ ảnh bằng Workers AI Flux…';

    try {
      const result = await adminApi.generateAiImage({
        name,
        category: formState.category,
        style: formState.style,
        tags: formState.tags,
        stylePreset: aiStyleSelect.value,
        extraHint: aiExtraHintInput.value.trim(),
      });

      const entry = {
        dataUrl: result.imageDataUrl,
        styleLabel: result.styleLabel || aiStyleSelect.value,
        seed: result.seed,
        translatorUsed: result.translatorUsed || 'fallback',
      };

      formState.aiVariants.unshift(entry);
      if (formState.aiVariants.length > 4) {
        formState.aiVariants.length = 4;
      }
      formState.selectedAiIndex = 0;
      aiGenStatus.textContent = `Đã tạo xong (${entry.styleLabel} · ${entry.translatorUsed}). Bạn có thể bấm tạo lại hoặc chọn ảnh ưng ý rồi bấm Lưu.`;
      renderAiHistory();
      updatePreview();
    } catch (error) {
      aiGenStatus.textContent = `Lỗi tạo ảnh AI: ${error.message}`;
      showError(error.message || 'Không thể tạo ảnh AI lúc này.');
    } finally {
      formState.aiGenerating = false;
      aiGenerateBtn.disabled = false;
      aiGenerateBtn.textContent = formState.aiVariants.length ? '🔄 Tạo lại ảnh khác' : '✨ Tạo ảnh AI';
    }
  }

  function renderAiHistory() {
    if (!formState.aiVariants.length) {
      aiHistoryStrip.hidden = true;
      aiHistoryStrip.innerHTML = '';
      return;
    }
    aiHistoryStrip.hidden = false;
    aiHistoryStrip.innerHTML = formState.aiVariants
      .map(
        (v, idx) => `
          <button type="button" class="ai-thumb-btn${idx === formState.selectedAiIndex ? ' active' : ''}" data-ai-idx="${idx}" title="${escapeHtml(v.styleLabel)} (seed ${v.seed})">
            <img src="${v.dataUrl}" alt="Ảnh AI #${idx + 1}" />
            <span>#${idx + 1}</span>
          </button>
        `,
      )
      .join('');
  }

  function scheduleSimilarCheck() {
    window.clearTimeout(formState.similarCheckTimer);
    const val = nameInput.value.trim();
    if (val.length < 2) {
      hideSimilarInline();
      return;
    }

    formState.similarCheckTimer = window.setTimeout(async () => {
      const seq = ++formState.similarCheckSeq;
      try {
        const res = await adminApi.checkSimilar(val, formState.editingId);
        if (seq !== formState.similarCheckSeq) return;
        renderSimilarInline(res);
      } catch {
        // non-fatal during typing
      }
    }, 320);
  }

  function hideSimilarInline() {
    similarInlineBox.hidden = true;
    similarInlineBox.innerHTML = '';
  }

  function renderSimilarInline(res) {
    if (res?.exactMatch) {
      const m = res.exactMatch;
      const stateText = m.is_active ? 'đang hiển thị' : 'đang ẩn';
      similarInlineBox.className = 'similar-inline-box similar-inline-box--error';
      similarInlineBox.innerHTML = `⛔ Trùng tên hoàn toàn với <strong>#${m.id} ${escapeHtml(m.name)}</strong> (${escapeHtml(m.category)}, ${stateText}).`;
      similarInlineBox.hidden = false;
      return;
    }

    if (Array.isArray(res?.similarItems) && res.similarItems.length > 0) {
      const listHtml = res.similarItems
        .slice(0, 3)
        .map((m) => `<strong>${escapeHtml(m.name)}</strong> (${escapeHtml(m.reason)})`)
        .join(', ');
      similarInlineBox.className = 'similar-inline-box similar-inline-box--warn';
      similarInlineBox.innerHTML = `⚠️ Có ${res.similarItems.length} món tương tự trong DB: ${listHtml}.`;
      similarInlineBox.hidden = false;
      return;
    }

    hideSimilarInline();
  }

  function openSimilarModal(payload, similarItems) {
    formState.pendingForcePayload = payload;
    similarIntro.innerHTML = `Món <strong>"${escapeHtml(payload.name)}"</strong> gần giống với <strong>${similarItems.length}</strong> món đã có trong cơ sở dữ liệu:`;
    similarList.innerHTML = similarItems
      .map((item) => {
        const stateBadge = item.is_active
          ? '<span class="badge badge--active">Đang bật</span>'
          : '<span class="badge badge--inactive">Đã ẩn</span>';
        return `
          <div class="similar-item-row">
            <div>
              <strong>#${item.id} ${escapeHtml(item.name)}</strong>
              <span class="field__hint">${escapeHtml(item.category)} · ${escapeHtml(item.reason)}</span>
            </div>
            ${stateBadge}
          </div>
        `;
      })
      .join('');

    similarModal.classList.add('open');
    similarModal.setAttribute('aria-hidden', 'false');
  }

  function closeSimilarModal() {
    similarModal.classList.remove('open');
    similarModal.setAttribute('aria-hidden', 'true');
    formState.pendingForcePayload = null;
  }

  function addTags(list) {
    const set = new Set(formState.tags);
    for (const raw of list) {
      const clean = normalizeTagInput(raw);
      if (clean && !set.has(clean)) {
        set.add(clean);
        formState.tags.push(clean);
      }
    }
  }

  function getCurrentImagePreviewSrc() {
    if (formState.imageMode === 'ai') {
      const chosen = formState.aiVariants[formState.selectedAiIndex];
      return chosen ? { src: chosen.dataUrl, label: `Ảnh AI (${chosen.styleLabel}) — sẽ nén WebP & lưu R2` } : { src: '', label: 'Chưa tạo ảnh AI' };
    }
    if (formState.imageMode === 'upload') {
      return formState.pendingUploadDataUrl
        ? { src: formState.pendingUploadDataUrl, label: `Upload: ${formState.pendingUploadFilename} (WebP 640×480)` }
        : { src: '', label: 'Chưa chọn file ảnh' };
    }
    if (formState.imageMode === 'asset') {
      const p = formState.selectedAssetPath || '';
      return p
        ? { src: /^(https?:\/\/|\/)/i.test(p) ? p : `/${p}`, label: p }
        : { src: '', label: 'Chưa chọn ảnh trong kho R2' };
    }
    if (formState.imageMode === 'url') {
      const p = imageUrlInput.value.trim();
      return p
        ? { src: /^(https?:\/\/|\/)/i.test(p) ? p : `/${p}`, label: p }
        : { src: '', label: 'Chưa nhập URL ảnh' };
    }
    return { src: '', label: 'Dùng ảnh minh họa Warm Kawaii SVG' };
  }

  function updateNameCounter() {
    const len = nameInput.value.trim().length;
    nameCounter.textContent = `${len} / 60${len > 35 ? ' (hơi dài trên thẻ mobile)' : ''}`;
  }

  function renderFormState() {
    categoryGroup.querySelectorAll('[data-category]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.category === formState.category);
    });

    styleGroup.querySelectorAll('[data-style]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.style === formState.style);
    });

    const config = CATEGORY_SUBCATEGORIES[formState.category];
    subcategoryGroup.innerHTML = (config?.subcategories || [])
      .map((sub) => {
        const active = sub.tags.some((t) => formState.tags.includes(t));
        return `<button type="button" class="pill-choice${active ? ' active' : ''}" data-sub-id="${escapeHtml(sub.id)}">${escapeHtml(sub.label)}</button>`;
      })
      .join('');

    mealGroup.querySelectorAll('[data-meal]').forEach((btn) => {
      btn.classList.toggle('active', formState.meals.has(btn.dataset.meal));
    });

    if (!formState.tags.length) {
      tagsChips.innerHTML = '<span class="field__hint">Chưa có tag nào — hãy chọn nhóm con bên trên.</span>';
    } else {
      tagsChips.innerHTML = formState.tags
        .map(
          (tag) => `<span class="tag-chip">#${escapeHtml(tag)} <button type="button" data-remove-tag="${escapeHtml(tag)}" aria-label="Xóa tag ${escapeHtml(tag)}">×</button></span>`,
        )
        .join('');
    }

    renderImageControls();
    updatePreview();
  }

  function renderImageControls() {
    imageModeTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.imageMode === formState.imageMode);
    });
    panelAi.hidden = formState.imageMode !== 'ai';
    panelUpload.hidden = formState.imageMode !== 'upload';
    panelAsset.hidden = formState.imageMode !== 'asset';
    panelUrl.hidden = formState.imageMode !== 'url';
    panelNone.hidden = formState.imageMode !== 'none';
    if (formState.imageMode === 'asset') {
      renderAssetPicker();
    }
  }

  function renderAssetPicker() {
    const q = assetSearchInput.value.trim().toLowerCase();
    const list = formState.availableAssets.filter(
      (img) => !q
        || img.name.toLowerCase().includes(q)
        || img.slug.toLowerCase().includes(q)
        || (img.usedBy || []).some((u) => u.name.toLowerCase().includes(q)),
    );

    if (!list.length) {
      assetPickerList.innerHTML = '<span class="field__hint">Không tìm thấy ảnh phù hợp trong kho R2.</span>';
      return;
    }

    assetPickerList.innerHTML = list
      .slice(0, 80)
      .map((img) => {
        const selected = img.path === formState.selectedAssetPath;
        const usedText = img.usedBy?.length
          ? `Đang dùng: ${img.usedBy.map((u) => u.name).join(', ')}`
          : 'Chưa gắn món nào';
        const thumbSrc = /^(https?:\/\/|\/)/i.test(img.path) ? img.path : `/${img.path}`;
        return `
          <button type="button" class="asset-option${selected ? ' selected' : ''}" data-asset-path="${escapeHtml(img.path)}">
            <img src="${escapeHtml(thumbSrc)}" alt="" loading="lazy" />
            <span class="asset-option__meta">
              <span class="asset-option__name">${escapeHtml(img.name)}</span>
              <span class="asset-option__sub">${escapeHtml(usedText)}</span>
            </span>
          </button>
        `;
      })
      .join('');
  }

  function updatePreview() {
    const { src, label } = getCurrentImagePreviewSrc();
    if (src) {
      previewImg.src = src;
      previewLabel.textContent = label;
    } else {
      previewImg.src = getFoodFallbackImage({
        id: formState.editingId || 0,
        name: nameInput.value || 'Món ăn',
        category: formState.category,
        style: formState.style,
      });
      previewLabel.textContent = label;
    }
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function hideError() {
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

  function open(food = null) {
    hideError();
    hideSimilarInline();
    closeSimilarModal();

    formState.editingId = food ? food.id : null;
    idInput.value = food ? String(food.id) : '';
    titleEl.textContent = food ? `Chỉnh sửa món #${food.id}` : 'Thêm món mới';
    saveBtn.textContent = food ? 'Lưu thay đổi' : 'Thêm món ăn';

    nameInput.value = food ? food.name : '';
    formState.category = food ? food.category : 'Ăn no';
    formState.style = food ? food.style : 'Món khô';
    formState.meals = new Set(food?.meal?.length ? food.meal : ['lunch', 'dinner']);
    formState.tags = food?.tags?.length
      ? [...food.tags]
      : [...CATEGORY_SUBCATEGORIES[formState.category].baseTags];
    isActiveInput.checked = food ? Boolean(food.is_active) : true;
    tagInput.value = '';
    assetSearchInput.value = '';

    // Reset AI & Upload transient states
    formState.aiVariants = [];
    formState.selectedAiIndex = -1;
    formState.pendingUploadDataUrl = '';
    formState.pendingUploadFilename = '';
    aiExtraHintInput.value = '';
    aiGenerateBtn.textContent = '✨ Tạo ảnh AI';
    aiGenStatus.textContent = 'Dùng Workers AI Free (có thể tạo lại nhiều lần trước khi lưu).';
    renderAiHistory();
    imageFileInput.value = '';
    uploadStatusEl.textContent = 'Chọn ảnh WebP / PNG / JPEG từ máy — trình duyệt sẽ tự nén về chuẩn WebP 640×480 và tải lên R2 khi bấm Lưu.';

    const rawImage = String(food?.image || '').trim();
    if (!rawImage) {
      formState.imageMode = 'ai';
      formState.selectedAssetPath = '';
      imageUrlInput.value = '';
    } else if (rawImage.startsWith('/media/foods/') || rawImage.startsWith('assets/foods/')) {
      formState.imageMode = 'asset';
      formState.selectedAssetPath = rawImage;
      imageUrlInput.value = '';
    } else {
      formState.imageMode = 'url';
      formState.selectedAssetPath = '';
      imageUrlInput.value = rawImage;
    }

    updateNameCounter();
    renderFormState();
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    window.requestAnimationFrame(() => nameInput.focus());
  }

  function close() {
    closeSimilarModal();
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function setAvailableAssets(assets) {
    formState.availableAssets = Array.isArray(assets) ? assets : [];
    if (formState.imageMode === 'asset') {
      renderAssetPicker();
    }
  }

  return { open, close, setAvailableAssets };
}
