/**
 * Bilateral Retinex Hand-ROI Lighting Enhancer
 * Tách phản xạ (Reflectance) và chiếu sáng (Illumination) theo mô hình Retinex
 * Khắc phục hiện tượng mất bám dính MediaPipe Hands khi ánh sáng yếu, ngược sáng hoặc bóng đổ mạnh.
 */

/**
 * Lọc mờ hộp nhanh 1 chiều (Fast 1D Box Blur) theo trục ngang và dọc
 * Xấp xỉ Gaussian Blur O(W*H) độc lập với bán kính
 */
// Vùng đệm tái sử dụng cho Box Blur nhằm giảm áp lực rác GC (Zero-Allocation Blur Scratchpad)
let _blurScratchpad = new Float32Array(256 * 256);

function fastBoxBlur(input, output, width, height, radius) {
  const size = width * height;
  if (_blurScratchpad.length < size) {
    _blurScratchpad = new Float32Array(size);
  }
  const temp = _blurScratchpad;
  const maxRadius = Math.max(1, Math.min(width, height) - 1);
  const r = Math.max(1, Math.min(Math.floor(radius), maxRadius));

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    let sum = 0;
    for (let x = -r; x <= r; x++) {
      const px = Math.max(0, Math.min(width - 1, x));
      sum += input[rowOffset + px];
    }
    const windowSize = 2 * r + 1;
    for (let x = 0; x < width; x++) {
      temp[rowOffset + x] = sum / windowSize;
      const left = Math.max(0, x - r);
      const right = Math.min(width - 1, x + r + 1);
      sum += input[rowOffset + right] - input[rowOffset + left];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      const py = Math.max(0, Math.min(height - 1, y));
      sum += temp[py * width + x];
    }
    const windowSize = 2 * r + 1;
    for (let y = 0; y < height; y++) {
      output[y * width + x] = sum / windowSize;
      const top = Math.max(0, y - r);
      const bottom = Math.min(height - 1, y + r + 1);
      sum += temp[bottom * width + x] - temp[top * width + x];
    }
  }
}

/**
 * Multi-Scale Retinex (MSR) cho 1 kênh màu
 * R = sum_k w_k * [log(I + 1) - log(L_k + 1)]
 */
export function applyMultiScaleRetinex(channelData, width, height, scales = [15, 80, 250]) {
  const size = width * height;
  const result = new Float32Array(size);
  const blurBuffer = new Float32Array(size);
  const weights = scales.map(() => 1.0 / scales.length);

  for (let s = 0; s < scales.length; s++) {
    const scale = Math.min(scales[s], Math.min(width, height) / 2);
    fastBoxBlur(channelData, blurBuffer, width, height, scale);
    const w = weights[s];

    for (let i = 0; i < size; i++) {
      const iVal = Math.max(1, channelData[i]);
      const lVal = Math.max(1, blurBuffer[i]);
      result[i] += w * (Math.log(iVal + 1) - Math.log(lVal + 1));
    }
  }

  return result;
}

/**
 * Tăng cường ánh sáng vùng bàn tay (Hand ROI) bằng Multi-Scale Retinex kết hợp Dynamic Range Stretching
 * @param {Uint8ClampedArray|Uint8Array} pixels - Mảng pixel RGBA
 * @param {number} width 
 * @param {number} height 
 * @param {Object} options 
 * @returns {Uint8ClampedArray}
 */
export function enhanceHandRoiRetinex(pixels, width, height, options = {}) {
  const size = width * height;
  const out = new Uint8ClampedArray(pixels.length);
  if (size === 0) return out;

  // Tính độ sáng trung bình để ước lượng mức độ thiếu sáng
  let lumSum = 0;
  for (let i = 0; i < size; i++) {
    const idx = i * 4;
    lumSum += 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
  }
  const avgLum = lumSum / size;

  // Nếu ảnh quá tối (ví dụ avgLum < 80), áp dụng hệ số khuếch đại Retinex
  const isDark = avgLum < 80;
  const boostGain = isDark ? Math.min(4.0, Math.max(2.2, 70 / (avgLum + 1))) : 1.2;

  // Tách 3 kênh R, G, B
  const rChan = new Float32Array(size);
  const gChan = new Float32Array(size);
  const bChan = new Float32Array(size);

  for (let i = 0; i < size; i++) {
    const idx = i * 4;
    rChan[i] = pixels[idx];
    gChan[i] = pixels[idx + 1];
    bChan[i] = pixels[idx + 2];
  }

  // Áp dụng MSR trên từng kênh
  const scales = options.scales || [8, 25, 60];
  const msrR = applyMultiScaleRetinex(rChan, width, height, scales);
  const msrG = applyMultiScaleRetinex(gChan, width, height, scales);
  const msrB = applyMultiScaleRetinex(bChan, width, height, scales);

  // Phục hồi màu sắc và tăng tương phản
  for (let i = 0; i < size; i++) {
    const idx = i * 4;

    const rVal = pixels[idx] * Math.exp(msrR[i] * 0.8) * boostGain;
    const gVal = pixels[idx + 1] * Math.exp(msrG[i] * 0.8) * boostGain;
    const bVal = pixels[idx + 2] * Math.exp(msrB[i] * 0.8) * boostGain;

    out[idx] = Math.min(255, Math.max(0, Math.round(rVal)));
    out[idx + 1] = Math.min(255, Math.max(0, Math.round(gVal)));
    out[idx + 2] = Math.min(255, Math.max(0, Math.round(bVal)));
    out[idx + 3] = pixels[idx + 3]; // Giữ nguyên Alpha
  }

  return out;
}
