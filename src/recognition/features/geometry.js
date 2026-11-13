/**
 * Geometric Math Utilities
 */

export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function dist3D(a, b) {
  const az = a.z || 0;
  const bz = b.z || 0;
  return Math.hypot(a.x - b.x, a.y - b.y, az - bz);
}

export function angle3D(a, b, c) {
  // Đỉnh tại B: góc giữa BA và BC
  const v1 = { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
  const v2 = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const m1 = Math.hypot(v1.x, v1.y, v1.z);
  const m2 = Math.hypot(v2.x, v2.y, v2.z);
  if (m1 * m2 === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (m1 * m2)));
  return Math.acos(cos); // [0 -> PI]
}

export function meanAbsDiff(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let sum = 0;
  const len = vecA.length;
  for (let i = 0; i < len; i++) {
    sum += Math.abs(vecA[i] - vecB[i]);
  }
  return sum / len;
}
