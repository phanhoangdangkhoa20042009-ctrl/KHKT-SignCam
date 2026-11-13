/**
 * Semantic Cache cho Gemini Multimodal Queries
 * Ngăn chặn gọi API lặp lại với cùng một chuỗi cử chỉ hoặc câu hỏi, tiết kiệm token và triệt tiêu độ trễ
 */

export class SemanticCache {
  /**
   * @param {Object} options
   * @param {number} [options.maxEntries=250] - Số lượng bản ghi tối đa
   * @param {number} [options.ttlMs=300000] - Thời gian sống của cache (mặc định 5 phút)
   */
  constructor(options = {}) {
    this.maxEntries = options.maxEntries ?? 250;
    this.ttlMs = options.ttlMs ?? 300000;
    this.cache = new Map();
    this.stats = {
      hits: 0,
      misses: 0
    };
  }

  /**
   * Chuẩn hóa khóa truy vấn
   * @param {string|Array} key
   * @returns {string}
   */
  _normalizeKey(key) {
    if (Array.isArray(key)) {
      return `vsl:[${key.join('|')}]`;
    }
    return String(key).trim().toLowerCase();
  }

  /**
   * Lấy dữ liệu từ cache
   * @param {string|Array} rawKey
   */
  get(rawKey) {
    const key = this._normalizeKey(rawKey);
    const entry = this.cache.get(key);

    if (!entry) {
      this.stats.misses++;
      return null;
    }

    const now = Date.now();
    if (now - entry.timestamp > this.ttlMs) {
      // Hết hạn TTL
      this.cache.delete(key);
      this.stats.misses++;
      return null;
    }

    // Cập nhật vị trí LRU (đưa lên cuối map)
    this.cache.delete(key);
    this.cache.set(key, { ...entry, lastAccessed: now });
    this.stats.hits++;
    return entry.value;
  }

  /**
   * Ghi dữ liệu vào cache
   * @param {string|Array} rawKey
   * @param {any} value
   */
  set(rawKey, value) {
    const key = this._normalizeKey(rawKey);
    const now = Date.now();

    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxEntries) {
      // Xóa bản ghi cũ nhất (phần tử đầu tiên của Map iterator)
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        this.cache.delete(oldestKey);
      }
    }

    this.cache.set(key, {
      value,
      timestamp: now,
      lastAccessed: now
    });
  }

  has(rawKey) {
    const key = this._normalizeKey(rawKey);
    const entry = this.cache.get(key);
    if (!entry) return false;
    if (Date.now() - entry.timestamp > this.ttlMs) {
      this.cache.delete(key);
      return false;
    }
    return true;
  }

  delete(rawKey) {
    const key = this._normalizeKey(rawKey);
    return this.cache.delete(key);
  }

  clear() {
    this.cache.clear();
    this.stats.hits = 0;
    this.stats.misses = 0;
  }

  getStats() {
    const total = this.stats.hits + this.stats.misses;
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      size: this.cache.size,
      hitRatio: total > 0 ? this.stats.hits / total : 0
    };
  }
}
