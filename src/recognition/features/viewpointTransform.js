/**
 * Observer ↔ POV Viewpoint Transform & 162-Dim Feature Schema Bridge
 *
 * Thực hiện phép biến đổi hình học cứng SO(3) (det = +1, KHÔNG phải phản chiếu gương)
 * giữa góc nhìn người quan sát (Observer, góc nhìn thứ 3 đối diện người ký) và
 * góc nhìn thứ nhất (POV, camera gắn mũ/ngực nhìn ra phía trước và hơi chúc xuống):
 *
 *   p_pov = c + (0, yOffset, 0) + R_x(pitch) * R_y(yaw) * R_y(pi) * (p_obs - c)
 *   p_obs = c + R_y(pi) * R_y(-yaw) * R_x(-pitch) * (p_pov - c - (0, yOffset, 0))
 *
 * Tính chất toán học được bảo toàn tuyệt đối:
 * - Song ánh (Bijective): ||povToObserver(observerToPov(p)) - p|| < 1e-6
 * - Bảo toàn hướng thủ tính (det = +1): Tay trái luôn là tay trái, tay phải luôn là tay phải
 * - Bất biến tỉ lệ và khoảng cách: palmScale, 5 khoảng cách đầu ngón tay và khoảng cách 2 cổ tay giữ nguyên
 * - Cầu nối 162 chiều (POV → Observer / VOYA_VSL / SignNet): tái tạo cánh tay giải phẫu 2-bone IK không suy biến
 */

import { dist3D } from './geometry.js';
import { extractObserverFrameVector } from './observerFeatures.js';
import { extractPovFrameVector } from './povFeatures.js';

const DEG_TO_RAD = Math.PI / 180;

export const DEFAULT_VIEWPOINT_OPTS = Object.freeze({
  pitchDeg: 30,
  yawDeg: 0,
  anchor: Object.freeze({ x: 0.5, y: 0.5, z: 0 }),
  yOffset: 0
});

/**
 * Dải góc chúi thực tế của camera gắn mũ POV (30°–70° nhìn xuống 2 bàn tay người đeo).
 */
export const POV_HAT_PITCH_RANGE_DEG = Object.freeze({
  min: 30,
  max: 70,
  default: 45
});

export const DEFAULT_HAT_POV_VIEWPOINT_OPTS = Object.freeze({
  pitchDeg: POV_HAT_PITCH_RANGE_DEG.default,
  yawDeg: 0,
  anchor: Object.freeze({ x: 0.5, y: 0.5, z: 0 }),
  yOffset: 0,
  includeRestingArm: true
});

export function clampPovPitchDeg(pitchDeg = POV_HAT_PITCH_RANGE_DEG.default) {
  const num = Number(pitchDeg);
  if (!Number.isFinite(num)) return POV_HAT_PITCH_RANGE_DEG.default;
  return Math.max(POV_HAT_PITCH_RANGE_DEG.min, Math.min(POV_HAT_PITCH_RANGE_DEG.max, num));
}

/**
 * Tọa độ vai chuẩn trong không gian Observer (đối diện người ký, khớp thống kê VOYA_VSL):
 * - Vai trái người ký nằm bên phải khung hình (x ≈ 0.59)
 * - Vai phải người ký nằm bên trái khung hình (x ≈ 0.41)
 */
export const CANONICAL_OBSERVER_SHOULDERS = Object.freeze({
  left: Object.freeze({ x: 0.59, y: 0.48, z: 0.05 }),
  right: Object.freeze({ x: 0.41, y: 0.48, z: 0.05 })
});

function resolveTransformParams(opts = {}) {
  const pitchDeg = opts.pitchDeg !== undefined ? opts.pitchDeg : DEFAULT_VIEWPOINT_OPTS.pitchDeg;
  const yawDeg = opts.yawDeg !== undefined ? opts.yawDeg : DEFAULT_VIEWPOINT_OPTS.yawDeg;
  const anchor = opts.anchor || DEFAULT_VIEWPOINT_OPTS.anchor;
  const yOffset = opts.yOffset !== undefined ? opts.yOffset : DEFAULT_VIEWPOINT_OPTS.yOffset;

  const pitchRad = pitchDeg * DEG_TO_RAD;
  const yawRad = yawDeg * DEG_TO_RAD;

  return {
    cx: anchor.x !== undefined ? anchor.x : 0.5,
    cy: anchor.y !== undefined ? anchor.y : 0.5,
    cz: anchor.z !== undefined ? anchor.z : 0,
    yOffset,
    cosP: Math.cos(pitchRad),
    sinP: Math.sin(pitchRad),
    cosY: Math.cos(yawRad),
    sinY: Math.sin(yawRad)
  };
}

