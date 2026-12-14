/**
 * SpeechLearnerCoach — Tâm lý sư phạm cho người Điếc / Khiếm Thính học phát âm.
 *
 * Nguyên tắc cốt lõi:
 * 1. Chia mỗi bài học thành 3 Bước Vi Mô (Micro-Steps) không tạo áp lực.
 * 2. Không bao giờ dùng ngôn ngữ chê bai tiêu cực — luôn ghi nhận điểm làm tốt nhất trước.
 * 3. Mỗi lần phản hồi chỉ đưa đúng 1 chỉnh sửa vật lý cụ thể (hơi thở / khẩu hình / xúc giác).
 * 4. Tự động phát hiện nản/mệt sau >= 3 lần thử liên tiếp chưa đạt 80%, hạ tạm ngưỡng khích lệ (68%)
 *    và gợi ý thả lỏng, hít thở sâu.
 */

export const DEFAULT_PASS_SCORE = 80;
export const SCAFFOLD_PASS_SCORE = 68;
export const SCAFFOLD_ATTEMPT_THRESHOLD = 3;

export const BREAK_HINT_MESSAGE =
  'Bạn rất kiên trì! Thả lỏng vai, hít thở sâu 5 giây rồi thử chậm hơn nhé — hoặc bấm thử bài Khởi Động Hơi Thở.';

export const MICRO_STEPS = Object.freeze([
  Object.freeze({
    index: 0,
    key: 'breath_warmup',
    title: 'Khởi động hơi thở',
    defaultInstruction: 'Thả lỏng vai, hít nhẹ bằng mũi và thổi luồng hơi đều qua miệng.'
  }),
  Object.freeze({
    index: 1,
    key: 'mirror_mouth',
    title: 'Khẩu hình trước gương',
    defaultInstruction: 'Quan sát gương và tạo hình môi rõ ràng, giữ cơ mặt thoải mái.'
  }),
  Object.freeze({
    index: 2,
    key: 'voice_vibration',
    title: 'Phát âm + Cảm nhận rung',
    defaultInstruction: 'Đặt nhẹ đầu ngón tay lên hõm cổ họng để cảm nhận nhịp rung khi phát âm.'
  })
]);

const PILLAR_PRAISE = Object.freeze({
  mouth: 'Khẩu hình rất rõ!',
  breath: 'Bạn đã đẩy hơi đều!',
  pitch: 'Cao độ giọng của bạn rất ổn định!'
});

const DEFAULT_PILLAR_TIPS = Object.freeze({
  mouth: 'Nhìn gương và giữ hình môi mở rõ thêm nửa giây nhé.',
  breath: 'Hít nhẹ bằng mũi rồi đẩy luồng hơi đều ra lòng bàn tay trước miệng.',
  pitch: 'Đặt nhẹ đầu ngón tay lên hõm cổ họng để cảm nhận nhịp rung êm và đều hơn.'
});

const CELEBRATE_DEFAULT_TIP =
  'Ghi nhớ cảm giác thoải mái ở vai và nhịp rung êm ở cổ họng vừa rồi để lặp lại thật tự nhiên nhé!';

function clampScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function cleanText(text) {
  return typeof text === 'string' ? text.trim() : '';
}

function pickBestAndWeakestPillars(scores) {
  const entries = [];
  for (const key of ['mouth', 'breath', 'pitch']) {
    if (scores && scores[key] !== undefined && scores[key] !== null && Number.isFinite(Number(scores[key]))) {
      entries.push([key, clampScore(scores[key])]);
    }
  }

  if (entries.length === 0) {
    return { best: 'breath', weakest: 'pitch' };
  }

  let best = entries[0];
  let weakest = entries[0];

  for (let i = 1; i < entries.length; i += 1) {
    if (entries[i][1] > best[1]) best = entries[i];
    if (entries[i][1] < weakest[1]) weakest = entries[i];
  }

  // Nếu mọi trụ cột bằng điểm nhau, chọn trụ cột cuối làm gợi ý để tránh khen và nhắc cùng 1 trụ cột
  if (best[0] === weakest[0] && entries.length > 1) {
    weakest = entries[entries.length - 1];
  }

  return { best: best[0], weakest: weakest[0] };
}

