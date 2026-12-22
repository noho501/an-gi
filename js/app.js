import { getFoods } from './foodData.js';
import { filterFoods, getAnswerSummary, getQuestionsForCategory } from './filter.js';
import {
  applyFoodImageFallback,
  escapeHtml,
  getFoodImage,
  hasRealFoodImage,
  preloadFoodImages,
} from './foodVisuals.js';
import {
  buildPaginationTokens,
  formatExactDateTime,
  formatRelativeTime,
  HISTORY_PAGE_SIZE,
  paginateItems,
} from './historyUtils.js';
import { getMealPeriod, MEAL_PERIODS, detectMealPeriod, isValidMealPeriod } from './mealPeriods.js';
import { hasIcon, renderIcon } from './icons.js';
import { getFoodMeta } from './recommendationEngine.js';
import { createSwipeController } from './tinder.js';
import { ReactionEngine } from './ReactionEngine.js';
import { REACTION_STATES } from './reactionData.js';
import {
  addHistory,
  clearHistory,
  clearMealPeriodPreference,
  clearRecentRecommendations,
  clearSession,
  getHistory,
  getTheme,
  setTheme,
} from './storage.js';

const state = {
  allFoods: [],
  foodsById: new Map(),
  loadError: false,
  currentScreen: 'screen-home',
  historyReturnScreen: 'screen-home',
  historyPage: 1,
  currentCategory: null,
  mealPeriod: detectMealPeriod(),
  mealPeriodMenuOpen: false,
  questionIndex: 0,
  answers: {},
  filteredIds: [],
  seenIdsInFilter: new Set(),
  deckCursor: 0,
  endMode: 'done',
  topController: null,
  stackCards: [],
  questionTimer: 0,
  reactionEngine: new ReactionEngine(),
};

const refs = {
  screens: qsa('.screen'),
  logos: qsa('.logo'),
  status: qs('#app-status'),
  mealPeriodSelector: qs('#meal-period-selector'),
  startButton: qs('#btn-start'),
  homeHistoryButton: qs('#btn-home-history'),
  themeToggle: qs('#theme-toggle'),
  greetingIcon: qs('#greeting-icon'),
  greetingTitle: qs('#greeting-title'),
  greetingSubtitle: qs('#greeting-subtitle'),
  greetingMeta: qs('#greeting-meta'),
  categoryCards: qsa('.category-card'),
  categoryHint: qs('#category-hint'),
  questionBack: qs('#btn-question-back'),
  questionProgress: qs('#question-progress'),
  questionTitle: qs('#question-title'),
  questionSubtitle: qs('#question-subtitle'),
  questionOptions: qs('#question-options'),
  questionNext: qs('#btn-question-next'),
  swipeBack: qs('#btn-back'),
  swipeTitle: qs('#swipe-title'),
  swipeSubtitle: qs('#swipe-subtitle'),
  swipeSummary: qs('#swipe-filter-summary'),
  swipeCount: qs('#swipe-count'),
  swipeContainer: qs('#card-container'),
  swipeDots: qs('#swipe-dots'),
  swipeClose: qs('#btn-swipe-close'),
  historyButton: qs('#btn-history'),
  shuffleButton: qs('#btn-shuffle'),
  selectButton: qs('#btn-select-food'),
  foodBuddyEmoji: qs('#food-buddy-emoji'),
  foodBuddyMessage: qs('#food-buddy-message'),
  historyBack: qs('#btn-history-back'),
  historyClear: qs('#btn-history-clear'),
  historySection: qs('#history-section'),
  historySummary: qs('#history-summary'),
  historyViewed: qs('#history-viewed'),
  historyPagination: qs('#history-pagination'),
  historyEmpty: qs('#history-empty'),
  endIcon: qs('#end-icon'),
  endTitle: qs('#end-title'),
  endSubtitle: qs('#end-subtitle'),
  reshuffleButton: qs('#btn-reshuffle'),
  endFiltersButton: qs('#btn-end-filters'),
  selectedPopup: qs('#selected-popup'),
  selectedPopupFoodName: qs('#selected-popup-food-name'),
  selectedPopupFoodImage: qs('#selected-popup-food-image'),
  selectedPopupEmoji: qs('#selected-popup-emoji'),
  selectedPopupMessage: qs('#selected-popup-message'),
  closeSelectedPopupButton: qs('#btn-close-selected-popup'),
  confirmClearPopup: qs('#confirm-clear-popup'),
  cancelClearHistoryButton: qs('#btn-cancel-clear-history'),
  confirmClearHistoryButton: qs('#btn-confirm-clear-history'),
};

init();

async function init() {
  applyTheme();
  bindStaticEvents();
  registerServiceWorker();
  createStackCards();
  await loadFoods();
  startFreshSession();
}