function applyForwardPoint(pt, params) {
  if (!pt) return null;
  const { cx, cy, cz, yOffset, cosP, sinP, cosY, sinY } = params;

  // 1. Tịnh tiến về gốc neo c
  const ux = (pt.x || 0) - cx;
  const uy = (pt.y || 0) - cy;
  const uz = (pt.z || 0) - cz;

  // 2. Quay 180° quanh trục Y: R_y(pi) = diag(-1, +1, -1), det = +1
  const x1 = -ux;
  const y1 = uy;
  const z1 = -uz;

  // 3. Quay góc lệch ngang đầu/camera R_y(yaw)
  const x2 = x1 * cosY - z1 * sinY;
  const y2 = y1;
  const z2 = x1 * sinY + z1 * cosY;

  // 4. Quay góc chúi camera POV xuống dưới R_x(pitch)
  const x3 = x2;
  const y3 = y2 * cosP - z2 * sinP;
  const z3 = y2 * sinP + z2 * cosP;

  const out = {
    x: cx + x3,
    y: cy + y3 + yOffset,
    z: cz + z3
  };
  if (pt.visibility !== undefined) out.visibility = pt.visibility;
  if (pt.presence !== undefined) out.presence = pt.presence;
  return out;
}

function applyInversePoint(pt, params) {
  if (!pt) return null;
  const { cx, cy, cz, yOffset, cosP, sinP, cosY, sinY } = params;

  // 1. Khử gốc neo c và độ lệch dọc yOffset
  const vx = (pt.x || 0) - cx;
  const vy = (pt.y || 0) - cy - yOffset;
  const vz = (pt.z || 0) - cz;

  // 2. Nghịch đảo pitch R_x(-pitch)
  const x2 = vx;
  const y2 = vy * cosP + vz * sinP;
  const z2 = -vy * sinP + vz * cosP;

  // 3. Nghịch đảo yaw R_y(-yaw)
  const x1 = x2 * cosY + z2 * sinY;
  const y1 = y2;
  const z1 = -x2 * sinY + z2 * cosY;

  // 4. Nghịch đảo R_y(pi) (tự nghịch đảo)
  const ux = -x1;
  const uy = y1;
  const uz = -z1;

  const out = {
    x: cx + ux,
    y: cy + uy,
    z: cz + uz
  };
  if (pt.visibility !== undefined) out.visibility = pt.visibility;
  if (pt.presence !== undefined) out.presence = pt.presence;
  return out;
}

/**
 * Trả về ma trận quay 3x3 (row-major) M = R_x(pitch) * R_y(yaw) * R_y(pi) ∈ SO(3)
 */
export function getObserverToPovMatrix(opts = {}) {
  const { cosP, sinP, cosY, sinY } = resolveTransformParams(opts);
  return [
    -cosY, 0, sinY,
    sinP * sinY, cosP, sinP * cosY,
    -cosP * sinY, sinP, -cosP * cosY
  ];
}

/**
 * Biến đổi một điểm 3D từ không gian Observer sang không gian POV
 */
export function observerToPovPoint(pt, opts = {}) {
  if (!pt) return null;
  return applyForwardPoint(pt, resolveTransformParams(opts));
}

/**
 * Biến đổi nghịch đảo một điểm 3D từ không gian POV về không gian Observer
 */
export function povToObserverPoint(pt, opts = {}) {
  if (!pt) return null;
  return applyInversePoint(pt, resolveTransformParams(opts));
}

/**
 * Biến đổi mảng 21 khớp bàn tay giữa Observer và POV (giữ nguyên visibility/presence)
 * @param {Array<{x:number,y:number,z?:number}>|null} hand
 * @param {'observer-to-pov'|'pov-to-observer'} [direction='observer-to-pov']
 * @param {Object} [opts]
 */
