/**
 * Danh mục tổng hợp hơn 100 quy tắc câu hội thoại tự nhiên tiếng Việt (GRAMMAR_RULES).
 * Giữ nguyên thứ tự ưu tiên đối sánh giữa nhóm cốt lõi (0–3) và nhóm mở rộng (4–7).
 */

import { GRAMMAR_RULES_CORE } from './grammarRulesCore.js';
import { GRAMMAR_RULES_EXTENDED } from './grammarRulesExtended.js';

export const GRAMMAR_RULES = [
  ...GRAMMAR_RULES_CORE,
  ...GRAMMAR_RULES_EXTENDED
];