async function loadFoods() {
  try {
    const foods = await getFoods();
    state.allFoods = Array.isArray(foods) ? foods : [];
    state.foodsById = new Map(state.allFoods.map((food) => [food.id, food]));
    state.loadError = false;
    return true;
  } catch (error) {
    console.error('Không thể tải dữ liệu món ăn:', error);
    state.allFoods = [];
    state.foodsById = new Map();
    state.loadError = true;
    return false;
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}

function bindStaticEvents() {
  refs.startButton.addEventListener('click', handleStart);
  refs.homeHistoryButton?.addEventListener('click', () => openHistory('screen-home'));
  refs.themeToggle.addEventListener('click', handleThemeToggle);

  document.addEventListener('click', (event) => {
    if (!state.mealPeriodMenuOpen) return;
    if (refs.mealPeriodSelector.contains(event.target)) return;
    closeMealPeriodMenu();
  });

  refs.logos.forEach((logo) => {
    logo.addEventListener('click', (event) => {
      event.preventDefault();
      goHome();
    });
  });

  refs.categoryCards.forEach((button) => {
    button.addEventListener('click', () => selectCategory(button.dataset.category));
  });

  refs.questionBack.addEventListener('click', handleQuestionBack);
  refs.questionNext.addEventListener('click', handleQuestionNext);
  refs.swipeBack.addEventListener('click', handleSwipeBack);
  refs.swipeClose.addEventListener('click', handleSwipeClose);
  refs.historyButton.addEventListener('click', () => openHistory('screen-swipe'));
  refs.shuffleButton.addEventListener('click', handleAnotherSuggestion);
  refs.selectButton.addEventListener('click', handleSelectFood);
  refs.historyBack.addEventListener('click', closeHistory);
  refs.historyClear?.addEventListener('click', openConfirmClearPopup);
  refs.cancelClearHistoryButton?.addEventListener('click', closeConfirmClearPopup);
  refs.confirmClearHistoryButton?.addEventListener('click', handleConfirmClearHistory);
  refs.reshuffleButton.addEventListener('click', handleAnotherSuggestion);
  refs.endFiltersButton.addEventListener('click', () => showScreen('screen-step1', { focus: '.category-card' }));
  refs.closeSelectedPopupButton.addEventListener('click', () => closeSelectedPopup({ goHomeAfterClose: true }));

  refs.historyViewed.addEventListener('click', (event) => {
    const timeBtn = event.target.closest('.history-time');
    if (!timeBtn) return;
    const showingExact = timeBtn.classList.toggle('is-exact');
    const label = showingExact ? timeBtn.dataset.exact : timeBtn.dataset.relative;
    timeBtn.innerHTML = `${renderIcon(showingExact ? 'ui-calendar' : 'ui-history', { size: 15 })}<span>${escapeHtml(label)}</span>`;
    timeBtn.setAttribute('aria-pressed', String(showingExact));
  });

  refs.historyPagination?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-page]');
    if (!btn || btn.disabled) return;
    const nextPage = Number(btn.dataset.page);
    if (!Number.isFinite(nextPage) || nextPage === state.historyPage) return;
    state.historyPage = nextPage;
    renderHistoryLists();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  refs.historyViewed.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('history-card__img')) return;
    const food = findFoodByRawId(img.dataset.foodId);
    applyFoodImageFallback(img, food);
  }, true);

  refs.selectedPopupFoodImage.addEventListener('error', () => {
    const food = findFoodByRawId(refs.selectedPopupFoodImage.dataset.foodId);
    applyFoodImageFallback(refs.selectedPopupFoodImage, food);
  });

  refs.selectedPopup.addEventListener('click', (event) => {
    if (event.target.classList.contains('selected-popup__backdrop')) {
      closeSelectedPopup({ goHomeAfterClose: true });
    }
  });

  refs.confirmClearPopup?.addEventListener('click', (event) => {
    if (event.target.hasAttribute('data-close-confirm')) {
      closeConfirmClearPopup();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (isConfirmClearPopupOpen()) {
      closeConfirmClearPopup();
    } else if (isSelectedPopupOpen()) {
      closeSelectedPopup({ goHomeAfterClose: true });
    }
  });
}

async function handleStart() {
  if (state.loadError || !state.allFoods.length) {
    const loaded = await loadFoods();
    renderGreeting();
    if (!loaded || !state.allFoods.length) {
      announce('Không thể tải danh sách món ăn. Vui lòng thử lại.');
      return;
    }
  }

  showScreen('screen-step1', { focus: '.category-card' });
}

function startFreshSession() {
  clearSession();
  clearRecentRecommendations();
  clearMealPeriodPreference();

  state.currentCategory = null;
  state.mealPeriod = detectMealPeriod();
  state.mealPeriodMenuOpen = false;
  state.questionIndex = 0;
  state.answers = {};
  state.filteredIds = [];
  state.seenIdsInFilter.clear();
  state.deckCursor = 0;
  state.endMode = 'done';
  closeSelectedPopup();

  renderMealPeriodSelector();
  renderGreeting();
  markSelectedCategory();
  setBuddyReaction(REACTION_STATES.WELCOME);
  showScreen('screen-home', { focus: '#btn-start' });
}

