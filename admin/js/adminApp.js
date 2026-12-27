import { escapeHtml, getFoodFallbackImage } from '/js/foodVisuals.js';
import { buildPaginationTokens, formatExactDateTime } from '/js/historyUtils.js';
import { getTheme, setTheme } from '/js/storage.js';
import { adminApi, setUnauthorizedHandler } from './apiClient.js';
import { createFoodFormController } from './foodForm.js';

const MEAL_SHORT_LABELS = {
  breakfast: 'Sáng',
  lunch: 'Trưa',
  dinner: 'Tối',
  'late-night': 'Khuya',
};

const ACTION_LABELS = {
  LOGIN: 'Đăng nhập',
  CHANGE_PASSWORD: 'Đổi mật khẩu',
  CREATE_FOOD: 'Thêm món',
  UPDATE_FOOD: 'Cập nhật',
  HIDE_FOOD: 'Ẩn món',
  RESTORE_FOOD: 'Khôi phục',
  DELETE_FOOD: 'Xóa vĩnh viễn',
  PURGE_CACHE: 'Làm mới cache',
};

const state = {
  user: null,
  filters: {
    q: '',
    category: '',
    meal: '',
    style: '',
    hasImage: 'all',
    status: 'active',
    sort: 'updated_desc',
    page: 1,
    pageSize: 20,
  },
  items: [],
  pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
  stats: null,
  searchTimer: 0,
  pendingConfirm: null,
};

const els = {
  viewLoading: document.querySelector('#view-loading'),
  viewLogin: document.querySelector('#view-login'),
  viewDashboard: document.querySelector('#view-dashboard'),
  loginForm: document.querySelector('#login-form'),
  loginUsername: document.querySelector('#login-username'),
  loginPassword: document.querySelector('#login-password'),
  loginError: document.querySelector('#login-error'),
  loginSubmit: document.querySelector('#btn-login-submit'),
  togglePasswordBtn: document.querySelector('#btn-toggle-password'),
  loginThemeBtn: document.querySelector('#btn-login-theme'),
  themeToggleBtn: document.querySelector('#btn-theme-toggle'),
  adminUserLabel: document.querySelector('#admin-user-label'),
  logoutBtn: document.querySelector('#btn-logout'),
  openHealthBtn: document.querySelector('#btn-open-health'),
  bannerHealthBtn: document.querySelector('#btn-banner-health'),
  openAuditBtn: document.querySelector('#btn-open-audit'),
  openPasswordBtn: document.querySelector('#btn-open-password'),
  addFoodBtn: document.querySelector('#btn-add-food'),
  kpiActive: document.querySelector('#kpi-active'),
  kpiInactive: document.querySelector('#kpi-inactive'),
  kpiAnno: document.querySelector('#kpi-cat-anno'),
  kpiAnnhe: document.querySelector('#kpi-cat-annhe'),
  kpiAnvat: document.querySelector('#kpi-cat-anvat'),
  kpiDouong: document.querySelector('#kpi-cat-douong'),
  kpiImages: document.querySelector('#kpi-images'),
  kpiImagesMeta: document.querySelector('#kpi-images-meta'),
  healthBanner: document.querySelector('#health-banner'),
  healthBannerText: document.querySelector('#health-banner-text'),
  filterSearch: document.querySelector('#filter-search'),
  filterCategory: document.querySelector('#filter-category'),
  filterMeal: document.querySelector('#filter-meal'),
  filterStyle: document.querySelector('#filter-style'),
  filterImage: document.querySelector('#filter-image'),
  filterStatus: document.querySelector('#filter-status'),
  filterSort: document.querySelector('#filter-sort'),
  resetFiltersBtn: document.querySelector('#btn-reset-filters'),
  tableSummary: document.querySelector('#table-summary'),
  foodsTbody: document.querySelector('#foods-tbody'),
  tableEmpty: document.querySelector('#table-empty'),
  paginationInfo: document.querySelector('#pagination-info'),
  paginationNav: document.querySelector('#pagination-nav'),
  confirmModal: document.querySelector('#confirm-modal'),
  confirmTitle: document.querySelector('#confirm-modal-title'),
  confirmMessage: document.querySelector('#confirm-modal-message'),
  confirmDangerCheck: document.querySelector('#confirm-danger-check'),
  confirmDangerInput: document.querySelector('#confirm-danger-input'),
  confirmOkBtn: document.querySelector('#btn-confirm-ok'),
  healthModal: document.querySelector('#health-modal'),
  healthModalBody: document.querySelector('#health-modal-body'),
  purgeCacheBtn: document.querySelector('#btn-purge-cache'),
  auditModal: document.querySelector('#audit-modal'),
  auditModalBody: document.querySelector('#audit-modal-body'),
  passwordModal: document.querySelector('#password-modal'),
  passwordForm: document.querySelector('#password-form'),
  passwordError: document.querySelector('#password-form-error'),
  pwCurrent: document.querySelector('#pw-current'),
  pwNew: document.querySelector('#pw-new'),
  pwConfirm: document.querySelector('#pw-confirm'),
  savePasswordBtn: document.querySelector('#btn-save-password'),
  toastContainer: document.querySelector('#toast-container'),
};

