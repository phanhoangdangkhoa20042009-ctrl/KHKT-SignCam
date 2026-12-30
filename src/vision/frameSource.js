/**
 * FrameSource: Tối ưu hóa băng thông GPU và thời gian suy luận
 * - Chuẩn hóa khung hình về 480x360 (RESOLUTION.PROCESS_WIDTH x PROCESS_HEIGHT) cân bằng độ nét ngón tay và tốc độ GPU.
 * - Đảm bảo timestamp gửi vào MediaPipe tăng nghiêm ngặt (Strictly Monotonic Increasing).
 */

import { RESOLUTION } from '../config/constants.js';
import { HandRoiClahe } from './claheEnhancer.js';
export { HandRoiClahe } from './claheEnhancer.js';

export const ADAPTIVE_RESOLUTIONS = {
  OPTIMAL: { width: RESOLUTION.PROCESS_WIDTH, height: RESOLUTION.PROCESS_HEIGHT },
  THROTTLED: { width: 320, height: 240 },
  CRITICAL_CONSERVE: { width: 256, height: 192 }
};

export function getAdaptiveResolutionForBudget(budgetState) {
  return ADAPTIVE_RESOLUTIONS[budgetState] || ADAPTIVE_RESOLUTIONS.OPTIMAL;
}

export class FrameSource {
  constructor(width = RESOLUTION.PROCESS_WIDTH, height = RESOLUTION.PROCESS_HEIGHT) {
    this.width = width;
    this.height = height;
    this.canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.canvas) {
      this.canvas.width = width;
      this.canvas.height = height;
      // Keep hot-path canvas GPU-resident so drawImage() + WebGL MediaPipe avoids CPU readback stalls
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: false, alpha: false });
    } else {
      this.ctx = null;
    }
    this._readbackCanvas = null;
    this._readbackCtx = null;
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
   * Dùng canvas readback phụ (lazy) để không làm hạ cấp canvas hot-path xuống software CPU.
   */
  enhanceRoi(roiBbox) {
    if (!this.ctx || !this.canvas) return null;
    try {
      if (!this._readbackCtx && typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const rbCanvas = document.createElement('canvas');
        rbCanvas.width = this.width;
        rbCanvas.height = this.height;
        const rbCtx = rbCanvas.getContext('2d', { willReadFrequently: true, alpha: false });
        if (rbCtx && typeof rbCtx.getImageData === 'function') {
          this._readbackCanvas = rbCanvas;
          this._readbackCtx = rbCtx;
        }
      }

      if (this._readbackCtx && this._readbackCanvas) {
        this._readbackCtx.drawImage(this.canvas, 0, 0, this.width, this.height);
        const imgData = this._readbackCtx.getImageData(0, 0, this.width, this.height);
        const res = this.clahe.enhance(imgData, roiBbox);
        this._readbackCtx.putImageData(imgData, 0, 0);
        this.ctx.drawImage(this._readbackCanvas, 0, 0, this.width, this.height);
        return res;
      }

      const imgData = this.ctx.getImageData(0, 0, this.width, this.height);
      const res = this.clahe.enhance(imgData, roiBbox);
      this.ctx.putImageData(imgData, 0, 0);
      return res;
    } catch {
      return null;
    }
  }

  setTargetResolution(width, height) {
    const nextW = Math.max(1, Math.round(Number(width) || RESOLUTION.PROCESS_WIDTH));
    const nextH = Math.max(1, Math.round(Number(height) || RESOLUTION.PROCESS_HEIGHT));
    if (this.width === nextW && this.height === nextH) return false;
    this.width = nextW;
    this.height = nextH;
    if (this.canvas) {
      if (this.canvas.width !== nextW) this.canvas.width = nextW;
      if (this.canvas.height !== nextH) this.canvas.height = nextH;
    }
    if (this._readbackCanvas) {
      if (this._readbackCanvas.width !== nextW) this._readbackCanvas.width = nextW;
      if (this._readbackCanvas.height !== nextH) this._readbackCanvas.height = nextH;
    }
    return true;
  }

  getTargetResolution() {
    return { width: this.width, height: this.height };
  }

  reset() {
    this.lastTimestamp = -1;
  }
}