function renderMealPeriodSelector() {
  const activePeriod = getMealPeriod(state.mealPeriod);
  refs.mealPeriodSelector.classList.toggle('open', state.mealPeriodMenuOpen);
  refs.mealPeriodSelector.innerHTML = `
    <button
      type="button"
      class="meal-period-menu-toggle"
      aria-haspopup="menu"
      aria-expanded="${String(state.mealPeriodMenuOpen)}"
      aria-label="Chọn khung giờ ăn: ${escapeHtml(activePeriod.label)}"
    >
      <span class="meal-period-menu-toggle__icon" aria-hidden="true">${renderIcon(getMealIconKey(activePeriod), { size: 20 })}</span>
      <span class="meal-period-menu-toggle__caret" aria-hidden="true">▾</span>
    </button>
    <div class="meal-period-menu" role="menu" aria-label="Khung giờ ăn">
      ${MEAL_PERIODS.map((period) => {
        const active = period.id === state.mealPeriod;
        return `
          <button
            type="button"
            class="meal-period-menu-item${active ? ' active' : ''}"
            role="menuitemradio"
            aria-checked="${String(active)}"
            data-meal-period="${escapeHtml(period.id)}"
          >
            <span class="meal-period-menu-item__icon" aria-hidden="true">${renderIcon(getMealIconKey(period), { size: 20 })}</span>
            <span class="meal-period-menu-item__label">${escapeHtml(period.label)}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  refs.mealPeriodSelector.querySelector('.meal-period-menu-toggle')?.addEventListener('click', handleMealPeriodToggle);

  refs.mealPeriodSelector.querySelectorAll('[data-meal-period]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      changeMealPeriod(button.dataset.mealPeriod);
    });
  });
}

function handleMealPeriodToggle(event) {
  event.stopPropagation();
  state.mealPeriodMenuOpen = !state.mealPeriodMenuOpen;
  renderMealPeriodSelector();
}

function closeMealPeriodMenu() {
  if (!state.mealPeriodMenuOpen) return;
  state.mealPeriodMenuOpen = false;
  renderMealPeriodSelector();
}

function changeMealPeriod(periodId) {
  if (!isValidMealPeriod(periodId) || periodId === state.mealPeriod) return;

  state.mealPeriod = periodId;
  state.mealPeriodMenuOpen = false;
  state.seenIdsInFilter.clear();
  renderMealPeriodSelector();
  renderGreeting();
  markSelectedCategory();

  if (!state.currentCategory) {
    announce(`Đã chuyển sang ${getMealPeriod(periodId).label.toLowerCase()}`);
    return;
  }

  if (state.currentScreen === 'screen-questions' && !state.answers.subcategory) {
    showQuestions(0);
    return;
  }

  rebuildDeck(true);
  announce(`Đã làm mới gợi ý cho ${getMealPeriod(periodId).label.toLowerCase()}`);
}

function renderGreeting() {
  const mealPeriod = getMealPeriod(state.mealPeriod);
  const welcomeReaction = state.reactionEngine.pick(REACTION_STATES.WELCOME);
  refs.greetingIcon.innerHTML = renderIcon(getMealIconKey(mealPeriod), { size: 52 });
  refs.greetingTitle.textContent = mealPeriod.greetingTitle;
  refs.greetingSubtitle.textContent = state.loadError
    ? 'Không thể tải danh sách món ăn. Bấm Bắt đầu để thử lại.'
    : (welcomeReaction.message || mealPeriod.greetingSubtitle);
  refs.greetingMeta.textContent = `${mealPeriod.label} · ${mealPeriod.timeLabel}`;
}

function selectCategory(category) {
  state.currentCategory = category;
  state.answers = {};
  state.filteredIds = [];
  state.seenIdsInFilter.clear();
  state.deckCursor = 0;
  state.questionIndex = 0;
  state.endMode = 'done';
  markSelectedCategory();
  announce(`Đã chọn ${category}`);
  showQuestions(0);
}

function showQuestions(index) {
  if (!state.currentCategory) {
    showScreen('screen-step1', { focus: '.category-card' });
    return;
  }

  const questions = getQuestionsForCategory(state.currentCategory);
  if (!questions.length) {
    rebuildDeck(true);
    return;
  }

  window.clearTimeout(state.questionTimer);
  state.questionIndex = clamp(index, 0, questions.length - 1);

  const question = questions[state.questionIndex];
  const selected = state.answers[question.id];
  const mealPeriod = getMealPeriod(state.mealPeriod);
  refs.questionProgress.textContent = `Câu ${state.questionIndex + 1}/${questions.length}`;
  refs.questionTitle.textContent = question.title;
  refs.questionSubtitle.innerHTML = `${renderIcon(getMealIconKey(mealPeriod), { size: 18 })}<span>${escapeHtml(mealPeriod.label)} · ${escapeHtml(state.currentCategory)}</span>`;
  refs.questionOptions.innerHTML = question.options
    .map((option) => {
      const active = option.id === selected;
      return `
        <button
          type="button"
          class="question-option${active ? ' active' : ''}"
          data-option-id="${escapeHtml(option.id)}"
          aria-pressed="${String(active)}"
        >
          ${option.icon ? renderIcon(option.icon, { size: 26 }) : ''}<span>${escapeHtml(option.label)}</span>
        </button>
      `;
    })
    .join('');

  refs.questionNext.disabled = !selected;
  refs.questionNext.textContent = 'Xem món';

  refs.questionOptions.querySelectorAll('.question-option').forEach((button) => {
    button.addEventListener('click', () => {
      state.answers[question.id] = button.dataset.optionId;
      state.seenIdsInFilter.clear();
      showQuestions(state.questionIndex);
      state.questionTimer = window.setTimeout(() => {
        handleQuestionNext();
      }, 130);
    });
  });

  showScreen('screen-questions', { focus: '.question-option' });
}

