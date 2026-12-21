export const HISTORY_PAGE_SIZE = 20;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;
const YEAR_MS = 365 * DAY_MS;

export function formatRelativeTime(timestamp, now = Date.now()) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return 'Vừa xong';

  const diff = Math.max(0, now - value);

  if (diff < MINUTE_MS) return 'Vừa xong';
  if (diff < HOUR_MS) return `${Math.floor(diff / MINUTE_MS)} phút trước`;
  if (diff < DAY_MS) return `${Math.floor(diff / HOUR_MS)} giờ trước`;
  if (diff < WEEK_MS) return `${Math.floor(diff / DAY_MS)} ngày trước`;
  if (diff < MONTH_MS) return `${Math.floor(diff / WEEK_MS)} tuần trước`;
  if (diff < YEAR_MS) {
    const months = Math.min(11, Math.max(1, Math.floor(diff / MONTH_MS)));
    return `${months} tháng trước`;
  }

  return `${Math.floor(diff / YEAR_MS)} năm trước`;
}

export function formatExactDateTime(timestamp) {
  const date = new Date(Number(timestamp));
  if (Number.isNaN(date.getTime())) return '';

  const pad = (n) => String(n).padStart(2, '0');
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `${day}/${month}/${year} · ${hours}:${minutes}`;
}

export function paginateItems(items, page = 1, pageSize = HISTORY_PAGE_SIZE) {
  const totalItems = Array.isArray(items) ? items.length : 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, Math.trunc(page) || 1), totalPages);
  const start = (currentPage - 1) * pageSize;

  return {
    items: totalItems ? items.slice(start, start + pageSize) : [],
    currentPage,
    totalPages,
    totalItems,
    pageSize,
  };
}

/**
 * 3 middle pages (current centered when possible) + first page (1) + last page (n).
 * Smooth ellipsis: only render ellipsis when skipping >= 2 pages.
 */
export function buildPaginationTokens(currentPage, totalPages) {
  if (totalPages <= 1) return [];

  const current = Math.min(Math.max(1, currentPage), totalPages);
  let start = current - 1;
  let end = current + 1;

  if (current <= 2) {
    start = 1;
    end = Math.min(3, totalPages);
  } else if (current >= totalPages - 1) {
    start = Math.max(1, totalPages - 2);
    end = totalPages;
  }

  const tokens = [];

  if (start > 1) {
    tokens.push(1);
    if (start === 3) {
      tokens.push(2);
    } else if (start > 3) {
      tokens.push('ellipsis-left');
    }
  }

  for (let p = start; p <= end; p += 1) {
    tokens.push(p);
  }

  if (end < totalPages) {
    if (end === totalPages - 2) {
      tokens.push(totalPages - 1);
    } else if (end < totalPages - 2) {
      tokens.push('ellipsis-right');
    }
    tokens.push(totalPages);
  }

  return tokens;
}
