/**
 * VslGestureCoach — Huấn luyện viên cử chỉ tâm lý cho người học Ngôn ngữ Ký hiệu Việt Nam (VSL).
 *
 * Nguyên tắc sư phạm:
 * 1. Chia mỗi ký hiệu thành 3 Bước Vi Mô (VSL_MICRO_STEPS) nhẹ nhàng, dễ theo dõi.
 * 2. Tuyệt đối không dùng từ ngữ chê bai tiêu cực — luôn ghi nhận nỗ lực & điểm tích cực trước.
 * 3. Đưa đúng 1 gợi ý chỉnh tay cụ thể lấy từ `lesson.steps` / `lesson.tips`.
 * 4. Khi `attemptCount >= 3` và `accuracy < 75`: tự động khuyên bật Avatar tốc độ chậm `0.5x`
 *    (`suggestSlowSpeed: true`) và hạ tạm ngưỡng khích lệ xuống `65%`.
 */

export const AVATAR_SPEED_OPTIONS = Object.freeze([0.5, 0.75, 1.0]);

export const VSL_DEFAULT_PASS_ACCURACY = 75;
export const VSL_SCAFFOLD_PASS_ACCURACY = 65;
export const VSL_SCAFFOLD_ATTEMPT_THRESHOLD = 3;

export const VSL_MICRO_STEPS = Object.freeze([
  Object.freeze({
    index: 0,
    step: 1,
    key: 'observe_slow',
    title: '1. Quan sát chậm 0.5x',
    recommendedSpeed: 0.5,
    defaultInstruction: 'Xem Robot Avatar thực hiện chậm 0.5x để ghi nhớ vị trí đặt tay và hướng di chuyển.'
  }),
  Object.freeze({
    index: 1,
    step: 2,
    key: 'match_handshape',
    title: '2. Khớp hình bàn tay',
    recommendedSpeed: 0.75,
    defaultInstruction: 'Đặt bàn tay trong khung hình camera, tạo hình các ngón tay theo đúng mẫu và thả lỏng cổ tay.'
  }),
  Object.freeze({
    index: 2,
    step: 3,
    key: 'complete_and_hold',
    title: '3. Làm trọn vẹn + Giữ 1 nhịp',
    recommendedSpeed: 1.0,
    defaultInstruction: 'Thực hiện trọn vẹn chuyển động ký hiệu và giữ yên 1 nhịp ở điểm kết thúc để AI xác nhận.'
  })
]);

const DEFAULT_HAND_TIP = 'Giữ bàn tay rõ ràng trước ngực trong khung camera, thả lỏng cổ tay và làm chậm từng nhịp nhé.';

const BANNED_NEGATIVE_REPLACEMENTS = Object.freeze([
  [/sai\s+rồi/gi, 'cần chỉnh nhẹ một chút'],
  [/thất\s+bại/gi, 'đang làm quen thêm'],
  [/tệ\s+quá/gi, 'đang tiến bộ dần'],
  [/dở\s+quá/gi, 'đang cải thiện từng bước'],
  [/kém/gi, 'đang luyện thêm']
]);

const JOINT_LABELS_VI = Object.freeze({
  thumb: 'ngón cái',
  index: 'ngón trỏ',
  middle: 'ngón giữa',
  ring: 'ngón áp út',
  pinky: 'ngón út',
  wrist: 'cổ tay',
  palm: 'lòng bàn tay',
  motion: 'nhịp chuyển động',
  trajectory: 'hướng di chuyển tay',
  stability: 'độ giữ nhịp ổn định'
});

