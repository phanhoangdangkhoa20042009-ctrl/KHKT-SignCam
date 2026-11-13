import vi from './vi.js';
import en from './en.js';

const dictionaries = { vi, en };
const getStoredLang = () => {
  try {
    return typeof localStorage !== 'undefined' ? (localStorage.getItem('signcam_lang') || 'vi') : 'vi';
  } catch {
    return 'vi';
  }
};
let currentLang = getStoredLang();
const listeners = new Set();

export function setLanguage(lang) {
  if (dictionaries[lang] && lang !== currentLang) {
    currentLang = lang;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('signcam_lang', lang);
    } catch {}
    listeners.forEach(fn => fn(currentLang));
  }
}

export function getLanguage() {
  return currentLang;
}

export function t(key) {
  return dictionaries[currentLang]?.[key] || dictionaries.vi?.[key] || key;
}

export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
