/**
 * Kalidokit Solver Adapter — Bộ giải động học khớp xương và ngón tay cho Humanoid Avatar.
 * Ánh xạ vector tọa độ 21 điểm khớp bàn tay sang góc xoay Euler/Quaternion cho 15 đốt ngón tay.
 */

export class KalidokitSolver {
  /**
   * Tính toán độ uốn cong (curl factor) cho từng ngón tay từ 21 điểm khớp bàn tay MediaPipe.
   * landmarks: mảng 21 điểm {x, y, z}
   */
  static solveHandFingers(landmarks) {
    if (!landmarks || landmarks.length < 21) {
      return { thumb: 0.15, index: 0.15, middle: 0.15, ring: 0.15, pinky: 0.15 };
    }

    const wrist = landmarks[0];

    // Khoảng cách từ đầu ngón tay đến cổ tay so với đốt gốc (để xác định mức độ nắm/xòe)
    const fingers = {
      thumb: this._calculateFingerCurl(landmarks[1], landmarks[2], landmarks[4], wrist),
      index: this._calculateFingerCurl(landmarks[5], landmarks[6], landmarks[8], wrist),
      middle: this._calculateFingerCurl(landmarks[9], landmarks[10], landmarks[12], wrist),
      ring: this._calculateFingerCurl(landmarks[13], landmarks[14], landmarks[16], wrist),
      pinky: this._calculateFingerCurl(landmarks[17], landmarks[18], landmarks[20], wrist),
    };

    return fingers;
  }

  static _calculateFingerCurl(base, mid, tip, wrist) {
    // Đo khoảng cách Euclidean giữa tip và wrist
    const tipDist = Math.hypot(tip.x - wrist.x, tip.y - wrist.y, (tip.z || 0) - (wrist.z || 0));
    const baseDist = Math.hypot(base.x - wrist.x, base.y - wrist.y, (base.z || 0) - (wrist.z || 0));

    // Nếu tip co lại gần base hơn khoảng cách khi duỗi -> curlFactor lớn (nắm tay)
    const ratio = tipDist / Math.max(0.01, baseDist * 1.8);
    // Chuẩn hóa về [0.0 (xòe thẳng), 1.2 (nắm chặt)]
    return Math.max(0.0, Math.min(1.2, (1.0 - ratio) * 1.5));
  }
}
