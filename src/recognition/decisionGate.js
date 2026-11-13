/**
 * Decision Gate: Bộ lọc chống phát sai / nói nhầm / hiểu sai ý
 * Đảm bảo:
 * 1. Confidence >= minConfidence của chế độ hiện tại
 * 2. Margin (chênh lệch giữa dự đoán thứ 1 và thứ 2) >= 0.10
 * 3. Không phát âm nhãn 'none' hoặc 'unknown'
 * 4. Chống lặp từ liên tục trong thời gian ngắn (Debounce cooldown)
 */

export class DecisionGate {
  constructor(options = {}) {
    this.minConfidence = options.minConfidence || 0.65;
    this.minMargin = options.minMargin || 0.10; // Phase 5: khop header ghi margin >= 0.10, truoc day code de 0.08 lech hop dong
    this.debounceMs = options.debounceMs || 800; // Cooldown giữa 2 từ khác nhau
    this.sameLabelCooldownMs = options.sameLabelCooldownMs || 3000; // Cooldown chống spam cùng 1 từ (3 giây)
    this.releaseTimeoutMs = options.releaseTimeoutMs || 1000; // Phải hạ tay/vắng cử chỉ ít nhất 1000ms mới nhả chốt!
    
    this.lastEmittedLabel = null;
    this.lastEmittedTime = 0;
    this.isLatched = false;
    this.latchedLabel = null;
    this.neutralFrames = 0;
    this.lastNeutralTimestamp = 0;
  }

  setModeConfig(config) {
    if (config.minConfidence !== undefined) this.minConfidence = config.minConfidence;
    if (config.cooldownMs !== undefined) this.debounceMs = config.cooldownMs;
    if (config.sameLabelCooldownMs !== undefined) this.sameLabelCooldownMs = config.sameLabelCooldownMs;
    if (config.releaseTimeoutMs !== undefined) this.releaseTimeoutMs = config.releaseTimeoutMs;
  }

  unlatch(force = false) {
    this.isLatched = false;
    this.latchedLabel = null;
    this.neutralFrames = 0;
    this.lastNeutralTimestamp = 0;
  }

  reset() {
    this.unlatch(true);
    this.lastEmittedLabel = null;
    this.lastEmittedTime = 0;
  }

  evaluate(prediction, currentTime = performance.now()) {
    if (!prediction) {
      if (!this.lastNeutralTimestamp) {
        this.lastNeutralTimestamp = currentTime;
      }
      this.neutralFrames++;
      // Chỉ tự động nhả chốt khi vắng bóng tay thực sự quá releaseTimeoutMs (1000ms)
      if (currentTime - this.lastNeutralTimestamp >= this.releaseTimeoutMs) {
        this.unlatch();
      }
      return { pass: false, reason: 'no_prediction' };
    }

    const { label, confidence, margin, isStatic } = prediction;

    if (!label || label === 'none' || label === 'unknown') {
      if (!this.lastNeutralTimestamp) {
        this.lastNeutralTimestamp = currentTime;
      }
      this.neutralFrames++;
      if (currentTime - this.lastNeutralTimestamp >= this.releaseTimeoutMs) {
        this.unlatch();
      }
      return { pass: false, reason: 'unknown_label' };
    }

    // Có cử chỉ hợp lệ -> Reset đồng hồ đếm vắng bóng tay
    this.lastNeutralTimestamp = 0;
    this.neutralFrames = 0;


    // 1. Kiểm tra độ tin cậy và biên độ khoảng cách (Margin)
    if (confidence < this.minConfidence) {
      return { pass: false, reason: 'low_confidence', confidence };
    }

    if (margin !== undefined && margin < this.minMargin) {
      return { pass: false, reason: 'low_margin', margin };
    }

    // 2. Chống SPAM khi giữ nguyên cử chỉ (Hold-to-Fire-Once / Latch Lock):
    // Nếu người dùng vẫn đang giơ tay giữ nguyên cử chỉ đó -> TUYỆT ĐỐI KHÔNG BẮN LẠI!
    if (this.isLatched && label === this.latchedLabel) {
      return { pass: false, reason: 'gesture_latched_hold', label };
    }

    // 3. Chống lặp cùng một từ quá nhanh (kể cả khi đã hạ tay xuống rồi giơ lên lại)
    if (this.lastEmittedTime > 0) {
      const elapsedSinceLast = currentTime - this.lastEmittedTime;
      if (label === this.lastEmittedLabel && elapsedSinceLast < this.sameLabelCooldownMs) {
        return { pass: false, reason: 'same_label_cooldown', remainingMs: this.sameLabelCooldownMs - elapsedSinceLast };
      }

      // 4. Cooldown chuyển tiếp giữa 2 từ khác nhau
      if (label !== this.lastEmittedLabel && elapsedSinceLast < this.debounceMs) {
        return { pass: false, reason: 'transition_debounced' };
      }
    }

    // Đạt mọi điều kiện kiểm định: Kích hoạt chốt và phát ra tín hiệu
    this.isLatched = true;
    this.latchedLabel = label;
    this.lastEmittedLabel = label;
    this.lastEmittedTime = currentTime;
    this.neutralFrames = 0;

    return { pass: true, prediction };
  }
}
