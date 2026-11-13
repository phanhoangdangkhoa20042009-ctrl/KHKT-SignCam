/**
 * POV Feature Extractor & Ego-centric Filter
 * Dành riêng cho Góc nhìn thứ nhất (POV Mũ hoặc camera sau điện thoại):
 * - Bộ lọc Ego-Filter thông minh: Loại bỏ bàn tay của người đối diện thò từ trên xuống,
 *   nhưng linh hoạt cho phép người dùng thao tác tự nhiên ở mọi độ cao khung hình.
 * - Hỗ trợ thích ứng toàn diện cho người thuận tay trái (Left-Hand Adaptability):
 *   Tự động ánh xạ phản chiếu đối xứng (Mirror Inversion) để cử chỉ tay trái khớp với tập mẫu tay phải.
 * - Ngoại suy vector cẳng tay từ trục bàn tay (P9 -> P0).
 * - Bù trừ rung lắc camera / gật đầu thông qua hệ tọa độ tương đối.
 */

import { dist3D, angle3D } from './geometry.js';
import { extractHandFeatures, HAND_FEATURE_DIM } from './handFeatures.js';

export const POV_ARM_DIM = 10;
export const POV_FRAME_DIM = POV_ARM_DIM * 2 + HAND_FEATURE_DIM * 2 + 4; // 162 chiều

/**
 * Kiểm tra xem bàn tay có phải là tay của người đeo mũ (Ego-centric) hay không
 */
export function isEgoHand(handPoints, options = {}) {
  if (!handPoints || handPoints.length < 21) return false;
  if (options.isWebcamMode) return true;

  const wrist = handPoints[0];
  const middleTip = handPoints[12];

  // Chỉ loại bỏ nếu cổ tay nằm rất sát mép trên và ngón tay chúc thẳng xuống (người đối diện thò tay vào)
  if (wrist.y < 0.15 && middleTip.y > wrist.y + 0.15) {
    return false;
  }
  return true;
}

/**
 * Ngoại suy cẳng tay ảo trong không gian POV từ cổ tay P0 và khớp P9
 */
export function extractPovArm(handPoints, mirrorX = false) {
  if (!handPoints || handPoints.length < 21) {
    return new Array(POV_ARM_DIM).fill(0);
  }

  const wrist = handPoints[0];
  const mcp = handPoints[9];
  const palmScale = dist3D(wrist, mcp) || 0.1;

  // Vector ngược hướng ngón tay, chỉ về phía ngực/khuỷu tay người đeo
  let dx = (wrist.x - mcp.x) / palmScale;
  if (mirrorX) dx = -dx;
  const dy = (wrist.y - mcp.y) / palmScale;
  const dz = ((wrist.z || 0) - (mcp.z || 0)) / palmScale;

  const elbowEst = {
    x: wrist.x + dx * palmScale * 2.2,
    y: wrist.y + dy * palmScale * 2.2,
    z: (wrist.z || 0) + dz * palmScale * 2.2
  };

  const shoulderEst = {
    x: elbowEst.x + dx * palmScale * 1.8,
    y: elbowEst.y + dy * palmScale * 1.8,
    z: (elbowEst.z || 0) + dz * palmScale * 1.8
  };

  const armAngle = angle3D(shoulderEst, elbowEst, wrist);
  const elevation = angle3D({ x: shoulderEst.x, y: shoulderEst.y + 1, z: 0 }, shoulderEst, elbowEst);

  return [
    1.0, // presence
    mirrorX ? 1 - wrist.x : wrist.x, wrist.y,
    elbowEst.x - wrist.x, elbowEst.y - wrist.y,
    shoulderEst.x - elbowEst.x, shoulderEst.y - elbowEst.y,
    palmScale * 4.0, // estimated arm length
    armAngle / Math.PI,
    elevation / Math.PI
  ];
}

/**
 * Trích xuất toàn bộ vector POV (162 chiều) kèm hỗ trợ người thuận tay trái
 */
export function extractPovFrameVector(leftHand, rightHand, options = {}) {
  const isLeftHanded = Boolean(options.isLeftHanded);
  const validLeft = leftHand && isEgoHand(leftHand, options) ? leftHand : null;
  const validRight = rightHand && isEgoHand(rightHand, options) ? rightHand : null;

  // Tự động thích ứng người thuận tay trái (Left-Hand Adaptability):
  // Nếu người dùng chọn thuận tay trái HOẶC chỉ có tay trái cử chỉ đơn lẻ:
  // Ta ánh xạ tay trái sang vai trò tay chủ đạo (Right) với mirrorX = true để khớp trọn vẹn kho mẫu chuẩn
  let effectiveLeft = validLeft;
  let effectiveRight = validRight;
  let mirrorLeft = false;
  let mirrorRight = false;

  if (isLeftHanded) {
    if (validLeft && !validRight) {
      // Chỉ tay trái hoạt động -> ánh xạ sang tay phải đối xứng
      effectiveRight = validLeft;
      effectiveLeft = null;
      mirrorRight = true;
    } else if (validRight && !validLeft) {
      // Người thuận tay trái nhưng dùng tay phụ
      effectiveLeft = validRight;
      effectiveRight = null;
      mirrorLeft = true;
    } else if (validLeft && validRight) {
      // Cả 2 tay: hoán đổi vị trí và lật đối xứng trục X
      effectiveRight = validLeft;
      effectiveLeft = validRight;
      mirrorRight = true;
      mirrorLeft = true;
    }
  } else if (validLeft && !validRight) {
    // Chế độ bình thường nhưng người dùng thuận tay trái tự nhiên (chỉ dùng tay trái)
    effectiveRight = validLeft;
    effectiveLeft = null;
    mirrorRight = true;
  }

  const leftArm = extractPovArm(effectiveLeft, mirrorLeft);
  const rightArm = extractPovArm(effectiveRight, mirrorRight);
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
