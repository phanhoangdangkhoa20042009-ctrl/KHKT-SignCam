/**
 * Sliding Window Rate Limiter
 * Bảo vệ quota API Google AI Studio / Gemini, chống lỗi HTTP 429 Too Many Requests
 */

export class SlidingRateLimiter {
  /**
   * @param {Object} options
   * @param {number} [options.maxRequests=15] - Số request tối đa trong cửa sổ
   * @param {number} [options.windowMs=60000] - Chiều dài cửa sổ trượt (mặc định 60 giây)
   */
  constructor(options = {}) {
    this.maxRequests = options.maxRequests ?? 15;
    this.windowMs = options.windowMs ?? 60000;
    this.timestamps = [];
  }

  /**
   * Dọn dẹp các mốc thời gian ngoài cửa sổ trượt
   * @private
   */
  _cleanup(now = Date.now()) {
    const cutoff = now - this.windowMs;
    while (this.timestamps.length > 0 && this.timestamps[0] <= cutoff) {
      this.timestamps.shift();
    }
  }

  /**
   * Thử yêu cầu cấp phép thực hiện request
   * @returns {boolean}
   */
  tryAcquire() {
    const now = Date.now();
    this._cleanup(now);

    if (this.timestamps.length < this.maxRequests) {
      this.timestamps.push(now);
      return true;
    }
    return false;
  }

  /**
   * Tính toán thời gian (ms) cần phải chờ trước khi request tiếp theo được phép thực thi
   * @returns {number}
   */
  getWaitTimeMs() {
    const now = Date.now();
    this._cleanup(now);

    if (this.timestamps.length < this.maxRequests) {
      return 0;
    }

    const oldest = this.timestamps[0];
    const waitTime = oldest + this.windowMs - now;
    return Math.max(0, waitTime);
  }

  reset() {
    this.timestamps = [];
  }
}
