/**
 * Leaf text utilities for Vietnamese diacritic normalization.
 * Zero external imports to prevent circular dependencies across parser submodules.
 */

/**
 * Loại bỏ dấu tiếng Việt (NFD + đ/Đ -> d/D).
 * @param {string} s
 * @returns {string}
 */
export const stripDiacritics = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');

/**
 * Kiểm tra chuỗi có chứa dấu tiếng Việt hay không.
 * @param {string} s
 * @returns {boolean}
 */
export const hasVietnameseDiacritics = (s) => String(s).normalize('NFC') !== stripDiacritics(s);