function buildSinglePhysicalTip(pillar, lesson) {
  const safeLesson = lesson || {};
  const breathCue = cleanText(safeLesson.breathCue);
  const tactileCue = cleanText(safeLesson.tactileCue);
  const mouthShape = cleanText(safeLesson.mouthShape);
  const vibrationNote = cleanText(safeLesson.vibrationNote);
  const tips = cleanText(safeLesson.tips);

  if (pillar === 'breath') {
    return breathCue || tactileCue || DEFAULT_PILLAR_TIPS.breath;
  }
  if (pillar === 'pitch') {
    return tactileCue || vibrationNote || breathCue || DEFAULT_PILLAR_TIPS.pitch;
  }
  // pillar === 'mouth'
  return mouthShape || tactileCue || tips || DEFAULT_PILLAR_TIPS.mouth;
}

export class SpeechLearnerCoach {
  constructor(options = {}) {
    this.defaultPassScore = Number.isFinite(options.defaultPassScore)
      ? options.defaultPassScore
      : DEFAULT_PASS_SCORE;
    this.scaffoldPassScore = Number.isFinite(options.scaffoldPassScore)
      ? options.scaffoldPassScore
      : SCAFFOLD_PASS_SCORE;
    this.scaffoldAttemptThreshold = Number.isFinite(options.scaffoldAttemptThreshold)
      ? options.scaffoldAttemptThreshold
      : SCAFFOLD_ATTEMPT_THRESHOLD;

    this._currentLesson = null;
    this._currentStepIndex = 0;
    this._completedSteps = new Set();
    this._lessonAttempts = new Map();
  }

  /**
   * Bắt đầu hoặc chuyển sang bài học mới, đưa tiến trình Micro-Steps về bước 0.
   * @param {object} [lesson]
   * @returns {Array<object>} Danh sách 3 bước vi mô kèm hướng dẫn cụ thể
   */
  startLesson(lesson = null) {
    this._currentLesson = lesson;
    this._currentStepIndex = 0;
    this._completedSteps = new Set();
    return this.getMicroSteps(lesson);
  }

  /**
   * Trả về danh sách 3 Bước Vi Mô cho bài học hiện tại (hoặc bài học truyền vào).
   * @param {object} [lesson]
   */
  getMicroSteps(lesson = this._currentLesson) {
    const safeLesson = lesson || {};
    const customSteps = Array.isArray(safeLesson.microSteps) ? safeLesson.microSteps : [];
    const fallbacks = [
      cleanText(safeLesson.breathCue) || MICRO_STEPS[0].defaultInstruction,
      cleanText(safeLesson.mouthShape) || MICRO_STEPS[1].defaultInstruction,
      cleanText(safeLesson.tactileCue) || cleanText(safeLesson.vibrationNote) || MICRO_STEPS[2].defaultInstruction
    ];

    return MICRO_STEPS.map((step, idx) => ({
      index: step.index,
      key: step.key,
      title: step.title,
      instruction: cleanText(customSteps[idx]) || fallbacks[idx],
      completed: this._completedSteps.has(idx),
      isCurrent: idx === this._currentStepIndex
    }));
  }

  getCurrentStepIndex() {
    return this._currentStepIndex;
  }

  getCurrentStepInfo(lesson = this._currentLesson) {
    const steps = this.getMicroSteps(lesson);
    return steps[this._currentStepIndex] || steps[0];
  }

  setStep(stepIndex) {
    const clamped = Math.max(0, Math.min(MICRO_STEPS.length - 1, Math.floor(Number(stepIndex) || 0)));
    this._currentStepIndex = clamped;
    return this.getCurrentStepInfo();
  }

  /**
   * Chuyển sang bước vi mô tiếp theo (0 -> 1 -> 2), không vượt quá 2.
   */
  advanceStep() {
    this._completedSteps.add(this._currentStepIndex);
    if (this._currentStepIndex < MICRO_STEPS.length - 1) {
      this._currentStepIndex += 1;
    }
    const allCompleted = this._completedSteps.size >= MICRO_STEPS.length;
    return {
      stepIndex: this._currentStepIndex,
      isFinalStep: this._currentStepIndex === MICRO_STEPS.length - 1,
      allCompleted,
      steps: this.getMicroSteps()
    };
  }