export function transformHandLandmarks(hand, direction = 'observer-to-pov', opts = {}) {
  if (!Array.isArray(hand) || hand.length === 0) return null;
  const params = resolveTransformParams(opts);
  const fn = direction === 'pov-to-observer' ? applyInversePoint : applyForwardPoint;
  const out = new Array(hand.length);
  for (let i = 0; i < hand.length; i++) {
    out[i] = fn(hand[i], params);
  }
  return out;
}

/**
 * Biến đổi mảng 33 khớp Pose giữa Observer và POV (giữ nguyên visibility/presence)
 * @param {Array<{x:number,y:number,z?:number,visibility?:number}>|null} pose
 * @param {'observer-to-pov'|'pov-to-observer'} [direction='observer-to-pov']
 * @param {Object} [opts]
 */
export function transformPoseLandmarks(pose, direction = 'observer-to-pov', opts = {}) {
  if (!Array.isArray(pose) || pose.length === 0) return null;
  const params = resolveTransformParams(opts);
  const fn = direction === 'pov-to-observer' ? applyInversePoint : applyForwardPoint;
  const out = new Array(pose.length);
  for (let i = 0; i < pose.length; i++) {
    out[i] = pose[i] ? fn(pose[i], params) : null;
  }
  return out;
}

function transformInput(input, direction, opts = {}) {
  if (!input) return null;

  // 1. Mảng điểm mốc (21 khớp bàn tay hoặc 33 khớp Pose)
  if (Array.isArray(input)) {
    return transformPoseLandmarks(input, direction, opts);
  }

  // 2. Một điểm đơn lẻ { x, y, z }
  if (typeof input === 'object' && ('x' in input || 'y' in input)) {
    return direction === 'pov-to-observer'
      ? povToObserverPoint(input, opts)
      : observerToPovPoint(input, opts);
  }

  // 3. Gói dữ liệu { leftHand, rightHand, pose } — bảo toàn tuyệt đối slot Trái/Phải
  if (typeof input === 'object') {
    const result = { ...input };
    if ('leftHand' in input) {
      result.leftHand = transformHandLandmarks(input.leftHand, direction, opts);
    }
    if ('rightHand' in input) {
      result.rightHand = transformHandLandmarks(input.rightHand, direction, opts);
    }
    if ('pose' in input) {
      result.pose = transformPoseLandmarks(input.pose, direction, opts);
    }
    return result;
  }

  return null;
}

/**
 * Biến đổi tổng quát Observer → POV cho điểm đơn, mảng khớp, hoặc gói { leftHand, rightHand, pose }
 */
export function observerToPovTransform(input, opts = {}) {
  return transformInput(input, 'observer-to-pov', opts);
}

/**
 * Biến đổi nghịch đảo tổng quát POV → Observer cho điểm đơn, mảng khớp, hoặc gói { leftHand, rightHand, pose }
 */
export function povToObserverTransform(input, opts = {}) {
  return transformInput(input, 'pov-to-observer', opts);
}

/**
 * Tái tạo khớp cánh tay giải phẫu (shoulder, elbow, wrist) trong không gian Observer
 * từ bàn tay POV thông qua giải thuật 2-bone IK (luôn có độ gập khuỷu tự nhiên, không thẳng hàng).
 *
 * @param {Array<{x:number,y:number,z?:number}>|null} povHand - 21 khớp bàn tay POV
 * @param {boolean} [isRight=true] - true nếu là tay phải giải phẫu, false nếu là tay trái
 * @param {Object} [opts]
 * @returns {{ shoulder: Object, elbow: Object, wrist: Object, obsHand: Array }|null}
 */
