/**
 * VSL-to-Text Grammar FST Parser (Ý tưởng 16).
 * Chuyển đổi chuỗi từ tố thủ ngữ VSL (SOV, Topic-Comment, Post-verbal Negation, Time-First)
 * sang câu tiếng Việt chuẩn mực, tự nhiên và kính ngữ thích hợp.
 */

import { VSL_PHRASE_DICTIONARY } from './motionVocabRegistry.js';
import { VSL_LABEL_MAP } from '../../data/vslLabelMap.js';
import { COMPACT_CLAUSE_LEXICON, TOKEN_VIETNAMESE_MAP } from '../sentence/tokenVietnameseMap.js';
import { getDynamicOpenVocabLabel } from '../sentence/clauseAssembler.js';

/**
 * @param {Array<string>} tokens - Danh sách token VSL
 * @param {Object} options - Tùy chọn ngữ pháp { politeMode: boolean }
 * @returns {{ text: string, pattern: string, tokens: Array<string> }}
 */
export function parseSignGlossToVietnamese(tokens = [], options = {}) {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { text: '', pattern: 'EMPTY', tokens: [] };
  }

  const polite = options.politeMode === true;
  const tks = tokens.map(t => String(t).toLowerCase().trim());

  // Bảng từ vựng và vai trò ngữ pháp
  const wordMap = {
    toi: { text: 'Tôi', role: 'SUBJ' },
    ban: { text: 'Bạn', role: 'SUBJ' },
    me: { text: 'Mẹ', role: 'SUBJ', honorific: true },
    bo: { text: 'Bố', role: 'SUBJ', honorific: true },
    bac_si: { text: 'Bác sĩ', role: 'SUBJ', honorific: true },
    com: { text: 'cơm', role: 'OBJ' },
    nuoc: { text: 'nước', role: 'OBJ' },
    thuoc: { text: 'thuốc', role: 'OBJ' },
    tien: { text: 'tiền', role: 'OBJ' },
    ve_sinh: { text: 'Nhà vệ sinh', role: 'TOPIC' },
    nha_ve_sinh: { text: 'Nhà vệ sinh', role: 'TOPIC' },
    an: { text: 'ăn', role: 'VERB' },
    uong: { text: 'uống', role: 'VERB' },
    di_benh_vien: { text: 'đi bệnh viện', role: 'VERB' },
    di: { text: 'đi', role: 'VERB' },
    khoe: { text: 'khỏe', role: 'ADJ' },
    dau: { text: 'đau', role: 'ADJ' },
    met: { text: 'mệt', role: 'ADJ' },
    dong_y: { text: 'đồng ý', role: 'VERB' },
    chao_ban: { text: 'Xin chào bạn', role: 'GREET' },
    chao: { text: 'Xin chào', role: 'GREET' },
    cam_on: { text: 'Cảm ơn bạn', role: 'GREET' },
    tam_biet: { text: 'Tạm biệt', role: 'GREET' },
    hom_qua: { text: 'Hôm qua', role: 'TIME_PAST' },
    hom_nay: { text: 'Hôm nay', role: 'TIME_PRES' },
    ngay_mai: { text: 'Ngày mai', role: 'TIME_FUT' }
  };

  const lookupTokenText = (tk) => {
    const dyn = getDynamicOpenVocabLabel(tk);
    if (dyn) return dyn;
    if (wordMap[tk]?.text) return wordMap[tk].text;
    if (COMPACT_CLAUSE_LEXICON[tk]) return COMPACT_CLAUSE_LEXICON[tk];
    if (TOKEN_VIETNAMESE_MAP[tk]) return TOKEN_VIETNAMESE_MAP[tk];
    const dictHit = VSL_PHRASE_DICTIONARY.find(entry => entry.token === tk)?.phrases?.[0];
    if (dictHit) return dictHit;
    if (VSL_LABEL_MAP[tk]) return VSL_LABEL_MAP[tk];
    return tk.replace(/_/g, ' ');
  };

  // 1. Token đơn lẻ
  if (tks.length === 1) {
    const single = tks[0];
    const dynLabel = getDynamicOpenVocabLabel(single);
    const dictMatch = VSL_PHRASE_DICTIONARY.find(entry => entry.token === single);
    let outputText = '';
    if (dynLabel) {
      outputText = dynLabel.charAt(0).toUpperCase() + dynLabel.slice(1);
    } else if (dictMatch && dictMatch.phrases[0]) {
      const phrase = dictMatch.phrases[0];
      outputText = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    } else if (wordMap[single]) {
      outputText = wordMap[single].text;
    } else {
      const fallback = lookupTokenText(single);
      outputText = fallback.charAt(0).toUpperCase() + fallback.slice(1);
    }
    if (!outputText.endsWith('.') && !outputText.endsWith('!') && !outputText.endsWith('?')) {
      outputText += '!';
    }
    return { text: outputText, pattern: 'SINGLE_TOKEN', tokens: tks };
  }

  // 2. FST Pattern: INTERROGATIVE_CONFIRM
  // [SUBJ (ngôi thứ 2), ADJ/VERB, 'khong'] -> e.g. ['ban', 'khoe', 'khong'] -> "Bạn có khỏe không?"
  if (tks.length === 3 && tks[2] === 'khong' && tks[0] === 'ban') {
    const subj = wordMap[tks[0]]?.text || 'Bạn';
    const pred = wordMap[tks[1]]?.text || getDynamicOpenVocabLabel(tks[1]) || tks[1];
    return {
      text: `${subj} có ${pred} không?`,
      pattern: 'INTERROGATIVE_CONFIRM',
      tokens: tks
    };
  }

  // 3. FST Pattern: LOCATION_QUERY
  // [TOPIC, 'o_dau'] -> e.g. ['ve_sinh', 'o_dau'] -> "Nhà vệ sinh ở đâu vậy?"
  if (tks.includes('o_dau')) {
    const topicTokens = tks.filter(t => t !== 'o_dau');
    const topicName = topicTokens.map(t => wordMap[t]?.text || getDynamicOpenVocabLabel(t) || t.replace(/_/g, ' ')).join(' ');
    const formattedTopic = topicName.charAt(0).toUpperCase() + topicName.slice(1);
    return {
      text: `${formattedTopic} ở đâu vậy?`,
      pattern: 'LOCATION_QUERY',
      tokens: tks
    };
  }

  // 4. FST Pattern: NEGATION
  // [SUBJ, OBJ, 'khong'] -> e.g. ['toi', 'tien', 'khong'] -> "Tôi không có tiền."
  if (tks[tks.length - 1] === 'khong' || tks[tks.length - 1] === 'khong_dong_y') {
    const subj = wordMap[tks[0]]?.text || 'Tôi';
    if (tks.includes('tien')) {
      return {
        text: `${subj} không có tiền.`,
        pattern: 'NEGATION',
        tokens: tks
      };
    }
    const middleTokens = tks.slice(1, -1);
    const middleText = middleTokens.map(t => wordMap[t]?.text || getDynamicOpenVocabLabel(t) || t.replace(/_/g, ' ')).join(' ');
    return {
      text: `${subj} không ${middleText}.`,
      pattern: 'NEGATION',
      tokens: tks
    };
  }

  // 5. FST Pattern: TIME_FUTURE
  // ['ngay_mai', SUBJ, VERB...] -> e.g. ['ngay_mai', 'toi', 'di_benh_vien'] -> "Ngày mai tôi sẽ đi bệnh viện."
  if (tks[0] === 'ngay_mai') {
    const timeStr = 'Ngày mai';
    const subj = wordMap[tks[1]]?.text?.toLowerCase() || 'tôi';
    const actionTokens = tks.slice(2);
    const actionStr = actionTokens.map(t => wordMap[t]?.text || getDynamicOpenVocabLabel(t) || t.replace(/_/g, ' ')).join(' ');
    return {
      text: `${timeStr} ${subj} sẽ ${actionStr}.`,
      pattern: 'TIME_FUTURE',
      tokens: tks
    };
  }

  // 6. FST Pattern: SOV_COMPLETED
  // [SUBJ, OBJ, VERB, 'roi'] -> e.g. ['toi', 'com', 'an', 'roi'] -> "Tôi đã ăn cơm rồi."
  // ['me', 'thuoc', 'uong', 'roi'] -> "Mẹ đã uống thuốc rồi ạ."
  if (tks.includes('roi')) {
    const withoutRoi = tks.filter(t => t !== 'roi');
    if (withoutRoi.length >= 3) {
      const subjToken = withoutRoi[0];
      const objToken = withoutRoi[1];
      const verbToken = withoutRoi[2];

      const subj = wordMap[subjToken]?.text || getDynamicOpenVocabLabel(subjToken) || (subjToken.charAt(0).toUpperCase() + subjToken.slice(1));
      const obj = wordMap[objToken]?.text || getDynamicOpenVocabLabel(objToken) || objToken;
      const verb = wordMap[verbToken]?.text || getDynamicOpenVocabLabel(verbToken) || verbToken;

      const isHonorific = wordMap[subjToken]?.honorific || polite;
      const closing = isHonorific ? ' rồi ạ.' : ' rồi.';
      return {
        text: `${subj} đã ${verb} ${obj}${closing}`,
        pattern: 'SOV_COMPLETED',
        tokens: tks
      };
    }
  }

  // Fallback FST synthesis
  const dedupedWords = [];
  for (let idx = 0; idx < tks.length; idx++) {
    const t = tks[idx];
    const w = lookupTokenText(t);
    const normalized = String(w).trim();
    if (normalized && dedupedWords[dedupedWords.length - 1]?.toLowerCase() !== normalized.toLowerCase()) {
      dedupedWords.push(dedupedWords.length === 0 ? (normalized.charAt(0).toUpperCase() + normalized.slice(1)) : normalized.toLowerCase());
    }
  }
  let finalText = dedupedWords.join(' ');
  if (polite && !finalText.endsWith('ạ')) {
    finalText += ' ạ';
  }
  if (!finalText.endsWith('.') && !finalText.endsWith('!') && !finalText.endsWith('?')) {
    finalText += '.';
  }

  return {
    text: finalText,
    pattern: 'GENERAL_SYNTHESIS',
    tokens: tks
  };
}
