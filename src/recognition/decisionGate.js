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
    this.minConfidence = options.minConfidence ?? 0.65;
    this.minMargin = options.minMargin ?? 0.10; // Phase 5: khop header ghi margin >= 0.10, truoc day code de 0.08 lech hop dong
    this.debounceMs = options.debounceMs ?? 220; // Cooldown giữa 2 từ khác nhau (nhanh cho chuỗi ký hiệu liên tục)
    this.sameLabelCooldownMs = options.sameLabelCooldownMs ?? 1800; // Cooldown chống spam cùng 1 từ (1.8 giây)
    this.releaseTimeoutMs = options.releaseTimeoutMs ?? 1000; // Phải hạ tay/vắng cử chỉ ít nhất 1000ms mới nhả chốt!
    // Source-aware calibrated thresholds (opt-in by pipelines for real multi-signer VSL ensemble / SignNet / real DTW)
    this.sourceThresholds = options.sourceThresholds && typeof options.sourceThresholds === 'object'
      ? { ...options.sourceThresholds }
      : null;

    this.lastEmittedLabel = null;
    this.lastEmittedTime = 0;
    this.isLatched = false;
    this.latchedLabel = null;
    this.neutralFrames = 0;
    this.lastNeutralTimestamp = 0;
  }

  setModeConfig(config) {
    if (config.minConfidence !== undefined) this.minConfidence = config.minConfidence;
    if (config.minMargin !== undefined) this.minMargin = config.minMargin;
    if (config.debounceMs !== undefined) this.debounceMs = config.debounceMs;
    else if (config.cooldownMs !== undefined) this.debounceMs = config.cooldownMs;
    if (config.sameLabelCooldownMs !== undefined) this.sameLabelCooldownMs = config.sameLabelCooldownMs;
    if (config.releaseTimeoutMs !== undefined) this.releaseTimeoutMs = config.releaseTimeoutMs;
    if (config.sourceThresholds !== undefined) {
      this.sourceThresholds = config.sourceThresholds ? { ...config.sourceThresholds } : null;
    }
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

  evaluate(prediction, currentTime = performance.now(), options = {}) {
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

    const { label, confidence, margin } = prediction;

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

    // Hỗ trợ ngưỡng hiệu chỉnh riêng theo nguồn thực tế (ensemble-signnet-dtw / signnet-real / real-dtw)
    // trong khi vẫn giữ ngưỡng nền mặc định (0.65) và cho phép siết chặt hơn cho early-trigger partial predictions.
    const srcKey = prediction.isRealMatch && !prediction.source
      ? 'real-dtw'
      : prediction.source;
    const srcProfile = (this.sourceThresholds && srcKey && this.sourceThresholds[srcKey]) || null;
    const baseMinConfidence = srcProfile && srcProfile.minConfidence !== undefined
      ? srcProfile.minConfidence
      : this.minConfidence;
    const baseMinMargin = srcProfile && srcProfile.minMargin !== undefined
      ? srcProfile.minMargin
      : this.minMargin;

    const effectiveMinConfidence = options.minConfidence !== undefined
      ? Math.max(baseMinConfidence, options.minConfidence)
      : baseMinConfidence;
    const effectiveMinMargin = options.minMargin !== undefined
      ? Math.max(baseMinMargin, options.minMargin)
      : baseMinMargin;

    // 1. Kiểm tra độ tin cậy và biên độ khoảng cách (Margin)
    if (confidence < effectiveMinConfidence) {
      return { pass: false, reason: 'low_confidence', confidence };
    }

    if (margin !== undefined && margin < effectiveMinMargin) {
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
