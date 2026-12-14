/**
 * Handshape finger-curl scoring (40% component) & palm/wrist orientation scoring (20% component).
 */

import {
  FINGER_NAMES,
  FINGER_NAMES_VI,
  angleBetweenVectors
} from '../scoring/handKinematics.js';
import {
  DEG_TO_RAD,
  WRIST_DEADZONE_RAD,
  WRIST_SIGMA_RAD,
  clamp,
  gaussianScore
} from './scoringMath.js';

/**
 * Score 5-finger joint curl match + pinch/cup constraints for a single handshape profile.
 */
export function scoreFingerShape(kinematics, shapeProfile) {
  const targetCurls = shapeProfile.fingerCurls;
  const weights = shapeProfile.fingerWeights;
  const tau = shapeProfile.curlTolerance ?? 0.10;
  const sigma = shapeProfile.curlSigma ?? 0.28;

  const fingerScores = new Array(5);
  const jointErrors = [];
  let weightedSum = 0;
  let weightTotal = 0;
  let minFingerScore = 100;

  for (let f = 0; f < 5; f++) {
    const actual = kinematics.curls[f];
    const target = targetCurls[f];
    const delta = actual - target; // >0 means too curled, <0 means too extended
    const absErr = Math.abs(delta);
    const s = gaussianScore(absErr, tau, sigma);

    fingerScores[f] = s;
    weightedSum += s * weights[f];
    weightTotal += weights[f];
    if (s < minFingerScore) minFingerScore = s;

    if (absErr > tau + 0.14) {
      const fingerKey = FINGER_NAMES[f];
      const fingerVi = FINGER_NAMES_VI[fingerKey];
      const severity = clamp((absErr - tau) / 0.70, 0, 1);
      const needsExtend = delta > 0;
      const tip = needsExtend
        ? `Duỗi thẳng thêm ${fingerVi} một chút để khớp hình tay chuẩn.`
        : `Gập nhẹ ${fingerVi} vào lòng bàn tay để hình tay rõ nét hơn.`;

      jointErrors.push({
        joint: `finger_${fingerKey}`,
        finger: fingerKey,
        code: needsExtend ? 'EXTEND_FINGER' : 'CURL_FINGER',
        delta: Number(delta.toFixed(3)),
        severity: Number(severity.toFixed(3)),
        tip
      });
    }
  }

  let curlScore = weightTotal > 0 ? weightedSum / weightTotal : 0;

  // Smooth worst-finger pull so 1 blatantly wrong finger cannot hide behind 4 good fingers,
  // and 2+ blatantly wrong fingers drop cleanly below the anti-cheat gate.
  const severeWrongCount = fingerScores.filter((s) => s < 30).length;
  if (minFingerScore < 50) {
    const basePull = severeWrongCount >= 2 ? 0.55 : 0.30;
    const blendAlpha = clamp((50 - minFingerScore) / 40, 0, basePull);
    curlScore = (1 - blendAlpha) * curlScore + blendAlpha * minFingerScore;
  }

  // Signature extended-finger gate: if a handshape requires specific extended finger(s)
  // (e.g. index on POINT, thumb on THUMBS_UP, pinky on PINKY_UP) and ALL of them are curled
  // (e.g. a closed fist masquerading as POINT/THUMBS_UP/ILY/OK), treat as signature collapse (< 35).
  const requiredExtendedIndices = [];
  for (let f = 0; f < 5; f++) {
    if (targetCurls[f] <= 0.25) requiredExtendedIndices.push(f);
  }
  if (
    requiredExtendedIndices.length > 0 &&
    requiredExtendedIndices.every((f) => fingerScores[f] < 25)
  ) {
    curlScore = Math.min(curlScore, 22);
  }

  let finalScore = curlScore;

  // Pinch constraint (OK_SIGN, PINCH) — gate pinch credit by curlScore so a closed fist
  // (where curled thumb accidentally sits near curled index) cannot fake OK/PINCH!
  if (Number.isFinite(shapeProfile.pinchTarget)) {
    const pinchDist = kinematics.thumbIndexPinch;
    const pinchErr = Math.abs(pinchDist - shapeProfile.pinchTarget);
    const pinchTol = shapeProfile.pinchTolerance ?? 0.18;
    const rawPinchScore = gaussianScore(pinchErr, pinchTol, 0.30);
    const curlGate = clamp(curlScore / 45, 0, 1);
    const effectivePinchScore = rawPinchScore * curlGate;
    const pw = shapeProfile.pinchWeight ?? 0.32;
    finalScore = (1 - pw) * curlScore + pw * effectivePinchScore;

    if (pinchDist > shapeProfile.pinchTarget + pinchTol + 0.08) {
      const severity = clamp((pinchDist - shapeProfile.pinchTarget - pinchTol) / 0.60, 0, 1);
      jointErrors.push({
        joint: 'pinch',
        finger: 'index',
        code: 'PINCH_CLOSER',
        delta: Number((pinchDist - shapeProfile.pinchTarget).toFixed(3)),
        severity: Number(Math.max(0.45, severity).toFixed(3)),
        tip: 'Chạm sát đầu ngón cái vào đầu ngón trỏ hơn để tạo vòng tròn gọn đẹp.'
      });
    }
  }

  // Cup opening constraint (CUP_HAND)
  if (Number.isFinite(shapeProfile.cupGapMin)) {
    const gap = kinematics.thumbIndexPinch;
    if (gap < shapeProfile.cupGapMin) {
      const gapErr = shapeProfile.cupGapMin - gap;
      const gapPenalty = clamp(gapErr / 0.25, 0, 0.35);
      finalScore *= (1 - gapPenalty);
      jointErrors.push({
        joint: 'pinch',
        finger: 'thumb',
        code: 'OPEN_CUP',
        delta: Number((-gapErr).toFixed(3)),
        severity: Number(clamp(gapErr / 0.20, 0.35, 1).toFixed(3)),
        tip: 'Mở rộng nhẹ khoảng cách giữa ngón cái và ngón trỏ tạo hình chữ C như cầm cốc.'
      });
    }
  }

  return {
    score: clamp(finalScore, 0, 100),
    fingerScores,
    jointErrors
  };
}

