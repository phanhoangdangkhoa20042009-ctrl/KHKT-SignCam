/**
 * Prefix DTW Early Gesture Exit Matcher (predictPartial).
 */

import { fillFlatSequenceAndDirs } from './dtwDistanceKernel.js';
import {
  buildKeoghEnvelopes,
  computeLbKeoghArm,
  computeLbKeogh
} from './lbKeoghEnvelopes.js';
import { computeDtwFlat, computeDtwDistance } from './dtwFlatSolver.js';

/**
 * Task 2.4 (Ý tưởng 10): Tự động ngắt sớm (Early Gesture Exit)
 * Nhận diện chuỗi cử chỉ dở dang (Prefix DTW) khi mới thực hiện 60-70% thời lượng.
 * Điều kiện kích hoạt: D_best <= earlyThreshold VÀ (D_second_diff_label / D_best) >= minRatio (và margin >= minMargin)
 */
export function predictPartialSequence(classifier, partialSeq, options = {}) {
  const minFrames = options.minFrames || 18;
  if (!partialSeq || partialSeq.length < minFrames || classifier.dataset.length === 0) {
    return null;
  }

  const earlyThreshold = options.earlyThreshold !== undefined ? options.earlyThreshold : 1.25;
  const minRatio = options.minRatio !== undefined ? options.minRatio : 1.6;
  const minMargin = options.minMargin !== undefined ? options.minMargin : 0;

  // Lấy pool ứng viên (ưu tiên realDataset khi đã nạp mẫu VSL thật để không bị mẫu synthetic cướp early-trigger)
  const candidatePool = classifier.hasRealTemplates
    ? classifier.realDataset
    : classifier._selectCandidatePool(partialSeq);

  const L = partialSeq.length;
  const dim = partialSeq[0].length;
  const queryLayout = (options && options.featureLayout) || classifier.featureLayout;
  classifier._ensureQueryBuffers(L, dim);
  const flatA = classifier._queryFlatBuf;
  const dirsA = classifier._queryDirsBuf;
  const queryMask = fillFlatSequenceAndDirs(partialSeq, flatA, dirsA, L, dim, queryLayout);

  const armW2 = classifier.armWeight * classifier.armWeight;
  const handW2 = classifier.handWeight * classifier.handWeight;
  const interW2 = classifier.interWeight * classifier.interWeight;
  const dirW = classifier.directionWeight;
  const band = classifier.band;

  let bestSample = null;
  let bestDist = Infinity;
  let secondSample = null;
  let secondDist = Infinity;

  const poolLen = candidatePool.length;
  classifier._ensurePoolBuffers(poolLen);
  const lbScores = classifier._lbScores;
  const candOrder = classifier._candOrder;
  const useLbKeogh = poolLen > 6;
  const envL = classifier._envL;
  const envU = classifier._envU;

  if (useLbKeogh) {
    buildKeoghEnvelopes(flatA, L, dim, band, envL, envU, queryMask);
    const useArmStage = dim >= 20 && classifier.armWeight > 0;

    for (let idx = 0; idx < poolLen; idx++) {
      candOrder[idx] = idx;
      const sample = candidatePool[idx];
      const prefixLen = sample.seqLen < L ? sample.seqLen : L;
      if (prefixLen === 0) {
        lbScores[idx] = Infinity;
      } else if (sample.dim === dim && (L - prefixLen) + 2 <= band) {
        lbScores[idx] = useArmStage
          ? computeLbKeoghArm(envL, envU, sample.flatSeq, L, prefixLen, dim, classifier.armWeight, queryMask | sample.nzMask)
          : computeLbKeogh(envL, envU, sample.flatSeq, L, prefixLen, dim, armW2, handW2, interW2, queryMask | sample.nzMask);
      } else {
        lbScores[idx] = -1;
      }
    }
    classifier._sortOrderByLb(candOrder, lbScores, poolLen);
  }

  // So khớp prefix DTW không cắt mảng (.slice) + exact 2-stage LB_Keogh pruning & early abandon
  const useFullStageCheck = useLbKeogh && dim >= 20 && classifier.armWeight > 0;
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

    classifier._ensureRowBuffers(prefixLen);

    const dist = sample.dim === dim
      ? computeDtwFlat(
          flatA, L, dirsA,
          sample.flatSeq, prefixLen, sample.flatDirs,
          dim, band,
          armW2, handW2, interW2,
          dirW, maxRowCost,
          classifier._prevRow, classifier._currRow,
          activeMask
        )
      : computeDtwDistance(partialSeq, sample.sequence.slice(0, prefixLen), band, {
          directionWeight: dirW,
          armWeight: classifier.armWeight,
          handWeight: classifier.handWeight,
          interWeight: classifier.interWeight,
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
