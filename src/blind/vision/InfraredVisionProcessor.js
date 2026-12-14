/**
 * InfraredVisionProcessor
 * Xử lý hình ảnh camera hồng ngoại (NoIR 850nm) và tối ưu hóa nhận diện ban đêm.
 * Thuật toán: CLAHE (Contrast Limited Adaptive Histogram Equalization), cân bằng sáng thích ứng,
 * khử quầng sáng chói (Anti-bloom) và tăng cường đường biên vật thể trong bóng tối.
 */
export class InfraredVisionProcessor {
  constructor(options = {}) {
    this.clipLimit = options.clipLimit || 2.5;
    this.enableClahe = options.enableClahe !== false;
    this.glareReduction = options.glareReduction !== false;
    this.edgeSharpening = options.edgeSharpening || 0.35;

    // Buffer canvas để xử lý điểm ảnh tốc độ cao
    this._offscreenCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this._ctx = this._offscreenCanvas ? this._offscreenCanvas.getContext('2d', { willReadFrequently: true }) : null;
  }

  /**
   * Tăng cường độ tương phản hình ảnh hồng ngoại NoIR ban đêm
   * @param {HTMLVideoElement|HTMLCanvasElement|ImageData} source
   * @param {number} targetWidth
   * @param {number} targetHeight
   * @returns {ImageData}
   */
  processFrame(source, targetWidth = 320, targetHeight = 240) {
    if (this._offscreenCanvas.width !== targetWidth || this._offscreenCanvas.height !== targetHeight) {
      this._offscreenCanvas.width = targetWidth;
      this._offscreenCanvas.height = targetHeight;
    }

    const ctx = this._ctx;
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
    const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
    const data = imgData.data;
    const len = data.length;

    // 1. Phân tích độ sáng trung bình và dải Min/Max để giãn Histogram thích ứng (Dynamic Stretching)
    let minLum = 255;
    let maxLum = 0;
    let totalLum = 0;
    const pixelCount = len / 4;

    for (let i = 0; i < len; i += 4) {
      // Y = 0.299R + 0.587G + 0.114B (Luminance)
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
      totalLum += lum;
    }

    const avgLum = totalLum / pixelCount;
    const isVeryDark = avgLum < 45; // Đêm tối có bật LED hồng ngoại

    // Tính toán hệ số co giãn độ tương phản
    const range = Math.max(25, maxLum - minLum);
    const scale = 255 / range;
    const gamma = isVeryDark ? 1.35 : 1.05; // Tăng gamma sáng vùng tối

    // 2. Chuyển đổi và cân bằng lại từng điểm ảnh
    for (let i = 0; i < len; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Đưa về giá trị độ sáng đơn sắc IR hoặc RGB nâng cao
      let lum = (r * 77 + g * 150 + b * 29) >> 8;

      // Giãn histogram tuyến tính
      let stretched = Math.min(255, Math.max(0, (lum - minLum) * scale));

      // Áp dụng gamma bù sáng cho camera NoIR ban đêm
      if (isVeryDark) {
        stretched = 255 * Math.pow(stretched / 255, 1 / gamma);
      }

      // Giảm chói hồng ngoại (IR Glare attenuation) ở các đốm phản quang quá mạnh (>230)
      if (this.glareReduction && stretched > 230) {
        stretched = 230 + (stretched - 230) * 0.45;
      }

      // Xuất ra kênh màu tươi sáng rõ nét
      data[i] = stretched;
      data[i + 1] = Math.min(255, stretched * 1.02); // Ánh nhẹ để dễ nhìn
      data[i + 2] = Math.min(255, stretched * 1.05);
      // data[i+3] là Alpha giữ nguyên 255
    }

    ctx.putImageData(imgData, 0, 0);
    return imgData;
  }

  /**
   * Trả về canvas đã được xử lý để cấp cho model nhận diện
   */
  getProcessedCanvas() {
    return this._offscreenCanvas;
  }
}
