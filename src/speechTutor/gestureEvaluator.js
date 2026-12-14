/**
 * AI Gesture Matcher & Hybrid Continuous Scorer (Bộ Chấm Điểm Cử Chỉ Học Viên Thời Gian Thực)
 *
 * Façade preserving 100% public exports & `GestureEvaluator` class API.
 * Implementation modularized into acyclic submodules under `./evaluator/`:
 *   - `scoringMath.js` — shared weights, constants, `clamp`, `gaussianScore`
 *   - `fingerWristScorer.js` — 40% finger curls/pinch/cup + 20% palm/wrist orientation
 *   - `trajectoryDtwScorer.js` — Track 2 video template Sakoe-Chiba DTW + Cosine similarity
 *   - `parametricMotionScorer.js` — 11 continuous motion primitives + Dynamic Energy Gate
 *   - `calibrationAndFeedback.js` — harmonic anti-cheat calibration curve, hand guide & coach feedback
 *   - `temporalStabilityTracker.js` — sliding motion window, peak latch, stability, EMA & pass-streak tracker
 */

import { HapticFeedback } from '../blind/hapticFeedback.js';
import {
  extractHandKinematics,
  extractTrajectoryStats
} from './scoring/handKinematics.js';
import {
  resolveLessonGestureProfile,
  setLessonTemplates,
  clearLessonTemplates,
  getLessonTemplate,
  loadLessonTemplates
} from './scoring/lessonGestureProfiles.js';
import {
  DEFAULT_DT_MS,
  WEIGHT_FINGER,
  WEIGHT_WRIST,
  WEIGHT_MOTION,
  WEIGHT_STABILITY,
  clamp
} from './evaluator/scoringMath.js';
import {
  scoreFingerShape,
  scoreWristOrientation
} from './evaluator/fingerWristScorer.js';
import { scoreTemplateTrajectory } from './evaluator/trajectoryDtwScorer.js';
import { scoreParametricMotion } from './evaluator/parametricMotionScorer.js';
import {
  applyCalibrationCurve,
  getHandPlacementStep,
  createEmptyEvaluationResult,
  createQualityBlockedResult,
  assembleJointErrorsAndFeedback
} from './evaluator/calibrationAndFeedback.js';
import {
  pushMotionHistoryFrame,
  applyPeakCompletionLatch,
  computeStabilityMatch,
  updateEmaScore,
  evaluateHoldStreak
} from './evaluator/temporalStabilityTracker.js';

export {
  setLessonTemplates,
  clearLessonTemplates,
  getLessonTemplate,
  loadLessonTemplates,
  applyCalibrationCurve
};

export class GestureEvaluator {
  constructor() {
    this.consecutivePassFrames = 0;
    this.requiredPassFrames = 18; // ~0.6s at 30Hz (deterministic fallback when timestampMs omitted)
    this.holdDurationMs = 500;    // FPS-independent hold duration when timestampMs provided
    this.hasCelebrated = false;
    this.lastCelebratedLessonId = null;
    this.onScoreUpdate = null;
    this.onSuccess = null;

    this._motionHistory = [];
    this._emaScore = null;
    this._activeLessonKey = null;
    this._lastTimestampMs = null;
    this._virtualClockMs = 0;
    this._holdElapsedMs = 0;
    this._graceMissedFrames = 0;
    this._peakLatch = null;
    this._overridePassThreshold = null;
  }

  setPassThreshold(threshold) {
    this._overridePassThreshold = Number.isFinite(Number(threshold))
      ? clamp(Number(threshold), 0, 100)
      : null;
  }

  setEffectiveThreshold(threshold) {
    this.setPassThreshold(threshold);
  }

  resetLesson(lessonId) {
    this.consecutivePassFrames = 0;
    this.hasCelebrated = false;
    this.lastCelebratedLessonId = lessonId;
    this._activeLessonKey = lessonId || null;
    this._motionHistory = [];
    this._emaScore = null;
    this._lastTimestampMs = null;
    this._virtualClockMs = 0;
    this._holdElapsedMs = 0;
    this._graceMissedFrames = 0;
    this._peakLatch = null;
    this._overridePassThreshold = null;
  }

  /**
   * Phase 3 - Máy trạng thái hướng dẫn đặt tay từng bước (Hand Placement Guide).
   * 3 bước: 1 đưa tay vào khung -> 2 giữ yên để khóa landmark -> 3 bắt đầu làm cử chỉ.
   */
  getPlacementStep(landmarks, isLocked = false) {
    return getHandPlacementStep(landmarks, isLocked);
  }