export function reconstructObserverArmFromPovHand(povHand, isRight = true, opts = {}) {
  if (!Array.isArray(povHand) || povHand.length < 21) return null;

  const obsHand = opts.alreadyObserver
    ? povHand
    : transformHandLandmarks(povHand, 'pov-to-observer', opts);
  if (!obsHand || obsHand.length < 21) return null;

  const wristRaw = obsHand[0];
  const mcp = obsHand[9];
  const wrist = {
    x: wristRaw.x,
    y: wristRaw.y,
    z: wristRaw.z || 0,
    visibility: wristRaw.visibility !== undefined ? Math.max(0.5, wristRaw.visibility) : 1.0
  };

  const baseShoulder = opts.shoulder
    || (isRight ? CANONICAL_OBSERVER_SHOULDERS.right : CANONICAL_OBSERVER_SHOULDERS.left);
  const shoulder = {
    x: baseShoulder.x,
    y: baseShoulder.y,
    z: baseShoulder.z || 0,
    visibility: 1.0
  };

  const palmScale = dist3D(wrist, mcp) || 0.09;
  const dx = wrist.x - shoulder.x;
  const dy = wrist.y - shoulder.y;
  const dz = wrist.z - shoulder.z;
  const dRaw = Math.hypot(dx, dy, dz);

  // Chiều dài chuẩn cánh tay trên (L1) và cẳng tay (L2) theo tỷ lệ hình ảnh MediaPipe
  let L1 = Math.max(0.18, Math.min(0.36, Math.max(palmScale * 2.1, dRaw * 0.58)));
  let L2 = Math.max(0.17, Math.min(0.34, Math.max(palmScale * 1.9, dRaw * 0.55)));

  // Đảm bảo tam giác (shoulder, elbow, wrist) luôn hợp lệ và không suy biến thẳng hàng
  const minSum = dRaw / 0.92;
  if (L1 + L2 < minSum) {
    const ratio = minSum / (L1 + L2);
    L1 *= ratio;
    L2 *= ratio;
  }

  let ux = 0;
  let uy = 1;
  let uz = 0;
  let d = dRaw;
  if (dRaw > 1e-5) {
    ux = dx / dRaw;
    uy = dy / dRaw;
    uz = dz / dRaw;
  } else {
    d = 0.05;
  }

  // Định lý cos cho 2-bone IK: chiếu khuỷu tay dọc trục shoulder -> wrist
  const maxReach = L1 * 0.94;
  let a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  a = Math.max(-maxReach, Math.min(maxReach, a));
  const h = Math.sqrt(Math.max(1e-4, L1 * L1 - a * a));

  // Hướng gập giải phẫu của khuỷu tay: chúc xuống (+y), hơi mở ra ngoài thân và lùi nhẹ (+z)
  const outwardX = isRight ? -0.35 : 0.35;
  const hx = outwardX;
  const hy = 1.0;
  const hz = 0.25;

  // Trực giao hóa Gram-Schmidt vuông góc với trục u
  const dotHU = hx * ux + hy * uy + hz * uz;
  let px = hx - dotHU * ux;
  let py = hy - dotHU * uy;
  let pz = hz - dotHU * uz;
  let pLen = Math.hypot(px, py, pz);

  if (pLen < 1e-4) {
    const fx = isRight ? -1.0 : 1.0;
    const fy = 0.0;
    const fz = 0.3;
    const dotFU = fx * ux + fy * uy + fz * uz;
    px = fx - dotFU * ux;
    py = fy - dotFU * uy;
    pz = fz - dotFU * uz;
    pLen = Math.hypot(px, py, pz) || 1.0;
  }

  px /= pLen;
  py /= pLen;
  pz /= pLen;

  const elbow = {
    x: shoulder.x + a * ux + h * px,
    y: shoulder.y + a * uy + h * py,
    z: shoulder.z + a * uz + h * pz,
    visibility: 1.0
  };

  return { shoulder, elbow, wrist, obsHand };
}

function buildCanonicalRestingArm(isRight) {
  const sh = isRight ? CANONICAL_OBSERVER_SHOULDERS.right : CANONICAL_OBSERVER_SHOULDERS.left;
  const outward = isRight ? -0.02 : 0.02;
  return {
    shoulder: { x: sh.x, y: sh.y, z: sh.z, visibility: 1.0 },
    elbow: { x: sh.x + outward, y: sh.y + 0.23, z: sh.z + 0.01, visibility: 1.0 },
    wrist: { x: sh.x + outward * 0.5, y: sh.y + 0.44, z: sh.z - 0.02, visibility: 1.0 }
  };
}