function clampAccuracy(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function cleanText(text) {
  return typeof text === 'string' ? text.trim() : '';
}

function sanitizePositiveCoachingText(text) {
  let cleaned = cleanText(text);
  if (!cleaned) return '';
  for (const [pattern, replacement] of BANNED_NEGATIVE_REPLACEMENTS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  return cleaned;
}

function isBreakdownLike(value) {
  if (!value) return false;
  if (Array.isArray(value)) return true;
  if (typeof value !== 'object') return false;
  const hasBreakdownKeys =
    'jointErrors' in value ||
    'jointTip' in value ||
    'fingerMatch' in value ||
    'wristMatch' in value ||
    'motionMatch' in value ||
    'stabilityMatch' in value ||
    'breakdown' in value;
  const hasLessonKeys = 'steps' in value || 'title' in value || 'targetRule' in value || 'signKey' in value;
  return hasBreakdownKeys && !hasLessonKeys;
}

function formatJointErrorEntry(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const tip = sanitizePositiveCoachingText(entry);
    return tip ? { joint: 'hand', tip, severity: 1 } : null;
  }
  if (typeof entry !== 'object') return null;

  const joint = cleanText(entry.joint || entry.part || entry.finger || entry.axis || 'hand') || 'hand';
  const rawTip = entry.tip || entry.message || entry.advice || entry.feedback || entry.suggestion || '';
  let tip = sanitizePositiveCoachingText(rawTip);
  if (!tip) {
    const label = JOINT_LABELS_VI[joint.toLowerCase()] || joint;
    const action = cleanText(entry.action || entry.direction);
    if (action === 'extend' || action === 'open' || action === 'straighten') {
      tip = `Thử duỗi thẳng ${label} thêm một chút nhé.`;
    } else if (action === 'curl' || action === 'fold' || action === 'bend') {
      tip = `Thử gập nhẹ ${label} sát lòng bàn tay hơn một chút nhé.`;
    } else if (action === 'rotate' || action === 'turn') {
      tip = `Thử xoay nhẹ ${label} hướng rõ về phía camera nhé.`;
    } else {
      tip = `Thử điều chỉnh nhẹ ${label} theo mẫu Avatar thêm một chút nhé.`;
    }
  }
  const severity = Number.isFinite(Number(entry.severity ?? entry.error ?? entry.delta))
    ? Number(entry.severity ?? entry.error ?? entry.delta)
    : 1;

  return {
    ...entry,
    joint,
    tip,
    severity
  };
}

function normalizeBreakdownPayload(breakdownArg, explicitJointErrors = null) {
  if (!breakdownArg && !explicitJointErrors) {
    return { breakdown: null, jointErrors: [], explicitJointTip: '' };
  }

  let breakdownObj = null;
  let rawErrors = [];
  let explicitJointTip = '';

  if (Array.isArray(breakdownArg)) {
    rawErrors = breakdownArg;
    breakdownObj = { jointErrors: breakdownArg };
  } else if (breakdownArg && typeof breakdownArg === 'object') {
    breakdownObj = breakdownArg.breakdown && typeof breakdownArg.breakdown === 'object'
      ? breakdownArg.breakdown
      : breakdownArg;
    if (typeof breakdownObj.jointTip === 'string') {
      explicitJointTip = sanitizePositiveCoachingText(breakdownObj.jointTip);
    }
    if (Array.isArray(breakdownObj.jointErrors)) {
      rawErrors = breakdownObj.jointErrors;
    } else if (Array.isArray(breakdownArg.jointErrors)) {
      rawErrors = breakdownArg.jointErrors;
    }
  }

  if (Array.isArray(explicitJointErrors) && explicitJointErrors.length > 0) {
    rawErrors = explicitJointErrors;
  }

  const jointErrors = rawErrors.map(formatJointErrorEntry).filter(Boolean);
  return { breakdown: breakdownObj, jointErrors, explicitJointTip };
}

function selectConcreteJointTip(breakdown, jointErrors, explicitJointTip, accuracy, defaultPassAccuracy) {
  if (explicitJointTip) {
    return explicitJointTip;
  }

  if (Array.isArray(jointErrors) && jointErrors.length > 0) {
    const sorted = [...jointErrors].sort((a, b) => (b.severity || 0) - (a.severity || 0));
    if (sorted[0]?.tip) return sorted[0].tip;
  }

  if (breakdown && typeof breakdown === 'object' && accuracy < defaultPassAccuracy) {
    const candidates = [
      {
        key: 'fingerMatch',
        val: Number(breakdown.fingerMatch),
        tip: 'Thử điều chỉnh nhẹ độ duỗi và gập của các ngón tay theo đúng dáng mẫu nhé.'
      },
      {
        key: 'wristMatch',
        val: Number(breakdown.wristMatch),
        tip: 'Thử xoay nhẹ cổ tay và hướng lòng bàn tay rõ hơn về phía camera nhé.'
      },
      {
        key: 'motionMatch',
        val: Number(breakdown.motionMatch),
        tip: 'Thử thực hiện chuyển động tay rõ nhịp hơn một chút theo Avatar mẫu nhé.'
      }
    ].filter((c) => Number.isFinite(c.val) && c.val < defaultPassAccuracy);

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.val - b.val);
      return candidates[0].tip;
    }
  }

  return '';
}