const foodForm = createFoodFormController({
  onSubmit: async (editingId, payload) => {
    if (editingId) {
      const res = await adminApi.updateFood(editingId, payload);
      showToast(`Đã cập nhật món "${res.item.name}".`, 'success');
    } else {
      const res = await adminApi.createFood(payload);
      showToast(`Đã thêm món "${res.item.name}" (#${res.item.id}).`, 'success');
    }
    await Promise.all([loadFoods(), loadHealthBanner(), loadAvailableImages()]);
  },
});

init();

async function init() {
  applyTheme();
  bindEvents();

  setUnauthorizedHandler(() => {
    state.user = null;
    showView('login');
    showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
  });

  try {
    const me = await adminApi.getMe();
    if (me?.authenticated && me.user) {
      await enterDashboard(me.user);
      return;
    }
  } catch {
    // not logged in
  }

  showView('login');
}

function applyTheme() {
  const saved = getTheme();
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = saved ? saved === 'dark' : prefersDark;
  document.documentElement.classList.toggle('dark', dark);
  updateThemeButtons(dark);
}

function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark');
  setTheme(dark ? 'dark' : 'light');
  updateThemeButtons(dark);
}

function updateThemeButtons(dark) {
  if (els.themeToggleBtn) els.themeToggleBtn.textContent = dark ? '☀️' : '🌙';
  if (els.loginThemeBtn) els.loginThemeBtn.textContent = dark ? '☀️ Chế độ sáng' : '🌙 Chế độ tối';
}

function showView(name) {
  els.viewLoading.hidden = name !== 'loading';
  els.viewLogin.hidden = name !== 'login';
  els.viewDashboard.hidden = name !== 'dashboard';
  if (name === 'login') {
    window.requestAnimationFrame(() => els.loginUsername.focus());
  }
}

async function enterDashboard(user) {
  state.user = user;
  const roleTag = user.role === 'super_admin' ? 'Super Admin' : 'Editor';
  els.adminUserLabel.textContent = `${user.username} · ${roleTag}`;
  showView('dashboard');
  await Promise.all([loadFoods(), loadHealthBanner(), loadAvailableImages()]);
}

