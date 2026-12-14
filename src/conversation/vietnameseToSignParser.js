/**
 * VietnameseToSignParser: Bộ phân tích cú pháp tiếng Việt sang chuỗi VSL Gloss (Façade)
 * Phục vụ Robot / 3D Avatar múa tay biểu thị ngôn ngữ ký hiệu theo giọng nói thời gian thực.
 * - Chuẩn hóa câu nói tiếng Việt thành chuỗi từ tố thủ ngữ VSL chuẩn.
 * - Khớp các cụm từ ghép, từ đồng nghĩa và từ đàm thoại thiết yếu.
 * - Tự động nhận diện tên riêng hoặc từ lạ để chuyển thành đánh vần ngón tay (Fingerspelling).
 */

import { VSLGrammarEngine } from './vslGrammarEngine.js';
import {
  VSL_PHRASE_DICTIONARY,
  MOTION_LIBRARY_VOCABULARY,
  registerMotionLibraryVocabulary,
  getTokenDisplayLabel
} from './parser/motionVocabRegistry.js';
import {
  splitIntoClauses,
  reorderClauseToVslGloss,
  inferNmmTag
} from './parser/vslClauseReorderer.js';
import {
  parseVietnameseToSignGloss,
  parseVietnameseToSignPlan,
  reorderToVslGloss
} from './parser/clausePlanParser.js';
import { parseSignGlossToVietnamese } from './parser/signGlossToVietnamese.js';

// Kết nối VSLGrammarEngine với bộ từ điển đầy đủ (curated + 321 motion library)
VSLGrammarEngine.attachParser(parseVietnameseToSignGloss);

export {
  VSLGrammarEngine,
  VSL_PHRASE_DICTIONARY,
  MOTION_LIBRARY_VOCABULARY,
  registerMotionLibraryVocabulary,
  getTokenDisplayLabel,
  splitIntoClauses,
  reorderClauseToVslGloss,
  reorderToVslGloss,
  inferNmmTag,
  parseVietnameseToSignPlan,
  parseVietnameseToSignGloss,
  parseSignGlossToVietnamese
};
