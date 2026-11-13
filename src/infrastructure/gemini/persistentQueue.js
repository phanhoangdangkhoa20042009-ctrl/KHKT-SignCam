/**
 * Persistent Offline Queue cho Gemini Orchestrator
 * Lưu trữ các yêu cầu phân tích/học máy khi mất kết nối mạng, tự động đồng bộ khi online trở lại
 */

export class PersistentQueue {
  /**
   * @param {Object} options
   * @param {string} [options.storageKey='signcam_gemini_queue']
   * @param {number} [options.maxSize=100]
   */
  constructor(options = {}) {
    this.storageKey = options.storageKey ?? 'signcam_gemini_queue';
    this.maxSize = options.maxSize ?? 100;
    this.queue = this._load();
  }

  _load() {
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(this.storageKey);
        if (raw) return JSON.parse(raw);
      } catch {
        // Fallback to in-memory
      }
    }
    return [];
  }

  _save() {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(this.queue));
      } catch {
        // Ignored
      }
    }
  }

  enqueue(item) {
    if (this.queue.length >= this.maxSize) {
      this.queue.shift(); // Loại bỏ phần tử cũ nhất nếu đầy
    }
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      timestamp: Date.now(),
      data: item
    };
    this.queue.push(entry);
    this._save();
    return entry.id;
  }

  dequeue() {
    if (this.queue.length === 0) return null;
    const item = this.queue.shift();
    this._save();
    return item;
  }

  peek() {
    return this.queue.length > 0 ? this.queue[0] : null;
  }

  get length() {
    return this.queue.length;
  }

  clear() {
    this.queue = [];
    this._save();
  }
}
