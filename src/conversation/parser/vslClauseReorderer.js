/**
 * Clause splitting, VSL grammar reordering ([Time] -> [Core] -> [Negation] -> [Question]),
 * filler word tables, and Non-Manual Marker (NMM) tag inference.
 * Imports only leaf `vslTextUtils.js` (zero circular dependency with `motionVocabRegistry.js`).
 */

import { stripDiacritics, hasVietnameseDiacritics } from './vslTextUtils.js';

export const VSL_TIME_TOKENS = new Set([
  'hom_nay', 'ngay_mai', 'hom_qua', 'bay_gio', 'nam_ngoai', 'moi_ngay',
  'buoi_chieu', 'buoi_trua', 'cuoi_thang', 'thoi_gian',
  'mua_dong', 'mua_xuan', 'mua_thu'
]);

export const VSL_NEGATION_TOKENS = new Set([
  'khong', 'chua', 'dung_phu_dinh', 'khong_dong_y',
  'khong_cho', 'khong_nen', 'khong_nghe_loi', 'khong_ngon', 'khong_quen', 'tu_choi'
]);

export const VSL_QUESTION_TOKENS = new Set([
  'o_dau', 'bao_nhieu_tien', 'ten_gi', 'khoe_khong', 'di_dau', 'hieu_khong', 'thich_khong',
  'ai', 'ban_an_com_roi_chua', 'ban_bao_nhieu_tuoi', 'ban_dang_lam_gi', 'ban_di_dau_vay',
  'ban_khong', 'bay_gio_ban_co_ban_khong', 'biet_khong', 'buon_khong', 'can_khong',
  'cao_hay_thap', 'co_chuyen_gi_xay_ra', 'co_may_con_chim_dang_bay', 'cua_ai', 'dai_hay_ngan',
  'dep_hay_xau', 'dep_khong', 'dung_khong', 'duoc_khong', 'gia_hay_tre', 'khoe_khong_q',
  'map_hay_om', 'mau_gi', 'may_bao_nhieu', 'may_tuoi', 'nguoi_do_la_ai', 'nha_ban_o_dau',
  'nong_khong', 'o_dau_q', 'phai_khong', 'ranh_khong', 'roi_hay_chua', 'so_khong', 'tai_sao',
  'tai_sao_ban_cuoi', 'thu_may', 'to_hay_nho', 'vui_khong',
  '1_ly_ca_phe_gia_bao_nhieu_tien', 'gia_ca_phe_bao_nhieu_tien'
]);

// Danh sách các từ đệm / hư từ tiếng Việt không cần ký hiệu VSL độc lập (lược bỏ sau khi khớp cụm từ dài)
// LƯU Ý: KHÔNG chứa 'nay', 'hay', 'phải' để không bao giờ xóa nhầm từ có nghĩa!
export const FILLER_WORDS = new Set([
  'một', 'cái', 'chiếc', 'đang', 'đã', 'sẽ', 'thì', 'là', 'mà', 'bị', 'được', 'và',
  'những', 'các', 'ở', 'tại', 'của', 'với', 'cùng', 'cho', 'để', 'rồi',
  'ạ', 'nhé', 'nha', 'nhỉ', 'thế', 'vậy', 'hãy', 'có', 'rất', 'quá', 'lắm',
  'hoặc', 'nhưng', 'vẫn', 'nên', 'vì', 'khi', 'trong', 'vào', 'về', 'cần', 'bằng',
  'này', 'đó', 'kia', 'đây', 'nó', 'còn', 'cũng', 'đều', 'lại', 'nữa',
  'đến', 'tới', 'từ', 'hơn', 'cơn', 'chút', 'thể', 'môn', 'kỳ', 'ly', 'quán', 'xin', 'ơn'
]);

export const FILLER_NORM_SET = new Set([...FILLER_WORDS].map((f) => stripDiacritics(f)));

