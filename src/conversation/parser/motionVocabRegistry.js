/**
 * Motion library vocabulary registry & sorted dictionary index cache.
 * Populates `VSL_PHRASE_DICTIONARY` at module evaluation time with all 321 static motion entries
 * and supports runtime registration via `registerMotionLibraryVocabulary`.
 */

import { registerMotionLibraryPoseKeys } from '../../avatar/poses/poseKeyResolver.js';
import {
  BASE_VSL_PHRASE_DICTIONARY,
  MOTION_LIBRARY_STATIC_ENTRIES,
  MOTION_LIBRARY_EXTRA_SYNONYMS
} from './vslPhraseDictionary.js';
import { stripDiacritics, hasVietnameseDiacritics } from './vslTextUtils.js';

export const VSL_PHRASE_DICTIONARY = BASE_VSL_PHRASE_DICTIONARY.map((entry) => ({
  ...entry,
  phrases: [...entry.phrases],
  ...(Array.isArray(entry.tokens) ? { tokens: [...entry.tokens] } : {})
}));

export const MOTION_LIBRARY_VOCABULARY = [];
const TOKEN_DISPLAY_LABEL_MAP = new Map();
const REGISTERED_DICT_TOKENS = new Set(VSL_PHRASE_DICTIONARY.map((e) => e.token));
const CLAIMED_PHRASES = new Set();

function _cleanLabelToPhrases(labelVi) {
  if (!labelVi || typeof labelVi !== 'string') return [];
  const raw = labelVi.normalize('NFC').trim();
  const out = [];
  const parts = raw.split('/').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const stripped = part
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[?!.,…;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (stripped) out.push(stripped);
  }
  return [...new Set(out)];
}

for (const entry of VSL_PHRASE_DICTIONARY) {
  if (!TOKEN_DISPLAY_LABEL_MAP.has(entry.token) && entry.phrases[0]) {
    const lbl = entry.phrases[0];
    TOKEN_DISPLAY_LABEL_MAP.set(entry.token, lbl.charAt(0).toUpperCase() + lbl.slice(1));
  }
  for (const p of entry.phrases) {
    CLAIMED_PHRASES.add(p.normalize('NFC').toLowerCase().trim());
  }
}

let _cachedSortedEntries = null;
let _cachedSortedNormEntries = null;
export const EXACT_ACCENTED_WORDS = new Set();
export const EXACT_DIACRITIC_FREE_2CHAR = new Set(['me', 'bo', 'em', 'an', 'hi', 'ok', 'no']);

function _invalidateParserIndex() {
  _cachedSortedEntries = null;
  _cachedSortedNormEntries = null;
}

function _registerSingleMotionSign(slug, labelVi) {
  const normSlug = String(slug || '').toLowerCase().trim();
  if (!normSlug) return false;
  const cleanLabel = String(labelVi || normSlug.replace(/_/g, ' ')).normalize('NFC').trim();
  if (!TOKEN_DISPLAY_LABEL_MAP.has(normSlug)) {
    TOKEN_DISPLAY_LABEL_MAP.set(normSlug, cleanLabel.replace(/\s*\?$/, '?'));
  }

  const candidatePhrases = [
    ..._cleanLabelToPhrases(cleanLabel),
    ...(MOTION_LIBRARY_EXTRA_SYNONYMS[normSlug] || [])
  ];
  const uniqueUnclaimed = [];
  for (const p of candidatePhrases) {
    const normP = p.normalize('NFC').toLowerCase().trim();
    if (!normP || CLAIMED_PHRASES.has(normP)) continue;
    CLAIMED_PHRASES.add(normP);
    uniqueUnclaimed.push(normP);
  }

  MOTION_LIBRARY_VOCABULARY.push({
    token: normSlug,
    labelVi: cleanLabel,
    phrases: uniqueUnclaimed
  });

  if (uniqueUnclaimed.length > 0) {
    VSL_PHRASE_DICTIONARY.push({ phrases: uniqueUnclaimed, token: normSlug });
    REGISTERED_DICT_TOKENS.add(normSlug);
    return true;
  }
  if (!REGISTERED_DICT_TOKENS.has(normSlug)) {
    // Vẫn đăng ký slug không va chạm để mọi clip hợp lệ đều tiếp cận được qua từ điển
    const fallbackPhrase = normSlug.replace(/_/g, ' ');
    VSL_PHRASE_DICTIONARY.push({ phrases: [fallbackPhrase], token: normSlug });
    REGISTERED_DICT_TOKENS.add(normSlug);
    return true;
  }
  return false;
}

