/**
 * Geometric Math Utilities
 */

export function dist2D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function dist3D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z || 0) - (b.z || 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function angle3DScalar(ax, ay, az, bx, by, bz, cx, cy, cz) {
  const v1x = ax - bx;
  const v1y = ay - by;
  const v1z = az - bz;
  const v2x = cx - bx;
  const v2y = cy - by;
  const v2z = cz - bz;
  const dot = v1x * v2x + v1y * v2y + v1z * v2z;
  const m1Sq = v1x * v1x + v1y * v1y + v1z * v1z;
  const m2Sq = v2x * v2x + v2y * v2y + v2z * v2z;
  const denom = Math.sqrt(m1Sq * m2Sq);
  if (denom === 0) return 0;
  let cos = dot / denom;
  if (cos > 1) cos = 1;
  else if (cos < -1) cos = -1;
  return Math.acos(cos); // [0 -> PI]
}

export function angle3D(a, b, c) {
  // Đỉnh tại B: góc giữa BA và BC
  return angle3DScalar(
    a.x, a.y, a.z || 0,
    b.x, b.y, b.z || 0,
    c.x, c.y, c.z || 0
  );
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