function handleQuestionNext() {
  window.clearTimeout(state.questionTimer);
  const questions = getQuestionsForCategory(state.currentCategory);
  const question = questions[state.questionIndex];

  if (!question || !state.answers[question.id]) return;
  rebuildDeck(true);
}

function handleQuestionBack() {
  window.clearTimeout(state.questionTimer);
  showScreen('screen-step1', { focus: '.category-card' });
}

function handleSwipeBack() {
  window.clearTimeout(state.questionTimer);
  showQuestions(0);
}

function handleSwipeClose() {
  goHome();
}

function rebuildDeck(resetCursor, { excludeSeen = false } = {}) {
  let foods = filterFoods(
    state.allFoods,
    state.currentCategory,
    state.answers,
    state.mealPeriod,
    excludeSeen ? [...state.seenIdsInFilter] : []
  );

  if (excludeSeen && !foods.length && state.seenIdsInFilter.size > 0) {
    state.seenIdsInFilter.clear();
    foods = filterFoods(state.allFoods, state.currentCategory, state.answers, state.mealPeriod, []);
    announce('Đã bắt đầu vòng gợi ý mới');
  }

  state.filteredIds = foods.map((food) => food.id);
  state.deckCursor = resetCursor ? 0 : clamp(state.deckCursor, 0, state.filteredIds.length);
  state.endMode = state.filteredIds.length ? 'done' : 'empty';

  if (!state.filteredIds.length) {
    setBuddyReaction(REACTION_STATES.EMPTY);
    showEnd('empty');
    return;
  }

  renderSwipeScreen({
    reactionState: REACTION_STATES.SEARCH_COMPLETED,
    reactionParams: { count: state.filteredIds.length },
  });
}

function reshuffleCurrentDeck() {
  if (!state.currentCategory) return;
  rebuildDeck(true, { excludeSeen: true });
}

function handleAnotherSuggestion() {
  if (state.currentScreen === 'screen-end') {
    if (state.endMode === 'empty') {
      showScreen('screen-step1', { focus: '.category-card' });
      return;
    }

    reshuffleCurrentDeck();
    return;
  }

  if (!state.currentCategory || !state.filteredIds.length) return;
  if (state.deckCursor >= state.filteredIds.length) {
    showEnd('done');
    return;
  }

  advanceDeck();
  const nextTopBody = state.stackCards[0]?.querySelector('.card-body');
  if (nextTopBody) {
    nextTopBody.classList.remove('is-popping');
    void nextTopBody.offsetWidth;
    nextTopBody.classList.add('is-popping');
  }
}

function renderSwipeScreen(options = {}) {
  state.endMode = 'done';
  renderSwipeHeader();
  renderSwipeSummary();
  renderStack(options);
  showScreen('screen-swipe', { focus: '.food-card.is-top' });
}

function renderSwipeHeader() {
  const remaining = Math.max(state.filteredIds.length - state.deckCursor, 0);
  const mealPeriod = getMealPeriod(state.mealPeriod);
  refs.swipeTitle.innerHTML = `${renderIcon(getMealIconKey(mealPeriod), { size: 22 })}<span class="screen-header__title-text">${escapeHtml(state.currentCategory || 'Chọn món')}</span>`;
  refs.swipeSubtitle.textContent = remaining
    ? `${remaining} món hợp ${mealPeriod.label.toLowerCase()}`
    : 'Đang chuẩn bị món cho bạn';
  refs.swipeCount.textContent = state.filteredIds.length ? `${Math.min(state.deckCursor + 1, state.filteredIds.length)}/${state.filteredIds.length}` : '0/0';
  renderSwipeDots();
}

function renderSwipeDots() {
  if (!refs.swipeDots) return;
  const total = state.filteredIds.length;
  const count = Math.min(5, total);
  if (count <= 1) {
    refs.swipeDots.innerHTML = '';
    return;
  }

  const activeIdx = state.deckCursor % count;
  refs.swipeDots.innerHTML = Array.from({ length: count }, (_, idx) => (
    `<span class="swipe-dot${idx === activeIdx ? ' active' : ''}"></span>`
  )).join('');
}

