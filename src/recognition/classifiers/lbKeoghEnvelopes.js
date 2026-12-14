/**
 * LB_Keogh Envelopes & Two-Stage Lower-Bound Pruning for Flat Typed-Array DTW.
 */

import {
  NZ_LEFT_ARM,
  NZ_RIGHT_ARM,
  NZ_LEFT_HAND,
  NZ_RIGHT_HAND,
  NZ_INTER,
  NZ_ALL
} from './dtwDistanceKernel.js';

/**
 * Xây dựng bao trên/dưới (LB_Keogh envelopes) cho chuỗi truy vấn flatA theo dải Sakoe-Chiba `band`.
 * Bỏ qua các block toàn 0 của queryMask (chỉ fill 0 một lần) -> ~0.01ms mỗi predict().
 */
export function buildKeoghEnvelopes(flatA, n, dim, band, envL, envU, queryMask = NZ_ALL) {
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
export function computeLbKeoghArm(envL, envU, flatB, n, m, dim, armW, activeMask) {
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
export function computeLbKeogh(envL, envU, flatB, n, m, dim, armW2, handW2, interW2, activeMask, maxRowCost = Infinity) {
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
 * In-place Shell sort on Int32Array by ascending lower-bound scores (zero allocations).
 */
export function sortOrderByLb(order, lbScores, len) {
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
