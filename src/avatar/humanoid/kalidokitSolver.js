/**
 * Kalidokit Solver Adapter — Bộ giải động học khớp xương và ngón tay cho Humanoid Avatar.
 * Ánh xạ vector tọa độ 21 điểm khớp bàn tay sang độ cong chuẩn giải phẫu (kết hợp góc gập nội khớp MCP/PIP và tỷ lệ đầu ngón, bất biến theo tỷ lệ tay).
 */

function _vecSub(a, b) {
  return [
    (a?.x || 0) - (b?.x || 0),
    (a?.y || 0) - (b?.y || 0),
    (a?.z || 0) - (b?.z || 0)
  ];
}

function _vecNorm(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

function _bendAngleRad(p0, p1, p2) {
  const v1 = _vecSub(p1, p0);
  const v2 = _vecSub(p2, p1);
  const n1 = _vecNorm(v1);
  const n2 = _vecNorm(v2);
  if (n1 < 1e-6 || n2 < 1e-6) return 0;
  const dot = Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (n1 * n2)));
  return Math.acos(dot); // 0 = thẳng hàng, PI = gập ngược 180°
}

export class KalidokitSolver {
  /**
   * Tính toán độ uốn cong (curl factor ∈ [0.0, 1.2]) cho từng ngón tay từ 21 điểm khớp bàn tay MediaPipe.
   * landmarks: mảng 21 điểm {x, y, z}
   */
  static solveHandFingers(landmarks) {
    if (!landmarks || landmarks.length < 21) {
      return { thumb: 0.15, index: 0.15, middle: 0.15, ring: 0.15, pinky: 0.15 };
    }

    const wrist = landmarks[0];

    return {
      thumb: this._calculateFingerCurl(landmarks[1], landmarks[2], landmarks[3], landmarks[4], wrist, true),
      index: this._calculateFingerCurl(landmarks[5], landmarks[6], landmarks[7], landmarks[8], wrist, false),
      middle: this._calculateFingerCurl(landmarks[9], landmarks[10], landmarks[11], landmarks[12], wrist, false),
      ring: this._calculateFingerCurl(landmarks[13], landmarks[14], landmarks[15], landmarks[16], wrist, false),
      pinky: this._calculateFingerCurl(landmarks[17], landmarks[18], landmarks[19], landmarks[20], wrist, false)
    };
  }

  static _calculateFingerCurl(base, mid, dip, tip, wrist, isThumb = false) {
    // 1. Góc gập nội khớp bất biến tỷ lệ (MCP/PIP/DIP)
    const bend1 = _bendAngleRad(wrist, base, mid);
    const bend2 = _bendAngleRad(base, mid, dip);
    const bend3 = _bendAngleRad(mid, dip, tip);
    const angleSum = isThumb ? (bend2 + bend3) : (bend1 * 0.4 + bend2 + bend3);
    const angleCurl = Math.max(0, Math.min(1.2, angleSum / (isThumb ? 1.55 : 2.25)));

    // 2. Tỷ lệ khoảng cách tip -> wrist so với base -> wrist (hỗ trợ cả dữ liệu 2D phẳng)
    const tipDist = _vecNorm(_vecSub(tip, wrist));
    const baseDist = _vecNorm(_vecSub(base, wrist));
    const ratio = tipDist / Math.max(0.01, baseDist * (isThumb ? 1.55 : 1.8));
    const distCurl = Math.max(0.0, Math.min(1.2, (1.0 - ratio) * 1.5));

    // Hòa trộn 65% góc nội khớp + 35% tỷ lệ khoảng cách, chống NaN tuyệt đối
    const blended = 0.65 * angleCurl + 0.35 * distCurl;
    return Number.isFinite(blended) ? Math.max(0.0, Math.min(1.2, blended)) : 0.15;
  }
}