  _advanceTimestamp(options) {
    const hasExplicitTs = Number.isFinite(options?.timestampMs);
    let timestampMs;
    let dtMs;

    if (hasExplicitTs) {
      timestampMs = options.timestampMs;
      dtMs = this._lastTimestampMs !== null
        ? clamp(timestampMs - this._lastTimestampMs, 1, 250)
        : DEFAULT_DT_MS;
    } else {
      this._virtualClockMs += DEFAULT_DT_MS;
      timestampMs = this._virtualClockMs;
      dtMs = DEFAULT_DT_MS;
    }

    this._lastTimestampMs = timestampMs;
    return { timestampMs, dtMs, hasExplicitTs };
  }

  /**
   * Đánh giá bàn tay học viên với bài học hiện tại (2-arg & 3-arg backward-compatible).
   * @param {Array|null} landmarks - 21 mốc MediaPipe của bàn tay chính
   * @param {Object} lesson - Bài học từ signCurriculum / vslCorpusLessons / vslCurriculumMaster
   * @param {Object} [options] - { handedness, isLeftHanded, isMirrored, secondaryHand, poseLandmarks, timestampMs, aspectRatio, template, qualityBlocked, effectiveThreshold }
   */
  evaluate(landmarks, lesson, options = {}) {
    if (!landmarks || landmarks.length < 21) {
      this.consecutivePassFrames = 0;
      this._holdElapsedMs = 0;
      this._emaScore = null;
      this._motionHistory = [];
      this._peakLatch = null;
      this._graceMissedFrames = 0;

      const emptyResult = createEmptyEvaluationResult();
      if (this.onScoreUpdate) this.onScoreUpdate(emptyResult);
      return emptyResult;
    }

    const profile = resolveLessonGestureProfile(lesson, options);

    // Reset temporal buffers automatically if switching to a different lesson without explicit resetLesson()
    if (this._activeLessonKey !== null && profile.lessonId !== this._activeLessonKey) {
      this._motionHistory = [];
      this._emaScore = null;
      this._holdElapsedMs = 0;
      this.consecutivePassFrames = 0;
      this._peakLatch = null;
      this._graceMissedFrames = 0;
    }
    this._activeLessonKey = profile.lessonId;

    const { timestampMs, dtMs, hasExplicitTs } = this._advanceTimestamp(options);
    const passThreshold = Number.isFinite(options?.effectiveThreshold)
      ? options.effectiveThreshold
      : (Number.isFinite(options?.passThreshold)
        ? options.passThreshold
        : (this._overridePassThreshold !== null
          ? this._overridePassThreshold
          : (lesson?.targetRule?.minScore || profile.minScore || 80)));

    // Quality Gate 3: skip poisoning motion buffer on blurry/edge-clipped frames & grant brief grace
    if (options?.qualityBlocked === true) {
      this._graceMissedFrames++;
      if (this._graceMissedFrames > 2) {
        this.consecutivePassFrames = 0;
        this._holdElapsedMs = 0;
      }
      const heldScore = this._emaScore !== null ? Math.round(clamp(this._emaScore, 0, 100)) : 0;
      const qualityResult = createQualityBlockedResult(heldScore, this.consecutivePassFrames);
      if (this.onScoreUpdate) this.onScoreUpdate(qualityResult);
      return qualityResult;
    }
    this._graceMissedFrames = 0;

    // 1. Extract canonical 3D kinematics (aspect-ratio corrected + handedness/mirror canonicalized)
    const kin = extractHandKinematics(landmarks, options);
    if (!kin) {
      return this.evaluate(null, lesson, options);
    }

    // 2. Update sliding motion window (pruned by timestamp window + max frame cap)
    const windowMs = profile.motionSpec.windowMs || 1800;
    pushMotionHistoryFrame(this._motionHistory, kin, timestampMs, windowMs);

    // 3. Component 1 (40%): Finger Joint Curl Angles
    let fingerEval = scoreFingerShape(kin, profile.handShape);
    if (profile.altHandShape) {
      const altEval = scoreFingerShape(kin, profile.altHandShape);
      if (altEval.score > fingerEval.score) {
        fingerEval = altEval;
      }
    }

    // Optional 2-hand synergy bonus for 2-hand signs (e.g., PALM_AND_FIST)
    let twoHandBonus = 0;
    if (profile.handShape.twoHandPreferred && Array.isArray(options?.secondaryHand) && options.secondaryHand.length >= 21) {
      const secKin = extractHandKinematics(options.secondaryHand, {
        ...options,
        isLeftHanded: !options.isLeftHanded,
        handedness: options.handedness === 'Right' ? 'Left' : (options.handedness === 'Left' ? 'Right' : undefined)
      });
      if (secKin) {
        const secMain = scoreFingerShape(secKin, profile.handShape);
        const secAlt = profile.altHandShape ? scoreFingerShape(secKin, profile.altHandShape) : { score: 0 };
        if (Math.max(secMain.score, secAlt.score) >= 65) {
          twoHandBonus = 4;
        }
      }
    }
    const fingerMatch = clamp(fingerEval.score + twoHandBonus, 0, 100);

    // 4. Component 2 (20%): Palm Normal & Wrist Orientation
    const wristEval = scoreWristOrientation(kin, profile.handShape);
    const wristMatch = wristEval.score;

    // 5. Component 3 (30%): Trajectory & Position vs Video Template or Parametric Primitive
    const stats = extractTrajectoryStats(this._motionHistory);
    let motionEval;
    let usedTemplate = false;

    if (profile.template) {
      const tplRes = scoreTemplateTrajectory(this._motionHistory, profile.template);
      if (tplRes) {
        motionEval = {
          score: tplRes.score,
          energyRatio: tplRes.energyRatio,
          phaseCompletion: clamp(tplRes.score / 85, 0, 1)
        };
        usedTemplate = true;
      }
    }
    if (!motionEval) {
      motionEval = scoreParametricMotion(stats, profile);
    }

    const latched = applyPeakCompletionLatch(this._peakLatch, {
      profile,
      motionMatch: motionEval.score,
      fingerMatch,
      timestampMs
    });
    const motionMatch = latched.motionMatch;
    this._peakLatch = latched.peakLatch;

    // 6. Component 4 (10%): Stability & Rhythm Completion
    const stabilityMatch = computeStabilityMatch({
      profile,
      motionMatch,
      motionEval,
      tipJitterRMS: stats.tipJitterRMS
    });

    // 7. Combine 40/20/30/10 + Harmonic Anti-Cheat Gate + Calibration Curve
    const rawScore =
      WEIGHT_FINGER * fingerMatch +
      WEIGHT_WRIST * wristMatch +
      WEIGHT_MOTION * motionMatch +
      WEIGHT_STABILITY * stabilityMatch;

    const calibratedScore = applyCalibrationCurve(rawScore, {
      fingerMatch,
      motionMatch,
      isDynamic: profile.isDynamic
    });

    // 8. Temporal EMA with cold-start seed (`S_ema = S_cal` on first valid frame!)
    this._emaScore = updateEmaScore(this._emaScore, {
      calibratedScore,
      isDynamic: profile.isDynamic,
      dtMs
    });

    const score = clamp(Math.round(this._emaScore), 0, 100);
    const corePassed = fingerMatch >= 35 && (!profile.isDynamic || motionMatch >= 20);
    const isPassed = corePassed && score >= passThreshold;

    // 9 & 10. Assemble prioritized jointErrors & actionable positive Vietnamese coaching feedback
    const { jointErrors, jointTip, feedback } = assembleJointErrorsAndFeedback({
      fingerEval,
      wristEval,
      profile,
      motionMatch,
      isPassed,
      score
    });

    const breakdown = {
      fingerMatch: Math.round(fingerMatch),
      wristMatch: Math.round(wristMatch),
      motionMatch: Math.round(motionMatch),
      stabilityMatch: Math.round(stabilityMatch),
      jointErrors,
      jointTip,
      motionType: profile.motionType,
      handShapeKey: profile.handShapeKey,
      profileSource: profile.profileSource,
      usedTemplate,
      rawScore: Math.round(rawScore)
    };

    // 11. Hold streak & FPS-independent celebration trigger
    const streak = evaluateHoldStreak({
      isPassed,
      consecutivePassFrames: this.consecutivePassFrames,
      holdElapsedMs: this._holdElapsedMs,
      dtMs,
      hasExplicitTs,
      holdDurationMs: this.holdDurationMs,
      requiredPassFrames: this.requiredPassFrames,
      hasCelebrated: this.hasCelebrated
    });
    this.consecutivePassFrames = streak.consecutivePassFrames;
    this._holdElapsedMs = streak.holdElapsedMs;
    if (streak.shouldCelebrate) {
      this.hasCelebrated = true;
      HapticFeedback.trigger('success');
      if (this.onSuccess) {
        this.onSuccess(lesson, score, breakdown);
      }
    }

    const result = {
      score,
      isPassed,
      feedback,
      consecutiveCount: this.consecutivePassFrames,
      breakdown
    };

    if (this.onScoreUpdate) {
      this.onScoreUpdate(result);
    }

    return result;
  }
}
