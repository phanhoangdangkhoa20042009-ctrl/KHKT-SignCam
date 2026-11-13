/**
 * CircularRingBuffer: Bộ đệm xoay vòng không cấp phát bộ nhớ (Zero-Allocation Ring Buffer)
 * Giữ nguyên mảng cố định Shared TypedArray trong bộ nhớ, loại bỏ 100% việc tạo object mới
 * trong vòng lặp 60 FPS, ngăn chặn hiện tượng khựng khung hình do Garbage Collection (GC Jank).
 */

export class CircularRingBuffer {
  /**
   * @param {number} capacity - Số lượng frame tối đa lưu trữ (ví dụ: 35 timesteps)
   * @param {number} frameDim - Số chiều của mỗi frame (ví dụ: 162 chiều)
   */
  constructor(capacity = 35, frameDim = 162) {
    this.capacity = capacity;
    this.frameDim = frameDim;
    this._size = 0;
    this.headIndex = 0; // Vị trí ghi tiếp theo

    // Khởi tạo vùng đệm bộ nhớ phẳng đơn nhất (Contiguous Float32Array Buffer)
    this.buffer = new Float32Array(capacity * frameDim);

    // Tạo sẵn các view con (Zero-allocation views) trỏ trực tiếp vào buffer
    this.frames = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      this.frames[i] = new Float32Array(this.buffer.buffer, i * frameDim * Float32Array.BYTES_PER_ELEMENT, frameDim);
    }
  }

  get size() {
    return this._size;
  }

  get isFull() {
    return this._size >= this.capacity;
  }

  /**
   * Đẩy 1 frame đặc trưng mới vào vòng xoay
   * Sao chép trực tiếp vào vùng đệm có sẵn (Zero allocation)
   * @param {ArrayLike<number>} frameData 
   */
  push(frameData) {
    const targetView = this.frames[this.headIndex];
    if (frameData.length <= this.frameDim) {
      targetView.set(frameData);
    } else {
      for (let i = 0; i < this.frameDim; i++) {
        targetView[i] = frameData[i];
      }
    }

    this.headIndex = (this.headIndex + 1) % this.capacity;
    if (this._size < this.capacity) {
      this._size++;
    }
  }

  /**
   * Lấy danh sách các frame theo đúng thứ tự thời gian từ cũ nhất đến mới nhất
   * @returns {Float32Array[]}
   */
  toArray() {
    if (this._size === 0) return [];

    const result = new Array(this._size);
    if (!this.isFull) {
      for (let i = 0; i < this._size; i++) {
        result[i] = this.frames[i];
      }
    } else {
      // Khi đã đầy: phần tử cũ nhất nằm ngay tại headIndex
      for (let i = 0; i < this.capacity; i++) {
        const ringIdx = (this.headIndex + i) % this.capacity;
        result[i] = this.frames[ringIdx];
      }
    }

    return result;
  }

  /**
   * Duyệt tuần tự các frame theo thời gian mà KHÔNG cấp phát bất kỳ mảng nào (Zero-GC Iterator)
   * @param {function(Float32Array, number): void} callback
   */
  forEach(callback) {
    if (this._size === 0 || typeof callback !== 'function') return;
    const start = this.isFull ? this.headIndex : 0;
    for (let i = 0; i < this._size; i++) {
      const idx = (start + i) % this.capacity;
      callback(this.frames[idx], i);
    }
  }

  /**
   * Sao chép tham chiếu các frame theo thứ tự thời gian vào một mảng có sẵn (Zero-Allocation Copy)
   * @param {Array<Float32Array>} targetArray - Mảng đích được cấp phát trước bởi caller
   * @returns {number} Số frame thực tế được sao chép
   */
  copyInto(targetArray) {
    if (this._size === 0 || !targetArray) return 0;
    const start = this.isFull ? this.headIndex : 0;
    const count = Math.min(this._size, targetArray.length);
    for (let i = 0; i < count; i++) {
      const idx = (start + i) % this.capacity;
      targetArray[i] = this.frames[idx];
    }
    return count;
  }

  /**
   * Đặt lại bộ đệm về rỗng mà KHÔNG giải phóng hay cấp phát lại bộ nhớ
   */
  clear() {
    this._size = 0;
    this.headIndex = 0;
  }
}