function renderSwipeSummary() {
  const mealPeriod = getMealPeriod(state.mealPeriod);
  const summary = getAnswerSummary(state.currentCategory, state.answers);
  const chips = [
    `<span class="summary-chip summary-chip--category">${escapeHtml(state.currentCategory)}</span>`,
    `<span class="summary-chip summary-chip--period">${renderIcon(getMealIconKey(mealPeriod), { size: 16 })}<span>${escapeHtml(mealPeriod.shortLabel)}</span></span>`,
    ...summary.map((item) => `<span class="summary-chip">${item.icon ? renderIcon(item.icon, { size: 16 }) : ''}<span>${escapeHtml(item.label)}</span></span>`),
  ];
  refs.swipeSummary.innerHTML = chips.join('');
}

function createStackCards() {
  refs.swipeContainer.innerHTML = '';
  state.stackCards = [];

  for (let index = 0; index < 3; index += 1) {
    const card = document.createElement('article');
    card.className = 'food-card';
    card.hidden = true;
    card.innerHTML = `
      <span class="hint-like" aria-hidden="true"><span>CHỐT</span>${renderIcon('ui-thumbs-up', { size: 18 })}</span>
      <span class="hint-skip" aria-hidden="true"><span>BỎ QUA</span>${renderIcon('ui-close-x', { size: 16 })}</span>
      <div class="card-body">
        <div class="card-meta">
          <span class="card-category-badge"></span>
          <span class="card-price"></span>
        </div>
        <h2 class="card-name"></h2>
        <div class="card-bottom">
          <div class="card-info">
            <p class="card-desc"></p>
            <div class="card-tags"></div>
          </div>
          <div class="card-media">
            <img class="card-image" alt="" decoding="async" draggable="false" />
          </div>
        </div>
      </div>
    `;

    const cardMedia = card.querySelector('.card-media');
    const cardImage = card.querySelector('.card-image');
    cardImage.addEventListener('load', () => {
      cardMedia.classList.remove('is-loading');
    });
    cardImage.addEventListener('error', () => {
      const food = findFoodByRawId(card.dataset.foodId);
      applyFoodImageFallback(cardImage, food);
      cardMedia.classList.remove('is-loading');
    });

    card.addEventListener('keydown', (event) => {
      if (!card.classList.contains('is-top')) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        state.topController?.swipe('left');
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        state.topController?.swipe('right');
      }
    });

    refs.swipeContainer.appendChild(card);
    state.stackCards.push(card);
  }
}

function renderStack({ reactionState = '', reactionParams = {} } = {}) {
  destroyTopController();

  const foods = getVisibleFoods();

  state.stackCards.forEach((card, index) => {
    const food = foods[index];

    if (!food) {
      card.hidden = true;
      card.classList.remove('is-top', 'is-loading');
      card.dataset.foodId = '';
      card.setAttribute('aria-hidden', 'true');
      card.tabIndex = -1;
      return;
    }

    hydrateCard(card, food, index);
    card.hidden = false;
    card.classList.toggle('is-top', index === 0);
    card.setAttribute('aria-hidden', String(index !== 0));
    card.tabIndex = index === 0 ? 0 : -1;
    resetCardPosition(card);
  });

  const topCard = state.stackCards.find((card) => !card.hidden);
  if (!topCard) {
    showEnd(state.filteredIds.length ? 'done' : 'empty');
    return;
  }

  const upcomingFoods = state.filteredIds
    .slice(state.deckCursor, state.deckCursor + 5)
    .map((id) => state.foodsById.get(id))
    .filter(Boolean);
  preloadFoodImages(upcomingFoods);

  state.topController = createSwipeController(topCard, {
    onLike: () => handleSelectFood(),
    onSkip: () => advanceDeck(),
  });

  renderSwipeHeader();
  if (reactionState) {
    setBuddyReaction(reactionState, reactionParams);
  } else {
    renderBuddyByRemaining();
  }
}

function hydrateCard(card, food, stackIndex) {
  const meta = getFoodMeta(food);
  const tagMarkup = meta.mealTags
    .slice(0, 3)
    .map((periodId) => {
      const period = getMealPeriod(periodId);
      return `<span class="card-tag">${renderIcon(getMealIconKey(period), { size: 16 })}<span>${escapeHtml(period.shortLabel)}</span></span>`;
    })
    .join('');
  const topicTags = [...meta.tags].slice(0, 3).map((tag) => `#${tag}`).join(' · ');

  const cardMedia = card.querySelector('.card-media');
  const cardImage = card.querySelector('.card-image');
  const imageSrc = getFoodImage(food);

  card.dataset.foodId = String(food.id);
  card.style.setProperty('--stack-index', String(stackIndex));

  cardImage.dataset.fallbackApplied = '';
  cardImage.alt = `Ảnh món ${food.name}`;
  const isReal = hasRealFoodImage(food);
  cardMedia.classList.toggle('is-loading', isReal);
  cardImage.src = imageSrc;
  if (!isReal || (cardImage.complete && cardImage.naturalWidth > 0)) {
    cardMedia.classList.remove('is-loading');
  }

  card.querySelector('.card-category-badge').textContent = `${food.category} · ${food.style}`;
  card.querySelector('.card-price').textContent = topicTags || '#recommended';
  card.querySelector('.card-name').textContent = food.name;
  card.querySelector('.card-desc').textContent = meta.mealTagLabels.join(' · ');
  const fallbackPeriod = getMealPeriod(state.mealPeriod);
  card.querySelector('.card-tags').innerHTML = tagMarkup
    || `<span class="card-tag">${renderIcon(getMealIconKey(fallbackPeriod), { size: 16 })}<span>${escapeHtml(fallbackPeriod.shortLabel)}</span></span>`;
  card.setAttribute('aria-label', `${food.name}. ${food.category}. ${meta.mealTagLabels.join(', ')}`);
}

