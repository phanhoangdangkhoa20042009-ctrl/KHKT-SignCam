/**
 * Zero-Allocation Flat Typed-Array Sakoe-Chiba DTW Solver & Standalone computeDtwDistance.
 * NOTE: The 6 reassigned `let _shared*` scratch buffers MUST remain module-private here
 * (ESM imported `let` bindings are read-only).
 */

import { SAKOE_CHIBA_BAND } from '../../config/constants.js';
import {
  FEATURE_LAYOUTS,
  NZ_LEFT_ARM,
  NZ_RIGHT_ARM,
  NZ_LEFT_HAND,
  NZ_RIGHT_HAND,
  NZ_INTER,
  NZ_ALL,
  extractDirectionVector,
  fillFlatSequenceAndDirs,
  computeCovarianceWeightedDistance
} from './dtwDistanceKernel.js';

/**
 * Sakoe-Chiba Banded DTW siêu tốc trên Float32Array phẳng + precomputed dirs + zero-block skipping + exact early abandon.
 * Không cấp phát bất kỳ object hay TypedArray nào trong vòng lặp.
 */
export function computeDtwFlat(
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
