/**
 * Dynamic Time Warping (DTW) Classifier với Cây Phân Cấp (Hierarchical Clustering)
 * - Tầng 1: Lọc nhanh ứng viên theo hình thái bàn tay (Hand Shape Cluster: Open Palm, Fist, Pinch, V-Shape, Two-Handed...)
 * - Tầng 2: Căn chỉnh thời gian phi tuyến tính với dải Sakoe-Chiba (Sakoe-Chiba Banded DTW)
 * - Giảm chi phí tính toán từ O(N * L * W) xuống O((N/K) * L * W), giải quyết triệt để nghẽn khung hình khi kho mẫu đạt 200+ từ.
 * - Hỗ trợ Few-shot learning và chống phát nhầm bằng kiểm tra biên độ khoảng cách (Margin gating).
 */

import { SAKOE_CHIBA_BAND } from '../config/constants.js';
import { getSequenceCluster, classifyFeatureVectorShape, HandShapeClusters } from './clusters/handShapeCluster.js';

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

function resolveDirectionIndices(featureLayout) {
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
const NZ_LEFT_ARM = 1;    // [0..9]
const NZ_RIGHT_ARM = 2;   // [10..19]
const NZ_LEFT_HAND = 4;   // [20..88]
const NZ_RIGHT_HAND = 8;  // [89..157]
const NZ_INTER = 16;      // [158..dim-1]
const NZ_ALL = 31;

/**
 * Điền dữ liệu chuỗi phẳng Float32Array(T * dim), mảng vận tốc hướng phẳng Float32Array(T * 3),
 * và trả về bitmask các block thực sự có giá trị khác 0 (để bỏ qua block toàn 0 chính xác 100%).
 */
function fillFlatSequenceAndDirs(sequence, flatOut, dirsOut, len, dim, featureLayout = FEATURE_LAYOUTS.POV) {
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
 * Xây dựng bao trên/dưới (LB_Keogh envelopes) cho chuỗi truy vấn flatA theo dải Sakoe-Chiba `band`.
 * Bỏ qua các block toàn 0 của queryMask (chỉ fill 0 một lần) -> ~0.01ms mỗi predict().
 */
function buildKeoghEnvelopes(flatA, n, dim, band, envL, envU, queryMask = NZ_ALL) {
  const total = n * dim;
  if (dim >= 20 && queryMask !== NZ_ALL) {
    envL.fill(0, 0, total);
    envU.fill(0, 0, total);
    const hasLA = (queryMask & NZ_LEFT_ARM) !== 0;
    const hasRA = (queryMask & NZ_RIGHT_ARM) !== 0;
    const hasLH = (queryMask & NZ_LEFT_HAND) !== 0;
    const hasRH = (queryMask & NZ_RIGHT_HAND) !== 0;
    const hasInter = (queryMask & NZ_INTER) !== 0;
    const lhEnd = dim < 89 ? dim : 89;
    const rhEnd = dim < 158 ? dim : 158;

    for (let j = 0; j < n; j++) {
      const iStart = j - band > 0 ? j - band : 0;
      const iEnd = j + band < n - 1 ? j + band : n - 1;
      const jOff = j * dim;
      const firstOff = iStart * dim;

      if (hasLA) {
        for (let d = 0; d < 10; d++) { const v = flatA[firstOff + d]; envL[jOff + d] = v; envU[jOff + d] = v; }
        for (let i = iStart + 1; i <= iEnd; i++) {
          const iOff = i * dim;
          for (let d = 0; d < 10; d++) { const v = flatA[iOff + d]; if (v < envL[jOff + d]) envL[jOff + d] = v; if (v > envU[jOff + d]) envU[jOff + d] = v; }
        }
      }
      if (hasRA) {
        for (let d = 10; d < 20; d++) { const v = flatA[firstOff + d]; envL[jOff + d] = v; envU[jOff + d] = v; }
        for (let i = iStart + 1; i <= iEnd; i++) {
          const iOff = i * dim;
          for (let d = 10; d < 20; d++) { const v = flatA[iOff + d]; if (v < envL[jOff + d]) envL[jOff + d] = v; if (v > envU[jOff + d]) envU[jOff + d] = v; }
        }
      }
      if (hasLH) {
        for (let d = 20; d < lhEnd; d++) { const v = flatA[firstOff + d]; envL[jOff + d] = v; envU[jOff + d] = v; }
        for (let i = iStart + 1; i <= iEnd; i++) {
          const iOff = i * dim;
          for (let d = 20; d < lhEnd; d++) { const v = flatA[iOff + d]; if (v < envL[jOff + d]) envL[jOff + d] = v; if (v > envU[jOff + d]) envU[jOff + d] = v; }
        }
      }
      if (hasRH) {
        for (let d = 89; d < rhEnd; d++) { const v = flatA[firstOff + d]; envL[jOff + d] = v; envU[jOff + d] = v; }
        for (let i = iStart + 1; i <= iEnd; i++) {
          const iOff = i * dim;
          for (let d = 89; d < rhEnd; d++) { const v = flatA[iOff + d]; if (v < envL[jOff + d]) envL[jOff + d] = v; if (v > envU[jOff + d]) envU[jOff + d] = v; }
        }
      }
      if (hasInter) {
        for (let d = 158; d < dim; d++) { const v = flatA[firstOff + d]; envL[jOff + d] = v; envU[jOff + d] = v; }
        for (let i = iStart + 1; i <= iEnd; i++) {
          const iOff = i * dim;
          for (let d = 158; d < dim; d++) { const v = flatA[iOff + d]; if (v < envL[jOff + d]) envL[jOff + d] = v; if (v > envU[jOff + d]) envU[jOff + d] = v; }
        }
      }
    }
    return;
  }

  for (let j = 0; j < n; j++) {
    const iStart = j - band > 0 ? j - band : 0;
    const iEnd = j + band < n - 1 ? j + band : n - 1;
    const jOff = j * dim;
    const firstOff = iStart * dim;

    for (let d = 0; d < dim; d++) {
      const v = flatA[firstOff + d];
      envL[jOff + d] = v;
      envU[jOff + d] = v;
    }

    for (let i = iStart + 1; i <= iEnd; i++) {
      const iOff = i * dim;
      for (let d = 0; d < dim; d++) {
        const v = flatA[iOff + d];
        if (v < envL[jOff + d]) envL[jOff + d] = v;
        if (v > envU[jOff + d]) envU[jOff + d] = v;
      }
    }
  }
}

/**
 * Giai đoạn 1 cận dưới siêu nhanh (chỉ 10-20 chiều cánh tay có trọng số armWeight=3.5).
 * Luôn thỏa mãn: computeLbKeoghArm(...) <= computeLbKeogh(...) <= computeDtwFlat(...).
 */
function computeLbKeoghArm(envL, envU, flatB, n, m, dim, armW, activeMask) {
  if (dim < 20 || armW <= 0) return 0;
  const useLA = (activeMask & NZ_LEFT_ARM) !== 0;
  const useRA = (activeMask & NZ_RIGHT_ARM) !== 0;
  if (!useLA && !useRA) return 0;

  let lbSum = 0;
  for (let j = 0; j < m; j++) {
    const off = j * dim;
    let sArm = 0;
    if (useLA) {
      for (let k = 0; k < 10; k++) {
        const idx = off + k;
        const v = flatB[idx];
        const u = envU[idx];
        if (v > u) { const d = v - u; sArm += d * d; }
        else { const l = envL[idx]; if (v < l) { const d = l - v; sArm += d * d; } }
      }
    }
    if (useRA) {
      for (let k = 10; k < 20; k++) {
        const idx = off + k;
        const v = flatB[idx];
        const u = envU[idx];
        if (v > u) { const d = v - u; sArm += d * d; }
        else { const l = envL[idx]; if (v < l) { const d = l - v; sArm += d * d; } }
      }
    }
    if (sArm > 0) lbSum += Math.sqrt(sArm);
  }
  return (lbSum * armW) / (n + m);
}

/**
 * Cận dưới LB_Keogh đầy đủ 162 chiều chính xác 100% kèm early abandon theo maxRowCost.
 * Luôn thỏa mãn: computeLbKeogh(...) <= computeDtwFlat(...) với mọi đường đi warping hợp lệ.
 */
function computeLbKeogh(envL, envU, flatB, n, m, dim, armW2, handW2, interW2, activeMask, maxRowCost = Infinity) {
  let lbSum = 0;
  const checkAbandon = maxRowCost < Infinity;
  if (dim >= 20) {
    const useLeftArm = armW2 !== 0 && (activeMask & NZ_LEFT_ARM) !== 0;
    const useRightArm = armW2 !== 0 && (activeMask & NZ_RIGHT_ARM) !== 0;
    const useLeftHand = handW2 !== 0 && (activeMask & NZ_LEFT_HAND) !== 0;
    const useRightHand = handW2 !== 0 && (activeMask & NZ_RIGHT_HAND) !== 0;
    const useInter = interW2 !== 0 && (activeMask & NZ_INTER) !== 0;
    const lhEnd = dim < 89 ? dim : 89;
    const rhEnd = dim < 158 ? dim : 158;

    for (let j = 0; j < m; j++) {
      const off = j * dim;
      let sArm = 0;
      if (useLeftArm) {
        for (let k = 0; k < 10; k++) {
          const idx = off + k;
          const v = flatB[idx];
          const u = envU[idx];
          if (v > u) { const d = v - u; sArm += d * d; }
          else { const l = envL[idx]; if (v < l) { const d = l - v; sArm += d * d; } }
        }
      }
      if (useRightArm) {
        for (let k = 10; k < 20; k++) {
          const idx = off + k;
          const v = flatB[idx];
          const u = envU[idx];
          if (v > u) { const d = v - u; sArm += d * d; }
          else { const l = envL[idx]; if (v < l) { const d = l - v; sArm += d * d; } }
        }
      }

      let sHand = 0;
      if (useLeftHand) {
        for (let k = 20; k < lhEnd; k++) {
          const idx = off + k;
          const v = flatB[idx];
          const u = envU[idx];
          if (v > u) { const d = v - u; sHand += d * d; }
          else { const l = envL[idx]; if (v < l) { const d = l - v; sHand += d * d; } }
        }
      }
      if (useRightHand) {
        for (let k = 89; k < rhEnd; k++) {
          const idx = off + k;
          const v = flatB[idx];
          const u = envU[idx];
          if (v > u) { const d = v - u; sHand += d * d; }
          else { const l = envL[idx]; if (v < l) { const d = l - v; sHand += d * d; } }
        }
      }

      let sInter = 0;
      if (useInter) {
        for (let k = 158; k < dim; k++) {
          const idx = off + k;
          const v = flatB[idx];
          const u = envU[idx];
          if (v > u) { const d = v - u; sInter += d * d; }
          else { const l = envL[idx]; if (v < l) { const d = l - v; sInter += d * d; } }
        }
      }

      lbSum += Math.sqrt(armW2 * sArm + handW2 * sHand + interW2 * sInter);
      if (checkAbandon && lbSum > maxRowCost) return Infinity;
    }
  } else {
    for (let j = 0; j < m; j++) {
      const off = j * dim;
      let s = 0;
      for (let k = 0; k < dim; k++) {
        const idx = off + k;
        const v = flatB[idx];
        const u = envU[idx];
        if (v > u) { const d = v - u; s += d * d; }
        else { const l = envL[idx]; if (v < l) { const d = l - v; s += d * d; } }
      }
      lbSum += Math.sqrt(s);
      if (checkAbandon && lbSum > maxRowCost) return Infinity;
    }
  }
  return lbSum / (n + m);
}

/**
 * Sakoe-Chiba Banded DTW siêu tốc trên Float32Array phẳng + precomputed dirs + zero-block skipping + exact early abandon.
 * Không cấp phát bất kỳ object hay TypedArray nào trong vòng lặp.
 */
function computeDtwFlat(
  flatA, n, dirsA,
  flatB, m, dirsB,
  dim, band,
  armW2, handW2, interW2,
  directionWeight, maxRowCost,
  prevRow, currRow,
  activeMask = NZ_ALL
) {
  if (n === 0 || m === 0) return Infinity;
  const diffLen = n > m ? n - m : m - n;
  const effectiveBand = band > diffLen + 2 ? band : diffLen + 2;
  const hasDir = directionWeight > 0;
  const checkAbandon = maxRowCost < Infinity;

  prevRow.fill(Infinity, 0, m + 1);
  prevRow[0] = 0;

  if (dim >= 20) {
    const lhEnd = dim < 89 ? dim : 89;
    const rhEnd = dim < 158 ? dim : 158;
    const useLeftArm = armW2 !== 0 && (activeMask & NZ_LEFT_ARM) !== 0;
    const useRightArm = armW2 !== 0 && (activeMask & NZ_RIGHT_ARM) !== 0;
    const useLeftHand = handW2 !== 0 && (activeMask & NZ_LEFT_HAND) !== 0;
    const useRightHand = handW2 !== 0 && (activeMask & NZ_RIGHT_HAND) !== 0;
    const useInter = interW2 !== 0 && (activeMask & NZ_INTER) !== 0;

    for (let i = 1; i <= n; i++) {
      currRow.fill(Infinity, 0, m + 1);
      const jStart = i - effectiveBand > 1 ? i - effectiveBand : 1;
      const jEnd = i + effectiveBand < m ? i + effectiveBand : m;

      const aOff = (i - 1) * dim;
      const dAOff = (i - 1) * 3;
      const ax = dirsA[dAOff];
      const ay = dirsA[dAOff + 1];
      const aMag = dirsA[dAOff + 2];

      let rowMin = Infinity;

      for (let j = jStart; j <= jEnd; j++) {
        const bOff = (j - 1) * dim;

        let sArm = 0;
        if (useLeftArm) {
          for (let k = 0; k < 10; k++) {
            const d = flatA[aOff + k] - flatB[bOff + k];
            sArm += d * d;
          }
        }
        if (useRightArm) {
          for (let k = 10; k < 20; k++) {
            const d = flatA[aOff + k] - flatB[bOff + k];
            sArm += d * d;
          }
        }

        let sHand = 0;
        if (useLeftHand) {
          for (let k = 20; k < lhEnd; k++) {
            const d = flatA[aOff + k] - flatB[bOff + k];
            sHand += d * d;
          }
        }
        if (useRightHand) {
          for (let k = 89; k < rhEnd; k++) {
            const d = flatA[aOff + k] - flatB[bOff + k];
            sHand += d * d;
          }
        }

        let sInter = 0;
        if (useInter) {
          for (let k = 158; k < dim; k++) {
            const d = flatA[aOff + k] - flatB[bOff + k];
            sInter += d * d;
          }
        }

        let cost = Math.sqrt(armW2 * sArm + handW2 * sHand + interW2 * sInter);

        if (hasDir) {
          const dBOff = (j - 1) * 3;
          const bMag = dirsB[dBOff + 2];
          if (aMag > 0.0025 && bMag > 0.0025) {
            const dot = ax * dirsB[dBOff] + ay * dirsB[dBOff + 1];
            const cosSim = dot / (aMag * bMag + 1e-6);
            if (cosSim < 0.3) {
              cost += (1 - cosSim) * directionWeight;
            }
          } else if ((aMag > 0.015 && bMag <= 0.0025) || (bMag > 0.015 && aMag <= 0.0025)) {
            cost += 0.25 * directionWeight;
          }
        }

        const p1 = prevRow[j];
        const p2 = currRow[j - 1];
        const p3 = prevRow[j - 1];
        const minPrev = p1 < p2 ? (p1 < p3 ? p1 : p3) : (p2 < p3 ? p2 : p3);
        const val = cost + minPrev;
        currRow[j] = val;
        if (val < rowMin) rowMin = val;
      }

      if (checkAbandon && rowMin > maxRowCost) {
        return Infinity;
      }

      const temp = prevRow;
      prevRow = currRow;
      currRow = temp;
    }
  } else {
    for (let i = 1; i <= n; i++) {
      currRow.fill(Infinity, 0, m + 1);
      const jStart = i - effectiveBand > 1 ? i - effectiveBand : 1;
      const jEnd = i + effectiveBand < m ? i + effectiveBand : m;

      const aOff = (i - 1) * dim;
      const dAOff = (i - 1) * 3;
      const ax = dirsA[dAOff];
      const ay = dirsA[dAOff + 1];
      const aMag = dirsA[dAOff + 2];

      let rowMin = Infinity;

      for (let j = jStart; j <= jEnd; j++) {
        const bOff = (j - 1) * dim;
        let s = 0;
        for (let k = 0; k < dim; k++) {
          const d = flatA[aOff + k] - flatB[bOff + k];
          s += d * d;
        }
        let cost = Math.sqrt(s);

        if (hasDir) {
          const dBOff = (j - 1) * 3;
          const bMag = dirsB[dBOff + 2];
          if (aMag > 0.0025 && bMag > 0.0025) {
            const dot = ax * dirsB[dBOff] + ay * dirsB[dBOff + 1];
            const cosSim = dot / (aMag * bMag + 1e-6);
            if (cosSim < 0.3) {
              cost += (1 - cosSim) * directionWeight;
            }
          } else if ((aMag > 0.015 && bMag <= 0.0025) || (bMag > 0.015 && aMag <= 0.0025)) {
            cost += 0.25 * directionWeight;
          }
        }

        const p1 = prevRow[j];
        const p2 = currRow[j - 1];
        const p3 = prevRow[j - 1];
        const minPrev = p1 < p2 ? (p1 < p3 ? p1 : p3) : (p2 < p3 ? p2 : p3);
        const val = cost + minPrev;
        currRow[j] = val;
        if (val < rowMin) rowMin = val;
      }

      if (checkAbandon && rowMin > maxRowCost) {
        return Infinity;
      }

      const temp = prevRow;
      prevRow = currRow;
      currRow = temp;
    }
  }

  return prevRow[m] / (n + m);
}

// Reusable scratch buffers for standalone computeDtwDistance() calls
let _sharedFlatA = new Float32Array(35 * 162);
let _sharedFlatB = new Float32Array(35 * 162);
let _sharedDirsA = new Float32Array(35 * 3);
let _sharedDirsB = new Float32Array(35 * 3);
let _sharedPrevRow = new Float32Array(64);
let _sharedCurrRow = new Float32Array(64);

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

export function computeDtwDistance(seqA, seqB, band = SAKOE_CHIBA_BAND, options = {}) {
  const n = seqA ? seqA.length : 0;
  const m = seqB ? seqB.length : 0;
  if (n === 0 || m === 0) return Infinity;

  const directionWeight = options.directionWeight !== undefined ? options.directionWeight : 0.65;
  const maxRowCost = options.maxRowCost !== undefined
    ? options.maxRowCost
    : (options.maxDistance !== undefined ? options.maxDistance * (n + m) + 1e-4 : Infinity);

  // Fast flat Float32 path when varianceWeights is not used
  if (!options.varianceWeights) {
    const dim = seqA[0].length;
    const needA = n * dim;
    const needB = m * dim;
    if (_sharedFlatA.length < needA) _sharedFlatA = new Float32Array(needA);
    if (_sharedFlatB.length < needB) _sharedFlatB = new Float32Array(needB);
    if (_sharedDirsA.length < n * 3) _sharedDirsA = new Float32Array(n * 3);
    if (_sharedDirsB.length < m * 3) _sharedDirsB = new Float32Array(m * 3);
    if (_sharedPrevRow.length < m + 1) {
      _sharedPrevRow = new Float32Array(m + 1);
      _sharedCurrRow = new Float32Array(m + 1);
    }

    const featureLayout = options.featureLayout || FEATURE_LAYOUTS.POV;
    const maskA = fillFlatSequenceAndDirs(seqA, _sharedFlatA, _sharedDirsA, n, dim, featureLayout);
    const maskB = fillFlatSequenceAndDirs(seqB, _sharedFlatB, _sharedDirsB, m, dim, featureLayout);

    const armW = options.armWeight !== undefined ? options.armWeight : 3.5;
    const handW = options.handWeight !== undefined ? options.handWeight : 1.0;
    const interW = options.interWeight !== undefined ? options.interWeight : 1.5;

    return computeDtwFlat(
      _sharedFlatA, n, _sharedDirsA,
      _sharedFlatB, m, _sharedDirsB,
      dim, band,
      armW * armW, handW * handW, interW * interW,
      directionWeight, maxRowCost,
      _sharedPrevRow, _sharedCurrRow,
      maskA | maskB
    );
  }

  // Variance-weighted fallback path
  const featureLayout = options.featureLayout || FEATURE_LAYOUTS.POV;
  const effectiveBand = Math.max(band, Math.abs(n - m) + 2);
  const dirsA = new Array(n);
  dirsA[0] = { dx: 0, dy: 0, mag: 0 };
  for (let i = 1; i < n; i++) {
    dirsA[i] = extractDirectionVector(seqA[i], seqA[i - 1], featureLayout);
  }

  const dirsB = new Array(m);
  dirsB[0] = { dx: 0, dy: 0, mag: 0 };
  for (let j = 1; j < m; j++) {
    dirsB[j] = extractDirectionVector(seqB[j], seqB[j - 1], featureLayout);
  }

  if (_sharedPrevRow.length < m + 1) {
    _sharedPrevRow = new Float32Array(m + 1);
    _sharedCurrRow = new Float32Array(m + 1);
  }
  let prevRow = _sharedPrevRow;
  let currRow = _sharedCurrRow;
  prevRow.fill(Infinity, 0, m + 1);
  prevRow[0] = 0;

  for (let i = 1; i <= n; i++) {
    currRow.fill(Infinity, 0, m + 1);
    const jStart = Math.max(1, i - effectiveBand);
    const jEnd = Math.min(m, i + effectiveBand);
    const dirA = dirsA[i - 1];
    let rowMin = Infinity;

    for (let j = jStart; j <= jEnd; j++) {
      const cost = computeCovarianceWeightedDistance(
        seqA[i - 1],
        seqB[j - 1],
        options.varianceWeights,
        dirA,
        dirsB[j - 1],
        options
      );
      const p1 = prevRow[j];
      const p2 = currRow[j - 1];
      const p3 = prevRow[j - 1];
      const val = cost + (p1 < p2 ? (p1 < p3 ? p1 : p3) : (p2 < p3 ? p2 : p3));
      currRow[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (maxRowCost < Infinity && rowMin > maxRowCost) {
      return Infinity;
    }

    const temp = prevRow;
    prevRow = currRow;
    currRow = temp;
  }

  return prevRow[m] / (n + m);
}

export class DtwGestureClassifier {
  constructor(options = {}) {
    this.k = options.k || 3;
    this.band = options.band || SAKOE_CHIBA_BAND;
    this.maxAllowedDistance = options.maxAllowedDistance || 2.4;
    this.realMaxAllowedDistance = options.realMaxAllowedDistance ?? 3.1;
    this.realSoftmaxTemp = options.realSoftmaxTemp ?? 0.38;
    this.directionWeight = options.directionWeight !== undefined ? options.directionWeight : 0.65;
    this.armWeight = options.armWeight !== undefined ? options.armWeight : 3.5;
    this.handWeight = options.handWeight !== undefined ? options.handWeight : 1.0;
    this.interWeight = options.interWeight !== undefined ? options.interWeight : 1.5;
    this.featureLayout = (options.featureLayout === FEATURE_LAYOUTS.OBSERVER || options.featureLayout === 'observer_162')
      ? FEATURE_LAYOUTS.OBSERVER
      : FEATURE_LAYOUTS.POV;
    this.useClustering = options.useClustering !== false;
    this.staticMotionThreshold = options.staticMotionThreshold ?? 0.015;
    this.maxStaticDistance = options.maxStaticDistance ?? 1.8;
    this.clusterMap = new Map();
    this._combinedClusterPools = new Map();
    this.staticSamples = [];
    this.staticClusterMap = new Map();
    this.dataset = [];
    this.realDataset = [];
    this.syntheticDataset = [];
    this.hasRealTemplates = false;

    // Reusable zero-GC scratch buffers (grown on demand)
    this._prevRow = new Float32Array(64);
    this._currRow = new Float32Array(64);
    this._queryFlatBuf = new Float32Array(64 * 162);
    this._queryDirsBuf = new Float32Array(64 * 3);
    this._envL = new Float32Array(64 * 162);
    this._envU = new Float32Array(64 * 162);
    this._lbScores = new Float64Array(256);
    this._candOrder = new Int32Array(256);
    this._topKDist = new Float64Array(Math.max(1, this.k));
    this._topKLabel = new Array(Math.max(1, this.k));
    this._topKTitle = new Array(Math.max(1, this.k));
  }

  _ensureQueryBuffers(len, dim) {
    const needFlat = len * dim;
    if (this._queryFlatBuf.length < needFlat) {
      this._queryFlatBuf = new Float32Array(needFlat);
      this._envL = new Float32Array(needFlat);
      this._envU = new Float32Array(needFlat);
    }
    const needDirs = len * 3;
    if (this._queryDirsBuf.length < needDirs) {
      this._queryDirsBuf = new Float32Array(needDirs);
    }
  }

  _ensurePoolBuffers(poolLen) {
    if (this._lbScores.length < poolLen) {
      const nextCap = Math.max(poolLen, this._lbScores.length * 2);
      this._lbScores = new Float64Array(nextCap);
      this._candOrder = new Int32Array(nextCap);
    }
  }

  _sortOrderByLb(order, lbScores, len) {
    // In-place Shell sort on Int32Array (zero allocations, ~0.005ms for 130 candidates)
    let gap = 1;
    while (gap < len) gap = gap * 3 + 1;
    while (gap > 1) {
      gap = (gap / 3) | 0;
      for (let i = gap; i < len; i++) {
        const idx = order[i];
        const score = lbScores[idx];
        let j = i;
        while (j >= gap && lbScores[order[j - gap]] > score) {
          order[j] = order[j - gap];
          j -= gap;
        }
        order[j] = idx;
      }
    }
  }

  _ensureRowBuffers(m) {
    if (this._prevRow.length < m + 1) {
      const nextCap = Math.max(m + 1, this._prevRow.length * 2);
      this._prevRow = new Float32Array(nextCap);
      this._currRow = new Float32Array(nextCap);
    }
  }

  _computeStaticMetadataFlat(flatSeq, seqLen, dim) {
    if (!flatSeq || seqLen === 0 || dim === 0) {
      return { isStaticTemplate: false, staticPrototype: null };
    }
    const prototype = new Float32Array(dim);
    let maxRange = 0;

    for (let d = 0; d < dim; d++) {
      let sum = 0;
      let minVal = Infinity;
      let maxVal = -Infinity;
      for (let t = 0; t < seqLen; t++) {
        const v = flatSeq[t * dim + d];
        sum += v;
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
      prototype[d] = sum / seqLen;
      const range = maxVal - minVal;
      if (range > maxRange) maxRange = range;
    }

    return {
      isStaticTemplate: maxRange < this.staticMotionThreshold,
      staticPrototype: prototype
    };
  }

  _prepareSample(s) {
    const seq = s.sequence || [];
    const seqLen = seq.length;
    const dim = seqLen > 0 && seq[0] ? seq[0].length : 0;
    const flatSeq = new Float32Array(seqLen * dim);
    const flatDirs = new Float32Array(seqLen * 3);
    let nzMask = NZ_ALL;

    const rawSampleLayout = s.featureLayout || this.featureLayout;
    const sampleLayout = (rawSampleLayout === FEATURE_LAYOUTS.OBSERVER || rawSampleLayout === 'observer_162')
      ? FEATURE_LAYOUTS.OBSERVER
      : FEATURE_LAYOUTS.POV;
    if (seqLen > 0 && dim > 0) {
      nzMask = fillFlatSequenceAndDirs(seq, flatSeq, flatDirs, seqLen, dim, sampleLayout);
    }

    // Subarray views preserve sample.sequence[t][d] access with zero extra memory duplication
    const seqViews = new Array(seqLen);
    for (let t = 0; t < seqLen; t++) {
      seqViews[t] = flatSeq.subarray(t * dim, (t + 1) * dim);
    }

    const cluster = s.cluster || getSequenceCluster(seqViews);
    const { isStaticTemplate, staticPrototype } = this._computeStaticMetadataFlat(flatSeq, seqLen, dim);

    return {
      ...s,
      featureLayout: sampleLayout,
      isRealVsl: Boolean(s.isRealVsl),
      isSynthetic: s.isSynthetic !== undefined ? Boolean(s.isSynthetic) : false,
      cluster,
      isStaticTemplate: s.isStaticTemplate !== undefined ? Boolean(s.isStaticTemplate) : isStaticTemplate,
      staticPrototype,
      flatSeq,
      flatDirs,
      seqLen,
      dim,
      nzMask,
      sequence: seqViews
    };
  }

  loadDataset(samples) {
    if (Array.isArray(samples)) {
      this.dataset = samples.map(s => this._prepareSample(s));
      this._buildClusterIndex();
    }
  }

  addSample(sample) {
    if (!sample) return;
    const prepared = this._prepareSample(sample);
    this.dataset.push(prepared);
    this._buildClusterIndex();
  }

  _buildClusterIndex() {
    this.clusterMap.clear();
    this._combinedClusterPools.clear();
    this.staticSamples = [];
    this.staticClusterMap.clear();
    this.realDataset = [];
    this.syntheticDataset = [];
    this.hasRealTemplates = false;

    let maxSeqLen = 64;
    for (const s of this.dataset) {
      if (s.seqLen > maxSeqLen) maxSeqLen = s.seqLen;
      if (s.isRealVsl) {
        this.realDataset.push(s);
        this.hasRealTemplates = true;
      } else {
        this.syntheticDataset.push(s);
      }
      const c = s.cluster || HandShapeClusters.OPEN_PALM;
      if (!this.clusterMap.has(c)) {
        this.clusterMap.set(c, []);
      }
      this.clusterMap.get(c).push(s);

      if (s.isStaticTemplate && s.staticPrototype) {
        this.staticSamples.push(s);
        if (!this.staticClusterMap.has(c)) {
          this.staticClusterMap.set(c, []);
        }
        this.staticClusterMap.get(c).push(s);
      }
    }

    this._ensureRowBuffers(maxSeqLen);

    // Prebuild combined (primary + TWO_HANDED) pools once to avoid per-predict array spread
    const twoHanded = this.clusterMap.get(HandShapeClusters.TWO_HANDED) || [];
    for (const [c, primary] of this.clusterMap.entries()) {
      if (c === HandShapeClusters.TWO_HANDED) {
        this._combinedClusterPools.set(c, primary);
      } else {
        const combined = twoHanded.length > 0 ? [...primary, ...twoHanded] : primary;
        this._combinedClusterPools.set(c, combined);
      }
    }
  }

  _selectCandidatePool(inputSeq) {
    if (!this.useClustering || this.dataset.length <= 12) {
      return this.dataset;
    }
    const targetCluster = getSequenceCluster(inputSeq);
    const combined = this._combinedClusterPools.get(targetCluster);
    if (combined && combined.length >= 3) {
      return combined;
    }
    const twoHanded = targetCluster !== HandShapeClusters.TWO_HANDED
      ? this.clusterMap.get(HandShapeClusters.TWO_HANDED)
      : null;
    if (twoHanded && twoHanded.length >= 3) {
      return twoHanded;
    }
    return this.dataset;
  }

  _hasActiveLandmarks(inputSeq, dim) {
    if (dim < 158) return true;
    for (let t = 0; t < inputSeq.length; t++) {
      const f = inputSeq[t];
      if (!f) continue;
      if (f[0] > 0.5 || f[10] > 0.5 || f[88] > 0.5 || f[157] > 0.5) {
        return true;
      }
    }
    return false;
  }

  _predictRealTemplatePool(inputSeq, flatA, dirsA, queryMask, n, dim, queryLayout, options = {}) {
    const customSamples = this.syntheticDataset.filter(s => s.isCustom);
    const pool = customSamples.length > 0 ? [...this.realDataset, ...customSamples] : this.realDataset;
    if (pool.length === 0) return null;

    const armW2 = this.armWeight * this.armWeight;
    const handW2 = this.handWeight * this.handWeight;
    const interW2 = this.interWeight * this.interWeight;
    const dirW = this.directionWeight;
    const band = this.band;
    const effectiveMaxDist = options.maxAllowedDistance !== undefined
      ? options.maxAllowedDistance
      : Math.max(this.maxAllowedDistance, this.realMaxAllowedDistance);
    const topKLimit = Math.max(1, Number.isInteger(options.topK) ? options.topK : 5);

    const bestByLabel = new Map();
    for (let i = 0; i < pool.length; i++) {
      const sample = pool[i];
      const m = sample.seqLen;
      if (m === 0) continue;
      this._ensureRowBuffers(m);
      const activeMask = queryMask | sample.nzMask;
      const dist = sample.dim === dim
        ? computeDtwFlat(
            flatA, n, dirsA,
            sample.flatSeq, m, sample.flatDirs,
            dim, band,
            armW2, handW2, interW2,
            dirW, Infinity,
            this._prevRow, this._currRow,
            activeMask
          )
        : computeDtwDistance(inputSeq, sample.sequence, band, {
            directionWeight: dirW,
            armWeight: this.armWeight,
            handWeight: this.handWeight,
            interWeight: this.interWeight,
            featureLayout: queryLayout
          });

      if (!Number.isFinite(dist)) continue;
      const prev = bestByLabel.get(sample.label);
      if (!prev || dist < prev.distance) {
        bestByLabel.set(sample.label, {
          label: sample.label,
          title: sample.title || sample.label,
          spokenVi: sample.spokenVi,
          spokenEn: sample.spokenEn,
          distance: dist,
          isRealVsl: Boolean(sample.isRealVsl)
        });
      }
    }

    if (bestByLabel.size === 0) return null;

    const ranked = [...bestByLabel.values()].sort((a, b) => a.distance - b.distance);
    const best = ranked[0];
    const second = ranked.length > 1 ? ranked[1] : null;
    const margin = second ? (second.distance - best.distance) : 1.0;

    // Calibrated softmax over class minimum distances for ensemble fusion & Beam Search topCandidates
    const tau = this.realSoftmaxTemp > 0.05 ? this.realSoftmaxTemp : 0.38;
    const minDist = best.distance;
    const weights = new Float64Array(ranked.length);
    let weightSum = 0;
    for (let i = 0; i < ranked.length; i++) {
      const w = Math.exp(-(ranked[i].distance - minDist) / tau);
      weights[i] = w;
      weightSum += w;
    }
    const invSum = weightSum > 0 ? 1 / weightSum : 0;

    const topCandidates = [];
    const candCount = Math.min(topKLimit, ranked.length);
    for (let i = 0; i < candCount; i++) {
      const item = ranked[i];
      const softProb = weights[i] * invSum;
      const distQual = Math.max(0, 1 - item.distance / (effectiveMaxDist * 1.15));
      const calConf = Math.min(0.99, Math.max(0.01, distQual * 0.62 + softProb * 0.38));
      topCandidates.push({
        label: item.label,
        title: item.title,
        spokenVi: item.spokenVi,
        confidence: Number(calConf.toFixed(4)),
        score: Number(softProb.toFixed(4)),
        distance: Number(item.distance.toFixed(3))
      });
    }

    if (best.distance > effectiveMaxDist) {
      return {
        label: 'unknown',
        title: 'Chưa rõ cử chỉ',
        confidence: 0.1,
        distance: Number(best.distance.toFixed(3)),
        margin: Number(margin.toFixed(3)),
        isRealMatch: false,
        isRealPool: true,
        topCandidates
      };
    }

    const bestConfidence = topCandidates[0] ? topCandidates[0].confidence : 0.5;
    return {
      label: best.label,
      title: best.title,
      spokenVi: best.spokenVi,
      spokenEn: best.spokenEn,
      confidence: Number(bestConfidence.toFixed(3)),
      distance: Number(best.distance.toFixed(3)),
      margin: Number(margin.toFixed(3)),
      isRealMatch: true,
      isRealPool: true,
      topCandidates
    };
  }

  predict(inputSeq, options = {}) {
    if (this.dataset.length === 0 || !inputSeq || inputSeq.length === 0) {
      return {
        label: 'none',
        title: 'Chưa có mẫu',
        confidence: 0,
        distance: Infinity,
        margin: 0,
        topCandidates: []
      };
    }

    // Tiền tính flat sequence & direction vectors cho inputSeq ĐÚNG 1 LẦN
    const n = inputSeq.length;
    const dim = inputSeq[0].length;
    if (!this._hasActiveLandmarks(inputSeq, dim)) {
      return {
        label: 'unknown',
        title: 'Chưa rõ cử chỉ',
        confidence: 0,
        distance: Infinity,
        margin: 0,
        topCandidates: []
      };
    }

    const rawLayout = (options && options.featureLayout) || this.featureLayout;
    const queryLayout = (rawLayout === FEATURE_LAYOUTS.OBSERVER || rawLayout === 'observer_162')
      ? FEATURE_LAYOUTS.OBSERVER
      : FEATURE_LAYOUTS.POV;
    this._ensureQueryBuffers(n, dim);
    const flatA = this._queryFlatBuf;
    const dirsA = this._queryDirsBuf;
    const queryMask = fillFlatSequenceAndDirs(inputSeq, flatA, dirsA, n, dim, queryLayout);

    // M5 fix: Khi có mẫu VSL thật (vsl_clean_templates.json), ưu tiên so khớp kho mẫu thật trước!
    // Synthetic defaultDataset chỉ dùng làm fallback khi không có mẫu thật hoặc allowSyntheticFallback === true.
    if (this.hasRealTemplates && options.useRealTemplates !== false) {
      const realRes = this._predictRealTemplatePool(inputSeq, flatA, dirsA, queryMask, n, dim, queryLayout, options);
      if (realRes && (realRes.label !== 'unknown' || !options.allowSyntheticFallback)) {
        return realRes;
      }
    }

    // Tầng 1: Chọn danh sách mẫu ứng viên qua bộ lọc phân cấp Hand Shape Cluster
    const candidatePool = this._selectCandidatePool(inputSeq);

    const armW2 = this.armWeight * this.armWeight;
    const handW2 = this.handWeight * this.handWeight;
    const interW2 = this.interWeight * this.interWeight;
    const dirW = this.directionWeight;
    const band = this.band;

    const k = Math.max(1, this.k);
    if (this._topKDist.length < k) {
      this._topKDist = new Float64Array(k);
      this._topKLabel = new Array(k);
      this._topKTitle = new Array(k);
    }
    const topKDist = this._topKDist;
    const topKLabel = this._topKLabel;
    const topKTitle = this._topKTitle;
    let topKCount = 0;

    let bestDist = Infinity;
    let bestLabel = null;
    let bestTitle = '';
    let secondDist = Infinity;
    const seenClassBest = new Map();

    const poolLen = candidatePool.length;
    this._ensurePoolBuffers(poolLen);
    const lbScores = this._lbScores;
    const candOrder = this._candOrder;

    // Tầng 2A: Cận dưới 2 tầng LB_Keogh chính xác 100% (Arm 10-20d -> Full 162d) + sắp xếp tăng dần
    const useLbKeogh = poolLen > 6;
    const envL = this._envL;
    const envU = this._envU;
    if (useLbKeogh) {
      buildKeoghEnvelopes(flatA, n, dim, band, envL, envU, queryMask);
      const useArmStage = dim >= 20 && this.armWeight > 0;

      for (let idx = 0; idx < poolLen; idx++) {
        candOrder[idx] = idx;
        const sample = candidatePool[idx];
        const m = sample.seqLen;
        if (m === 0) {
          lbScores[idx] = Infinity;
        } else if (sample.dim === dim && m <= n && (n - m) + 2 <= band) {
          lbScores[idx] = useArmStage
            ? computeLbKeoghArm(envL, envU, sample.flatSeq, n, m, dim, this.armWeight, queryMask | sample.nzMask)
            : computeLbKeogh(envL, envU, sample.flatSeq, n, m, dim, armW2, handW2, interW2, queryMask | sample.nzMask);
        } else {
          lbScores[idx] = -1;
        }
      }
      this._sortOrderByLb(candOrder, lbScores, poolLen);
    }

    // Tầng 2B: So khớp chuỗi Sakoe-Chiba DTW trên tập ứng viên với exact 2-stage LB pruning & early abandon
    const useFullStageCheck = useLbKeogh && dim >= 20 && this.armWeight > 0;
    for (let o = 0; o < poolLen; o++) {
      const idx = useLbKeogh ? candOrder[o] : o;
      const sample = candidatePool[idx];
      const m = sample.seqLen;
      if (m === 0) continue;

      const kthDist = topKCount >= k ? topKDist[k - 1] : Infinity;
      const globalCutoff = kthDist > secondDist ? kthDist : secondDist;

      // Exact O(1) break: vì candOrder đã sắp tăng dần theo LB_Keogh_Arm, mọi mẫu còn lại đều > globalCutoff!
      if (useLbKeogh && globalCutoff < Infinity && lbScores[idx] > globalCutoff + 1e-4) {
        break;
      }

      const cutoffDist = (bestLabel !== null && sample.label === bestLabel) ? kthDist : globalCutoff;
      if (useLbKeogh && cutoffDist < Infinity && lbScores[idx] > cutoffDist + 1e-4) {
        continue;
      }

      const maxRowCost = cutoffDist < Infinity ? cutoffDist * (n + m) + 1e-4 : Infinity;
      const activeMask = queryMask | sample.nzMask;

      // Giai đoạn 2: Full 162-dim LB_Keogh có early-abandon (loại thêm ~70% trước khi vào DP DTW!)
      if (useFullStageCheck && maxRowCost < Infinity && lbScores[idx] >= 0) {
        const fullLb = computeLbKeogh(
          envL, envU, sample.flatSeq, n, m, dim,
          armW2, handW2, interW2, activeMask, maxRowCost
        );
        if (fullLb > cutoffDist + 1e-4) {
          continue;
        }
      }

      this._ensureRowBuffers(m);

      const dist = sample.dim === dim
        ? computeDtwFlat(
            flatA, n, dirsA,
            sample.flatSeq, m, sample.flatDirs,
            dim, band,
            armW2, handW2, interW2,
            dirW, maxRowCost,
            this._prevRow, this._currRow,
            activeMask
          )
        : computeDtwDistance(inputSeq, sample.sequence, band, {
            directionWeight: dirW,
            armWeight: this.armWeight,
            handWeight: this.handWeight,
            interWeight: this.interWeight,
            featureLayout: queryLayout,
            maxRowCost
          });

      if (dist === Infinity) continue;

      const prevCls = seenClassBest.get(sample.label);
      if (!prevCls || dist < prevCls.distance) {
        seenClassBest.set(sample.label, {
          label: sample.label,
          title: sample.title || sample.label,
          distance: dist
        });
      }

      // Cập nhật best & inter-class second
      if (dist < bestDist) {
        if (bestLabel !== null && sample.label !== bestLabel) {
          if (bestDist < secondDist) {
            secondDist = bestDist;
          }
        }
        bestDist = dist;
        bestLabel = sample.label;
        bestTitle = sample.title;
      } else if (sample.label !== bestLabel && dist < secondDist) {
        secondDist = dist;
      }

      // Chèn có thứ tự vào topK (k thường = 3 -> tối đa 3 phép so sánh)
      if (topKCount < k || dist < topKDist[k - 1]) {
        let pos = topKCount < k ? topKCount++ : k - 1;
        while (pos > 0 && dist < topKDist[pos - 1]) {
          topKDist[pos] = topKDist[pos - 1];
          topKLabel[pos] = topKLabel[pos - 1];
          topKTitle[pos] = topKTitle[pos - 1];
          pos--;
        }
        topKDist[pos] = dist;
        topKLabel[pos] = sample.label;
        topKTitle[pos] = sample.title;
      }
    }

    if (bestLabel === null) {
      return {
        label: 'unknown',
        title: 'Chưa rõ cử chỉ',
        confidence: 0.1,
        distance: Infinity,
        margin: 0,
        topCandidates: []
      };
    }

    const topKLimit = Math.max(1, Number.isInteger(options.topK) ? options.topK : 5);
    const rankedSeen = [...seenClassBest.values()].sort((a, b) => a.distance - b.distance).slice(0, topKLimit);
    const topCandidates = rankedSeen.map((item) => {
      const score = Math.max(0.01, Math.min(0.99, 1 - item.distance / Math.max(this.maxAllowedDistance, 1e-4)));
      return {
        label: item.label,
        title: item.title,
        confidence: Number(score.toFixed(4)),
        score: Number(score.toFixed(4)),
        distance: Number(item.distance.toFixed(3))
      };
    });

    // Margin đo khoảng cách tới LỚP KHÁC gần nhất (inter-class margin)
    const margin = secondDist < Infinity ? (secondDist - bestDist) : 1.0;

    // Nếu khoảng cách vượt ngưỡng từ chối
    if (bestDist > this.maxAllowedDistance) {
      return {
        label: 'unknown',
        title: 'Chưa rõ cử chỉ',
        confidence: 0.1,
        distance: bestDist,
        margin,
        topCandidates
      };
    }

    // Bầu chọn kNN trên topK
    const votes = {};
    const titles = {};
    let totalWeight = 0;

    for (let i = 0; i < topKCount; i++) {
      const lbl = topKLabel[i];
      const weight = 1 / (topKDist[i] + 1e-4);
      votes[lbl] = (votes[lbl] || 0) + weight;
      titles[lbl] = topKTitle[i];
      totalWeight += weight;
    }

    let winningLabel = bestLabel;
    let maxWeight = 0;
    for (const label in votes) {
      const weight = votes[label];
      if (weight > maxWeight) {
        maxWeight = weight;
        winningLabel = label;
      }
    }

    const rawRatio = maxWeight / totalWeight;
    const distancePenalty = Math.max(0, 1 - bestDist / this.maxAllowedDistance);
    const confidence = Math.min(0.99, rawRatio * 0.4 + distancePenalty * 0.6);

    if (topCandidates.length > 0 && topCandidates[0].label === winningLabel) {
      topCandidates[0].confidence = parseFloat(confidence.toFixed(3));
      topCandidates[0].score = parseFloat(confidence.toFixed(3));
    }

    return {
      label: winningLabel,
      title: titles[winningLabel] || bestTitle || winningLabel,
      confidence: parseFloat(confidence.toFixed(3)),
      distance: parseFloat(bestDist.toFixed(3)),
      margin: parseFloat(margin.toFixed(3)),
      isRealMatch: false,
      topCandidates
    };
  }

  /**
   * R2: Nhận diện ký hiệu tĩnh (velocity = 0) từ một khung đặc trưng 162 chiều.
   * Ưu tiên hình thái bàn tay [20..157] + quan hệ 2 tay [158..161], directionWeight = 0,
   * armWeight mặc định = 0 để không phụ thuộc vị trí khung hình hay schema cánh tay Observer/POV.
   *
   * @param {Array<number>|Float32Array} frame162
   * @param {Object} [options]
   * @returns {{ label: string, title: string, spokenVi?: string, spokenEn?: string, confidence: number, distance: number, margin: number, secondLabel: string|null, isStatic: true }}
   */
  predictStatic(frame162, options = {}) {
    const emptyResult = {
      label: 'unknown',
      title: 'Chưa rõ cử chỉ',
      confidence: 0,
      distance: Infinity,
      margin: 0,
      secondLabel: null,
      isStatic: true
    };

    if (!frame162 || frame162.length < 162 || this.dataset.length === 0) {
      return emptyResult;
    }

    // Từ chối frame không có bàn tay nào (vector 0)
    const hasLeft = frame162[88] > 0.5;
    const hasRight = frame162[157] > 0.5;
    if (!hasLeft && !hasRight) {
      return emptyResult;
    }

    const armWeight = options.armWeight !== undefined ? options.armWeight : 0.0;
    const handWeight = options.handWeight !== undefined ? options.handWeight : 1.0;
    const interWeight = options.interWeight !== undefined ? options.interWeight : 1.5;
    const maxDist = options.maxAllowedDistance !== undefined ? options.maxAllowedDistance : this.maxStaticDistance;

    let candidatePool = this.staticSamples;
    if (candidatePool.length === 0) {
      if (!options.includeDynamicFallback) {
        return emptyResult;
      }
      candidatePool = this.dataset;
    }

    // Chỉ lọc theo cụm khi kho mẫu tĩnh lớn để tránh bỏ sót hình thái bàn tay ở ranh giới cụm
    if (this.useClustering && candidatePool.length > 200) {
      const targetCluster = classifyFeatureVectorShape(frame162);
      const primary = this.staticClusterMap.get(targetCluster) || [];
      const twoHanded = targetCluster !== HandShapeClusters.TWO_HANDED
        ? (this.staticClusterMap.get(HandShapeClusters.TWO_HANDED) || [])
        : [];
      const combined = [...primary, ...twoHanded];
      if (combined.length >= 3) {
        candidatePool = combined;
      }
    }

    const distOpts = { armWeight, handWeight, interWeight };
    const distances = new Array(candidatePool.length);
    for (let i = 0; i < candidatePool.length; i++) {
      const sample = candidatePool[i];
      const proto = sample.staticPrototype || sample.sequence[Math.floor(sample.sequence.length / 2)];
      const dist = frameDistance(frame162, proto, distOpts);
      distances[i] = {
        label: sample.label,
        title: sample.title || sample.label,
        spokenVi: sample.spokenVi,
        spokenEn: sample.spokenEn,
        distance: dist
      };
    }

    distances.sort((a, b) => a.distance - b.distance);
    const best = distances[0];
    const second = distances.find(d => d.label !== best.label) || null;
    const margin = second ? (second.distance - best.distance) : 1.0;

    if (best.distance > maxDist) {
      return {
        label: 'unknown',
        title: 'Chưa rõ cử chỉ',
        confidence: 0.1,
        distance: parseFloat(best.distance.toFixed(3)),
        margin: parseFloat(margin.toFixed(3)),
        secondLabel: second ? second.label : null,
        isStatic: true
      };
    }

    const topK = distances.slice(0, Math.min(this.k, distances.length));
    const votes = {};
    const metaByLabel = {};
    let totalWeight = 0;

    for (const match of topK) {
      const weight = 1 / (match.distance + 1e-4);
      votes[match.label] = (votes[match.label] || 0) + weight;
      if (!metaByLabel[match.label]) {
        metaByLabel[match.label] = match;
      }
      totalWeight += weight;
    }

    let winningLabel = best.label;
    let maxWeight = 0;
    for (const [label, weight] of Object.entries(votes)) {
      if (weight > maxWeight) {
        maxWeight = weight;
        winningLabel = label;
      }
    }

    const rawRatio = maxWeight / totalWeight;
    const distanceScore = Math.max(0, 1 - best.distance / maxDist);
    const confidence = Math.min(0.99, rawRatio * 0.4 + distanceScore * 0.6);
    const winner = metaByLabel[winningLabel] || best;

    return {
      label: winningLabel,
      title: winner.title || winningLabel,
      spokenVi: winner.spokenVi,
      spokenEn: winner.spokenEn,
      confidence: parseFloat(confidence.toFixed(3)),
      distance: parseFloat(best.distance.toFixed(3)),
      margin: parseFloat(margin.toFixed(3)),
      secondLabel: second ? second.label : null,
      isStatic: true
    };
  }

  /**
   * Task 2.4 (Ý tưởng 10): Tự động ngắt sớm (Early Gesture Exit)
   * Nhận diện chuỗi cử chỉ dở dang (Prefix DTW) khi mới thực hiện 60-70% thời lượng.
   * Điều kiện kích hoạt: D_best <= earlyThreshold VÀ (D_second_diff_label / D_best) >= minRatio (và margin >= minMargin)
   *
   * @param {Array<Array<number>|Float32Array>} partialSeq - Chuỗi cử chỉ ngắn (>= 18-24 frames)
   * @param {Object} options - Tùy chọn { minFrames: 18, earlyThreshold: 1.25, minRatio: 1.6, minMargin: 0 }
   * @returns {Object|null}
   */
  predictPartial(partialSeq, options = {}) {
    const minFrames = options.minFrames || 18;
    if (!partialSeq || partialSeq.length < minFrames || this.dataset.length === 0) {
      return null;
    }

    const earlyThreshold = options.earlyThreshold !== undefined ? options.earlyThreshold : 1.25;
    const minRatio = options.minRatio !== undefined ? options.minRatio : 1.6;
    const minMargin = options.minMargin !== undefined ? options.minMargin : 0;

    // Lấy pool ứng viên (ưu tiên realDataset khi đã nạp mẫu VSL thật để không bị mẫu synthetic cướp early-trigger)
    const candidatePool = this.hasRealTemplates
      ? this.realDataset
      : this._selectCandidatePool(partialSeq);

    const L = partialSeq.length;
    const dim = partialSeq[0].length;
    const queryLayout = (options && options.featureLayout) || this.featureLayout;
    this._ensureQueryBuffers(L, dim);
    const flatA = this._queryFlatBuf;
    const dirsA = this._queryDirsBuf;
    const queryMask = fillFlatSequenceAndDirs(partialSeq, flatA, dirsA, L, dim, queryLayout);

    const armW2 = this.armWeight * this.armWeight;
    const handW2 = this.handWeight * this.handWeight;
    const interW2 = this.interWeight * this.interWeight;
    const dirW = this.directionWeight;
    const band = this.band;

    let bestSample = null;
    let bestDist = Infinity;
    let secondSample = null;
    let secondDist = Infinity;

    const poolLen = candidatePool.length;
    this._ensurePoolBuffers(poolLen);
    const lbScores = this._lbScores;
    const candOrder = this._candOrder;
    const useLbKeogh = poolLen > 6;
    const envL = this._envL;
    const envU = this._envU;

    if (useLbKeogh) {
      buildKeoghEnvelopes(flatA, L, dim, band, envL, envU, queryMask);
      const useArmStage = dim >= 20 && this.armWeight > 0;

      for (let idx = 0; idx < poolLen; idx++) {
        candOrder[idx] = idx;
        const sample = candidatePool[idx];
        const prefixLen = sample.seqLen < L ? sample.seqLen : L;
        if (prefixLen === 0) {
          lbScores[idx] = Infinity;
        } else if (sample.dim === dim && (L - prefixLen) + 2 <= band) {
          lbScores[idx] = useArmStage
            ? computeLbKeoghArm(envL, envU, sample.flatSeq, L, prefixLen, dim, this.armWeight, queryMask | sample.nzMask)
            : computeLbKeogh(envL, envU, sample.flatSeq, L, prefixLen, dim, armW2, handW2, interW2, queryMask | sample.nzMask);
        } else {
          lbScores[idx] = -1;
        }
      }
      this._sortOrderByLb(candOrder, lbScores, poolLen);
    }

    // So khớp prefix DTW không cắt mảng (.slice) + exact 2-stage LB_Keogh pruning & early abandon
    const useFullStageCheck = useLbKeogh && dim >= 20 && this.armWeight > 0;
    for (let o = 0; o < poolLen; o++) {
      const idx = useLbKeogh ? candOrder[o] : o;
      const sample = candidatePool[idx];
      const prefixLen = sample.seqLen < L ? sample.seqLen : L;
      if (prefixLen === 0) continue;

      if (useLbKeogh && secondDist < Infinity && lbScores[idx] > secondDist + 1e-4) {
        break;
      }

      const cutoffDist = (bestSample !== null && sample.label === bestSample.label)
        ? bestDist
        : secondDist;
      if (useLbKeogh && cutoffDist < Infinity && lbScores[idx] > cutoffDist + 1e-4) {
        continue;
      }

      const maxRowCost = cutoffDist < Infinity ? cutoffDist * (L + prefixLen) + 1e-4 : Infinity;
      const activeMask = queryMask | sample.nzMask;

      if (useFullStageCheck && maxRowCost < Infinity && lbScores[idx] >= 0) {
        const fullLb = computeLbKeogh(
          envL, envU, sample.flatSeq, L, prefixLen, dim,
          armW2, handW2, interW2, activeMask, maxRowCost
        );
        if (fullLb > cutoffDist + 1e-4) {
          continue;
        }
      }

      this._ensureRowBuffers(prefixLen);

      const dist = sample.dim === dim
        ? computeDtwFlat(
            flatA, L, dirsA,
            sample.flatSeq, prefixLen, sample.flatDirs,
            dim, band,
            armW2, handW2, interW2,
            dirW, maxRowCost,
            this._prevRow, this._currRow,
            activeMask
          )
        : computeDtwDistance(partialSeq, sample.sequence.slice(0, prefixLen), band, {
            directionWeight: dirW,
            armWeight: this.armWeight,
            handWeight: this.handWeight,
            interWeight: this.interWeight,
            featureLayout: queryLayout,
            maxRowCost
          });

      if (dist === Infinity) continue;

      if (dist < bestDist) {
        if (bestSample !== null && sample.label !== bestSample.label) {
          if (bestDist < secondDist) {
            secondDist = bestDist;
            secondSample = bestSample;
          }
        }
        bestDist = dist;
        bestSample = sample;
      } else if (bestSample !== null && sample.label !== bestSample.label && dist < secondDist) {
        secondDist = dist;
        secondSample = sample;
      }
    }

    if (!bestSample) return null;

    // Inter-class second (lớp KHÁC gần nhất, tránh lấy nhầm biến thể cùng nhãn)
    const effectiveSecondDist = secondSample ? secondDist : (bestDist + 2.0);
    const ratio = effectiveSecondDist / (bestDist + 1e-5);
    const margin = effectiveSecondDist - bestDist;

    // Kiểm tra điều kiện ngắt sớm: Khoảng cách đủ nhỏ và vượt trội rõ rệt so với lớp khác gần nhất
    if (bestDist <= earlyThreshold && ratio >= minRatio && margin >= minMargin) {
      const confidence = Math.min(0.99, Math.max(0.65, 1 - bestDist / 2.0));
      return {
        label: bestSample.label,
        title: bestSample.title || bestSample.label,
        spokenVi: bestSample.spokenVi,
        spokenEn: bestSample.spokenEn,
        confidence: parseFloat(confidence.toFixed(3)),
        distance: parseFloat(bestDist.toFixed(3)),
        secondDistance: parseFloat(effectiveSecondDist.toFixed(3)),
        ratio: parseFloat(ratio.toFixed(3)),
        margin: parseFloat(margin.toFixed(3)),
        secondLabel: secondSample ? secondSample.label : null,
        isPartial: true,
        isEarlyExit: true,
        framesProcessed: L
      };
    }

    return null;
  }
}
