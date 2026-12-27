/**
 * version.js
 * Nguồn cấu hình version tập trung cho toàn bộ ứng dụng & Service Worker (`sw.js`).
 *
 * Dùng trực tiếp trong Service Worker qua `importScripts('./js/version.js')`.
 * Xem hướng dẫn khi nào cần nâng từng version tại `.agent/versioning/version-bump-guide.md`.
 */
(function initAnGiVersions(root) {
  const APP_VERSION = '1.4.0';
  const STATIC_CACHE_VERSION = 7;
  const IMAGE_CACHE_VERSION = 3;
  const API_CACHE_VERSION = 1;
  const STORAGE_SCHEMA_VERSION = 2;

  root.AN_GI_VERSIONS = Object.freeze({
    APP_VERSION,
    STATIC_CACHE_VERSION,
    IMAGE_CACHE_VERSION,
    API_CACHE_VERSION,
    STORAGE_SCHEMA_VERSION,
    STATIC_CACHE_NAME: `an-gi-static-v${STATIC_CACHE_VERSION}`,
    IMAGE_CACHE_NAME: `an-gi-images-v${IMAGE_CACHE_VERSION}`,
    API_CACHE_NAME: `an-gi-api-v${API_CACHE_VERSION}`,
  });
})(typeof self !== 'undefined' ? self : globalThis);