function advanceDeck() {
  const currentFoodId = state.filteredIds[state.deckCursor];
  if (!currentFoodId) return;

  state.seenIdsInFilter.add(currentFoodId);

  state.deckCursor += 1;
  rotateStackCards();

  if (state.deckCursor >= state.filteredIds.length) {
    destroyTopController();
    showEnd('done');
    return;
  }

  renderStack();
}

function rotateStackCards() {
  const recycled = state.stackCards.shift();
  if (!recycled) return;
  recycled.hidden = true;
  recycled.classList.remove('is-top');
  resetCardPosition(recycled);
  state.stackCards.push(recycled);
}

function showEnd(mode) {
  state.endMode = mode;
  const mealPeriod = getMealPeriod(state.mealPeriod);
  setBuddyReaction(REACTION_STATES.EMPTY);

  if (mode === 'empty') {
    if (refs.endIcon) refs.endIcon.innerHTML = renderIcon('mood-facepalm', { size: 60 });
    refs.endTitle.textContent = `Chưa có món hợp ${mealPeriod.shortLabel.toLowerCase()}`;
    refs.endSubtitle.textContent = 'Đổi khung giờ, chỉnh câu trả lời hoặc chọn danh mục khác để ra món sát hơn.';
    refs.reshuffleButton.textContent = 'Đổi danh mục';
  } else {
    if (refs.endIcon) refs.endIcon.innerHTML = renderIcon('mood-celebrate', { size: 60 });
    refs.endTitle.textContent = 'Hết món rồi!';
    refs.endSubtitle.innerHTML = `Bạn đã vuốt hết danh sách hợp ${escapeHtml(mealPeriod.label.toLowerCase())}.<br>Món khác hoặc đổi bộ lọc để chọn tiếp.`;
    refs.reshuffleButton.textContent = 'Món khác';
  }

  showScreen('screen-end', { focus: '#btn-reshuffle' });
}

function openHistory(fromScreen) {
  state.historyReturnScreen = fromScreen === 'screen-swipe' ? 'screen-swipe' : 'screen-home';
  state.historyPage = 1;
  closeConfirmClearPopup();
  renderHistoryLists();
  showScreen('screen-history', { focus: '#btn-history-back' });
}

function closeHistory() {
  closeConfirmClearPopup();
  if (state.historyReturnScreen === 'screen-swipe' && state.filteredIds.length) {
    renderSwipeScreen();
    return;
  }

  showScreen('screen-home', { focus: '#btn-home-history' });
}

function openConfirmClearPopup() {
  if (!getHistory().length || !refs.confirmClearPopup) return;
  refs.confirmClearPopup.classList.add('open');
  refs.confirmClearPopup.setAttribute('aria-hidden', 'false');
  refs.cancelClearHistoryButton?.focus();
}

function closeConfirmClearPopup() {
  if (!refs.confirmClearPopup) return;
  refs.confirmClearPopup.classList.remove('open');
  refs.confirmClearPopup.setAttribute('aria-hidden', 'true');
}

function isConfirmClearPopupOpen() {
  return Boolean(refs.confirmClearPopup?.classList.contains('open'));
}

function handleConfirmClearHistory() {
  clearHistory();
  state.historyPage = 1;
  closeConfirmClearPopup();
  renderHistoryLists();
  announce('Đã xóa toàn bộ lịch sử món ăn');
}

function renderHistoryLists() {
  const allEntries = getHistory()
    .map((entry) => {
      const food = state.foodsById.get(entry.id);
      return food ? { ...entry, food } : null;
    })
    .filter(Boolean);

  const hasItems = allEntries.length > 0;
  if (refs.historySection) {
    refs.historySection.hidden = !hasItems;
  }
  refs.historyEmpty.hidden = hasItems;
  if (refs.historyClear) {
    refs.historyClear.disabled = !hasItems;
  }

  if (!hasItems) {
    refs.historyViewed.innerHTML = '';
    if (refs.historySummary) refs.historySummary.textContent = '';
    if (refs.historyPagination) {
      refs.historyPagination.innerHTML = '';
      refs.historyPagination.hidden = true;
    }
    return;
  }

  const pageData = paginateItems(allEntries, state.historyPage, HISTORY_PAGE_SIZE);
  state.historyPage = pageData.currentPage;

  const now = Date.now();
  if (refs.historySummary) {
    refs.historySummary.textContent = pageData.totalPages > 1
      ? `Trang ${pageData.currentPage}/${pageData.totalPages} · ${pageData.totalItems} món`
      : `${pageData.totalItems} món`;
  }

  refs.historyViewed.innerHTML = pageData.items
    .map((entry) => renderHistoryCard(entry, now))
    .join('');

  renderHistoryPagination(pageData.currentPage, pageData.totalPages);
}

