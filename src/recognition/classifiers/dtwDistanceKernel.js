/**
 * DTW Distance Kernel — Frame distance, direction extraction, flat sequence packing,
 * and covariance-weighted distance with directional cosine penalty.
 */

export function frameDistance(v1, v2, options = {}) {
  const len = v1.length;
  if (len < 20) {
    let s = 0;
    for (let i = 0; i < len; i++) {
      const diff = v1[i] - v2[i];
      s += diff * diff;
    }
    return Math.sqrt(s);
  }

  // Khuếch đại vị trí không gian cánh tay/cơ thể (armWeight = 3.5):
  // Cân bằng trọng số giữa 20 chiều cánh tay và 138 chiều ngón tay,
  // đảm bảo cử chỉ ở cằm (y=0.25) và ngực (y=0.60) tách biệt rạch ròi ngay cả khi cùng thế tay.
  const armWeight = options.armWeight !== undefined ? options.armWeight : 3.5;
  const handWeight = options.handWeight !== undefined ? options.handWeight : 1.0;
  const interWeight = options.interWeight !== undefined ? options.interWeight : 1.5;

  // Phân rã vector 162 chiều thành 3 thành phần có trọng số độc lập (1 Math.sqrt thay vì 4):
  // 1. Arm & Body Location (indices 0..19)
  // 2. Hand Shape Morphology (indices 20..157)
  // 3. Inter-hand Relations (indices 158..len-1)
  let sArm = 0;
  if (armWeight !== 0) {
    for (let i = 0; i < 20; i++) {
      const diff = v1[i] - v2[i];
      sArm += diff * diff;
    }
  }

  let sHand = 0;
  const handEnd = len < 158 ? len : 158;
  if (handWeight !== 0) {
    for (let i = 20; i < handEnd; i++) {
      const diff = v1[i] - v2[i];
      sHand += diff * diff;
    }
  }

  let sInter = 0;
  if (interWeight !== 0) {
    for (let i = handEnd; i < len; i++) {
      const diff = v1[i] - v2[i];
      sInter += diff * diff;
    }
  }

  return Math.sqrt(
    armWeight * armWeight * sArm +
    handWeight * handWeight * sHand +
    interWeight * interWeight * sInter
  );
}

export const FEATURE_LAYOUTS = Object.freeze({
  POV: 'pov',
  OBSERVER: 'observer'
});

export function resolveDirectionIndices(featureLayout) {
  if (featureLayout === FEATURE_LAYOUTS.OBSERVER) {
    // Observer / Python 162-dim layout:
    // Left arm [0..9]: [5,6] = wristRel.xy (not stationary shoulder [1,2])
    // Right arm [10..19]: [15,16] = wristRel.xy (not stationary shoulder [11,12])
    return { leftX: 5, leftY: 6, rightX: 15, rightY: 16 };
  }
  // POV 162-dim layout (default for backward compatibility):
  // Left arm [0..9]: [1,2] = wrist.xy; Right arm [10..19]: [11,12] = wrist.xy
  return { leftX: 1, leftY: 2, rightX: 11, rightY: 12 };
}

/**
 * Trích xuất vector vận tốc có hướng giữa 2 frame liên tiếp
 * Hỗ trợ rõ ràng `featureLayout`:
 * - 'pov' (mặc định): dùng tọa độ cổ tay [1,2] (trái) / [11,12] (phải)
 * - 'observer': dùng tọa độ cổ tay tương đối wristRel [5,6] (trái) / [15,16] (phải) thay vì vai đứng yên
 */
export function extractDirectionVector(currFrame, prevFrame, options = {}) {
  if (!currFrame || !prevFrame) return { dx: 0, dy: 0, mag: 0 };

  let xIdx = 0;
  let yIdx = 1;

  if (currFrame.length >= 20) {
    const featureLayout = typeof options === 'string'
      ? options
      : (options && options.featureLayout) || FEATURE_LAYOUTS.POV;
    const { leftX, leftY, rightX, rightY } = resolveDirectionIndices(featureLayout);
    const rightPresence = currFrame[10] || 0;
    if (rightPresence > 0.5) {
      xIdx = rightX;
      yIdx = rightY;
    } else {
      xIdx = leftX;
      yIdx = leftY;
    }
  }

  const dx = (currFrame[xIdx] || 0) - (prevFrame[xIdx] || 0);
  const dy = (currFrame[yIdx] || 0) - (prevFrame[yIdx] || 0);
  const mag = Math.sqrt(dx * dx + dy * dy);

  return { dx, dy, mag };
}

// Bitmask flags for exact non-zero block skipping on 162-dim VSL vectors
export const NZ_LEFT_ARM = 1;    // [0..9]
export const NZ_RIGHT_ARM = 2;   // [10..19]
export const NZ_LEFT_HAND = 4;   // [20..88]
export const NZ_RIGHT_HAND = 8;  // [89..157]
export const NZ_INTER = 16;      // [158..dim-1]
export const NZ_ALL = 31;

