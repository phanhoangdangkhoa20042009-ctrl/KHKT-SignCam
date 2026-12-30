/**
 * Bộ lắp ráp mệnh đề, chuẩn hóa token/NMM, đối sánh quy tắc và biến đổi phi thủ thế (Non-Manual Markers).
 */

import { TOKEN_VIETNAMESE_MAP, COMPACT_CLAUSE_LEXICON } from './tokenVietnameseMap.js';
import { GRAMMAR_RULES } from './grammarRulesCatalog.js';

const DYNAMIC_OPEN_VOCAB_VI = new Map();

/**
 * Register open-vocab Vietnamese display phrases (150-300+ classes from manifest/templates)
 * so continuous multi-sign decoding always outputs fluent accented Vietnamese (never raw underscores).
 * @param {Record<string, string>} labelsViMap
 */
export function registerOpenVocabLabels(labelsViMap) {
  if (!labelsViMap || typeof labelsViMap !== 'object') return 0;
  let added = 0;
  for (const [rawSlug, rawVi] of Object.entries(labelsViMap)) {
    const slug = String(rawSlug || '').toLowerCase().trim();
    const vi = String(rawVi || '').normalize('NFC').trim();
    if (slug && vi) {
      DYNAMIC_OPEN_VOCAB_VI.set(slug, vi);
      added++;
    }
  }
  return added;
}

export function getDynamicOpenVocabLabel(token) {
  if (!token) return null;
  return DYNAMIC_OPEN_VOCAB_VI.get(String(token).toLowerCase().trim()) || null;
}

export function resolveOpenVocabPhrase(token) {
  if (!token) return '';
  const key = String(token).toLowerCase().trim();
  return DYNAMIC_OPEN_VOCAB_VI.get(key) || COMPACT_CLAUSE_LEXICON[key] || TOKEN_VIETNAMESE_MAP[key] || key.replace(/_/g, ' ');
}

const HIGH_URGENCY_TOKENS = new Set(['cuu', 'cap_cuu', 'nguy_hiem', 'can_gap', 'benh_vien', 'kho_tho']);
const MEDIUM_URGENCY_TOKENS = new Set([
  'dau', 'dau_dau', 'dau_bung', 'sot', 'thuoc', 'bac_si', 'giup', 've_sinh', 'nha_ve_sinh'
]);

const POLAR_QUESTION_MAP = {
  khoe: 'Bạn có khỏe không?',
  dong_y: 'Bạn có đồng ý không?',
  an: 'Bạn có muốn ăn cơm không?',
  uong: 'Bạn có muốn uống nước không?',
  hieu_roi: 'Bạn đã hiểu rõ chưa?',
  chao_ban: 'Bạn có khỏe không, hôm nay thế nào?',
  chao: 'Chào bạn, bạn có khỏe không?'
};

const NEGATION_MAP = {
  dong_y: 'Tôi không đồng ý!',
  khoe: 'Tôi không được khỏe lắm.',
  an: 'Tôi không muốn ăn cơm lúc này.',
  uong: 'Tôi không muốn uống nước.',
  hieu_roi: 'Tôi chưa hiểu rõ, xin hãy nói lại.',
  like: 'Tôi không thích điều này.',
  co: 'Không có.'
};

/**
 * Chuẩn hóa nhãn ngữ pháp phi thủ thế (NMM) về mã chuẩn.
 */
export function normalizeGrammaticalMarker(markerOrNmm) {
  if (!markerOrNmm) return null;
  const raw = typeof markerOrNmm === 'object'
    ? (markerOrNmm.marker || markerOrNmm.grammaticalMarker || markerOrNmm.type || null)
    : markerOrNmm;
  if (!raw || typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  if (!upper || upper === 'NEUTRAL' || upper === 'NONE') return null;
  if (upper === 'QUESTION' || upper === 'POLAR_QUESTION') return 'POLAR_QUESTION';
  if (upper === 'WH_QUESTION') return 'WH_QUESTION';
  if (upper === 'NEGATION' || upper === 'NEGATIVE') return 'NEGATION';
  if (upper === 'EMPHASIS' || upper === 'EXCLAMATION') return 'EMPHASIS';
  return upper;
}

/**
 * Chuẩn hóa raw token và giải mã phương ngữ Bắc/Trung/Nam qua dialectAdapter.
 */
export function canonicalizeToken(rawToken, dialectAdapter = null) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const rawKey = rawToken.toLowerCase().trim();
  if (!rawKey || rawKey === 'none' || rawKey === 'unknown') return null;
  return dialectAdapter ? dialectAdapter.resolveCanonicalToken(rawKey) : rawKey;
}

/**
 * Tìm quy tắc đa token khớp nhiều token nhất trong mệnh đề hiện tại.
 */
export function matchBestMultiTokenRule(currentTokenList) {
  let bestMultiRule = null;
  for (const rule of GRAMMAR_RULES) {
    if (rule.tokens.length > 1) {
      const matchesAll = rule.tokens.every(tk => currentTokenList.includes(tk));
      if (matchesAll && (!bestMultiRule || rule.tokens.length > bestMultiRule.tokens.length)) {
        bestMultiRule = rule;
      }
    }
  }
  return bestMultiRule;
}

/**
 * Tìm quy tắc đơn token đầu tiên khớp với token mới nhất.
 */
export function matchSingleTokenRule(lastToken) {
  for (const rule of GRAMMAR_RULES) {
    if (rule.tokens.length === 1 && rule.tokens[0] === lastToken) {
      return rule;
    }
  }
  return null;
}

/**
 * Sinh câu fallback tự nhiên không chứa dấu gạch dưới hay tiền tố máy móc.
 */
