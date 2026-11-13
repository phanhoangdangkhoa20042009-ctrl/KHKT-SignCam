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

export function extractHandFeatures(points, options = {}) {
  if (!points || points.length < 21) {
    return new Array(HAND_FEATURE_DIM).fill(0);
  }

  const shouldMirror = Boolean(options.mirrorX);
  const wrist = points[0];
  const middleMcp = points[9];
  const palmScale = dist3D(wrist, middleMcp) || 0.1;

  const features = [];

  // 1. Tọa độ tương đối 21 khớp / palmScale (63 chiều)
  for (let i = 0; i < 21; i++) {
    const pt = points[i];
    const relX = (pt.x - wrist.x) / palmScale;
    features.push(shouldMirror ? -relX : relX);
    features.push((pt.y - wrist.y) / palmScale);
    features.push(((pt.z || 0) - (wrist.z || 0)) / palmScale);
  }

  // 2. Khoảng cách 5 đầu ngón tay tới cổ tay (5 chiều)
  const tipIndices = [4, 8, 12, 16, 20];
  for (const tip of tipIndices) {
    features.push(dist3D(points[tip], wrist) / palmScale);
  }

  // 3. Cờ phát hiện (Presence = 1.0)
  features.push(1.0);

  return features;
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
 * @returns {Array<number>} Vector 10 chiều [vx0, vy0, vx1, vy1, ..., vx4, vy4]
 */
export function extractFingertipMicroVelocities(currPoints, prevPoints, dt = 1 / 60) {
  const tipIndices = [4, 8, 12, 16, 20];
  const velocities = new Array(10).fill(0);

  if (!currPoints || !prevPoints || currPoints.length < 21 || prevPoints.length < 21) {
    return velocities;
  }

  const safeDt = Math.max(0.001, dt || 1 / 60);

  for (let i = 0; i < tipIndices.length; i++) {
    const idx = tipIndices[i];
    const curr = currPoints[idx];
    const prev = prevPoints[idx];

    if (curr && prev) {
      const vx = (curr.x - prev.x) / safeDt;
      const vy = (curr.y - prev.y) / safeDt;
      velocities[i * 2] = parseFloat(vx.toFixed(4));
      velocities[i * 2 + 1] = parseFloat(vy.toFixed(4));
    }
  }

  return velocities;
}