/**
 * Điền dữ liệu chuỗi phẳng Float32Array(T * dim), mảng vận tốc hướng phẳng Float32Array(T * 3),
 * và trả về bitmask các block thực sự có giá trị khác 0 (để bỏ qua block toàn 0 chính xác 100%).
 */
export function fillFlatSequenceAndDirs(sequence, flatOut, dirsOut, len, dim, featureLayout = FEATURE_LAYOUTS.POV) {
  let nzMask = dim >= 20 ? 0 : NZ_ALL;

  for (let t = 0; t < len; t++) {
    const frame = sequence[t];
    const off = t * dim;
    if (frame instanceof Float32Array) {
      flatOut.set(frame, off);
    } else {
      for (let d = 0; d < dim; d++) {
        flatOut[off + d] = frame[d];
      }
    }

    if (dim >= 20 && nzMask !== NZ_ALL) {
      if ((nzMask & NZ_LEFT_ARM) === 0) {
        for (let d = 0; d < 10; d++) { if (flatOut[off + d] !== 0) { nzMask |= NZ_LEFT_ARM; break; } }
      }
      if ((nzMask & NZ_RIGHT_ARM) === 0) {
        for (let d = 10; d < 20; d++) { if (flatOut[off + d] !== 0) { nzMask |= NZ_RIGHT_ARM; break; } }
      }
      if ((nzMask & NZ_LEFT_HAND) === 0) {
        const lhEnd = dim < 89 ? dim : 89;
        for (let d = 20; d < lhEnd; d++) { if (flatOut[off + d] !== 0) { nzMask |= NZ_LEFT_HAND; break; } }
      }
      if ((nzMask & NZ_RIGHT_HAND) === 0 && dim > 89) {
        const rhEnd = dim < 158 ? dim : 158;
        for (let d = 89; d < rhEnd; d++) { if (flatOut[off + d] !== 0) { nzMask |= NZ_RIGHT_HAND; break; } }
      }
      if ((nzMask & NZ_INTER) === 0 && dim > 158) {
        for (let d = 158; d < dim; d++) { if (flatOut[off + d] !== 0) { nzMask |= NZ_INTER; break; } }
      }
    }
  }

  dirsOut[0] = 0;
  dirsOut[1] = 0;
  dirsOut[2] = 0;

  if (dim >= 20) {
    const { leftX, leftY, rightX, rightY } = resolveDirectionIndices(featureLayout);
    for (let t = 1; t < len; t++) {
      const currOff = t * dim;
      const prevOff = currOff - dim;
      let xIdx, yIdx;
      if (flatOut[currOff + 10] > 0.5) {
        xIdx = rightX;
        yIdx = rightY;
      } else {
        xIdx = leftX;
        yIdx = leftY;
      }
      const dx = flatOut[currOff + xIdx] - flatOut[prevOff + xIdx];
      const dy = flatOut[currOff + yIdx] - flatOut[prevOff + yIdx];
      const dOff = t * 3;
      dirsOut[dOff] = dx;
      dirsOut[dOff + 1] = dy;
      dirsOut[dOff + 2] = Math.sqrt(dx * dx + dy * dy);
    }
  } else {
    for (let t = 1; t < len; t++) {
      const currOff = t * dim;
      const prevOff = currOff - dim;
      const dx = dim > 0 ? (flatOut[currOff] - flatOut[prevOff]) : 0;
      const dy = dim > 1 ? (flatOut[currOff + 1] - flatOut[prevOff + 1]) : 0;
      const dOff = t * 3;
      dirsOut[dOff] = dx;
      dirsOut[dOff + 1] = dy;
      dirsOut[dOff + 2] = Math.sqrt(dx * dx + dy * dy);
    }
  }

  return nzMask;
}

/**
 * Tính khoảng cách đặc trưng có trọng số thích ứng theo ma trận phương sai (Covariance Weighting)
 * và phạt nặng góc chuyển động ngược pha (Directional Cosine Penalty).
 */
export function computeCovarianceWeightedDistance(v1, v2, varianceWeights = null, dirA = null, dirB = null, options = {}) {
  const len = Math.min(v1.length, v2.length);
  let s = 0;
  if (varianceWeights && varianceWeights.length >= len) {
    for (let i = 0; i < len; i++) {
      const diff = v1[i] - v2[i];
      const w = varianceWeights[i];
      s += (w * diff) ** 2;
    }
  } else {
    for (let i = 0; i < len; i++) {
      const diff = v1[i] - v2[i];
      s += diff * diff;
    }
  }
  let dist = Math.sqrt(s);

  // Phạt theo hướng chuyển động (Directional Cosine Penalty)
  const directionWeight = options.directionWeight !== undefined ? options.directionWeight : 0.65;
  if (dirA && dirB && dirA.mag > 0.005 && dirB.mag > 0.005 && directionWeight > 0) {
    const dot = dirA.dx * dirB.dx + dirA.dy * dirB.dy;
    const cosSim = dot / (dirA.mag * dirB.mag + 1e-6);
    if (cosSim < 0.3) {
      dist += (1 - cosSim) * directionWeight * 1.5;
    }
  }

  return dist;
}
