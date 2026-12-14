/**
 * Hand Feature Extraction (Áp dụng nguyên lý nghiên cứu ĐH Bách Khoa)
 * Biểu diễn kép:
 * - Tọa độ tương đối theo cổ tay (Wrist = Landmark 0)
 * - Chuẩn hóa tỉ lệ theo kích thước bàn tay (Palm scale = Wrist -> Middle MCP 9)
 * - Khoảng cách mở 5 đầu ngón tay
 * - Hỗ trợ chuẩn hóa phản chiếu trục X (mirrorX) cho người thuận tay trái
 * Tổng cộng: 69 chiều cho 1 bàn tay
 */

import { dist3D } from './geometry.js';

export const HAND_FEATURE_DIM = 69;

const TIP_INDICES = [4, 8, 12, 16, 20];

export function writeHandFeatures(points, out, offset = 0, mirrorX = false) {
  if (!points || points.length < 21) {
    for (let i = 0; i < HAND_FEATURE_DIM; i++) {
      out[offset + i] = 0;
    }
    return out;
  }

  const wrist = points[0];
  const wx = wrist.x;
  const wy = wrist.y;
  const wz = wrist.z || 0;
  const palmScale = dist3D(wrist, points[9]) || 0.1;
  const invScale = 1 / palmScale;
  const xSign = mirrorX ? -invScale : invScale;

  // 1. Tọa độ tương đối 21 khớp / palmScale (63 chiều)
  let ptr = offset;
  for (let i = 0; i < 21; i++) {
    const pt = points[i];
    out[ptr++] = (pt.x - wx) * xSign;
    out[ptr++] = (pt.y - wy) * invScale;
    out[ptr++] = ((pt.z || 0) - wz) * invScale;
  }

  // 2. Khoảng cách 5 đầu ngón tay tới cổ tay (5 chiều)
  for (let t = 0; t < 5; t++) {
    const tip = points[TIP_INDICES[t]];
    const dx = tip.x - wx;
    const dy = tip.y - wy;
    const dz = (tip.z || 0) - wz;
    out[ptr++] = Math.sqrt(dx * dx + dy * dy + dz * dz) * invScale;
  }

  // 3. Cờ phát hiện (Presence = 1.0)
  out[ptr] = 1.0;

  return out;
}

export function extractHandFeatures(points, options = {}) {
  const out = options && options.out ? options.out : new Float32Array(HAND_FEATURE_DIM);
  const offset = options && options.offset ? options.offset : 0;
  return writeHandFeatures(points, out, offset, Boolean(options && options.mirrorX));
}

/**
 * Task 2.1 (Ý tưởng 6): Đo vận tốc vi mô đầu ngón tay (Sparse Fingertip Flow)
 * Trích xuất vector vận tốc 10 chiều tại 5 đầu ngón tay [4, 8, 12, 16, 20]:
 *   v_x = (x_t - x_{t-1}) / dt
 *   v_y = (y_t - y_{t-1}) / dt
 * 
 * @param {Array<{x: number, y: number}>|null} currPoints - Tọa độ 21 điểm mốc hiện tại
 * @param {Array<{x: number, y: number}>|null} prevPoints - Tọa độ 21 điểm mốc khung trước
 * @param {number} dt - Khoảng cách thời gian (giây), mặc định 1/60 (~0.0167s)
 * @param {Float32Array|Array<number>} [out] - Optional preallocated 10-element output buffer
 * @returns {Float32Array|Array<number>} Vector 10 chiều [vx0, vy0, vx1, vy1, ..., vx4, vy4]
 */
export function extractFingertipMicroVelocities(currPoints, prevPoints, dt = 1 / 60, out = null) {
  const velocities = out || new Float32Array(10);

  if (!currPoints || !prevPoints || currPoints.length < 21 || prevPoints.length < 21) {
    for (let i = 0; i < 10; i++) velocities[i] = 0;
    return velocities;
  }

  const safeDt = Math.max(0.001, dt || 1 / 60);
  const invDt = 1 / safeDt;

  for (let i = 0; i < 5; i++) {
    const idx = TIP_INDICES[i];
    const curr = currPoints[idx];
    const prev = prevPoints[idx];

    if (curr && prev) {
      const vx = (curr.x - prev.x) * invDt;
      const vy = (curr.y - prev.y) * invDt;
      velocities[i * 2] = Math.round(vx * 10000) / 10000;
      velocities[i * 2 + 1] = Math.round(vy * 10000) / 10000;
    } else {
      velocities[i * 2] = 0;
      velocities[i * 2 + 1] = 0;
    }
  }

  return velocities;
}