  getStepProgress() {
    const totalSteps = MICRO_STEPS.length;
    const completedSteps = this._completedSteps.size;
    return {
      currentStep: this._currentStepIndex,
      totalSteps,
      completedSteps,
      percent: Math.round((completedSteps / totalSteps) * 100)
    };
  }

  resetLessonProgress(lessonId = null) {
    this._currentStepIndex = 0;
    this._completedSteps = new Set();
    if (lessonId) {
      this._lessonAttempts.delete(lessonId);
    }
  }

  resetAttempts(lessonId = null) {
    if (lessonId) {
      this._lessonAttempts.delete(lessonId);
    } else {
      this._lessonAttempts.clear();
    }
  }

  getAttemptCount(lessonId) {
    const state = this._lessonAttempts.get(lessonId);
    return state ? state.attemptCount : 0;
  }

  getEffectivePassScore(lessonId) {
    const state = this._lessonAttempts.get(lessonId);
    return state && state.scaffoldActive ? this.scaffoldPassScore : this.defaultPassScore;
  }

  /**
   * Ghi nhận 1 lần thử bài học, phát hiện mệt/nản và tự động kích hoạt Scaffolding
   * khi có >= 3 lần liên tiếp chưa đạt 80%.
   *
   * @param {string} lessonId
   * @param {number} score (0..100)
   * @param {object} [lesson]
   */
  recordAttempt(lessonId, score, lesson = null) {
    const key = String(lessonId || 'default_lesson');
    const normalizedScore = clampScore(score);
    const prev = this._lessonAttempts.get(key) || {
      attemptCount: 0,
      consecutiveUnmet: 0,
      scaffoldActive: false,
      bestScore: 0
    };

    const attemptCount = prev.attemptCount + 1;
    const bestScore = Math.max(prev.bestScore, normalizedScore);

    // Nếu scaffolding đã kích hoạt ở lần trước -> áp ngưỡng khích lệ (68%); ngược lại dùng 80%
    const thresholdForThisAttempt = prev.scaffoldActive ? this.scaffoldPassScore : this.defaultPassScore;
    const passed = normalizedScore >= thresholdForThisAttempt;

    if (passed) {
      this._lessonAttempts.set(key, {
        attemptCount,
        consecutiveUnmet: 0,
        scaffoldActive: prev.scaffoldActive,
        bestScore
      });

      const activeLesson = lesson || (this._currentLesson?.id === key ? this._currentLesson : null);
      const celebrateTip =
        cleanText(activeLesson?.encouragement) ||
        cleanText(activeLesson?.tactileCue) ||
        CELEBRATE_DEFAULT_TIP;

      return {
        tone: 'celebrate',
        headline: prev.scaffoldActive
          ? 'Tuyệt vời! Sự kiên trì của bạn đã được đền đáp, bạn vừa vượt qua bài tập này!'
          : 'Tuyệt vời! Bạn phát âm rất tự tin và rõ ràng!',
        singleActionTip: celebrateTip,
        needsBreakHint: false,
        effectivePassScore: thresholdForThisAttempt,
        attemptCount
      };
    }

    const consecutiveUnmet = prev.consecutiveUnmet + 1;
    const shouldScaffold = prev.scaffoldActive || consecutiveUnmet >= this.scaffoldAttemptThreshold;
    const effectivePassScore = shouldScaffold ? this.scaffoldPassScore : this.defaultPassScore;

    this._lessonAttempts.set(key, {
      attemptCount,
      consecutiveUnmet,
      scaffoldActive: shouldScaffold,
      bestScore
    });

    const activeLesson = lesson || (this._currentLesson?.id === key ? this._currentLesson : null);

    if (shouldScaffold) {
      const gentleTip =
        cleanText(activeLesson?.breathCue) ||
        cleanText(activeLesson?.tactileCue) ||
        DEFAULT_PILLAR_TIPS.breath;

      return {
        tone: 'gentle_scaffold',
        headline: BREAK_HINT_MESSAGE,
        singleActionTip: gentleTip,
        needsBreakHint: true,
        effectivePassScore,
        attemptCount
      };
    }

    const encourageTip =
      cleanText(activeLesson?.tactileCue) ||
      cleanText(activeLesson?.breathCue) ||
      DEFAULT_PILLAR_TIPS.pitch;

    return {
      tone: 'encourage',
      headline: 'Bạn đang làm rất tốt và tiến bộ từng chút một! Mình cùng thử lại nhẹ nhàng nhé.',
      singleActionTip: encourageTip,
      needsBreakHint: false,
      effectivePassScore,
      attemptCount
    };
  }

