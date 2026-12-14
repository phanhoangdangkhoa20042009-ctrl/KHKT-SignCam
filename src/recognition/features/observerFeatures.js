/**
 * Observer Feature Extractor (Chế độ Quan sát / Góc nhìn thứ 3)
 * Dành cho người bình thường nhìn người câm đối diện ký hiệu:
 * - Trích xuất tọa độ vai, khuỷu tay, cổ tay thực tế từ PoseLandmarker
 * - Kết hợp 21 khớp bàn tay từ HandLandmarker
 * - Xử lý tính đối xứng / đảo chiều (Mirror) để khớp với góc nhìn đối diện
 * - Tự động thích ứng cho người đối diện thuận tay trái (Left-Hand Adaptability)
 */

import { dist3D, angle3DScalar } from './geometry.js';
import { writeHandFeatures, HAND_FEATURE_DIM } from './handFeatures.js';

export const OBSERVER_ARM_DIM = 10;
export const OBSERVER_FRAME_DIM = OBSERVER_ARM_DIM * 2 + HAND_FEATURE_DIM * 2 + 4; // 162 chiều

const INV_PI = 1 / Math.PI;

export function writeObserverArm(shoulder, elbow, wrist, mirrorX, out, offset = 0) {
  if (!shoulder || !elbow || !wrist || (wrist.visibility !== undefined && wrist.visibility < 0.25)) {
    for (let i = 0; i < OBSERVER_ARM_DIM; i++) out[offset + i] = 0;
    return out;
  }

  const upperLen = dist3D(shoulder, elbow) || 1e-4;
  const foreLen = dist3D(elbow, wrist) || 1e-4;
  const total = upperLen + foreLen;
  const invTotal = 1 / total;

  let elbowRelX = (elbow.x - shoulder.x) * invTotal;
  let wristRelX = (wrist.x - elbow.x) * invTotal;
  if (mirrorX) {
    elbowRelX = -elbowRelX;
    wristRelX = -wristRelX;
  }
  const elbowRelY = (elbow.y - shoulder.y) * invTotal;
  const wristRelY = (wrist.y - elbow.y) * invTotal;

  const sz = shoulder.z || 0;
  const ez = elbow.z || 0;
  const wz = wrist.z || 0;

  const elbowAngle = angle3DScalar(shoulder.x, shoulder.y, sz, elbow.x, elbow.y, ez, wrist.x, wrist.y, wz);
  const shoulderAngle = angle3DScalar(shoulder.x, shoulder.y + 1, sz, shoulder.x, shoulder.y, sz, elbow.x, elbow.y, ez);

  out[offset] = 1.0;
  out[offset + 1] = mirrorX ? 1 - shoulder.x : shoulder.x;
  out[offset + 2] = shoulder.y;
  out[offset + 3] = elbowRelX;
  out[offset + 4] = elbowRelY;
  out[offset + 5] = wristRelX;
  out[offset + 6] = wristRelY;
  out[offset + 7] = total;
  out[offset + 8] = elbowAngle * INV_PI;
  out[offset + 9] = shoulderAngle * INV_PI;
  return out;
}

export function extractObserverArm(shoulder, elbow, wrist, mirrorX = false, out = null, offset = 0) {
  const buf = out || new Float32Array(OBSERVER_ARM_DIM);
  return writeObserverArm(shoulder, elbow, wrist, mirrorX, buf, offset);
}

export function extractObserverFrameVector(poseLandmarks, leftHand, rightHand, options = {}) {
  const isLeftHanded = Boolean(options.isLeftHanded);
  // M1 fix: ONLY mirror single left hand when explicitly left-handed (or opt-in autoMirrorSingleLeft === true).
  // Preserves 0.000e+0 bit-exact parity with Python video_landmark_extractor.py on left_only frames.
  const autoMirrorSingleLeft = options.autoMirrorSingleLeft === true;

  let effectiveLeft = leftHand;
  let effectiveRight = rightHand;
  let mirrorLeft = false;
  let mirrorRight = false;

  // Thích ứng người thuận tay trái trong góc nhìn đối diện:
  if (isLeftHanded) {
    if (leftHand && !rightHand) {
      effectiveRight = leftHand;
      effectiveLeft = null;
      mirrorRight = true;
    } else if (rightHand && !leftHand) {
      effectiveLeft = rightHand;
      effectiveRight = null;
      mirrorLeft = true;
    } else if (leftHand && rightHand) {
      effectiveRight = leftHand;
      effectiveLeft = rightHand;
      mirrorRight = true;
      mirrorLeft = true;
    }
  } else if (autoMirrorSingleLeft && leftHand && !rightHand) {
    effectiveRight = leftHand;
    effectiveLeft = null;
    mirrorRight = true;
  }

  const out = options.out || new Float32Array(OBSERVER_FRAME_DIM);

  if (poseLandmarks && poseLandmarks.length >= 17) {
    // 11: Left Shoulder, 13: Left Elbow, 15: Left Wrist
    // 12: Right Shoulder, 14: Right Elbow, 16: Right Wrist
    const ls = poseLandmarks[11], le = poseLandmarks[13], lw = poseLandmarks[15];
    const rs = poseLandmarks[12], re = poseLandmarks[14], rw = poseLandmarks[16];

    if (mirrorRight && !effectiveLeft) {
      // Ánh xạ cánh tay trái sang tay phải đối xứng
      for (let i = 0; i < 10; i++) out[i] = 0;
      writeObserverArm(ls, le, lw, true, out, 10);
    } else if (mirrorLeft && !effectiveRight) {
      // Người thuận tay trái dùng tay phụ -> ánh xạ sang cánh tay trái đối xứng
      writeObserverArm(rs, re, rw, true, out, 0);
      for (let i = 10; i < 20; i++) out[i] = 0;
    } else if (mirrorRight && mirrorLeft) {
      writeObserverArm(rs, re, rw, true, out, 0);
      writeObserverArm(ls, le, lw, true, out, 10);
    } else {
      writeObserverArm(ls, le, lw, false, out, 0);
      writeObserverArm(rs, re, rw, false, out, 10);
    }
  } else {
    for (let i = 0; i < 20; i++) out[i] = 0;
  }

  writeHandFeatures(effectiveLeft, out, 20, mirrorLeft);
  writeHandFeatures(effectiveRight, out, 89, mirrorRight);

  if (effectiveLeft && effectiveRight) {
    const lw = effectiveLeft[0];
    const rw = effectiveRight[0];
    const interDx = (mirrorLeft && mirrorRight) ? (lw.x - rw.x) : (rw.x - lw.x);
    out[158] = interDx;
    out[159] = rw.y - lw.y;
    out[160] = (rw.z || 0) - (lw.z || 0);
    out[161] = dist3D(lw, rw);
  } else {
    out[158] = 0;
    out[159] = 0;
    out[160] = 0;
    out[161] = 0;
  }

  return out;
}
