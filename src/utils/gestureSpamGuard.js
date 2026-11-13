/**
 * GestureSpamGuard: Bộ kiểm soát trạng thái chống spam phát âm cử chỉ
 * Áp dụng mô hình Rising-Edge Trigger & Gesture Hysteresis:
 * - Kích hoạt phát âm ĐÚNG 1 LẦN khi nhận diện cử chỉ mới.
 * - Khi người dùng giữ nguyên tư thế (Holding Steady), TUYỆT ĐỐI KHÔNG NÓI LẠI.
 * - Chỉ reset và cho phép nói lại khi người dùng hạ tay xuống (> releaseTimeoutMs)
 *   hoặc chuyển đổi sang một cử chỉ khác rõ rệt.
 */

export class GestureSpamGuard {
  constructor(options = {}) {
    this.releaseTimeoutMs = options.releaseTimeoutMs || 1000; // Hạ tay 1s mới tính là kết thúc cử chỉ
    this.globalCooldownMs = options.globalCooldownMs || 3500; // Khoảng cách tối thiểu giữa 2 lần phát âm
    this.currentGesture = null;
    this.state = 'IDLE'; // 'IDLE' | 'HOLDING'
    this.lastSpokenTime = 0;
    this.lastSeenTime = 0;
    this.candidateGesture = null;
    this.candidateFrames = 0;
    this.minConfirmFrames = options.minConfirmFrames || 3; // Cần 3 frames liên tiếp để xác nhận đổi cử chỉ
  }

  /**
   * Đánh giá cử chỉ nhận diện được
   * @param {string} gestureKey - Khóa cử chỉ (ví dụ 'chao', 'dong_y', 'like')
   * @param {boolean} isHandPresent - Bàn tay có đang nằm trong khung hình camera không
   * @returns {boolean} true nếu được phép phát âm (Rising Edge), false nếu cần im lặng
   */
  evaluate(gestureKey, isHandPresent = true) {
    const now = performance.now();

    // 1. Không có bàn tay trong khung hình
    if (!isHandPresent || !gestureKey) {
      if (this.state === 'HOLDING' && (now - this.lastSeenTime) > this.releaseTimeoutMs) {
        this.state = 'IDLE';
        this.currentGesture = null;
        this.candidateGesture = null;
        this.candidateFrames = 0;
      }
      return false;
    }

    this.lastSeenTime = now;

    // 2. Nếu người dùng đang giữ nguyên cử chỉ cũ (Holding Steady)
    if (this.state === 'HOLDING' && this.currentGesture === gestureKey) {
      this.candidateGesture = null;
      this.candidateFrames = 0;
      return false; // Tuyệt đối không phát âm lại khi đang giữ tay
    }

    // 3. Nếu đang ở trạng thái HOLDING một cử chỉ khác và nhận thấy cử chỉ mới (chống rung landmark)
    if (this.state === 'HOLDING' && this.currentGesture !== gestureKey) {
      if (this.candidateGesture === gestureKey) {
        this.candidateFrames += 1;
      } else {
        this.candidateGesture = gestureKey;
        this.candidateFrames = 1;
      }

      if (this.candidateFrames < this.minConfirmFrames) {
        return false; // Chưa đủ khung hình ổn định, tiếp tục giữ im lặng
      }

      // Đã xác nhận đổi sang cử chỉ mới ổn định
      const elapsedSinceLastSpoken = now - this.lastSpokenTime;
      if (elapsedSinceLastSpoken < 1200) {
        return false; // Tránh đọc quá dồn dập giữa 2 cử chỉ khác nhau
      }
    }

    // 4. Kiểm tra khoảng cách thời gian nếu cùng 1 cử chỉ vừa phát âm
    if (this.currentGesture === gestureKey && (now - this.lastSpokenTime) < this.globalCooldownMs) {
      return false;
    }

    // 5. KÍCH HOẠT PHÁT ÂM DUY NHẤT 1 LẦN (Rising Edge Trigger)
    this.state = 'HOLDING';
    this.currentGesture = gestureKey;
    this.lastSpokenTime = now;
    this.candidateGesture = null;
    this.candidateFrames = 0;
    return true;
  }

  getState() {
    return {
      state: this.state,
      currentGesture: this.currentGesture,
      isHolding: this.state === 'HOLDING',
    };
  }

  reset() {
    this.state = 'IDLE';
    this.currentGesture = null;
    this.candidateGesture = null;
    this.candidateFrames = 0;
    this.lastSpokenTime = 0;
    this.lastSeenTime = 0;
  }
}