/**
 * Tách câu đa mệnh đề / đa câu thành từng mệnh đề độc lập (giữ nguyên dấu cuối câu `.`, `!`, `?`
 * để suy luận NMM chính xác theo từng mệnh đề và gắn cờ `isSentenceStart` chống nhận nhầm tên riêng).
 * @param {string} rawText
 * @returns {Array<{ text: string, isSentenceStart: boolean, connector: string | null }>}
 */
export function splitIntoClauses(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const clean = rawText.normalize('NFC').trim();
  if (!clean) return [];

  // Bước 1: Tách theo dấu ngắt câu (. ! ? ;) và giữ dấu câu ở cuối từng câu
  const sentenceMatches = clean.match(/[^.!?;]+[.!?;]*/g) || [clean];
  const clauses = [];

  for (const rawSent of sentenceMatches) {
    const sent = rawSent.trim();
    if (!sent) continue;

    // Bước 2: Tách mệnh đề ghép theo dấu phẩy (,)
    const commaParts = sent.split(/\s*,\s*/).filter(Boolean);
    commaParts.forEach((part, cIdx) => {
      const trimmedPart = part.trim();
      if (!trimmedPart) return;

      // Bước 3: Tách mệnh đề theo liên từ mệnh đề ("nhưng", "vì ... nên ...", "còn")
      const conjRegex = /\s+(nhưng|nên|còn)\s+/iu;
      const subParts = [];
      let cursor = trimmedPart;
      let isFirstSub = true;
      let pendingConnector = null;

      while (cursor) {
        const m = conjRegex.exec(cursor);
        if (!m) {
          subParts.push({
            text: cursor.trim(),
            isSentenceStart: cIdx === 0 && isFirstSub,
            connector: pendingConnector
          });
          break;
        }
        const left = cursor.slice(0, m.index).trim();
        const right = cursor.slice(m.index + m[0].length).trim();
        if (left && right) {
          subParts.push({
            text: left,
            isSentenceStart: cIdx === 0 && isFirstSub,
            connector: pendingConnector
          });
          pendingConnector = m[1].toLowerCase();
          cursor = right;
          isFirstSub = false;
        } else {
          subParts.push({
            text: cursor.trim(),
            isSentenceStart: cIdx === 0 && isFirstSub,
            connector: pendingConnector
          });
          break;
        }
      }

      for (const sp of subParts) {
        if (sp.text) clauses.push(sp);
      }
    });
  }

  return clauses.length > 0 ? clauses : [{ text: clean, isSentenceStart: true, connector: null }];
}

/**
 * Chuẩn hóa ngữ nghĩa & đảo trật tự 1 mệnh đề sang chuẩn ngữ pháp VSL:
 * [Time] -> [Subject / Object / Verb] -> [Negation] -> [WH-Question]
 * @param {Array<string>} tokens
 * @param {string} [clauseText='']
 * @returns {Array<string>}
 */
export function reorderClauseToVslGloss(tokens, clauseText = '') {
  if (!Array.isArray(tokens) || tokens.length === 0) return [];

  const lower = String(clauseText || '').normalize('NFC').toLowerCase();
  const norm = stripDiacritics(lower);
  const hasExplicitDisagree = /không\s+đồng\s+ý|khong\s+dong\s+y|không\s+chịu/u.test(lower);
  const hasHungry = /đói|doi\s+bung|doi\s+qua/u.test(lower);
  const hasEatRice = /ăn\s+cơm|an\s+com/u.test(lower);
  const hasChua = /(?:^|\s)chưa(?=$|\s|[?!.,;:])/u.test(lower) || (!hasVietnameseDiacritics(lower) && /\bchua\b/.test(norm));

  const normalized = tokens.map((tok) => {
    if (tok === 'doi_bung' && hasEatRice && !hasHungry) {
      return 'an_com';
    }
    if (tok === 'khong_dong_y' && !hasExplicitDisagree) {
      return hasChua ? 'chua' : 'khong';
    }
    return tok;
  });

  if (normalized.length <= 1) return normalized;

  const timeBucket = [];
  const coreBucket = [];
  const negBucket = [];
  const questionBucket = [];

  for (const tok of normalized) {
    if (VSL_TIME_TOKENS.has(tok)) {
      timeBucket.push(tok);
    } else if (VSL_QUESTION_TOKENS.has(tok)) {
      questionBucket.push(tok);
    } else if (VSL_NEGATION_TOKENS.has(tok)) {
      negBucket.push(tok);
    } else {
      coreBucket.push(tok);
    }
  }

  return [...timeBucket, ...coreBucket, ...negBucket, ...questionBucket];
}

