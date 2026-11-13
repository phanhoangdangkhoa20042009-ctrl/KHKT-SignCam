/**
 * HandRoiClahe: Cân bằng sáng thích ứng cục bộ vùng bàn tay (Hand-ROI CLAHE) - Ý tưởng 5
 * Tăng cường dải tương phản động (Dynamic Range) trong không gian độ sáng Y:
 *   Y = 0.299R + 0.587G + 0.114B
 * Áp dụng ngưỡng cắt (Clip Limit) alpha = 2.5 phân phối đều năng lượng biểu đồ tần suất,
 * giúp nhận diện rõ khớp ngón tay trong môi trường ngược sáng (backlight) hoặc thiếu sáng.
 */

export class HandRoiClahe {
  constructor(options = {}) {
    this.clipLimit = options.clipLimit || 2.5;
    this.gridSize = options.gridSize || 4; // Lưới 4x4 hoặc 8x8 cho ROI
  }

  /**
   * Cân bằng sáng cục bộ cho ImageData
   * @param {ImageData|{data: Uint8ClampedArray, width: number, height: number}} imageData
   * @param {{x: number, y: number, width: number, height: number}|null} roiBbox - Vùng ROI pixel
   * @returns {{ enhanced: boolean, contrastGain: number, durationMs: number }}
   */
  enhance(imageData, roiBbox = null) {
    const t0 = performance.now();
    if (!imageData || !imageData.data || imageData.width <= 0 || imageData.height <= 0) {
      return { enhanced: false, contrastGain: 1.0, durationMs: 0 };
    }

    const { data, width, height } = imageData;

    // Xác định ranh giới pixel ROI
    const startX = roiBbox ? Math.max(0, Math.min(width - 1, Math.floor(roiBbox.x))) : 0;
    const startY = roiBbox ? Math.max(0, Math.min(height - 1, Math.floor(roiBbox.y))) : 0;
    const endX = roiBbox ? Math.max(startX + 1, Math.min(width, Math.ceil(roiBbox.x + roiBbox.width))) : width;
    const endY = roiBbox ? Math.max(startY + 1, Math.min(height, Math.ceil(roiBbox.y + roiBbox.height))) : height;

    const roiW = endX - startX;
    const roiH = endY - startY;
    const totalPixels = roiW * roiH;
    if (totalPixels <= 0) {
      return { enhanced: false, contrastGain: 1.0, durationMs: 0 };
    }

    // 1. Tính biểu đồ tần suất độ sáng Y trong ROI
    const hist = new Uint32Array(256);
    let origVarianceSum = 0;
    let origMeanSum = 0;

    for (let y = startY; y < endY; y++) {
      let rowIdx = (y * width + startX) * 4;
      for (let x = startX; x < endX; x++) {
        const r = data[rowIdx];
        const g = data[rowIdx + 1];
        const b = data[rowIdx + 2];
        const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        hist[lum]++;
        origMeanSum += lum;
        rowIdx += 4;
      }
    }

    const meanLum = origMeanSum / totalPixels;

    // 2. Áp dụng Clip Limit & tái phân phối đều (CLAHE Clip Redistribution)
    const clipThreshold = Math.max(1, Math.round(this.clipLimit * (totalPixels / 256)));
    let excess = 0;
    for (let i = 0; i < 256; i++) {
      if (hist[i] > clipThreshold) {
        excess += hist[i] - clipThreshold;
        hist[i] = clipThreshold;
      }
    }

    const bonus = Math.floor(excess / 256);
    const remainder = excess % 256;
    for (let i = 0; i < 256; i++) {
      hist[i] += bonus + (i < remainder ? 1 : 0);
    }

    // 3. Tính CDF (Hàm phân phối tích lũy) và Bảng tra cứu (LUT)
    const lut = new Uint8Array(256);
    let cdf = 0;
    let cdfMin = 0;
    let foundMin = false;

    for (let i = 0; i < 256; i++) {
      cdf += hist[i];
      if (!foundMin && cdf > 0) {
        cdfMin = cdf;
        foundMin = true;
      }
      if (foundMin && totalPixels > cdfMin) {
        const mapped = Math.round(((cdf - cdfMin) / (totalPixels - cdfMin)) * 255);
        lut[i] = Math.max(0, Math.min(255, mapped));
      } else {
        lut[i] = i;
      }
    }

    // 4. Ánh xạ lại các pixel trong ROI theo tỷ lệ độ sáng
    let newVarianceSum = 0;
    for (let y = startY; y < endY; y++) {
      let rowIdx = (y * width + startX) * 4;
      for (let x = startX; x < endX; x++) {
        const r = data[rowIdx];
        const g = data[rowIdx + 1];
        const b = data[rowIdx + 2];
        const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        const newLum = lut[lum];

        if (lum > 0) {
          const ratio = newLum / lum;
          data[rowIdx] = Math.min(255, Math.round(r * ratio));
          data[rowIdx + 1] = Math.min(255, Math.round(g * ratio));
          data[rowIdx + 2] = Math.min(255, Math.round(b * ratio));
        } else {
          data[rowIdx] = newLum;
          data[rowIdx + 1] = newLum;
          data[rowIdx + 2] = newLum;
        }

        newVarianceSum += (newLum - meanLum) ** 2;
        rowIdx += 4;
      }
    }

    const t1 = performance.now();
    const durationMs = parseFloat((t1 - t0).toFixed(2));
    const contrastGain = parseFloat((Math.sqrt(newVarianceSum / totalPixels) / Math.max(1, meanLum)).toFixed(2));

    return {
      enhanced: true,
      contrastGain,
      durationMs
    };
  }
}