export function buildFallbackSentence(lastToken) {
  const rawPhrase = resolveOpenVocabPhrase(lastToken);
  let naturalSentence = rawPhrase.charAt(0).toUpperCase() + rawPhrase.slice(1);
  if (!naturalSentence.endsWith('.') && !naturalSentence.endsWith('!') && !naturalSentence.endsWith('?')) {
    naturalSentence += '!';
  }
  return naturalSentence;
}

/**
 * Ghép mệnh đề đa từ liên tục thành câu tiếng Việt tự nhiên, không bị lặp từ "tôi" hoặc ký tự gạch dưới.
 */
export function assembleMultiWordClause(tokenList, fstRes = null, { politeMode = true } = {}) {
  if (!Array.isArray(tokenList) || tokenList.length < 2) return null;

  if (fstRes && typeof fstRes.text === 'string' && fstRes.text.trim() && !fstRes.text.includes('_')) {
    let text = fstRes.text.trim();
    if (!/[.!?]$/.test(text)) {
      const isQuestion = tokenList.some(t => t === 'o_dau' || t === 'di_dau' || t === 'bao_nhieu' || t === 'khi_nao');
      text += isQuestion ? '?' : '.';
    }
    return text;
  }

  const parts = [];
  for (let i = 0; i < tokenList.length; i++) {
    const tk = tokenList[i];
    // Ghép các chữ cái đánh vần đơn lẻ liên tiếp (a, n, h -> anh) thành một từ hoàn chỉnh
    if (/^[a-z]$/i.test(tk) && !COMPACT_CLAUSE_LEXICON[tk] && !TOKEN_VIETNAMESE_MAP[tk]) {
      let spelled = tk.toLowerCase();
      while (
        i + 1 < tokenList.length &&
        /^[a-z]$/i.test(tokenList[i + 1]) &&
        !COMPACT_CLAUSE_LEXICON[tokenList[i + 1]] &&
        !TOKEN_VIETNAMESE_MAP[tokenList[i + 1]]
      ) {
        i++;
        spelled += tokenList[i].toLowerCase();
      }
      parts.push(spelled);
      continue;
    }
    let word = DYNAMIC_OPEN_VOCAB_VI.get(tk) || COMPACT_CLAUSE_LEXICON[tk] || TOKEN_VIETNAMESE_MAP[tk] || tk.replace(/_/g, ' ');
    if (i > 0 && word.startsWith('tôi ') && parts.some(p => p === 'tôi' || p.startsWith('tôi '))) {
      word = word.slice(4);
    }
    if (word && parts[parts.length - 1] !== word) parts.push(word);
  }
  if (parts.length === 0) return null;

  let joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  joined = joined.charAt(0).toUpperCase() + joined.slice(1);
  const isQuestion = tokenList.some(t => t === 'o_dau' || t === 'di_dau' || t === 'bao_nhieu' || t === 'khi_nao');
  if (politeMode && isQuestion && !joined.endsWith('ạ')) {
    joined += ' ạ?';
  } else if (!/[.!?]$/.test(joined)) {
    joined += isQuestion ? '?' : '.';
  }
  return joined;
}

/**
 * Suy luận mức độ khẩn cấp (high / medium / low) của mệnh đề đa từ.
 */
export function inferClauseUrgency(tokenList) {
  if (tokenList.some(t => HIGH_URGENCY_TOKENS.has(t))) return 'high';
  if (tokenList.some(t => MEDIUM_URGENCY_TOKENS.has(t))) return 'medium';
  return 'low';
}

/**
 * Biến đổi câu nói theo Ngữ pháp Phi thủ thế (Non-Manual Grammar Markers).
 */
export function applyNonManualModulation(res, lastToken, marker) {
  if (!res || !marker || marker === 'NEUTRAL') return res;

  // 1. Câu hỏi Nghi vấn Yes/No (POLAR_QUESTION: Nhướng mày AU1+AU2)
  if (marker === 'POLAR_QUESTION') {
    if (POLAR_QUESTION_MAP[lastToken]) {
      res.text = POLAR_QUESTION_MAP[lastToken];
    } else {
      const clean = res.text.replace(/[\.!]$/, '');
      if (clean.startsWith('Tôi ')) {
        res.text = clean.replace(/^Tôi /, 'Bạn có ') + ' không?';
      } else {
        res.text = clean + ' phải không ạ?';
      }
    }
    res.grammaticalMarker = marker;
    return res;
  }

  // 2. Phủ định (NEGATION: Lắc đầu hoặc bĩu môi AU15)
  if (marker === 'NEGATION') {
    if (NEGATION_MAP[lastToken]) {
      res.text = NEGATION_MAP[lastToken];
    } else {
      const clean = res.text.replace(/[\.!]$/, '');
      if (clean.includes(' đồng ý')) {
        res.text = clean.replace(' đồng ý', ' không đồng ý') + '!';
      } else if (clean.startsWith('Tôi ')) {
        res.text = clean.replace(/^Tôi /, 'Tôi không ') + '.';
      } else {
        res.text = 'Không phải, ' + clean.charAt(0).toLowerCase() + clean.slice(1) + '.';
      }
    }
    res.grammaticalMarker = marker;
    return res;
  }

  // 3. Câu hỏi Wh- (WH_QUESTION: Chau mày AU4)
  if (marker === 'WH_QUESTION') {
    if (!res.text.endsWith('?')) {
      res.text = res.text.replace(/[\.!]$/, '') + '?';
    }
    res.grammaticalMarker = marker;
    return res;
  }

  // 4. Nhấn mạnh / Cảm thán (EMPHASIS)
  if (marker === 'EMPHASIS') {
    res.text = res.text.replace(/[\.!?]+$/, '') + '!';
    res.grammaticalMarker = marker;
    return res;
  }

  return res;
}