function extractLessonStepTexts(lesson) {
  if (!lesson || !Array.isArray(lesson.steps)) return [];
  const results = [];
  for (const item of lesson.steps) {
    if (typeof item === 'string' && item.trim()) {
      results.push(item.trim());
    } else if (item && typeof item === 'object' && typeof item.text === 'string' && item.text.trim()) {
      results.push(item.text.trim());
    }
  }
  return results;
}

function selectConcreteHandTip(lesson, accuracy, attemptCount) {
  const stepTexts = extractLessonStepTexts(lesson);
  const tipsText = cleanText(lesson?.tips);
  const instructionText = cleanText(lesson?.instruction);

  if (accuracy >= 75) {
    return tipsText || stepTexts[stepTexts.length - 1] || instructionText || DEFAULT_HAND_TIP;
  }

  if (attemptCount >= 3) {
    return stepTexts[0] || tipsText || instructionText || DEFAULT_HAND_TIP;
  }

  if (accuracy < 55) {
    return stepTexts[0] || tipsText || instructionText || DEFAULT_HAND_TIP;
  }

  if (stepTexts.length > 1) {
    const idx = Math.min(stepTexts.length - 1, Math.max(1, (attemptCount - 1) % stepTexts.length));
    return stepTexts[idx];
  }

  return tipsText || stepTexts[0] || instructionText || DEFAULT_HAND_TIP;
}

function buildPositivePraise(lesson, accuracy, attemptCount, isScaffoldActive) {
  const title = cleanText(lesson?.title);
  const signLabel = title ? `ký hiệu "${title}"` : 'ký hiệu này';

  if (accuracy >= 85) {
    return `Tuyệt vời! Bàn tay của bạn tạo hình ${signLabel} cực kỳ rõ ràng và tự tin!`;
  }
  if (accuracy >= 75) {
    return `Rất tốt! Bạn đã nắm vững nhịp chuyển động của ${signLabel} rồi đấy!`;
  }
  if (isScaffoldActive && accuracy >= VSL_SCAFFOLD_PASS_ACCURACY) {
    return `Đáng khen cho sự kiên trì tuyệt vời của bạn! Bạn đã chinh phục ${signLabel} bằng chính nỗ lực bền bỉ!`;
  }
  if (isScaffoldActive) {
    return `Bạn rất kiên trì khi luyện ${signLabel}! Mỗi lần tập đều giúp cơ tay quen nhịp nhanh hơn.`;
  }
  if (accuracy >= 50) {
    return `Khởi đầu rất tốt! Bàn tay bạn đã đi đúng hướng với ${signLabel} và đang tiến bộ rõ rệt.`;
  }
  if (attemptCount >= 2) {
    return `Hoan nghênh tinh thần tập luyện đều đặn của bạn với ${signLabel}! Mình cùng chỉnh nhẹ một điểm nhỏ nhé.`;
  }
  return `Tuyệt vời vì bạn đã sẵn sàng thực hành ${signLabel}! Đôi tay chỉ cần thêm chút thời gian làm quen thôi.`;
}

export class VslGestureCoach {
  constructor(options = {}) {
    this.defaultPassAccuracy = Number.isFinite(options.defaultPassAccuracy)
      ? options.defaultPassAccuracy
      : VSL_DEFAULT_PASS_ACCURACY;
    this.scaffoldPassAccuracy = Number.isFinite(options.scaffoldPassAccuracy)
      ? options.scaffoldPassAccuracy
      : VSL_SCAFFOLD_PASS_ACCURACY;
    this.scaffoldAttemptThreshold = Number.isFinite(options.scaffoldAttemptThreshold)
      ? options.scaffoldAttemptThreshold
      : VSL_SCAFFOLD_ATTEMPT_THRESHOLD;

    this._activeLesson = null;
    this._lessonStates = new Map();
  }

