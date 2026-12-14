/**
 * Calibration curve, harmonic anti-cheat gate, hand placement guide, and Vietnamese coach feedback mapping.
 */

import { clamp } from './scoringMath.js';

/**
 * Harmonic Anti-Cheat Gate + Piecewise Monotone Calibration Curve (0–100%).
 *
 * Guarantees:
 * - Wrong handshape (`fingerMatch < 35`) or static hand on dynamic sign (`motionMatch < 20`) -> strictly < 45%
 * - Correct gesture within ±5–8% natural tolerance (`S_gated >= 92`) -> 95–100%
 * - Single-detail error (`S_gated in [58, 92)`) -> 65–85%
 * - ZERO hardcoded 86/87/88/90 caps!
 */
export function applyCalibrationCurve(rawScore, { fingerMatch, motionMatch, isDynamic }) {
  let gated = clamp(rawScore, 0, 100);

  const fingerFailed = fingerMatch < 35;
  const dynamicMotionFailed = Boolean(isDynamic) && motionMatch < 20;

  if (fingerFailed || dynamicMotionFailed) {
    const minCore = dynamicMotionFailed
      ? Math.min(fingerMatch, motionMatch)
      : fingerMatch;
    const harmonicCap = Math.sqrt(Math.max(0, gated * Math.max(0, minCore))) + 10;
    gated = Math.min(gated, harmonicCap, 44);
  }

  if (gated >= 92) {
    return clamp(95 + ((gated - 92) / 8) * 5, 95, 100);
  }
  if (gated >= 58) {
    return clamp(65 + ((gated - 58) / 34) * 20, 65, 85);
  }
  if (gated >= 45) {
    return clamp(45 + ((gated - 45) / 13) * 20, 45, 65);
  }
  return clamp(gated, 0, 44);
}

/**
 * Phase 3 - Máy trạng thái hướng dẫn đặt tay từng bước (Hand Placement Guide).
 * 3 bước: 1 đưa tay vào khung -> 2 giữ yên để khóa landmark -> 3 bắt đầu làm cử chỉ.
 */
export function getHandPlacementStep(landmarks, isLocked = false) {
  if (!landmarks || landmarks.length < 21) {
    return {
      step: 1,
      key: 'bring_hand',
      text: 'Bước 1: Đưa bàn tay vào khung hình camera, giữ ngang ngực hướng về ống kính.'
    };
  }
  if (!isLocked) {
    return {
      step: 2,
      key: 'hold_still',
      text: 'Bước 2: Giữ yên bàn tay để hệ thống khóa lại vị trí ngón tay...'
    };
  }
  return {
    step: 3,
    key: 'start_sign',
    text: 'Bước 3: Bắt đầu thực hiện cử chỉ theo mẫu của robot.'
  };
}

export function createEmptyEvaluationResult() {
  return {
    score: 0,
    isPassed: false,
    feedback: 'Hãy đưa bàn tay vào khung hình camera...',
    consecutiveCount: 0,
    breakdown: {
      fingerMatch: 0,
      wristMatch: 0,
      motionMatch: 0,
      stabilityMatch: 0,
      jointErrors: [],
      jointTip: ''
    }
  };
}

export function createQualityBlockedResult(heldScore, consecutiveCount) {
  return {
    score: heldScore,
    isPassed: false,
    feedback: 'Giữ bàn tay gọn trong khung camera và đủ sáng để AI chấm điểm chính xác hơn nhé.',
    consecutiveCount,
    breakdown: {
      fingerMatch: 0,
      wristMatch: 0,
      motionMatch: 0,
      stabilityMatch: 0,
      jointErrors: [],
      jointTip: 'Đặt trọn bàn tay trong vùng sáng rõ của camera.'
    }
  };
}

/**
 * Assemble prioritized jointErrors, top jointTip, and positive Vietnamese coaching feedback.
 */
export function assembleJointErrorsAndFeedback({
  fingerEval,
  wristEval,
  profile,
  motionMatch,
  isPassed,
  score
}) {
  const jointErrors = [...fingerEval.jointErrors, ...wristEval.jointErrors];
  if (profile.isDynamic && motionMatch < 72) {
    jointErrors.push({
      joint: 'motion',
      finger: null,
      code: 'MORE_MOTION',
      delta: Number((motionMatch - 100).toFixed(1)),
      severity: Number(clamp((80 - motionMatch) / 80, 0.35, 1).toFixed(3)),
      tip: profile.motionSpec.tipVi
    });
  } else if (!profile.isDynamic && motionMatch < 70) {
    jointErrors.push({
      joint: 'motion',
      finger: null,
      code: 'STEADY_HAND',
      delta: Number((motionMatch - 100).toFixed(1)),
      severity: Number(clamp((75 - motionMatch) / 75, 0.30, 1).toFixed(3)),
      tip: profile.motionSpec.tipVi
    });
  }

  jointErrors.sort((a, b) => b.severity - a.severity);
  const jointTip = jointErrors.length > 0 ? jointErrors[0].tip : '';

  // Positive, specific feedback (zero banned negative words)
  let feedback;
  if (isPassed) {
    if (score >= 95) {
      feedback = `✓ Xuất sắc! Cử chỉ "${profile.title}" rất chuẩn xác và tự nhiên.`;
    } else {
      feedback = `✓ Rất tốt! Bạn đang thực hiện "${profile.title}" đúng hướng, giữ thêm một nhịp nhé.`;
    }
  } else if (jointTip) {
    feedback = jointTip;
  } else {
    feedback = `Gần đạt rồi! Hãy giữ rõ hình bàn tay "${profile.handShape.labelVi}" và thử chậm lại một nhịp nhé.`;
  }

  return { jointErrors, jointTip, feedback };
}