/**
 * Suy luận nhãn biểu cảm khuôn mặt / phi thủ công (NMM) từ văn bản và chuỗi token VSL.
 * @param {string} [rawText='']
 * @param {Array<string>} [tokens=[]]
 * @returns {'question' | 'negation' | 'affirmation' | 'neutral'}
 */
export function inferNmmTag(rawText = '', tokens = []) {
  const clean = String(rawText || '').normalize('NFC').trim();
  const lower = clean.toLowerCase();
  const norm = stripDiacritics(lower);
  const inputHasDiacritics = lower !== norm;
  const tks = Array.isArray(tokens) ? tokens : [];

  const questionTokensAlways = [
    'o_dau', 'bao_nhieu_tien', 'khoe_khong', 'di_dau', 'hieu_khong', 'thich_khong',
    'ban_bao_nhieu_tuoi', 'ban_an_com_roi_chua', '1_ly_ca_phe_gia_bao_nhieu_tien',
    'gia_ca_phe_bao_nhieu_tien', 'ai', 'tai_sao', 'cua_ai', 'may_tuoi', 'may_bao_nhieu',
    'phai_khong', 'dung_khong', 'duoc_khong', 'ban_dang_lam_gi', 'ban_di_dau_vay',
    'nha_ban_o_dau', 'biet_khong', 'buon_khong', 'ranh_khong', 'ban_khong', 'roi_hay_chua'
  ];
  const hasExplicitQuestionMark = clean.includes('?');
  const hasTenGiQuestion =
    tks.includes('ten_gi') &&
    (hasExplicitQuestionMark || (inputHasDiacritics ? /(?:^|\s)(gì|nào)(?=$|\s|[?!.,;:])/u.test(lower) : /\b(ten gi|gi|nao)\b/.test(norm)));

  const hasQuestionWord = inputHasDiacritics
    ? /(?:^|\s)(ai|gì|ở đâu|đi đâu|đâu|bao nhiêu|khi nào|chỗ nào|nơi nào|nào|thế nào|tại sao|vì sao|làm sao|mấy|phải không|đúng không|được không|khỏe không|hiểu không|thích không)(?=$|\s|[?!.,;:])/u.test(lower)
    : /\b(o dau|di dau|bao nhieu|khi nao|cho nao|noi nao|the nao|tai sao|vi sao|lam sao|ten gi|cai gi|lam gi|khoe khong|hieu khong|thich khong|phai khong|dung khong|duoc khong)\b/.test(norm);

  if (
    hasExplicitQuestionMark ||
    hasQuestionWord ||
    hasTenGiQuestion ||
    tks.some((t) => questionTokensAlways.includes(t))
  ) {
    return 'question';
  }

  const hasNegationWord = inputHasDiacritics
    ? /(?:^|\s)(không|chưa|đừng|chẳng|chả)(?=$|\s|[?!.,;:])/u.test(lower)
    : /\b(khong|chua|chang)\b/.test(norm);

  if (hasNegationWord || tks.some((t) => VSL_NEGATION_TOKENS.has(t))) {
    return 'negation';
  }
  if (tks.some((t) => ['dong_y', 'cam_on', 'tuyet_voi', 'co_len'].includes(t))) {
    return 'affirmation';
  }
  return 'neutral';
}