  _resolveLessonKey(lessonOrId) {
    if (typeof lessonOrId === 'string' && lessonOrId.trim()) {
      return lessonOrId.trim();
    }
    if (lessonOrId && typeof lessonOrId === 'object' && lessonOrId.id) {
      return String(lessonOrId.id);
    }
    if (this._activeLesson?.id) {
      return String(this._activeLesson.id);
    }
    return 'default_vsl_lesson';
  }

  _getOrCreateState(lessonKey) {
    if (!this._lessonStates.has(lessonKey)) {
      this._lessonStates.set(lessonKey, {
        currentStepIndex: 0,
        completedSteps: new Set(),
        attemptCount: 0,
        scaffoldActive: false,
        bestAccuracy: 0,
        lastJointTip: '',
        lastJointErrors: []
      });
    }
    return this._lessonStates.get(lessonKey);
  }

  startLesson(lesson = null) {
    this._activeLesson = lesson;
    const key = this._resolveLessonKey(lesson);
    const state = this._getOrCreateState(key);
    state.currentStepIndex = 0;
    state.completedSteps = new Set();
    return this.getMicroSteps(lesson);
  }

  getMicroSteps(lesson = this._activeLesson) {
    const safeLesson = lesson || {};
    const key = this._resolveLessonKey(safeLesson);
    const state = this._lessonStates.get(key);
    const currentIdx = state ? state.currentStepIndex : 0;
    const completed = state ? state.completedSteps : new Set();

    const stepTexts = extractLessonStepTexts(safeLesson);
    const tipsText = cleanText(safeLesson.tips);

    const instructions = [
      VSL_MICRO_STEPS[0].defaultInstruction,
      stepTexts[0] || cleanText(safeLesson.instruction) || VSL_MICRO_STEPS[1].defaultInstruction,
      stepTexts[stepTexts.length - 1] || tipsText || VSL_MICRO_STEPS[2].defaultInstruction
    ];

    return VSL_MICRO_STEPS.map((step, idx) => ({
      index: step.index,
      step: step.step,
      key: step.key,
      title: step.title,
      recommendedSpeed: step.recommendedSpeed,
      instruction: instructions[idx],
      completed: completed.has(idx),
      isCurrent: idx === currentIdx
    }));
  }

  getCurrentStepIndex(lessonId) {
    const key = this._resolveLessonKey(lessonId);
    const state = this._lessonStates.get(key);
    return state ? state.currentStepIndex : 0;
  }

  getCurrentStepInfo(lesson = this._activeLesson) {
    const steps = this.getMicroSteps(lesson);
    const idx = this.getCurrentStepIndex(lesson);
    return steps[idx] || steps[0];
  }

  setStep(stepIndex, lessonId) {
    const key = this._resolveLessonKey(lessonId);
    const state = this._getOrCreateState(key);
    const clamped = Math.max(0, Math.min(VSL_MICRO_STEPS.length - 1, Math.floor(Number(stepIndex) || 0)));
    state.currentStepIndex = clamped;
    return state.currentStepIndex;
  }

  advanceStep(lessonId) {
    const key = this._resolveLessonKey(lessonId);
    const state = this._getOrCreateState(key);
    state.completedSteps.add(state.currentStepIndex);
    if (state.currentStepIndex < VSL_MICRO_STEPS.length - 1) {
      state.currentStepIndex += 1;
    }
    return {
      stepIndex: state.currentStepIndex,
      isFinalStep: state.currentStepIndex === VSL_MICRO_STEPS.length - 1,
      allCompleted: state.completedSteps.size >= VSL_MICRO_STEPS.length
    };
  }

  getAttemptCount(lessonId) {
    const key = this._resolveLessonKey(lessonId);
    const state = this._lessonStates.get(key);
    return state ? state.attemptCount : 0;
  }

