/**
 * AI Gesture Matcher & Hybrid Continuous Scorer (Bộ Chấm Điểm Cử Chỉ Học Viên Thời Gian Thực)
 *
 * Hybrid 4-component continuous scoring (0–100%, ZERO hardcoded 86/87/88/90 caps, ZERO default=35% cliff):
 *   1. 40% Finger Joint Curl Angles (`fingerMatch`) — 5-finger continuous 3D curls + pinch/cup + per-finger jointErrors
 *   2. 20% Palm Normal & Wrist Orientation (`wristMatch`) — angular similarity with 15° dead-zone & 2D z=0 fallback
 *   3. 30% Trajectory & Position vs Template (`motionMatch`) — Track 2 video DTW/Cosine or 11 continuous motion primitives + Dynamic Energy Gate + peak latch
 *   4. 10% Stability & Rhythm Completion (`stabilityMatch`) — phase completion + tip jitter RMS
 *
 * Red-team hardened:
 * - Aspect-ratio correction (default 4:3) & safe `z ?? 0`
 * - Left-hand & selfie-mirror canonicalization (XOR rule)
 * - EMA cold-start seed (`S_ema = S_cal` on first valid frame after null / resetLesson)
 * - FPS-independent timing via `options.timestampMs` with deterministic `dt = 33.333ms` fallback
 * - Quality Gate 3 support (`options.qualityBlocked`) & 2-hand support (`options.secondaryHand`)
 */

import { HapticFeedback } from '@/blind/hapticFeedback.js';
import { resampleSequence } from '@/recognition/resampler.js';
import {
  FINGER_NAMES,
  FINGER_NAMES_VI,
  angleBetweenVectors,
  extractHandKinematics,
  buildTrajectoryFeatureVector,
  extractTrajectoryStats
} from './scoring/handKinematics.js';
import {
  resolveLessonGestureProfile,
  setLessonTemplates,
  clearLessonTemplates,
  getLessonTemplate,
  loadLessonTemplates
} from './scoring/lessonGestureProfiles.js';

export { setLessonTemplates, clearLessonTemplates, getLessonTemplate, loadLessonTemplates };

const DEFAULT_DT_MS = 1000 / 30; // Deterministic 33.333ms fallback for unit tests
const MAX_HISTORY_FRAMES = 60;
const DTW_RESAMPLE_LEN = 20;
const DTW_BAND_WIDTH = 4;

const WEIGHT_FINGER = 0.40;
const WEIGHT_WRIST = 0.20;
const WEIGHT_MOTION = 0.30;
const WEIGHT_STABILITY = 0.10;

const DEG_TO_RAD = Math.PI / 180;
const WRIST_DEADZONE_RAD = 15 * DEG_TO_RAD;
const WRIST_SIGMA_RAD = 32 * DEG_TO_RAD;

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function gaussianScore(error, deadZone, sigma) {
  const excess = Math.max(0, error - deadZone);
  if (excess <= 0) return 100;
  return 100 * Math.exp(-((excess / sigma) ** 2));
}

function frameVectorDistance(a, b) {
  // Feature layout: [dx, dy, dz, c0..c4, nx, ny, nz]
  let posSq = 0;
  for (let i = 0; i < 3; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    posSq += d * d;
  }
  let curlSq = 0;
  for (let i = 3; i < 8; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    curlSq += d * d;
  }
  let normSq = 0;
  for (let i = 8; i < 11; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    normSq += d * d;
  }
  return Math.sqrt(posSq) * 0.50 + Math.sqrt(curlSq / 5) * 0.35 + Math.sqrt(normSq) * 0.15;
}

/**
 * Sakoe-Chiba banded DTW distance normalized by sequence length.
 */