/**
 * Chuyển trực tiếp 2 bàn tay POV sang vector đặc trưng 162 chiều tương thích
 * 100% với schema Observer (extractObserverFrameVector / VOYA_VSL / SignNet ONNX).
 */
export function povToObserverFrameVector162(leftHand, rightHand, opts = {}) {
  const obsLeft = leftHand ? transformHandLandmarks(leftHand, 'pov-to-observer', opts) : null;
  const obsRight = rightHand ? transformHandLandmarks(rightHand, 'pov-to-observer', opts) : null;

  let pose = opts.pose || null;
  if (!pose && (obsLeft || obsRight)) {
    pose = new Array(17).fill(null);
    if (obsLeft) {
      const leftArm = reconstructObserverArmFromPovHand(obsLeft, false, { ...opts, alreadyObserver: true });
      if (leftArm) {
        pose[11] = leftArm.shoulder;
        pose[13] = leftArm.elbow;
        pose[15] = leftArm.wrist;
      }
    } else if (opts.includeRestingArm) {
      const restLeft = buildCanonicalRestingArm(false);
      pose[11] = restLeft.shoulder;
      pose[13] = restLeft.elbow;
      pose[15] = restLeft.wrist;
    }

    if (obsRight) {
      const rightArm = reconstructObserverArmFromPovHand(obsRight, true, { ...opts, alreadyObserver: true });
      if (rightArm) {
        pose[12] = rightArm.shoulder;
        pose[14] = rightArm.elbow;
        pose[16] = rightArm.wrist;
      }
    } else if (opts.includeRestingArm) {
      const restRight = buildCanonicalRestingArm(true);
      pose[12] = restRight.shoulder;
      pose[14] = restRight.elbow;
      pose[16] = restRight.wrist;
    }
  }

  return extractObserverFrameVector(pose, obsLeft, obsRight, {
    isLeftHanded: Boolean(opts.isLeftHanded)
  });
}

/**
 * Chuyển trực tiếp dữ liệu Observer (pose + 2 bàn tay) sang vector đặc trưng POV 162 chiều
 */
export function observerToPovFrameVector162(pose, leftHand, rightHand, opts = {}) {
  const povLeft = leftHand ? transformHandLandmarks(leftHand, 'observer-to-pov', opts) : null;
  const povRight = rightHand ? transformHandLandmarks(rightHand, 'observer-to-pov', opts) : null;

  return extractPovFrameVector(povLeft, povRight, {
    isWebcamMode: opts.isWebcamMode !== undefined ? opts.isWebcamMode : true,
    isLeftHanded: Boolean(opts.isLeftHanded)
  });
}

/**
 * Chuyển đổi toàn bộ chuỗi frame Observer sang POV (mảng bundle hoặc mảng vector 162 chiều)
 */
export function convertObserverSequenceToPov(frames, opts = {}) {
  if (!Array.isArray(frames)) return [];
  const asFeatureVectors = Boolean(opts.asFeatureVectors);
  const out = new Array(frames.length);

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f) {
      out[i] = asFeatureVectors ? new Array(162).fill(0) : null;
      continue;
    }
    if (asFeatureVectors) {
      out[i] = observerToPovFrameVector162(f.pose || null, f.leftHand || null, f.rightHand || null, opts);
    } else {
      out[i] = observerToPovTransform(f, opts);
    }
  }

  return out;
}

/**
 * Chuyển đổi toàn bộ chuỗi bàn tay POV sang chuỗi vector 162 chiều chuẩn Observer (cho SignNet / VOYA_VSL)
 */
export function convertPovHandsSequenceToObserver162(handFrames, opts = {}) {
  if (!Array.isArray(handFrames)) return [];
  const out = new Array(handFrames.length);

  for (let i = 0; i < handFrames.length; i++) {
    const f = handFrames[i];
    if (!f) {
      out[i] = povToObserverFrameVector162(null, null, opts);
      continue;
    }
    if (Array.isArray(f)) {
      out[i] = povToObserverFrameVector162(f[0] || null, f[1] || null, opts);
    } else {
      out[i] = povToObserverFrameVector162(f.leftHand || null, f.rightHand || null, opts);
    }
  }

  return out;
}
