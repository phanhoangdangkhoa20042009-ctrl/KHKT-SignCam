/**
 * Core Vietnamese -> VSL gloss clause parser and plan generator.
 */

import { stripDiacritics, hasVietnameseDiacritics } from './vslTextUtils.js';
import {
  VSL_PHRASE_DICTIONARY,
  EXACT_ACCENTED_WORDS,
  EXACT_DIACRITIC_FREE_2CHAR,
  getSortedDictionaryEntries
} from './motionVocabRegistry.js';
import {
  FILLER_WORDS,
  FILLER_NORM_SET,
  splitIntoClauses,
  reorderClauseToVslGloss,
  inferNmmTag
} from './vslClauseReorderer.js';

function _parseSingleClause(clauseText, { isSentenceStart = true, inputHasDiacritics: globalHasDiacritics = null, deduplicateConsecutive = true } = {}) {
  const cleanText = String(clauseText || '').normalize('NFC').trim();
  if (!cleanText) {
    return { text: '', tokens: [], nmmTag: 'neutral' };
  }

  const inputHasDiacritics = globalHasDiacritics !== null ? globalHasDiacritics : hasVietnameseDiacritics(cleanText);
  const casedClean = cleanText
    .replace(/[,\.\?!;:\(\)\[\]\{\}"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!casedClean) {
    return { text: cleanText, tokens: [], nmmTag: 'neutral' };
  }
  const lower = casedClean.toLowerCase();

  const matchedTokens = [];
  let seqOrder = 0;
  let remainingText = ' ' + lower + ' ';

  // Bước 0: Nhận diện tên riêng viết hoa giữa câu theo chỉ số TỪ (khắc phục hoàn toàn lỗi off-by-one)
  const sentenceStartWordIndices = new Set();
  const rawWordRegex = /[\p{L}\p{N}]+/gu;
  let m;
  let rawWordIdx = 0;
  while ((m = rawWordRegex.exec(cleanText)) !== null) {
    const before = cleanText.slice(0, m.index);
    if ((rawWordIdx === 0 && isSentenceStart) || /[.!?]\s*$/.test(before)) {
      sentenceStartWordIndices.add(rawWordIdx);
    }
    rawWordIdx += 1;
  }

  const casedWordRegex = /[\p{L}\p{N}]+/gu;
  let cm;
  let wordIdx = 0;
  while ((cm = casedWordRegex.exec(casedClean)) !== null) {
    const word = cm[0];
    const pos = cm.index + 1; // +1 vì remainingText có 1 dấu cách ở đầu
    const isAtSentenceStart = sentenceStartWordIndices.has(wordIdx);
    wordIdx += 1;

    if (!isAtSentenceStart && word.length >= 2 && /^\p{Lu}\p{Ll}+$/u.test(word)) {
      const wLower = word.toLowerCase();
      const isExactStandaloneDict =
        EXACT_ACCENTED_WORDS.has(wLower) ||
        (!inputHasDiacritics && VSL_PHRASE_DICTIONARY.some((e) => e.phrases.includes(wLower)));
      if (!isExactStandaloneDict && !FILLER_WORDS.has(wLower)) {
        const stripped = stripDiacritics(wLower);
        for (const ch of stripped) {
          if (/[a-z0-9]/.test(ch)) {
            matchedTokens.push({ pos, order: seqOrder++, token: `letter_${ch}`, len: 1 });
          }
        }
        remainingText =
          remainingText.slice(0, pos) +
          ' '.repeat(word.length) +
          remainingText.slice(pos + word.length);
      }
    }
  }

  const { sortedEntries, sortedNormEntries } = getSortedDictionaryEntries();

  // Pass 1: Khớp chính xác có dấu trên ranh giới từ hoàn chỉnh
  for (const item of sortedEntries) {
    if (inputHasDiacritics && item.isAsciiAlias && item.wordCount === 1) continue;
    const target = ' ' + item.phrase + ' ';
    let idx = remainingText.indexOf(target);
    while (idx !== -1) {
      for (const tok of item.tokens) {
        matchedTokens.push({
          pos: idx + 1,
          order: seqOrder++,
          token: tok,
          len: item.phrase.length
        });
      }
      const mask = ' ' + ' '.repeat(item.phrase.length) + ' ';
      remainingText = remainingText.slice(0, idx) + mask + remainingText.slice(idx + target.length);
      idx = remainingText.indexOf(target);
    }
  }

  // Pass 2: Khớp bản không dấu (bảo toàn 100% vị trí chỉ số NFC)
  let remainingNorm = stripDiacritics(remainingText);
  for (const item of sortedNormEntries) {
    const phraseNorm = item.phraseNorm;
    if (inputHasDiacritics && item.wordCount < 2) continue;
    if (phraseNorm.length <= 2) {
      if (inputHasDiacritics || !EXACT_DIACRITIC_FREE_2CHAR.has(phraseNorm)) continue;
    }
    const target = ' ' + phraseNorm + ' ';
    let searchFrom = 0;
    let idx = remainingNorm.indexOf(target, searchFrom);
    while (idx !== -1) {
      const origSlice = remainingText.slice(idx + 1, idx + 1 + phraseNorm.length);
      if (hasVietnameseDiacritics(origSlice)) {
        searchFrom = idx + 1;
        idx = remainingNorm.indexOf(target, searchFrom);
        continue;
      }
      for (const tok of item.tokens) {
        matchedTokens.push({
          pos: idx + 1,
          order: seqOrder++,
          token: tok,
          len: phraseNorm.length
        });
      }
      const mask = ' ' + ' '.repeat(phraseNorm.length) + ' ';
      remainingText = remainingText.slice(0, idx) + mask + remainingText.slice(idx + target.length);
      remainingNorm = remainingNorm.slice(0, idx) + mask + remainingNorm.slice(idx + target.length);
      idx = remainingNorm.indexOf(target, searchFrom);
    }
  }

  // Bước 3: Xử lý từ còn sót lại theo đúng vị trí
  // QUAN TRỌNG: Chỉ đối chiếu `FILLER_NORM_SET` không dấu khi toàn bộ câu KHÔNG CÓ DẤU (!inputHasDiacritics),
  // tuyệt đối không xóa nhầm 'nay' (≠ 'này'), 'hay' (≠ 'hãy'), 'phải' khi câu có dấu tiếng Việt!
  const leftoverRegex = /\S+/g;
  let lm;
  while ((lm = leftoverRegex.exec(remainingText)) !== null) {
    const wOrig = lm[0];
    const pos = lm.index;
    const wNorm = stripDiacritics(wOrig);

    if (FILLER_WORDS.has(wOrig) || (!inputHasDiacritics && FILLER_NORM_SET.has(wNorm))) {
      continue;
    }
    const alphaNum = wNorm.replace(/[^a-z0-9]/g, '');
    if (alphaNum.length > 0) {
      const bounded = alphaNum.slice(0, 24);
      for (const ch of bounded) {
        matchedTokens.push({ pos, order: seqOrder++, token: `letter_${ch}`, len: 1 });
      }
    }
  }

  matchedTokens.sort((a, b) => (a.pos - b.pos) || (a.order - b.order));

  const resultTokens = [];
  for (const mTok of matchedTokens) {
    const prev = resultTokens[resultTokens.length - 1];
    if (deduplicateConsecutive && prev && prev === mTok.token && !mTok.token.startsWith('letter_')) {
      continue;
    }
    resultTokens.push(mTok.token);
  }

  return {
    text: cleanText,
    tokens: resultTokens,
    nmmTag: inferNmmTag(cleanText, resultTokens)
  };
}

/**
 * Phân tích câu nói tiếng Việt sang mảng Tokens VSL Gloss (hỗ trợ đa câu / câu ghép theo từng mệnh đề).
 * @param {string} rawText - Câu nói tiếng Việt
 * @param {{ vslGrammar?: boolean, deduplicateConsecutive?: boolean }} [options]
 * @returns {{ text: string, tokens: Array<string>, vslTokens: Array<string>, isSequence: boolean, nmmTag: string, clauses: Array<{ text: string, tokens: Array<string>, vslTokens: Array<string>, nmmTag: string, startIndex: number, endIndex: number, connector: string | null }> }}
 */
export function parseVietnameseToSignGloss(rawText, options = {}) {
  if (!rawText || typeof rawText !== 'string') {
    return { text: '', tokens: [], vslTokens: [], isSequence: false, nmmTag: 'neutral', clauses: [] };
  }

  const cleanText = rawText.normalize('NFC').trim();
  if (!cleanText) {
    return { text: '', tokens: [], vslTokens: [], isSequence: false, nmmTag: 'neutral', clauses: [] };
  }

  const inputHasDiacritics = hasVietnameseDiacritics(cleanText);
  const useVslGrammar = options && options.vslGrammar === true;
  const deduplicateConsecutive = options && options.deduplicateConsecutive === false ? false : true;
  const rawClauses = splitIntoClauses(cleanText);

  const flatSurfaceTokens = [];
  const flatVslTokens = [];
  const clauses = [];

  for (const rawClause of rawClauses) {
    const parsedClause = _parseSingleClause(rawClause.text, {
      isSentenceStart: rawClause.isSentenceStart,
      inputHasDiacritics,
      deduplicateConsecutive
    });
    if (parsedClause.tokens.length === 0) continue;

    const clauseVslTokens = reorderClauseToVslGloss(parsedClause.tokens, rawClause.text);
    const startIndex = (useVslGrammar ? flatVslTokens : flatSurfaceTokens).length;

    for (const tok of parsedClause.tokens) {
      const prev = flatSurfaceTokens[flatSurfaceTokens.length - 1];
      if (deduplicateConsecutive && prev && prev === tok && !tok.startsWith('letter_')) continue;
      flatSurfaceTokens.push(tok);
    }
    for (const tok of clauseVslTokens) {
      const prev = flatVslTokens[flatVslTokens.length - 1];
      if (deduplicateConsecutive && prev && prev === tok && !tok.startsWith('letter_')) continue;
      flatVslTokens.push(tok);
    }

    const endIndex = (useVslGrammar ? flatVslTokens : flatSurfaceTokens).length;
    clauses.push({
      text: rawClause.text,
      tokens: parsedClause.tokens,
      vslTokens: clauseVslTokens,
      nmmTag: parsedClause.nmmTag,
      startIndex,
      endIndex,
      connector: rawClause.connector || null
    });
  }

  const activeTokens = useVslGrammar ? flatVslTokens : flatSurfaceTokens;

  return {
    text: cleanText,
    tokens: activeTokens,
    vslTokens: flatVslTokens,
    isSequence: activeTokens.length > 1,
    nmmTag: inferNmmTag(cleanText, activeTokens),
    clauses
  };
}

export function parseVietnameseToSignPlan(rawText, options = {}) {
  return parseVietnameseToSignGloss(rawText, options);
}

/**
 * Đảo trật tự câu tiếng Việt sang VSL Gloss chuẩn ngữ pháp theo từng mệnh đề:
 * Time-First (gồm `hom_qua`, `hom_nay`, `ngay_mai`, `nam_ngoai`, ...), Negation-Shift, Question-Final.
 * @param {string} sentence
 * @returns {Array<string>} Danh sách token gloss theo ngữ pháp VSL
 */
export function reorderToVslGloss(sentence) {
  const parsed = parseVietnameseToSignGloss(sentence, { vslGrammar: true });
  return [...parsed.tokens];
}
