/**
 * FrameSource: Tối ưu hóa băng thông GPU và thời gian suy luận
 * - Co nhỏ khung hình xuống 256x192 giảm 6x lượng pixel so với 640x480.
 * - Đảm bảo timestamp gửi vào MediaPipe tăng nghiêm ngặt (Strictly Monotonic Increasing).
 */

import { RESOLUTION } from '../config/constants.js';
import { HandRoiClahe } from './claheEnhancer.js';
export { HandRoiClahe } from './claheEnhancer.js';

export class FrameSource {
  constructor(width = RESOLUTION.PROCESS_WIDTH, height = RESOLUTION.PROCESS_HEIGHT) {
    this.width = width;
    this.height = height;
    this.canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.canvas) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    } else {
      this.ctx = null;
    }
    this.lastTimestamp = -1;
    this.clahe = new HandRoiClahe({ clipLimit: 2.5 });
  }

  prepare(sourceElement, rawTimestamp = performance.now()) {
    const ts = (typeof rawTimestamp === 'number' && !isNaN(rawTimestamp)) ? rawTimestamp : performance.now();
    const validTs = Math.max(Math.round(ts), this.lastTimestamp + 1);
    this.lastTimestamp = validTs;

    if (this.ctx && sourceElement) {
      // Vẽ lên canvas kích thước tối ưu
      this.ctx.drawImage(sourceElement, 0, 0, this.width, this.height);
    }
    return {
      element: this.canvas,
      timestamp: validTs
    };
  }

  /**
   * Cân bằng sáng thích ứng cục bộ cho ROI bàn tay (Task 1.5 - Ý tưởng 5)
   */
  enhanceRoi(roiBbox) {
    if (!this.ctx) return null;
    try {
      const imgData = this.ctx.getImageData(0, 0, this.width, this.height);
      const res = this.clahe.enhance(imgData, roiBbox);
      this.ctx.putImageData(imgData, 0, 0);
      return res;
    } catch {
      return null;
    }
  }

  reset() {
    this.lastTimestamp = -1;
  }
}