  isScaffoldActive(lessonId) {
    const key = this._resolveLessonKey(lessonId);
    const state = this._lessonStates.get(key);
    return Boolean(state && state.scaffoldActive);
  }

  getEffectiveThreshold(lessonId, lesson = null) {
    const key = this._resolveLessonKey(lessonId || lesson);
    const state = this._lessonStates.get(key);
    if (state && state.scaffoldActive) {
      return this.scaffoldPassAccuracy;
    }
    const targetLesson = lesson || (lessonId && typeof lessonId === 'object' ? lessonId : null);
    const lessonMinScore = Number(targetLesson?.targetRule?.minScore);
    if (Number.isFinite(lessonMinScore) && lessonMinScore > 0) {
      return Math.max(this.scaffoldPassAccuracy, Math.min(100, Math.round(lessonMinScore)));
    }
    return this.defaultPassAccuracy;
  }

  recordAttempt(lessonId, accuracy, lessonOrBreakdown = null, breakdownArg = null) {
    let lesson = null;
    let breakdown = breakdownArg;
    let explicitJointErrors = null;

    if (lessonOrBreakdown && typeof lessonOrBreakdown === 'object' && 'lesson' in lessonOrBreakdown && ('breakdown' in lessonOrBreakdown || 'jointErrors' in lessonOrBreakdown)) {
      lesson = lessonOrBreakdown.lesson || null;
      breakdown = breakdownArg ?? lessonOrBreakdown.breakdown ?? null;
      explicitJointErrors = lessonOrBreakdown.jointErrors ?? null;
    } else if (isBreakdownLike(lessonOrBreakdown)) {
      breakdown = lessonOrBreakdown;
      explicitJointErrors = Array.isArray(lessonOrBreakdown) ? lessonOrBreakdown : (lessonOrBreakdown.jointErrors ?? null);
    } else {
      lesson = lessonOrBreakdown;
    }

    const key = this._resolveLessonKey(lessonId || lesson);
    const state = this._getOrCreateState(key);
    const safeAccuracy = clampAccuracy(accuracy);

    state.attemptCount += 1;
    state.bestAccuracy = Math.max(state.bestAccuracy, safeAccuracy);

    if (state.attemptCount >= this.scaffoldAttemptThreshold && safeAccuracy < this.defaultPassAccuracy) {
      state.scaffoldActive = true;
    }

    const activeLesson = lesson || (this._activeLesson?.id === key ? this._activeLesson : { id: key });
    const feedback = this.generateFeedback({
      lesson: activeLesson,
      accuracy: safeAccuracy,
      attemptCount: state.attemptCount,
      breakdown,
      jointErrors: explicitJointErrors
    });

    state.lastJointTip = feedback.jointTip;
    state.lastJointErrors = feedback.jointErrors;
    return feedback;
  }

