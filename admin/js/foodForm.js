import { escapeHtml, getFoodFallbackImage } from '/js/foodVisuals.js';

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

export function createFoodFormController({ onSubmit }) {
  const modal = document.querySelector('#food-modal');
  const titleEl = document.querySelector('#food-modal-title');
  const form = document.querySelector('#food-form');
  const errorEl = document.querySelector('#food-form-error');
  const idInput = document.querySelector('#food-id');
  const nameInput = document.querySelector('#food-name');
  const nameCounter = document.querySelector('#food-name-counter');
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
  const panelAsset = document.querySelector('#image-panel-asset');
  const panelUrl = document.querySelector('#image-panel-url');
  const panelNone = document.querySelector('#image-panel-none');
  const assetSearchInput = document.querySelector('#asset-search-input');
  const assetPickerList = document.querySelector('#asset-picker-list');
  const imageUrlInput = document.querySelector('#food-image-url');
  const previewImg = document.querySelector('#food-image-preview');
  const previewLabel = document.querySelector('#food-image-path-label');

  const formState = {
    editingId: null,
    category: 'Ăn no',
    style: 'Món khô',
    meals: new Set(['lunch', 'dinner']),
    tags: [],
    imageMode: 'none',
    selectedAssetPath: '',
    availableAssets: [],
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

    // Reset base tags cleanly when switching category on create
    if (!formState.editingId) {
      formState.tags = [...CATEGORY_SUBCATEGORIES[nextCat].baseTags];
      formState.style = nextCat === 'Đồ uống' ? 'Món nước' : 'Món khô';
    } else {
      const base = CATEGORY_SUBCATEGORIES[nextCat].baseTags;
      addTags(base);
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
  });

  imageModeTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      formState.imageMode = btn.dataset.imageMode;
      renderImageControls();
      updatePreview();
    });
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

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    commitTagInput();
    hideError();

    const payload = {
      name: nameInput.value.trim(),
      category: formState.category,
      style: formState.style,
      meal: Array.from(formState.meals),
      tags: [...formState.tags],
      image: getCurrentImageValue(),
      is_active: isActiveInput.checked,
    };

    const clientErrors = [];
    if (payload.name.length < 2) clientErrors.push('Tên món phải có ít nhất 2 ký tự.');
    if (!payload.meal.length) clientErrors.push('Vui lòng chọn ít nhất 1 khung giờ ăn.');
    if (!payload.tags.length) clientErrors.push('Vui lòng chọn nhóm con hoặc nhập ít nhất 1 tag.');
    if (formState.imageMode === 'url' && payload.image && !payload.image.startsWith('https://') && !payload.image.startsWith('assets/foods/') && !payload.image.startsWith('/media/foods/')) {
      clientErrors.push('URL ảnh phải bắt đầu bằng https:// hoặc assets/foods/.');
    }

    if (clientErrors.length) {
      showError(clientErrors.join(' '));
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Đang lưu…';
    try {
      await onSubmit(formState.editingId, payload);
      close();
    } catch (error) {
      showError(error.message || 'Không thể lưu món ăn.');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = formState.editingId ? 'Lưu thay đổi' : 'Thêm món ăn';
    }
  });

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

  function getCurrentImageValue() {
    if (formState.imageMode === 'asset') return formState.selectedAssetPath || '';
    if (formState.imageMode === 'url') return imageUrlInput.value.trim();
    return '';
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
      assetPickerList.innerHTML = '<span class="field__hint">Không tìm thấy ảnh phù hợp trong assets/foods/.</span>';
      return;
    }

    assetPickerList.innerHTML = list
      .slice(0, 80)
      .map((img) => {
        const selected = img.path === formState.selectedAssetPath;
        const usedText = img.usedBy?.length
          ? `Đang dùng: ${img.usedBy.map((u) => u.name).join(', ')}`
          : 'Chưa gắn món nào';
        return `
          <button type="button" class="asset-option${selected ? ' selected' : ''}" data-asset-path="${escapeHtml(img.path)}">
            <img src="/${escapeHtml(img.path)}" alt="" loading="lazy" />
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
    const imgVal = getCurrentImageValue();
    if (imgVal) {
      const normalized = /^(https?:\/\/|\/)/i.test(imgVal) ? imgVal : `/${imgVal}`;
      previewImg.src = normalized;
      previewLabel.textContent = imgVal;
    } else {
      previewImg.src = getFoodFallbackImage({
        id: formState.editingId || 0,
        name: nameInput.value || 'Món ăn',
        category: formState.category,
        style: formState.style,
      });
      previewLabel.textContent = 'Dùng ảnh minh họa Warm Kawaii SVG';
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

    const rawImage = String(food?.image || '').trim();
    if (!rawImage) {
      formState.imageMode = 'none';
      formState.selectedAssetPath = '';
      imageUrlInput.value = '';
    } else if (rawImage.startsWith('assets/foods/')) {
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
