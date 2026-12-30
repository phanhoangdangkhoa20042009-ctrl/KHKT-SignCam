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
import { resolvePoseKey, expandSequenceTokens } from '../avatar/poses/poseKeyResolver.js';
import { getMotionSourceForPose, findWholeSentenceMotionClip } from '../avatar/motion/vslMotionLibrary.js';

// Kết nối VSLGrammarEngine với bộ từ điển đầy đủ (curated + 321 motion library)
VSLGrammarEngine.attachParser(parseVietnameseToSignGloss);

/**
 * Bridge Vietnamese text -> 3D Robot teaching & performing plan.
 * Preserves zero `letter_*` hijack on known VSL vocabulary and returns ordered `poseKeys`,
 * per-step `motionSource` (`video_3d` vs `procedural`), display labels, and facial `nmmTag`
 * ready for `ThreeAvatarRenderer.playSequence(plan.poseKeys, onStep, onDone, { nmmTag: plan.nmmTag })`.
 *
 * @param {string} rawText
 * @param {{ vslGrammar?: boolean, deduplicateConsecutive?: boolean, includeCoreVideoOverride?: boolean }} [options]
 */
export function buildRobotTeachingPlan(rawText, options = {}) {
  const motionOpts = options.includeCoreVideoOverride ? { includeCoreVideoOverride: true } : {};

  // Chiều B priority: if `vsl_robot_motion_library.json` has a whole-phrase/sentence motion clip
  // matching the full input sentence, prioritize it directly (smooth Quaternion SLERP + 15 finger joints,
  // never reverting to letter-by-letter fingerspelling).
  const wholeSentenceHit = options.preferWholeSentenceClip !== false
    ? findWholeSentenceMotionClip(rawText, motionOpts)
    : null;
  if (wholeSentenceHit) {
    const nmmTag = inferNmmTag(rawText, [wholeSentenceHit.poseKey]);
    const step = {
      index: 0,
      token: wholeSentenceHit.poseKey,
      poseKey: wholeSentenceHit.poseKey,
      displayLabel: wholeSentenceHit.labelVi || getTokenDisplayLabel(wholeSentenceHit.poseKey),
      motionSource: 'video_3d',
      isFingerspelling: false,
      isWholeSentenceClip: true
    };
    return {
      text: String(rawText || '').normalize('NFC').trim(),
      tokens: [wholeSentenceHit.poseKey],
      vslTokens: [wholeSentenceHit.poseKey],
      poseKeys: [wholeSentenceHit.poseKey],
      nmmTag,
      isSequence: false,
      isWholeSentenceClip: true,
      hasFingerspelling: false,
      clauses: [{
        text: String(rawText || '').normalize('NFC').trim(),
        tokens: [wholeSentenceHit.poseKey],
        vslTokens: [wholeSentenceHit.poseKey],
        nmmTag,
        startIndex: 0,
        endIndex: 1,
        connector: null
      }],
      steps: [step]
    };
  }

  const parsed = parseVietnameseToSignGloss(rawText, options);
  const poseKeys = expandSequenceTokens(parsed.tokens, resolvePoseKey);
  const steps = poseKeys.map((poseKey, index) => ({
    index,
    token: parsed.tokens[index] || poseKey,
    poseKey,
    displayLabel: getTokenDisplayLabel(poseKey),
    motionSource: getMotionSourceForPose(poseKey, motionOpts),
    isFingerspelling: poseKey.startsWith('letter_')
  }));
  return {
    text: parsed.text,
    tokens: parsed.tokens,
    vslTokens: parsed.vslTokens,
    poseKeys,
    nmmTag: parsed.nmmTag,
    isSequence: poseKeys.length > 1,
    isWholeSentenceClip: false,
    hasFingerspelling: steps.some((s) => s.isFingerspelling),
    clauses: parsed.clauses,
    steps
  };
}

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