/**
 * Score palm normal & wrist orientation (20% component) with 2D z=0 graceful fallback.
 */
export function scoreWristOrientation(kinematics, shapeProfile) {
  const jointErrors = [];

  // Special axis check for THUMBS_UP: thumb pointing upward is the primary orientation cue
  if (shapeProfile.wristUsesThumbAxis && shapeProfile.thumbUpTarget) {
    const phiThumb = angleBetweenVectors(kinematics.thumbDirection, shapeProfile.thumbUpTarget);
    const thumbAxisScore = gaussianScore(phiThumb, WRIST_DEADZONE_RAD, WRIST_SIGMA_RAD);

    // Secondary check: palm shouldn't be completely inverted
    const phiNormal = angleBetweenVectors(kinematics.palmNormal, shapeProfile.palmNormal);
    const normalScore = kinematics.hasDepthInfo
      ? gaussianScore(phiNormal, 35 * DEG_TO_RAD, 55 * DEG_TO_RAD)
      : (kinematics.palmNormal.z >= -0.2 ? 100 : 55);

    const score = 0.80 * thumbAxisScore + 0.20 * normalScore;
    if (phiThumb > WRIST_DEADZONE_RAD + 0.22) {
      jointErrors.push({
        joint: 'wrist_forward',
        finger: 'thumb',
        code: 'THUMB_UP',
        delta: Number((phiThumb / DEG_TO_RAD).toFixed(1)),
        severity: Number(clamp((phiThumb - WRIST_DEADZONE_RAD) / (Math.PI * 0.6), 0.35, 1).toFixed(3)),
        tip: 'Xoay nhẹ cổ tay để dựng thẳng ngón cái hướng lên trên.'
      });
    }
    return { score: clamp(score, 0, 100), jointErrors };
  }

  const targetNormal = shapeProfile.palmNormal || { x: 0, y: 0, z: 1 };
  const targetForward = shapeProfile.palmForward || { x: 0, y: -1, z: 0 };

  const phiNormal = angleBetweenVectors(kinematics.palmNormal, targetNormal);
  const phiForward = angleBetweenVectors(kinematics.palmForward, targetForward);

  // Graceful 2D fallback when synthetic/flat landmarks have z-variance near 0
  let normalScore;
  if (!kinematics.hasDepthInfo && Math.abs(targetNormal.z) < 0.75) {
    // Target expects out-of-plane normal tilt that is unobservable in z=0
    normalScore = 95;
  } else {
    normalScore = gaussianScore(phiNormal, WRIST_DEADZONE_RAD, WRIST_SIGMA_RAD);
  }
  const forwardScore = gaussianScore(phiForward, WRIST_DEADZONE_RAD, WRIST_SIGMA_RAD);

  const weighted = 0.62 * normalScore + 0.38 * forwardScore;
  const minAxis = Math.min(normalScore, forwardScore);
  // Smooth worst-axis pull so a clear ~45° palm rotation or wrist tilt visibly lowers wristMatch
  const pullAlpha = minAxis < 65 ? clamp((65 - minAxis) / 55, 0, 0.45) : 0;
  const score = (1 - pullAlpha) * weighted + pullAlpha * minAxis;

  if (phiNormal > WRIST_DEADZONE_RAD + 0.22) {
    jointErrors.push({
      joint: 'wrist_normal',
      finger: null,
      code: 'TURN_PALM_FORWARD',
      delta: Number((phiNormal / DEG_TO_RAD).toFixed(1)),
      severity: Number(clamp((phiNormal - WRIST_DEADZONE_RAD) / (Math.PI * 0.65), 0.35, 1).toFixed(3)),
      tip: 'Xoay nhẹ cổ tay để lòng bàn tay hướng rõ về phía camera hơn.'
    });
  }
  if (phiForward > WRIST_DEADZONE_RAD + 0.22) {
    jointErrors.push({
      joint: 'wrist_forward',
      finger: null,
      code: 'TILT_WRIST',
      delta: Number((phiForward / DEG_TO_RAD).toFixed(1)),
      severity: Number(clamp((phiForward - WRIST_DEADZONE_RAD) / (Math.PI * 0.65), 0.30, 1).toFixed(3)),
      tip: 'Điều chỉnh góc cổ tay thẳng tự nhiên, tránh nghiêng bàn tay quá nhiều.'
    });
  }

  return { score: clamp(score, 0, 100), jointErrors };
}