  /**
   * Tạo phản hồi tâm lý khích lệ:
   * - Luôn khen nỗ lực / điểm tốt trước.
   * - Đưa 1 gợi ý tay cụ thể lấy từ `lesson.steps` / `lesson.tips` (giữ nguyên `handTip`).
   * - Bổ sung `jointTip` và `jointErrors` từ `breakdown` (từ bộ chấm điểm khớp tay) theo giọng điệu tích cực.
   * - Nếu `attemptCount >= 3` và `accuracy < 75` -> `suggestSlowSpeed: true` (khuyên 0.5x) và hạ ngưỡng khích lệ xuống 65%.
   *
   * Hỗ trợ cả 2 dạng gọi:
   * - `generateFeedback({ lesson, accuracy, attemptCount, breakdown, jointErrors })`
   * - `generateFeedback(lesson, accuracy, attemptCount, breakdown)`
   */
  generateFeedback(paramsOrLesson = {}, accuracyArg, attemptCountArg, breakdownArg) {
    let lesson = {};
    let accuracy = 0;
    let attemptCount;
    let rawBreakdown = null;
    let rawJointErrors = null;

    const isObjectParams =
      arguments.length <= 1 &&
      paramsOrLesson &&
      typeof paramsOrLesson === 'object' &&
      ('lesson' in paramsOrLesson ||
        'accuracy' in paramsOrLesson ||
        'attemptCount' in paramsOrLesson ||
        'breakdown' in paramsOrLesson ||
        'jointErrors' in paramsOrLesson);

    if (isObjectParams) {
      lesson = paramsOrLesson.lesson || {};
      accuracy = paramsOrLesson.accuracy ?? 0;
      attemptCount = paramsOrLesson.attemptCount;
      rawBreakdown = paramsOrLesson.breakdown ?? null;
      rawJointErrors = paramsOrLesson.jointErrors ?? null;
    } else if (arguments.length >= 2) {
      lesson = paramsOrLesson || {};
      accuracy = accuracyArg ?? 0;
      attemptCount = attemptCountArg;
      rawBreakdown = breakdownArg ?? null;
    } else if (paramsOrLesson && typeof paramsOrLesson === 'object') {
      lesson = paramsOrLesson;
    }

    const safeLesson = lesson || {};
    const safeAccuracy = clampAccuracy(accuracy);
    const key = this._resolveLessonKey(safeLesson);
    const tracked = this._lessonStates.get(key);

    const resolvedAttempts = Number.isFinite(Number(attemptCount))
      ? Math.max(1, Math.floor(Number(attemptCount)))
      : Math.max(1, tracked ? tracked.attemptCount : 1);

    const suggestSlowSpeed =
      resolvedAttempts >= this.scaffoldAttemptThreshold && safeAccuracy < this.defaultPassAccuracy;
    const scaffoldTriggered = suggestSlowSpeed || Boolean(tracked?.scaffoldActive && safeAccuracy < this.defaultPassAccuracy);
    const effectiveThreshold = scaffoldTriggered ? this.scaffoldPassAccuracy : this.defaultPassAccuracy;
    const passed = safeAccuracy >= effectiveThreshold;

    const praise = sanitizePositiveCoachingText(
      buildPositivePraise(safeLesson, safeAccuracy, resolvedAttempts, scaffoldTriggered)
    );
    // CRITICAL COMPATIBILITY GUARD: handTip luôn lấy từ lesson.steps / lesson.tips, KHÔNG ghi đè bằng jointTip
    const handTip = selectConcreteHandTip(safeLesson, safeAccuracy, resolvedAttempts);

    const { breakdown, jointErrors, explicitJointTip } = normalizeBreakdownPayload(rawBreakdown, rawJointErrors);
    const jointTip = selectConcreteJointTip(
      breakdown,
      jointErrors,
      explicitJointTip,
      safeAccuracy,
      this.defaultPassAccuracy
    );

    let headline = praise;
    let tone = 'encourage';
    let recommendedSpeed = 1.0;

    if (safeAccuracy >= this.defaultPassAccuracy) {
      tone = 'celebrate';
      recommendedSpeed = 1.0;
    } else if (suggestSlowSpeed) {
      tone = passed ? 'scaffold_celebrate' : 'gentle_scaffold';
      recommendedSpeed = 0.5;
      headline = passed
        ? `${praise} Bạn cũng có thể bật Avatar chậm 0.5x để ôn thêm cho thật chắc tay nhé!`
        : `${praise} Hãy bật Avatar tốc độ chậm 0.5x để quan sát kỹ từng chuyển động bàn tay rồi thử lại thật thong thả nhé!`;
    } else {
      tone = 'encourage';
      recommendedSpeed = safeAccuracy < 55 ? 0.75 : 1.0;
    }

    headline = sanitizePositiveCoachingText(headline);

    return {
      tone,
      praise,
      headline,
      handTip,
      singleActionTip: handTip,
      jointTip,
      jointErrors,
      breakdown,
      suggestSlowSpeed,
      recommendedSpeed,
      effectiveThreshold,
      effectivePassScore: effectiveThreshold,
      passed,
      accuracy: safeAccuracy,
      attemptCount: resolvedAttempts
    };
  }

  resetLesson(lessonId) {
    const key = this._resolveLessonKey(lessonId);
    this._lessonStates.delete(key);
  }

  resetAll() {
    this._lessonStates.clear();
    this._activeLesson = null;
  }
}