function renderHistoryCard(entry, now) {
  const { food, count, lastSelectedAt } = entry;
  const meta = getFoodMeta(food);
  const safeName = escapeHtml(food.name);
  const safeCategory = escapeHtml(food.category);
  const safeMealLabels = escapeHtml(meta.mealTagLabels.join(' · '));
  const relativeTime = escapeHtml(formatRelativeTime(lastSelectedAt, now));
  const exactTime = escapeHtml(formatExactDateTime(lastSelectedAt));

  return `
    <article class="history-card" data-food-id="${escapeHtml(food.id)}">
      <img class="history-card__img" src="${escapeHtml(getFoodImage(food))}" alt="${safeName}" loading="lazy" decoding="async" data-food-id="${escapeHtml(food.id)}">
      <div class="history-card__content">
        <div class="history-card__meta">
          <span class="history-card__badge">${safeCategory}</span>
          <span class="history-count-badge">Đã chọn ${count} lần</span>
        </div>
        <h3>${safeName}</h3>
        <p>${safeMealLabels}</p>
        <div class="history-card__stats">
          <button
            type="button"
            class="history-time"
            data-relative="${relativeTime}"
            data-exact="${exactTime}"
            title="Chọn gần nhất: ${exactTime}"
            aria-label="Chọn gần nhất ${relativeTime}, bấm để xem ngày giờ chính xác"
            aria-pressed="false"
          >${renderIcon('ui-history', { size: 15 })}<span>${relativeTime}</span></button>
        </div>
      </div>
    </article>
  `;
}

function renderHistoryPagination(currentPage, totalPages) {
  if (!refs.historyPagination) return;

  if (totalPages <= 1) {
    refs.historyPagination.innerHTML = '';
    refs.historyPagination.hidden = true;
    return;
  }

  const tokens = buildPaginationTokens(currentPage, totalPages);
  const isFirst = currentPage <= 1;
  const isLast = currentPage >= totalPages;

  const pageButtons = tokens
    .map((token) => {
      if (typeof token !== 'number') {
        return '<span class="pagination-ellipsis" aria-hidden="true">…</span>';
      }
      const active = token === currentPage;
      return `
        <button
          type="button"
          class="pagination-btn${active ? ' active' : ''}"
          data-page="${token}"
          aria-label="Trang ${token}"
          ${active ? 'aria-current="page"' : ''}
        >${token}</button>
      `;
    })
    .join('');

  refs.historyPagination.hidden = false;
  refs.historyPagination.innerHTML = `
    <div class="pagination-nav-group pagination-nav-group--prev">
      <button type="button" class="pagination-btn" data-page="1" aria-label="Trang đầu" ${isFirst ? 'disabled' : ''}>«</button>
      <button type="button" class="pagination-btn" data-page="${currentPage - 1}" aria-label="Trang trước" ${isFirst ? 'disabled' : ''}>‹</button>
    </div>
    <div class="pagination-pages">${pageButtons}</div>
    <span class="pagination-page-label">Trang ${currentPage}/${totalPages}</span>
    <div class="pagination-nav-group pagination-nav-group--next">
      <button type="button" class="pagination-btn" data-page="${currentPage + 1}" aria-label="Trang sau" ${isLast ? 'disabled' : ''}>›</button>
      <button type="button" class="pagination-btn" data-page="${totalPages}" aria-label="Trang cuối" ${isLast ? 'disabled' : ''}>»</button>
    </div>
  `;
}

function handleThemeToggle() {
  const dark = document.documentElement.classList.toggle('dark');
  setTheme(dark ? 'dark' : 'light');
  refs.themeToggle.innerHTML = renderIcon(dark ? 'ui-theme-sun' : 'ui-theme-moon', { size: 22 });
}

function applyTheme() {
  const saved = getTheme();
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = saved ? saved === 'dark' : prefersDark;
  document.documentElement.classList.toggle('dark', dark);
  refs.themeToggle.innerHTML = renderIcon(dark ? 'ui-theme-sun' : 'ui-theme-moon', { size: 22 });
}

function markSelectedCategory() {
  const mealPeriod = getMealPeriod(state.mealPeriod);

  refs.categoryCards.forEach((button) => {
    const active = button.dataset.category === state.currentCategory;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });

  const hintText = state.currentCategory
    ? `${mealPeriod.label} · Đang chọn ${state.currentCategory}.`
    : `${mealPeriod.label} · Chọn một danh mục để bắt đầu.`;
  refs.categoryHint.innerHTML = `${renderIcon(getMealIconKey(mealPeriod), { size: 18 })}<span>${escapeHtml(hintText)}</span>`;
}

