/**
 * Cấu hình Quản lý Gemini 3.8 Flash / Gemini Multimodal Brain
 * Đảm bảo an toàn API Key, hỗ trợ cơ chế Offline Capable, kiểm soát timeout và số lần thử lại
 */

export class GeminiConfig {
  /**
   * @param {Object} options
   * @param {string} [options.apiKey] - Google AI Studio API key
   * @param {string} [options.model='gemini-2.5-flash'] - Tên model Gemini (hỗ trợ gemini-3.8-flash)
   * @param {number} [options.timeoutMs=25000] - Timeout kết nối (ms)
   * @param {number} [options.maxRetries=3] - Số lần thử lại tối đa khi lỗi mạng
   * @param {number} [options.rpmLimit=30] - Giới hạn số request mỗi phút (RPM)
   */
  constructor(options = {}) {
    // Tìm API key từ options, process.env hoặc import.meta.env
    this.apiKey = options.apiKey || this._resolveApiKey();
    this.model = options.model || 'gemini-2.5-flash';
    this.timeoutMs = options.timeoutMs ?? 25000;
    this.maxRetries = options.maxRetries ?? 3;
    this.rpmLimit = options.rpmLimit ?? 30;
    this.temperature = options.temperature ?? 0.2; // Nhiệt độ thấp cho tác vụ dịch thuật & thị giác chính xác
  }

  get isOnlineCapable() {
    return Boolean(this.apiKey && typeof this.apiKey === 'string' && this.apiKey.trim().length >= 8);
  }

  /**
   * Tự động trích xuất API key từ các nguồn môi trường
   * @private
   */
  _resolveApiKey() {
    if (typeof process !== 'undefined' && process.env) {
      if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
      if (process.env.VITE_GEMINI_API_KEY) return process.env.VITE_GEMINI_API_KEY;
      if (process.env.GOOGLE_API_KEY) return process.env.GOOGLE_API_KEY;
    }
    // Hỗ trợ browser / Vite environment
    if (typeof window !== 'undefined' && window.__GEMINI_API_KEY__) {
      return window.__GEMINI_API_KEY__;
    }
    return '';
  }

  /**
   * Xuất cấu hình an toàn (che giấu API Key để in log hoặc hiển thị UI)
   */
  toSafeJSON() {
    let apiKeyMasked = 'NOT_SET';
    if (this.apiKey) {
      const len = this.apiKey.length;
      apiKeyMasked = len > 8 
        ? `${this.apiKey.slice(0, 4)}...${this.apiKey.slice(len - 4)}`
        : '***';
    }

    return {
      model: this.model,
      timeoutMs: this.timeoutMs,
      maxRetries: this.maxRetries,
      rpmLimit: this.rpmLimit,
      isOnlineCapable: this.isOnlineCapable,
      apiKeyMasked
    };
  }
}
