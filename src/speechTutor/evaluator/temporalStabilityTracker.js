/**
 * Temporal sliding window, peak-completion latch, stability scoring, EMA smoothing,
 * and FPS-independent pass-streak / hold celebration tracker.
 */

import {
  DEFAULT_DT_MS,
  MAX_HISTORY_FRAMES,
  clamp,
  gaussianScore
} from './scoringMath.js';

/**
 * Append a canonical kinematics snapshot to the sliding motion history buffer
 * and prune by max frame count and timestamp window.
 */
export function pushMotionHistoryFrame(history, kin, timestampMs, windowMs) {
  history.push({
    timestampMs,
    wrist: kin.wrist,
    palmScale2D: kin.palmScale2D,
    palmScale3D: kin.palmScale3D,
    curls: kin.curls,
    tipDists: kin.tipDists,
    thumbIndexPinch: kin.thumbIndexPinch,
    tips: kin.tips,
    palmNormal: kin.palmNormal
  });
  while (
    history.length > MAX_HISTORY_FRAMES ||
    (history.length > 2 &&
      timestampMs - history[0].timestampMs > windowMs)
  ) {
    history.shift();
  }
}

/**
 * Peak-completion latch (~650-700ms) for one-shot dynamic motions (CHIN_FORWARD, LIFT_HELP, etc.)
 * so holding the finish pose to pass never decays displacement before holdDurationMs completes.
 */
export function applyPeakCompletionLatch(currentLatch, { profile, motionMatch, fingerMatch, timestampMs }) {
  let nextLatch = currentLatch;
  let effectiveMotion = motionMatch;

  if (profile.isDynamic && profile.motionSpec.usePeakLatch) {
    const latchMs = profile.motionSpec.latchMs || 650;
    if (effectiveMotion >= 75 && fingerMatch >= 55) {
      if (!nextLatch || effectiveMotion >= nextLatch.score || timestampMs - nextLatch.timestampMs > latchMs) {
        nextLatch = { score: effectiveMotion, timestampMs };
      }
    }
    if (
      nextLatch &&
      timestampMs - nextLatch.timestampMs <= latchMs &&
      fingerMatch >= 55
    ) {
      effectiveMotion = Math.max(effectiveMotion, nextLatch.score);
    } else if (nextLatch && (timestampMs - nextLatch.timestampMs > latchMs || fingerMatch < 45)) {
      nextLatch = null;
    }
  }

  return {
    motionMatch: effectiveMotion,
    peakLatch: nextLatch
  };
}

/**
 * Component 4 (10%): Stability & Rhythm Completion score.
 */
export function computeStabilityMatch({ profile, motionMatch, motionEval, tipJitterRMS }) {
  const phaseCompletion = profile.isDynamic
    ? clamp(motionMatch / 85, 0, 1)
    : clamp(motionEval.phaseCompletion ?? 1, 0, 1);
  const jitterScore = gaussianScore(tipJitterRMS, 0.045, 0.14);
  return clamp(0.60 * (phaseCompletion * 100) + 0.40 * jitterScore, 0, 100);
}

/**
 * Temporal EMA with cold-start seed (`S_ema = S_cal` on first valid frame).
 */
export function updateEmaScore(prevEma, { calibratedScore, isDynamic, dtMs }) {
  if (prevEma === null) {
    return calibratedScore;
  }
  const baseDecay = isDynamic && calibratedScore > prevEma + 15 ? 0.58 : 0.70;
  const alpha = clamp(1 - Math.pow(baseDecay, dtMs / DEFAULT_DT_MS), 0.15, 0.85);
  return alpha * calibratedScore + (1 - alpha) * prevEma;
}

/**
 * Update pass-streak frame count & elapsed hold duration, returning whether to celebrate.
 */
export function evaluateHoldStreak({
  isPassed,
  consecutivePassFrames,
  holdElapsedMs,
  dtMs,
  hasExplicitTs,
  holdDurationMs,
  requiredPassFrames,
  hasCelebrated
}) {
  if (!isPassed) {
    return {
      consecutivePassFrames: 0,
      holdElapsedMs: 0,
      shouldCelebrate: false
    };
  }

  const nextFrames = consecutivePassFrames + 1;
  const nextElapsed = holdElapsedMs + dtMs;
  const reachedHold = hasExplicitTs
    ? nextElapsed >= holdDurationMs
    : nextFrames >= requiredPassFrames;

  return {
    consecutivePassFrames: nextFrames,
    holdElapsedMs: nextElapsed,
    shouldCelebrate: reachedHold && !hasCelebrated
  };
}
