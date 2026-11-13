/**
 * Observer Feature Extractor (Chế độ Quan sát / Góc nhìn thứ 3)
 * Dành cho người bình thường nhìn người câm đối diện ký hiệu:
 * - Trích xuất tọa độ vai, khuỷu tay, cổ tay thực tế từ PoseLandmarker
 * - Kết hợp 21 khớp bàn tay từ HandLandmarker
 * - Xử lý tính đối xứng / đảo chiều (Mirror) để khớp với góc nhìn đối diện
 * - Tự động thích ứng cho người đối diện thuận tay trái (Left-Hand Adaptability)
 */

import { dist3D, angle3D } from './geometry.js';
import { extractHandFeatures, HAND_FEATURE_DIM } from './handFeatures.js';

export const OBSERVER_ARM_DIM = 10;
export const OBSERVER_FRAME_DIM = OBSERVER_ARM_DIM * 2 + HAND_FEATURE_DIM * 2 + 4; // 162 chiều

export function extractObserverArm(shoulder, elbow, wrist, mirrorX = false) {
  if (!shoulder || !elbow || !wrist || (wrist.visibility !== undefined && wrist.visibility < 0.25)) {
    return new Array(OBSERVER_ARM_DIM).fill(0);
  }

  const upperLen = dist3D(shoulder, elbow) || 1e-4;
  const foreLen = dist3D(elbow, wrist) || 1e-4;
  const total = upperLen + foreLen;

  let elbowRelX = (elbow.x - shoulder.x) / total;
  let wristRelX = (wrist.x - elbow.x) / total;
  if (mirrorX) {
    elbowRelX = -elbowRelX;
    wristRelX = -wristRelX;
  }
  const elbowRelY = (elbow.y - shoulder.y) / total;
  const wristRelY = (wrist.y - elbow.y) / total;

  const elbowAngle = angle3D(shoulder, elbow, wrist);
  const vertical = { x: shoulder.x, y: shoulder.y + 1, z: shoulder.z || 0 };
  const shoulderAngle = angle3D(vertical, shoulder, elbow);

  return [
    1.0,
    mirrorX ? 1 - shoulder.x : shoulder.x, shoulder.y,
    elbowRelX, elbowRelY,
    wristRelX, wristRelY,
    total,
    elbowAngle / Math.PI,
    shoulderAngle / Math.PI
  ];
}

export function extractObserverFrameVector(poseLandmarks, leftHand, rightHand, options = {}) {
  const isLeftHanded = Boolean(options.isLeftHanded);

  let effectiveLeft = leftHand;
  let effectiveRight = rightHand;
  let mirrorLeft = false;
  let mirrorRight = false;

  // Thích ứng người thuận tay trái trong góc nhìn đối diện:
  if (isLeftHanded || (leftHand && !rightHand)) {
    if (leftHand && !rightHand) {
      effectiveRight = leftHand;
      effectiveLeft = null;
      mirrorRight = true;
    } else if (leftHand && rightHand) {
      effectiveRight = leftHand;
      effectiveLeft = rightHand;
      mirrorRight = true;
      mirrorLeft = true;
    }
  }

  let leftArm = new Array(OBSERVER_ARM_DIM).fill(0);
  let rightArm = new Array(OBSERVER_ARM_DIM).fill(0);

  if (poseLandmarks && poseLandmarks.length >= 17) {
    // 11: Left Shoulder, 13: Left Elbow, 15: Left Wrist
    // 12: Right Shoulder, 14: Right Elbow, 16: Right Wrist
    const ls = poseLandmarks[11], le = poseLandmarks[13], lw = poseLandmarks[15];
    const rs = poseLandmarks[12], re = poseLandmarks[14], rw = poseLandmarks[16];

    if (mirrorRight && !effectiveLeft) {
      // Ánh xạ cánh tay trái sang tay phải đối xứng
      rightArm = extractObserverArm(ls, le, lw, true);
    } else if (mirrorRight && mirrorLeft) {
      rightArm = extractObserverArm(ls, le, lw, true);
      leftArm = extractObserverArm(rs, re, rw, true);
    } else {
      leftArm = extractObserverArm(ls, le, lw, false);
      rightArm = extractObserverArm(rs, re, rw, false);
    }
  }

  const leftHandFeat = extractHandFeatures(effectiveLeft, { mirrorX: mirrorLeft });
  const rightHandFeat = extractHandFeatures(effectiveRight, { mirrorX: mirrorRight });

  let interHand = [0, 0, 0, 0];
  if (effectiveLeft && effectiveRight) {
    const lw = effectiveLeft[0];
    const rw = effectiveRight[0];
    interHand = [
      rw.x - lw.x,
      rw.y - lw.y,
      (rw.z || 0) - (lw.z || 0),
      dist3D(lw, rw)
    ];
  }

  return [
    ...leftArm,
    ...rightArm,
    ...leftHandFeat,
    ...rightHandFeat,
    ...interHand
  ];
}