function bindEvents() {
  els.themeToggleBtn.addEventListener('click', toggleTheme);
  els.loginThemeBtn.addEventListener('click', toggleTheme);

  els.togglePasswordBtn.addEventListener('click', () => {
    const show = els.loginPassword.type === 'password';
    els.loginPassword.type = show ? 'text' : 'password';
    els.togglePasswordBtn.classList.toggle('is-visible', show);
    els.togglePasswordBtn.setAttribute('aria-pressed', String(show));
  });

  els.loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    els.loginError.hidden = true;
    const username = els.loginUsername.value.trim();
    const password = els.loginPassword.value;
    if (!username || !password) {
      els.loginError.textContent = 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.';
      els.loginError.hidden = false;
      return;
    }

    els.loginSubmit.disabled = true;
    els.loginSubmit.textContent = 'Đang đăng nhập…';
    try {
      const res = await adminApi.login(username, password);
      els.loginPassword.value = '';
      await enterDashboard(res.user);
      showToast(`Chào mừng ${res.user.username}!`, 'success');
    } catch (error) {
      els.loginError.textContent = error.message || 'Đăng nhập thất bại.';
      els.loginError.hidden = false;
    } finally {
      els.loginSubmit.disabled = false;
      els.loginSubmit.textContent = 'Đăng nhập quản trị';
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    try {
      await adminApi.logout();
    } catch {
      // ignore
    }
    state.user = null;
    showView('login');
    showToast('Đã đăng xuất.');
  });

  els.addFoodBtn.addEventListener('click', () => foodForm.open(null));

  els.filterSearch.addEventListener('input', () => {
    window.clearTimeout(state.searchTimer);
    state.searchTimer = window.setTimeout(() => {
      state.filters.q = els.filterSearch.value.trim();
      state.filters.page = 1;
      loadFoods();
    }, 240);
  });

  const bindSelect = (el, key) => {
    el.addEventListener('change', () => {
      state.filters[key] = el.value;
      state.filters.page = 1;
      loadFoods();
    });
  };
  bindSelect(els.filterCategory, 'category');
  bindSelect(els.filterMeal, 'meal');
  bindSelect(els.filterStyle, 'style');
  bindSelect(els.filterImage, 'hasImage');
  bindSelect(els.filterStatus, 'status');
  bindSelect(els.filterSort, 'sort');

  els.resetFiltersBtn.addEventListener('click', () => {
    state.filters = {
      q: '',
      category: '',
      meal: '',
      style: '',
      hasImage: 'all',
      status: 'active',
      sort: 'updated_desc',
      page: 1,
      pageSize: 20,
    };
    els.filterSearch.value = '';
    els.filterCategory.value = '';
    els.filterMeal.value = '';
    els.filterStyle.value = '';
    els.filterImage.value = 'all';
    els.filterStatus.value = 'active';
    els.filterSort.value = 'updated_desc';
    loadFoods();
  });

  els.foodsTbody.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const food = state.items.find((entry) => entry.id === id);
    if (!food) return;

    const action = btn.dataset.action;
    if (action === 'edit') {
      foodForm.open(food);
    } else if (action === 'hide') {
      openConfirm({
        title: `Ẩn món "${food.name}"?`,
        message: 'Món sẽ tạm ẩn khỏi ứng dụng người dùng nhưng vẫn giữ trong dữ liệu (Soft Delete) để bạn khôi phục bất cứ lúc nào.',
        okLabel: 'Ẩn món',
        dangerPhrase: false,
        onConfirm: async () => {
          await adminApi.setFoodStatus(food.id, false);
          showToast(`Đã ẩn món "${food.name}".`, 'success');
          await Promise.all([loadFoods(), loadHealthBanner()]);
        },
      });
    } else if (action === 'restore') {
      try {
        await adminApi.setFoodStatus(food.id, true);
        showToast(`Đã hiển thị lại món "${food.name}".`, 'success');
        await Promise.all([loadFoods(), loadHealthBanner()]);
      } catch (error) {
        showToast(error.message, 'error');
      }
    } else if (action === 'delete-permanent') {
      openConfirm({
        title: `Xóa vĩnh viễn món #${food.id}?`,
        message: `Thao tác này sẽ xóa hoàn toàn "${food.name}" khỏi D1 SQLite và không thể hoàn tác.`,
        okLabel: 'Xóa vĩnh viễn',
        dangerPhrase: true,
        onConfirm: async () => {
          await adminApi.deleteFood(food.id, { permanent: true });
          showToast(`Đã xóa vĩnh viễn món "${food.name}".`, 'success');
          await Promise.all([loadFoods(), loadHealthBanner(), loadAvailableImages()]);
        },
      });
    }
  });

  els.foodsTbody.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('food-thumb')) return;
    if (img.dataset.fallbackApplied === '1') return;
    img.dataset.fallbackApplied = '1';
    const food = state.items.find((item) => String(item.id) === img.dataset.foodId);
    if (food) {
      img.src = getFoodFallbackImage(food);
    }
  }, true);

  els.paginationNav.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-page]');
    if (!btn || btn.disabled) return;
    const nextPage = Number(btn.dataset.page);
    if (!Number.isFinite(nextPage) || nextPage === state.filters.page) return;
    state.filters.page = nextPage;
    loadFoods();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  els.confirmDangerInput.addEventListener('input', () => {
    if (!state.pendingConfirm?.dangerPhrase) return;
    els.confirmOkBtn.disabled = els.confirmDangerInput.value.trim().toUpperCase() !== 'XOA';
  });

  els.confirmOkBtn.addEventListener('click', async () => {
    if (!state.pendingConfirm) return;
    els.confirmOkBtn.disabled = true;
    try {
      await state.pendingConfirm.onConfirm();
      closeModal('confirm-modal');
    } catch (error) {
      showToast(error.message || 'Thao tác thất bại.', 'error');
      els.confirmOkBtn.disabled = false;
    }
  });

  els.openHealthBtn.addEventListener('click', openHealthModal);
  els.bannerHealthBtn.addEventListener('click', openHealthModal);
  els.openAuditBtn.addEventListener('click', openAuditModal);
  els.openPasswordBtn?.addEventListener('click', openPasswordModal);
  els.passwordForm?.addEventListener('submit', handleChangePasswordSubmit);

  els.purgeCacheBtn.addEventListener('click', async () => {
    els.purgeCacheBtn.disabled = true;
    try {
      await adminApi.purgeCache();
      showToast('Đã gửi lệnh làm mới cache /api/foods.', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      els.purgeCacheBtn.disabled = false;
    }
  });

  document.addEventListener('click', (event) => {
    const toggleBtn = event.target.closest('[data-toggle-pw]');
    if (toggleBtn) {
      const targetInput = document.getElementById(toggleBtn.dataset.togglePw);
      if (targetInput) {
        const show = targetInput.type === 'password';
        targetInput.type = show ? 'text' : 'password';
        toggleBtn.classList.toggle('is-visible', show);
        toggleBtn.setAttribute('aria-pressed', String(show));
      }
      return;
    }

    const closeTrigger = event.target.closest('[data-close-modal]');
    if (closeTrigger) {
      closeModal(closeTrigger.dataset.closeModal);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    for (const id of ['similar-confirm-modal', 'confirm-modal', 'password-modal', 'food-modal', 'health-modal', 'audit-modal']) {
      const modal = document.getElementById(id);
      if (modal?.classList.contains('open')) {
        closeModal(id);
        break;
      }
    }
  });
}

async function loadFoods() {
  els.tableSummary.textContent = 'Đang tải danh sách món ăn…';
  try {
    const data = await adminApi.listFoods(state.filters);
    state.items = data.items || [];
    state.pagination = data.pagination;
    state.stats = data.stats;
    renderStats(data.stats);
    renderTable();
    renderPagination();
  } catch (error) {
    if (error.status !== 401) {
      els.tableSummary.textContent = `Lỗi tải dữ liệu: ${error.message}`;
      showToast(error.message, 'error');
    }
  }
}

async function loadAvailableImages() {
  try {
    const res = await adminApi.getImages();
    foodForm.setAvailableAssets(res.images || []);
  } catch {
    // non-fatal
  }
}

async function loadHealthBanner() {
  try {
    const report = await adminApi.getHealth();
    const low = report?.coverage?.lowCoverage || [];
    if (low.length > 0) {
      const preview = low
        .slice(0, 3)
        .map((item) => `${item.category} → ${item.label} (${item.count} món)`)
        .join(', ');
      els.healthBannerText.textContent = `⚠️ Cảnh báo: Có ${low.length} nhóm con dưới ${report.coverage.minRequired} món (${preview}${low.length > 3 ? '…' : ''}).`;
      els.healthBanner.hidden = false;
    } else {
      els.healthBanner.hidden = true;
    }
  } catch {
    els.healthBanner.hidden = true;
  }
}

function renderStats(stats) {
  if (!stats) return;
  els.kpiActive.textContent = String(stats.totalActive);
  els.kpiInactive.textContent = `${stats.totalInactive} món đang ẩn`;
  els.kpiAnno.textContent = String(stats.byCategory?.['Ăn no'] ?? 0);
  els.kpiAnnhe.textContent = String(stats.byCategory?.['Ăn nhẹ'] ?? 0);
  els.kpiAnvat.textContent = String(stats.byCategory?.['Ăn vặt'] ?? 0);
  els.kpiDouong.textContent = String(stats.byCategory?.['Đồ uống'] ?? 0);
  els.kpiImages.textContent = `${stats.imageCoveragePct}%`;
  els.kpiImagesMeta.textContent = `${stats.activeWithImage} / ${stats.totalActive} món có ảnh`;
}

function renderTable() {
  const { totalItems, page, pageSize } = state.pagination;
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);
  els.tableSummary.textContent = totalItems
    ? `Hiển thị ${start}–${end} trong tổng số ${totalItems} món khớp bộ lọc`
    : '0 món khớp bộ lọc';

  els.tableEmpty.hidden = state.items.length > 0;

  if (!state.items.length) {
    els.foodsTbody.innerHTML = '';
    return;
  }

  const isSuperAdmin = state.user?.role === 'super_admin';

  els.foodsTbody.innerHTML = state.items
    .map((food) => {
      const thumbSrc = food.image
        ? (/^(https?:\/\/|\/)/i.test(food.image) ? food.image : `/${food.image}`)
        : getFoodFallbackImage(food);

      const mealBadges = (food.meal || [])
        .map((m) => `<span class="badge badge--meal">${escapeHtml(MEAL_SHORT_LABELS[m] || m)}</span>`)
        .join('');

      const shownTags = (food.tags || []).slice(0, 4);
      const extraTagCount = Math.max(0, (food.tags || []).length - shownTags.length);
      const tagBadges = shownTags
        .map((t) => `<span class="badge badge--tag">#${escapeHtml(t)}</span>`)
        .join('') + (extraTagCount ? `<span class="badge badge--tag">+${extraTagCount}</span>` : '');

      const statusBadge = food.is_active
        ? '<span class="badge badge--active">Đang bật</span>'
        : '<span class="badge badge--inactive">Đã ẩn</span>';

      const toggleBtn = food.is_active
        ? `<button type="button" class="btn btn-secondary btn-sm" data-action="hide" data-id="${food.id}">Ẩn</button>`
        : `<button type="button" class="btn btn-secondary btn-sm" data-action="restore" data-id="${food.id}">Hiện lại</button>`;

      const permDeleteBtn = !food.is_active && isSuperAdmin
        ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete-permanent" data-id="${food.id}">Xóa hẳn</button>`
        : '';

      return `
        <tr class="${food.is_active ? '' : 'row-inactive'}">
          <td>
            <img class="food-thumb" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(food.name)}" loading="lazy" data-food-id="${food.id}" />
          </td>
          <td>#${food.id}</td>
          <td class="food-name-cell">
            <strong>${escapeHtml(food.name)}</strong>
            <span class="food-slug">#${food.id} · ${escapeHtml(food.slug)}</span>
          </td>
          <td>
            <div class="chips-inline">
              <span class="badge">${escapeHtml(food.category)}</span>
              <span class="badge">${escapeHtml(food.style)}</span>
            </div>
          </td>
          <td><div class="chips-inline">${mealBadges}</div></td>
          <td><div class="chips-inline">${tagBadges}</div></td>
          <td>${statusBadge}</td>
          <td class="col-actions">
            <div class="row-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${food.id}">Sửa</button>
              ${toggleBtn}
              ${permDeleteBtn}
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderPagination() {
  const { page, totalPages, totalItems } = state.pagination;
  els.paginationInfo.textContent = `Trang ${page} / ${totalPages} (${totalItems} món)`;

  if (totalPages <= 1) {
    els.paginationNav.innerHTML = '';
    return;
  }

  const tokens = buildPaginationTokens(page, totalPages);
  const isFirst = page <= 1;
  const isLast = page >= totalPages;

  const html = [
    `<button type="button" class="page-btn" data-page="1" ${isFirst ? 'disabled' : ''}>«</button>`,
    `<button type="button" class="page-btn" data-page="${page - 1}" ${isFirst ? 'disabled' : ''}>‹</button>`,
    ...tokens.map((t) => {
      if (typeof t !== 'number') return '<span class="page-ellipsis">…</span>';
      return `<button type="button" class="page-btn${t === page ? ' active' : ''}" data-page="${t}">${t}</button>`;
    }),
    `<button type="button" class="page-btn" data-page="${page + 1}" ${isLast ? 'disabled' : ''}>›</button>`,
    `<button type="button" class="page-btn" data-page="${totalPages}" ${isLast ? 'disabled' : ''}>»</button>`,
  ].join('');

  els.paginationNav.innerHTML = html;
}

function openConfirm({ title, message, okLabel, dangerPhrase, onConfirm }) {
  state.pendingConfirm = { dangerPhrase, onConfirm };
  els.confirmTitle.textContent = title;
  els.confirmMessage.textContent = message;
  els.confirmOkBtn.textContent = okLabel;
  els.confirmDangerInput.value = '';
  els.confirmDangerCheck.hidden = !dangerPhrase;
  els.confirmOkBtn.disabled = Boolean(dangerPhrase);
  openModal('confirm-modal');
  if (dangerPhrase) {
    window.requestAnimationFrame(() => els.confirmDangerInput.focus());
  }
}

async function openHealthModal() {
  openModal('health-modal');
  els.healthModalBody.innerHTML = '<p>Đang kiểm tra 23 subcategory trên D1…</p>';
  try {
    const report = await adminApi.getHealth();
    const groups = new Map();
    for (const sub of report.coverage.subcategories) {
      if (!groups.has(sub.category)) groups.set(sub.category, []);
      groups.get(sub.category).push(sub);
    }

    const groupsHtml = Array.from(groups.entries())
      .map(([cat, list]) => {
        const rows = list
          .map(
            (sub) => `
              <div class="health-row">
                <span>${escapeHtml(sub.label)}</span>
                <span class="badge ${sub.healthy ? 'badge--active' : 'badge--inactive'}">${sub.count} món</span>
              </div>
            `,
          )
          .join('');
        return `<div class="health-group"><h3>${escapeHtml(cat)}</h3>${rows}</div>`;
      })
      .join('');

    const longHtml = report.longNames.length
      ? `<p class="field__hint" style="margin-top:12px;">Tên món dài (>35 ký tự): ${report.longNames.map((n) => `#${n.id} ${escapeHtml(n.name)}`).join(', ')}</p>`
      : '<p class="field__hint" style="margin-top:12px;">Không có tên món nào vượt 35 ký tự.</p>';

    els.healthModalBody.innerHTML = `
      <p style="margin-top:0;">
        <strong>${report.coverage.totalSubcategories - report.coverage.lowCoverageCount}/${report.coverage.totalSubcategories}</strong> nhóm con đạt chuẩn (&ge; ${report.coverage.minRequired} món) ·
        Ảnh thật: <strong>${report.stats.activeWithImage}/${report.stats.totalActive} (${report.stats.imageCoveragePct}%)</strong>.
      </p>
      <div class="health-grid">${groupsHtml}</div>
      ${longHtml}
    `;
  } catch (error) {
    els.healthModalBody.innerHTML = `<div class="alert-box alert-box--error">${escapeHtml(error.message)}</div>`;
  }
}

async function openAuditModal() {
  openModal('audit-modal');
  els.auditModalBody.innerHTML = '<p>Đang tải nhật ký thao tác…</p>';
  try {
    const res = await adminApi.getAuditLogs(40);
    const items = res.items || [];
    if (!items.length) {
      els.auditModalBody.innerHTML = '<p class="field__hint">Chưa có thao tác nào được ghi nhận.</p>';
      return;
    }

    els.auditModalBody.innerHTML = `<div class="audit-list">${items
      .map((log) => {
        const ts = formatExactDateTime(Date.parse(log.created_at));
        const actionLabel = ACTION_LABELS[log.action] || log.action;
        return `
          <article class="audit-item">
            <div class="audit-item__top">
              <span class="badge">${escapeHtml(actionLabel)}</span>
              <span class="field__hint">${escapeHtml(log.actor)} · ${escapeHtml(ts || log.created_at)}</span>
            </div>
            <div class="audit-item__summary">${escapeHtml(log.summary)}</div>
          </article>
        `;
      })
      .join('')}</div>`;
  } catch (error) {
    els.auditModalBody.innerHTML = `<div class="alert-box alert-box--error">${escapeHtml(error.message)}</div>`;
  }
}

function openPasswordModal() {
  if (!els.passwordForm) return;
  els.passwordForm.reset();
  els.pwCurrent.type = 'password';
  els.pwNew.type = 'password';
  els.pwConfirm.type = 'password';
  els.passwordForm.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.classList.remove('is-visible');
    btn.setAttribute('aria-pressed', 'false');
  });
  els.passwordError.hidden = true;
  els.passwordError.textContent = '';
  openModal('password-modal');
  window.requestAnimationFrame(() => els.pwCurrent.focus());
}

async function handleChangePasswordSubmit(event) {
  event.preventDefault();
  els.passwordError.hidden = true;
  els.passwordError.textContent = '';

  const currentPassword = els.pwCurrent.value;
  const newPassword = els.pwNew.value;
  const confirmPassword = els.pwConfirm.value;

  if (!currentPassword || !newPassword || !confirmPassword) {
    els.passwordError.textContent = 'Vui lòng nhập đầy đủ cả 3 ô mật khẩu.';
    els.passwordError.hidden = false;
    return;
  }

  if (newPassword.length < 8) {
    els.passwordError.textContent = 'Mật khẩu mới phải có ít nhất 8 ký tự.';
    els.passwordError.hidden = false;
    return;
  }

  if (newPassword !== confirmPassword) {
    els.passwordError.textContent = 'Mật khẩu xác nhận không khớp với mật khẩu mới.';
    els.passwordError.hidden = false;
    return;
  }

  if (newPassword === currentPassword) {
    els.passwordError.textContent = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
    els.passwordError.hidden = false;
    return;
  }

  els.savePasswordBtn.disabled = true;
  els.savePasswordBtn.textContent = 'Đang lưu…';
  try {
    await adminApi.changePassword(currentPassword, newPassword);
    closeModal('password-modal');
    showToast('Đổi mật khẩu thành công! Phiên đăng nhập đã được làm mới.', 'success');
  } catch (error) {
    els.passwordError.textContent = error.message || 'Không thể đổi mật khẩu.';
    els.passwordError.hidden = false;
  } finally {
    els.savePasswordBtn.disabled = false;
    els.savePasswordBtn.textContent = 'Lưu mật khẩu mới';
  }
}

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  if (id === 'confirm-modal') {
    state.pendingConfirm = null;
  }
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast${type === 'error' ? ' toast--error' : type === 'success' ? ' toast--success' : ''}`;
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 3400);
}