function getMealIconKey(period) {
  if (period && hasIcon(period.icon)) return period.icon;
  if (period?.id) {
    const byId = `meal-${period.id}`;
    if (hasIcon(byId)) return byId;
  }
  return 'meal-breakfast';
}

function showScreen(id, { focus } = {}) {
  state.currentScreen = id;
  refs.screens.forEach((screen) => {
    const active = screen.id === id;
    screen.classList.toggle('active', active);
    screen.setAttribute('aria-hidden', String(!active));
  });

  window.scrollTo(0, 0);

  if (focus) {
    window.requestAnimationFrame(() => {
      const target = qs(focus);
      target?.focus({ preventScroll: true });
    });
  }
}

function goHome() {
  window.clearTimeout(state.questionTimer);
  destroyTopController();
  state.currentCategory = null;
  state.questionIndex = 0;
  state.answers = {};
  state.filteredIds = [];
  state.seenIdsInFilter.clear();
  state.deckCursor = 0;
  state.historyReturnScreen = 'screen-home';
  state.historyPage = 1;
  state.endMode = 'done';
  closeSelectedPopup();
  closeConfirmClearPopup();
  setBuddyReaction(REACTION_STATES.WELCOME);
  markSelectedCategory();
  clearSession();
  showScreen('screen-home', { focus: '#btn-start' });
}

function handleSelectFood() {
  const currentFood = getCurrentFood();
  if (!currentFood) return;

  addHistory(currentFood.id);
  state.seenIdsInFilter.add(currentFood.id);

  const reaction = setBuddyReaction(REACTION_STATES.SELECTED);
  refs.selectedPopupFoodName.textContent = currentFood.name;
  refs.selectedPopupFoodImage.dataset.foodId = String(currentFood.id);
  refs.selectedPopupFoodImage.dataset.fallbackApplied = '';
  refs.selectedPopupFoodImage.src = getFoodImage(currentFood);
  refs.selectedPopupFoodImage.alt = `Ảnh món ${currentFood.name}`;
  refs.selectedPopupEmoji.innerHTML = renderIcon(reaction.emoji, { size: 58 });
  refs.selectedPopupMessage.textContent = reaction.message || 'Chúc bạn ăn ngon miệng!';
  refs.selectedPopup.classList.add('open');
  refs.selectedPopup.setAttribute('aria-hidden', 'false');
}

function closeSelectedPopup({ goHomeAfterClose = false } = {}) {
  refs.selectedPopup.classList.remove('open');
  refs.selectedPopup.setAttribute('aria-hidden', 'true');

  if (goHomeAfterClose) {
    goHome();
  }
}

function isSelectedPopupOpen() {
  return refs.selectedPopup.classList.contains('open');
}

function getCurrentFood() {
  const currentFoodId = state.filteredIds[state.deckCursor];
  if (!currentFoodId) return null;
  return state.foodsById.get(currentFoodId) || null;
}

function findFoodByRawId(rawId) {
  if (rawId === undefined || rawId === null || rawId === '') return null;
  if (state.foodsById.has(rawId)) return state.foodsById.get(rawId);
  const numericId = Number(rawId);
  if (Number.isFinite(numericId) && state.foodsById.has(numericId)) {
    return state.foodsById.get(numericId);
  }
  return null;
}

function renderBuddyByRemaining() {
  const remaining = Math.max(state.filteredIds.length - state.deckCursor, 0);
  const reactionState = state.reactionEngine.resolveRemainingState(remaining);
  setBuddyReaction(reactionState);
}

function setBuddyReaction(reactionState, params = {}) {
  const reaction = state.reactionEngine.pick(reactionState, params);
  refs.foodBuddyEmoji.innerHTML = renderIcon(reaction.emoji, { size: 42 });
  refs.foodBuddyMessage.textContent = reaction.message;
  return reaction;
}

function destroyTopController() {
  state.topController?.destroy();
  state.topController = null;
}

function getVisibleFoods() {
  return state.filteredIds
    .slice(state.deckCursor, state.deckCursor + 3)
    .map((id) => state.foodsById.get(id))
    .filter(Boolean);
}

function resetCardPosition(card) {
  card.style.transition = '';
  card.style.opacity = '1';
  card.style.setProperty('--drag-x', '0px');
  card.style.setProperty('--drag-y', '0px');
  card.style.setProperty('--drag-rotate', '0deg');
  card.style.setProperty('--drag-scale', '1');
  card.style.setProperty('--like-opacity', '0');
  card.style.setProperty('--skip-opacity', '0');
}

function announce(message) {
  refs.status.textContent = message;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function qs(selector) {
  return document.querySelector(selector);
}

function qsa(selector) {
  return Array.from(document.querySelectorAll(selector));
}
