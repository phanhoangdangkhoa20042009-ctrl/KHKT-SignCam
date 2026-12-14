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

import { dist3D, angle3DScalar } from './geometry.js';
import { writeHandFeatures, HAND_FEATURE_DIM } from './handFeatures.js';

export const POV_ARM_DIM = 10;
export const POV_FRAME_DIM = POV_ARM_DIM * 2 + HAND_FEATURE_DIM * 2 + 4; // 162 chiều

const INV_PI = 1 / Math.PI;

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
 * Ghi trực tiếp 10 chiều cẳng tay ảo POV vào buffer `out` tại `offset` (zero-alloc)
 */
export function writePovArm(handPoints, mirrorX, out, offset = 0) {
  if (!handPoints || handPoints.length < 21) {
    for (let i = 0; i < POV_ARM_DIM; i++) out[offset + i] = 0;
    return out;
  }

  const wrist = handPoints[0];
  const mcp = handPoints[9];
  const palmScale = dist3D(wrist, mcp) || 0.1;
  const invScale = 1 / palmScale;

  // Vector ngược hướng ngón tay, chỉ về phía ngực/khuỷu tay người đeo
  let dx = (wrist.x - mcp.x) * invScale;
  if (mirrorX) dx = -dx;
  const dy = (wrist.y - mcp.y) * invScale;
  const dz = ((wrist.z || 0) - (mcp.z || 0)) * invScale;

  const wx = mirrorX ? 1 - wrist.x : wrist.x;
  const wy = wrist.y;
  const wz = wrist.z || 0;
  const outwardSign = wx >= 0.5 ? 1 : -1;

  // Ngoại suy khuỷu tay & vai ảo có độ gập giải phẫu (không thẳng hàng để armAngle < PI)
  const exOff = (dx * 2.2 + outwardSign * 0.25) * palmScale;
  const eyOff = (dy * 2.2 + 0.30) * palmScale;
  const ezOff = (dz * 2.2 + 0.15) * palmScale;
  const ex = wx + exOff;
  const ey = wy + eyOff;
  const ez = wz + ezOff;

  const sxOff = (dx * 1.4 - outwardSign * 0.35) * palmScale;
  const syOff = (dy * 1.4 - 0.50) * palmScale;
  const szOff = (dz * 1.4 + 0.35) * palmScale;
  const sx = ex + sxOff;
  const sy = ey + syOff;
  const sz = ez + szOff;

  const armAngle = angle3DScalar(sx, sy, sz, ex, ey, ez, wx, wy, wz);
  const elevation = angle3DScalar(sx, sy + 1, sz, sx, sy, sz, ex, ey, ez);

  out[offset] = 1.0; // presence
  out[offset + 1] = wx;
  out[offset + 2] = wy;
  out[offset + 3] = exOff;
  out[offset + 4] = eyOff;
  out[offset + 5] = sxOff;
  out[offset + 6] = syOff;
  out[offset + 7] = palmScale * 4.0; // estimated arm length
  out[offset + 8] = armAngle * INV_PI;
  out[offset + 9] = elevation * INV_PI;
  return out;
}

/**
 * Ngoại suy cẳng tay ảo trong không gian POV từ cổ tay P0 và khớp P9
 */
export function extractPovArm(handPoints, mirrorX = false, out = null, offset = 0) {
  const buf = out || new Float32Array(POV_ARM_DIM);
  return writePovArm(handPoints, mirrorX, buf, offset);
}

/**
 * Trích xuất toàn bộ vector POV (162 chiều) kèm hỗ trợ người thuận tay trái
 * Hỗ trợ tùy chọn `options.out` (Float32Array(162) cấp phát sẵn) để zero-alloc trên hot loop.
 */
export function extractPovFrameVector(leftHand, rightHand, options = {}) {
  const isLeftHanded = Boolean(options.isLeftHanded);
  const autoMirrorSingleLeft = options.autoMirrorSingleLeft !== false;
  const validLeft = leftHand && isEgoHand(leftHand, options) ? leftHand : null;
  const validRight = rightHand && isEgoHand(rightHand, options) ? rightHand : null;

  // Tự động thích ứng người thuận tay trái (Left-Hand Adaptability):
  // Nếu người dùng chọn thuận tay trái HOẶC chỉ có tay trái cử chỉ đơn lẻ (khi autoMirrorSingleLeft !== false):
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
  } else if (autoMirrorSingleLeft && validLeft && !validRight) {
    // Chế độ bình thường nhưng người dùng thuận tay trái tự nhiên (chỉ dùng tay trái)
    effectiveRight = validLeft;
    effectiveLeft = null;
    mirrorRight = true;
  }

  const out = options.out || new Float32Array(POV_FRAME_DIM);

  writePovArm(effectiveLeft, mirrorLeft, out, 0);
  writePovArm(effectiveRight, mirrorRight, out, 10);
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
