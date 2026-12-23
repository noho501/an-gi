import { filterFoods as filterFoodRecommendations } from './recommendationEngine.js';

const QUESTION_FLOW = {
  'Ăn no': [
    {
      id: 'subcategory',
      title: 'Hôm nay thèm món gì nè?',
      options: [
        { id: 'rice', icon: 'sub-rice', label: 'Cơm' },
        { id: 'broth', icon: 'sub-broth', label: 'Món nước' },
        { id: 'noodle', icon: 'sub-noodle', label: 'Mì' },
        { id: 'grilled', icon: 'sub-grilled', label: 'Nướng' },
        { id: 'hotpot', icon: 'sub-hotpot', label: 'Lẩu' },
        { id: 'any', icon: 'sub-any-meal', label: 'Gì cũng được' },
      ],
    },
  ],
  'Ăn nhẹ': [
    {
      id: 'subcategory',
      title: 'Bạn muốn ăn gì nào?',
      options: [
        { id: 'healthy', icon: 'sub-healthy', label: 'Healthy' },
        { id: 'bread', icon: 'sub-bread', label: 'Bánh' },
        { id: 'light', icon: 'sub-light', label: 'Nhẹ bụng' },
        { id: 'dimsum', icon: 'sub-dimsum', label: 'Dimsum' },
        { id: 'any', icon: 'ui-dice', label: 'Gì cũng được' },
      ],
    },
  ],
  'Ăn vặt': [
    {
      id: 'subcategory',
      title: 'Ăn vặt gì cho vui miệng?',
      options: [
        { id: 'fried', icon: 'sub-fried', label: 'Chiên' },
        { id: 'grilled', icon: 'sub-grilled-snack', label: 'Nướng' },
        { id: 'sweet', icon: 'sub-sweet', label: 'Ngọt' },
        { id: 'spicy', icon: 'sub-spicy', label: 'Cay' },
        { id: 'mixed', icon: 'sub-mixed', label: 'Trộn / Cuốn' },
        { id: 'any', icon: 'ui-dice', label: 'Gì cũng được' },
      ],
    },
  ],
  'Đồ uống': [
    {
      id: 'subcategory',
      title: 'Làm một ly gì cho đã?',
      options: [
        { id: 'coffee', icon: 'sub-coffee', label: 'Coffee' },
        { id: 'milkTea', icon: 'sub-milk-tea', label: 'Trà sữa' },
        { id: 'refresh', icon: 'sub-refresh', label: 'Giải khát' },
        { id: 'smoothie', icon: 'sub-smoothie', label: 'Sinh tố' },
        { id: 'juice', icon: 'sub-juice', label: 'Nước ép' },
        { id: 'any', icon: 'ui-dice', label: 'Gì cũng được' },
      ],
    },
  ],
};

export { QUESTION_FLOW };

export function getQuestionsForCategory(category) {
  return QUESTION_FLOW[category] || [];
}

function getAnswerOption(category, questionId, optionId) {
  const question = getQuestionsForCategory(category).find((entry) => entry.id === questionId);
  return question?.options.find((option) => option.id === optionId) || null;
}

export function getAnswerSummary(category, answers = {}) {
  return getQuestionsForCategory(category)
    .map((question) => {
      const optionId = answers[question.id];
      if (!optionId || optionId === 'any') return null;
      const option = getAnswerOption(category, question.id, optionId);

      return {
        questionId: question.id,
        optionId,
        icon: option?.icon || '',
        label: option?.label || '',
      };
    })
    .filter(Boolean);
}

export function filterFoods(foods, category, answers = {}, mealPeriod, excludeIds = []) {
  return filterFoodRecommendations(foods, {
    mealPeriod,
    category,
    answers,
    excludeIds,
  });
}