for (const [slug, labelVi] of MOTION_LIBRARY_STATIC_ENTRIES) {
  _registerSingleMotionSign(slug, labelVi);
}

function _rebuildAccentedWords() {
  EXACT_ACCENTED_WORDS.clear();
  for (const entry of VSL_PHRASE_DICTIONARY) {
    for (const phrase of entry.phrases) {
      const pClean = phrase.normalize('NFC').toLowerCase().trim();
      if (!pClean.includes(' ') && hasVietnameseDiacritics(pClean)) {
        EXACT_ACCENTED_WORDS.add(pClean);
      }
    }
  }
}
_rebuildAccentedWords();

/**
 * Đăng ký runtime toàn bộ từ vựng hợp lệ từ JSON motion library (chỉ lấy mục key === slug, bỏ qua 58 alias hỏng).
 * Đồng thời đồng bộ danh sách khóa tư thế sang `poseKeyResolver.js`.
 * @param {{ signs?: Record<string, { slug?: string, labelVi?: string }> } | null | undefined} motionLib
 * @returns {number} Số mục từ điển mới được đăng ký thêm
 */
export function registerMotionLibraryVocabulary(motionLib) {
  if (!motionLib || typeof motionLib !== 'object' || !motionLib.signs || typeof motionLib.signs !== 'object') {
    return 0;
  }
  registerMotionLibraryPoseKeys(motionLib);
  let added = 0;
  for (const [key, clip] of Object.entries(motionLib.signs)) {
    if (!key || !clip || typeof clip !== 'object') continue;
    // Tuyệt đối loại trừ 58 khóa alias bị ghi đè (key !== slug)
    if (clip.slug && clip.slug !== key) continue;
    if (_registerSingleMotionSign(key, clip.labelVi)) {
      added += 1;
    }
  }
  if (added > 0) {
    _rebuildAccentedWords();
    _invalidateParserIndex();
  }
  return added;
}

/**
 * Trả về nhãn tiếng Việt hiển thị gọn đẹp cho mọi token VSL (core + 321 motion library).
 * @param {string} token
 * @returns {string}
 */
export function getTokenDisplayLabel(token) {
  if (!token) return '';
  const key = String(token).toLowerCase().trim();
  if (key.startsWith('letter_')) return key.slice(7).toUpperCase();
  if (TOKEN_DISPLAY_LABEL_MAP.has(key)) return TOKEN_DISPLAY_LABEL_MAP.get(key);
  return key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * Trả về bộ chỉ mục cụm từ đã sắp xếp giảm dần theo độ dài (có cache nội bộ).
 * @returns {{ sortedEntries: Array<object>, sortedNormEntries: Array<object> }}
 */
export function getSortedDictionaryEntries() {
  if (_cachedSortedEntries && _cachedSortedNormEntries) {
    return { sortedEntries: _cachedSortedEntries, sortedNormEntries: _cachedSortedNormEntries };
  }
  const sortedEntries = [];
  for (const entry of VSL_PHRASE_DICTIONARY) {
    const accentedStrippedInEntry = new Set();
    for (const p of entry.phrases) {
      const pNfc = p.normalize('NFC').toLowerCase().trim();
      if (hasVietnameseDiacritics(pNfc)) {
        accentedStrippedInEntry.add(stripDiacritics(pNfc));
      }
    }
    for (const phrase of entry.phrases) {
      const pClean = phrase.normalize('NFC').toLowerCase().trim();
      if (!pClean) continue;
      const phraseHasDiacritics = hasVietnameseDiacritics(pClean);
      const isAsciiAlias = !phraseHasDiacritics && accentedStrippedInEntry.has(pClean);
      sortedEntries.push({
        phrase: pClean,
        phraseNorm: stripDiacritics(pClean),
        hasDiacritics: phraseHasDiacritics,
        isAsciiAlias,
        wordCount: pClean.split(/\s+/).length,
        token: entry.token,
        tokens: Array.isArray(entry.tokens) && entry.tokens.length > 0 ? entry.tokens : [entry.token],
        len: pClean.length
      });
    }
  }
  sortedEntries.sort((a, b) => b.len - a.len);
  const sortedNormEntries = [...sortedEntries].sort((a, b) => b.phraseNorm.length - a.phraseNorm.length);
  _cachedSortedEntries = sortedEntries;
  _cachedSortedNormEntries = sortedNormEntries;
  return { sortedEntries, sortedNormEntries };
}