function bandedDtwDistance(seqA, seqB, band = DTW_BAND_WIDTH) {
  const n = seqA.length;
  const m = seqB.length;
  if (n === 0 || m === 0) return Infinity;

  const w = Math.max(band, Math.abs(n - m));
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
  dp[0][0] = 0;

  for (let i = 1; i <= n; i++) {
    const jStart = Math.max(1, i - w);
    const jEnd = Math.min(m, i + w);
    for (let j = jStart; j <= jEnd; j++) {
      const cost = frameVectorDistance(seqA[i - 1], seqB[j - 1]);
      dp[i][j] = cost + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[n][m] / Math.max(n, m);
}

/**
 * Directional cosine similarity between two resampled trajectory sequences (position + curl channels).
 */
function trajectoryCosineSimilarity(seqA, seqB) {
  const len = Math.min(seqA.length, seqB.length);
  if (len === 0) return 0;

  // Compare displacement deltas (motion direction) + curl profile
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let t = 1; t < len; t++) {
    for (let d = 0; d < 3; d++) {
      const va = (seqA[t][d] || 0) - (seqA[t - 1][d] || 0);
      const vb = (seqB[t][d] || 0) - (seqB[t - 1][d] || 0);
      dot += va * vb;
      magA += va * va;
      magB += vb * vb;
    }
  }

  const denom = Math.sqrt(magA * magB);
  if (denom > 1e-6) {
    return clamp(dot / denom, -1, 1);
  }

  // Fallback for low-displacement templates: compare full feature vectors directly
  let fDot = 0;
  let fMagA = 0;
  let fMagB = 0;
  for (let t = 0; t < len; t++) {
    for (let d = 0; d < 11; d++) {
      const va = seqA[t][d] || 0;
      const vb = seqB[t][d] || 0;
      fDot += va * vb;
      fMagA += va * va;
      fMagB += vb * vb;
    }
  }
  const fDenom = Math.sqrt(fMagA * fMagB);
  return fDenom > 1e-6 ? clamp(fDot / fDenom, -1, 1) : 0;
}

/**
 * Score 5-finger joint curl match + pinch/cup constraints for a single handshape profile.
 */
function scoreFingerShape(kinematics, shapeProfile) {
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
function scoreWristOrientation(kinematics, shapeProfile) {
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

/**
 * Score trajectory against a Track 2 video template using Sakoe-Chiba DTW + Cosine similarity.
 */
function scoreTemplateTrajectory(history, template) {
  if (!template || !Array.isArray(template.frames) || template.frames.length < 2) {
    return null;
  }
  if (!history || history.length < 2) {
    return {
      score: template.isDynamic ? 0 : 100,
      energyRatio: template.isDynamic ? 0 : 1,
      usedTemplate: true
    };
  }

  const anchor = history[0].wrist;
  const userVectors = history.map((h) => buildTrajectoryFeatureVector(h, anchor));
  const userTimestamps = history.map((h) => h.timestampMs);

  const userResampled = resampleSequence(userVectors, userTimestamps, DTW_RESAMPLE_LEN);
  const templateResampled = resampleSequence(template.frames, null, DTW_RESAMPLE_LEN);

  const dtwDist = bandedDtwDistance(userResampled, templateResampled, DTW_BAND_WIDTH);
  const cosSim = trajectoryCosineSimilarity(userResampled, templateResampled);

  const dtwScore = gaussianScore(dtwDist, 0.14, 0.45);
  const cosScore = 100 * clamp((cosSim - 0.15) / 0.80, 0, 1);
  let score = 0.60 * dtwScore + 0.40 * cosScore;

  // Dynamic Energy Gate for dynamic templates
  let userEnergy = 0;
  for (let i = 1; i < userVectors.length; i++) {
    const a = userVectors[i - 1];
    const b = userVectors[i];
    const posDiff = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let curlDiff = 0;
    for (let c = 3; c < 8; c++) curlDiff += Math.abs(b[c] - a[c]);
    userEnergy += posDiff + curlDiff * 0.25;
  }

  const targetEnergy = Math.max(0.15, template.energy || 0.40);
  const energyRatio = userEnergy / targetEnergy;

  if (template.isDynamic && energyRatio < 0.25) {
    const gate = (energyRatio / 0.25) ** 2;
    score *= gate;
  }

  return {
    score: clamp(score, 0, 100),
    energyRatio,
    usedTemplate: true
  };
}

/**
 * Score continuous parametric motion primitive (11 primitives + Dynamic Energy Gate).
 */
function scoreParametricMotion(stats, profile) {
  const spec = profile.motionSpec;
  const type = spec.type;

  if (!spec.isDynamic || type === 'STATIC_HOLD') {
    if (stats.frameCount <= 1) {
      return { score: 100, energyRatio: 1, phaseCompletion: 1 };
    }
    // Gentle drift tolerance for natural hand micro-movement during static hold
    const totalRange = Math.hypot(stats.xRange, stats.yRange);
    const score = gaussianScore(totalRange, 0.32, 0.75);
    return {
      score: clamp(score, 45, 100),
      energyRatio: 1,
      phaseCompletion: clamp(score / 90, 0, 1)
    };
  }

  // Dynamic motion requires at least 2 frames to observe velocity/displacement
  if (stats.frameCount < 2) {
    return { score: 0, energyRatio: 0, phaseCompletion: 0 };
  }

  let rawScore = 0;
  let userEnergy = stats.pathEnergy;
  const targetEnergy = Math.max(0.10, spec.targetEnergy || 0.35);

  switch (type) {
    case 'WAVE_LATERAL': {
      const targetRange = spec.targetRange || 0.75;
      const targetWaveEnergy = spec.targetEnergy || 1.10;
      const rangeRatio = clamp(stats.xRange / targetRange, 0, 1.15);
      const energyPart = clamp(stats.xEnergy / targetWaveEnergy, 0, 1.1);
      const revGate = stats.xReversals >= (spec.targetReversals || 1) ? 1.0 : 0.65;
      userEnergy = Math.max(stats.xEnergy, stats.xRange);
      // Amplitude-driven continuous score: weak wave (~0.32 range) -> ~48%, full wave -> 96-100%
      rawScore = 100 * clamp(0.70 * Math.min(1, rangeRatio) + 0.30 * Math.min(1, energyPart), 0, 1) * revGate;
      if (rangeRatio >= 0.92 && stats.xReversals >= 1) {
        rawScore = Math.max(rawScore, 96 + 4 * clamp((rangeRatio - 0.92) / 0.15, 0, 1));
      }
      break;
    }

    case 'FORWARD_PUSH': {
      const scaleProg = clamp(stats.scaleGrowth2D / (spec.targetScaleGrowth || 0.12), 0, 1.15);
      const zProg = clamp(stats.zApproach / (spec.targetZApproach || 0.35), 0, 1.15);
      const combinedProg = clamp(Math.max(scaleProg, zProg, 0.65 * scaleProg + 0.55 * zProg), 0, 1);
      userEnergy = Math.max(stats.scaleGrowth2D * 2.5, stats.zApproach, stats.zEnergy * 0.8);
      rawScore = 100 * combinedProg;
      break;
    }

    case 'FINGER_OSC': {
      const curlProg = clamp(stats.fingerCurlRange / (spec.targetCurlRange || 0.42), 0, 1.15);
      const tipProg = clamp(stats.fingerTipDistRange / (spec.targetTipRange || 0.30), 0, 1.15);
      const ampProg = Math.min(1, Math.max(curlProg, tipProg));
      const revProg = clamp(stats.fingerReversals / (spec.targetReversals || 1), 0, 1);
      userEnergy = Math.max(stats.fingerCurlRange, stats.fingerTipDistRange);
      rawScore = 100 * clamp(0.75 * ampProg + 0.25 * revProg, 0, 1);
      if (ampProg >= 0.90 && stats.fingerReversals >= 1) {
        rawScore = Math.max(rawScore, 97);
      }
      break;
    }

    case 'VERTICAL_LIFT': {
      const normProg = clamp(stats.yLift / (spec.targetLift || 0.45), 0, 1.15);
      const rawProg = clamp(stats.rawYLift / (spec.targetRawLift || 0.08), 0, 1.15);
      const liftProg = Math.min(1, Math.max(normProg, rawProg));
      userEnergy = Math.max(stats.yLift, stats.yEnergy * 0.8);
      rawScore = 100 * liftProg;
      break;
    }

    case 'CIRCLE_CHEST': {
      const xProg = clamp(stats.xRange / (spec.targetAxisRange || 0.24), 0, 1);
      const yProg = clamp(stats.yRange / (spec.targetAxisRange || 0.24), 0, 1);
      const energyProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.65), 0, 1);
      const areaProg = clamp(stats.circleArea / (spec.targetArea || 0.04), 0, 1);
      const twoAxis = Math.sqrt(xProg * yProg);
      userEnergy = stats.pathEnergy;
      rawScore = 100 * clamp(0.45 * twoAxis + 0.30 * energyProg + 0.25 * areaProg, 0, 1);
      if (twoAxis >= 0.90 && energyProg >= 0.90) {
        rawScore = Math.max(rawScore, 97);
      }
      break;
    }

    case 'PULL_IN': {
      const shrinkProg = clamp(stats.scaleShrink2D / (spec.targetShrink || 0.10), 0, 1);
      const zProg = clamp(stats.zRetreat / (spec.targetZRetreat || 0.30), 0, 1);
      const pathProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.25), 0, 1);
      userEnergy = Math.max(stats.scaleShrink2D * 2.5, stats.zRetreat, stats.pathEnergy);
      rawScore = 100 * clamp(Math.max(shrinkProg, zProg, 0.55 * pathProg + 0.45 * Math.max(shrinkProg, zProg)), 0, 1);
      break;
    }

    case 'SWEEP_ARC': {
      const range = Math.hypot(stats.xRange, stats.yRange);
      const rangeProg = clamp(range / (spec.targetRange || 0.42), 0, 1);
      const energyProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.50), 0, 1);
      userEnergy = stats.pathEnergy;
      rawScore = 100 * clamp(0.55 * rangeProg + 0.45 * energyProg, 0, 1);
      break;
    }

    case 'TAP_ANCHOR': {
      const range = Math.max(stats.yRange, stats.zRange, stats.xRange * 0.8);
      const rangeProg = clamp(range / (spec.targetRange || 0.24), 0, 1);
      const energyProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.32), 0, 1);
      const revProg = clamp((stats.yReversals + stats.xReversals) / 1, 0, 1);
      userEnergy = Math.max(stats.pathEnergy, range);
      rawScore = 100 * clamp(0.50 * rangeProg + 0.30 * energyProg + 0.20 * revProg, 0, 1);
      if (rangeProg >= 0.90 && energyProg >= 0.85) {
        rawScore = Math.max(rawScore, 96);
      }
      break;
    }

    case 'PINCH_RUB': {
      const pinchProg = clamp(stats.pinchRange / (spec.targetPinchRange || 0.08), 0, 1);
      const curlProg = clamp(stats.fingerCurlRange / 0.22, 0, 1);
      const revProg = clamp(Math.max(stats.pinchReversals, stats.fingerReversals) / 1, 0, 1);
      const ampProg = Math.max(pinchProg, curlProg);
      userEnergy = Math.max(stats.pinchRange * 2.5, stats.fingerCurlRange, stats.pathEnergy * 0.5);
      rawScore = 100 * clamp(0.75 * ampProg + 0.25 * revProg, 0, 1);
      if (ampProg >= 0.90 && revProg >= 1) {
        rawScore = Math.max(rawScore, 97);
      }
      break;
    }

    case 'PRESS_DOWN': {
      const dropProg = clamp(stats.yDrop / (spec.targetDrop || 0.40), 0, 1);
      userEnergy = Math.max(stats.yDrop, stats.yEnergy * 0.8);
      rawScore = 100 * dropProg;
      break;
    }

    default: {
      const range = Math.hypot(stats.xRange, stats.yRange);
      rawScore = 100 * clamp(range / 0.35, 0, 1);
      userEnergy = stats.pathEnergy;
      break;
    }
  }

  // Dynamic Energy Gate: static hand on dynamic sign -> motionMatch ~ 0
  const energyRatio = userEnergy / targetEnergy;
  if (energyRatio < 0.25) {
    const gate = (Math.max(0, energyRatio) / 0.25) ** 2;
    rawScore *= gate;
  }

  const score = clamp(rawScore, 0, 100);
  return {
    score,
    energyRatio,
    phaseCompletion: clamp(score / 85, 0, 1)
  };
}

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

      const emptyResult = {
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
      const qualityResult = {
        score: heldScore,
        isPassed: false,
        feedback: 'Giữ bàn tay gọn trong khung camera và đủ sáng để AI chấm điểm chính xác hơn nhé.',
        consecutiveCount: this.consecutivePassFrames,
        breakdown: {
          fingerMatch: 0,
          wristMatch: 0,
          motionMatch: 0,
          stabilityMatch: 0,
          jointErrors: [],
          jointTip: 'Đặt trọn bàn tay trong vùng sáng rõ của camera.'
        }
      };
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
    this._motionHistory.push({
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
      this._motionHistory.length > MAX_HISTORY_FRAMES ||
      (this._motionHistory.length > 2 &&
        timestampMs - this._motionHistory[0].timestampMs > windowMs)
    ) {
      this._motionHistory.shift();
    }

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

    let motionMatch = motionEval.score;

    // Peak-completion latch (~650-700ms) for one-shot dynamic motions (CHIN_FORWARD, LIFT_HELP, etc.)
    // so holding the finish pose to pass never decays displacement before holdDurationMs completes
    if (profile.isDynamic && profile.motionSpec.usePeakLatch) {
      const latchMs = profile.motionSpec.latchMs || 650;
      if (motionMatch >= 75 && fingerMatch >= 55) {
        if (!this._peakLatch || motionMatch >= this._peakLatch.score || timestampMs - this._peakLatch.timestampMs > latchMs) {
          this._peakLatch = { score: motionMatch, timestampMs };
        }
      }
      if (
        this._peakLatch &&
        timestampMs - this._peakLatch.timestampMs <= latchMs &&
        fingerMatch >= 55
      ) {
        motionMatch = Math.max(motionMatch, this._peakLatch.score);
      } else if (this._peakLatch && (timestampMs - this._peakLatch.timestampMs > latchMs || fingerMatch < 45)) {
        this._peakLatch = null;
      }
    }

    // 6. Component 4 (10%): Stability & Rhythm Completion
    const phaseCompletion = profile.isDynamic
      ? clamp(motionMatch / 85, 0, 1)
      : clamp(motionEval.phaseCompletion ?? 1, 0, 1);
    const jitterScore = gaussianScore(stats.tipJitterRMS, 0.045, 0.14);
    const stabilityMatch = clamp(0.60 * (phaseCompletion * 100) + 0.40 * jitterScore, 0, 100);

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
    if (this._emaScore === null) {
      this._emaScore = calibratedScore;
    } else {
      const baseDecay = profile.isDynamic && calibratedScore > this._emaScore + 15 ? 0.58 : 0.70;
      const alpha = clamp(1 - Math.pow(baseDecay, dtMs / DEFAULT_DT_MS), 0.15, 0.85);
      this._emaScore = alpha * calibratedScore + (1 - alpha) * this._emaScore;
    }

    const score = clamp(Math.round(this._emaScore), 0, 100);
    const corePassed = fingerMatch >= 35 && (!profile.isDynamic || motionMatch >= 20);
    const isPassed = corePassed && score >= passThreshold;

    // 9. Assemble prioritized jointErrors & actionable Vietnamese coaching tips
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

    // 10. Positive, specific feedback (zero banned negative words)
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
    if (isPassed) {
      this.consecutivePassFrames++;
      this._holdElapsedMs += dtMs;
      const reachedHold = hasExplicitTs
        ? this._holdElapsedMs >= this.holdDurationMs
        : this.consecutivePassFrames >= this.requiredPassFrames;

      if (reachedHold && !this.hasCelebrated) {
        this.hasCelebrated = true;
        HapticFeedback.trigger('success');
        if (this.onSuccess) {
          this.onSuccess(lesson, score, breakdown);
        }
      }
    } else {
      this.consecutivePassFrames = 0;
      this._holdElapsedMs = 0;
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