  /**
   * Tạo phản hồi sư phạm cảm thông dựa trên điểm 3 trụ cột (mouth, breath, pitch):
   * - Luôn khen trụ cột tốt nhất trước.
   * - Chỉ đưa đúng 1 chỉnh sửa vật lý dễ làm cho trụ cột yếu nhất (dùng breathCue / tactileCue).
   * - Tự động áp Scaffolding khi attemptCount >= 3 chưa đạt 80%.
   *
   * @param {{ lesson?: object, scores?: { total?: number, mouth?: number, breath?: number, pitch?: number }, attemptCount?: number }} params
   */
  generateCoachingFeedback({ lesson = {}, scores = {}, attemptCount } = {}) {
    const safeLesson = lesson || {};
    const safeScores = scores || {};
    const trackedState = safeLesson.id ? this._lessonAttempts.get(safeLesson.id) : null;
    const resolvedAttempts = Number.isFinite(Number(attemptCount))
      ? Math.max(0, Math.floor(Number(attemptCount)))
      : (trackedState ? trackedState.attemptCount : 1);

    const total = clampScore(safeScores.total);
    const { best, weakest } = pickBestAndWeakestPillars(safeScores);
    const praise = PILLAR_PRAISE[best] || PILLAR_PRAISE.breath;
    const singleActionTip = buildSinglePhysicalTip(weakest, safeLesson);

    const isScaffoldActive =
      Boolean(trackedState?.scaffoldActive) ||
      (resolvedAttempts >= this.scaffoldAttemptThreshold && total < this.defaultPassScore);

    const effectivePassScore = isScaffoldActive ? this.scaffoldPassScore : this.defaultPassScore;

    // Đạt ngưỡng chuẩn (>= 80%) hoặc đã vượt qua khi scaffolding đang bật từ lần trước (>= 68%)
    const passedStandard = total >= this.defaultPassScore;
    const passedActiveScaffold = Boolean(trackedState?.scaffoldActive) && total >= this.scaffoldPassScore;

    if (passedStandard || passedActiveScaffold) {
      return {
        tone: 'celebrate',
        headline: `${praise} Tuyệt vời, bạn đã hoàn thành bài tập thật tự tin!`,
        singleActionTip:
          cleanText(safeLesson.encouragement) ||
          cleanText(safeLesson.tactileCue) ||
          CELEBRATE_DEFAULT_TIP,
        needsBreakHint: false,
        effectivePassScore,
        attemptCount: resolvedAttempts,
        praisedPillar: best,
        focusPillar: weakest
      };
    }

    if (isScaffoldActive) {
      return {
        tone: 'gentle_scaffold',
        headline: `${praise} ${BREAK_HINT_MESSAGE}`,
        singleActionTip,
        needsBreakHint: true,
        effectivePassScore: this.scaffoldPassScore,
        attemptCount: resolvedAttempts,
        praisedPillar: best,
        focusPillar: weakest
      };
    }

    return {
      tone: 'encourage',
      headline: `${praise} Bạn đang tiến bộ rõ rệt, mình cùng chỉnh nhẹ một điểm nhỏ nhé.`,
      singleActionTip,
      needsBreakHint: false,
      effectivePassScore: this.defaultPassScore,
      attemptCount: resolvedAttempts,
      praisedPillar: best,
      focusPillar: weakest
    };
  }
}
