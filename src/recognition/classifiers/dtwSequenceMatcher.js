/**
 * Full-Sequence Dynamic DTW Matcher with Two-Stage LB_Keogh Pruning and kNN Voting.
 */

import { FEATURE_LAYOUTS, fillFlatSequenceAndDirs } from './dtwDistanceKernel.js';
import {
  buildKeoghEnvelopes,
  computeLbKeoghArm,
  computeLbKeogh
} from './lbKeoghEnvelopes.js';
import { computeDtwFlat, computeDtwDistance } from './dtwFlatSolver.js';

export function predictDynamicSequence(classifier, inputSeq, options = {}) {
  if (classifier.dataset.length === 0 || !inputSeq || inputSeq.length === 0) {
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
  if (!classifier._hasActiveLandmarks(inputSeq, dim)) {
    return {
      label: 'unknown',
      title: 'Chưa rõ cử chỉ',
      confidence: 0,
      distance: Infinity,
      margin: 0,
      topCandidates: []
    };
  }

  const rawLayout = (options && options.featureLayout) || classifier.featureLayout;
  const queryLayout = (rawLayout === FEATURE_LAYOUTS.OBSERVER || rawLayout === 'observer_162')
    ? FEATURE_LAYOUTS.OBSERVER
    : FEATURE_LAYOUTS.POV;
  classifier._ensureQueryBuffers(n, dim);
  const flatA = classifier._queryFlatBuf;
  const dirsA = classifier._queryDirsBuf;
  const queryMask = fillFlatSequenceAndDirs(inputSeq, flatA, dirsA, n, dim, queryLayout);

  // M5 fix: Khi có mẫu VSL thật (vsl_clean_templates.json), ưu tiên so khớp kho mẫu thật trước!
  // Synthetic defaultDataset chỉ dùng làm fallback khi không có mẫu thật hoặc allowSyntheticFallback === true.
  if (classifier.hasRealTemplates && options.useRealTemplates !== false) {
    const realRes = classifier._predictRealTemplatePool(inputSeq, flatA, dirsA, queryMask, n, dim, queryLayout, options);
    if (realRes && (realRes.label !== 'unknown' || !options.allowSyntheticFallback)) {
      return realRes;
    }
  }

  // Tầng 1: Chọn danh sách mẫu ứng viên qua bộ lọc phân cấp Hand Shape Cluster
  const candidatePool = classifier._selectCandidatePool(inputSeq);

  const armW2 = classifier.armWeight * classifier.armWeight;
  const handW2 = classifier.handWeight * classifier.handWeight;
  const interW2 = classifier.interWeight * classifier.interWeight;
  const dirW = classifier.directionWeight;
  const band = classifier.band;

  const k = Math.max(1, classifier.k);
  if (classifier._topKDist.length < k) {
    classifier._topKDist = new Float64Array(k);
    classifier._topKLabel = new Array(k);
    classifier._topKTitle = new Array(k);
  }
  const topKDist = classifier._topKDist;
  const topKLabel = classifier._topKLabel;
  const topKTitle = classifier._topKTitle;
  let topKCount = 0;

  let bestDist = Infinity;
  let bestLabel = null;
  let bestTitle = '';
  let secondDist = Infinity;
  const seenClassBest = new Map();

  const poolLen = candidatePool.length;
  classifier._ensurePoolBuffers(poolLen);
  const lbScores = classifier._lbScores;
  const candOrder = classifier._candOrder;

  // Tầng 2A: Cận dưới 2 tầng LB_Keogh chính xác 100% (Arm 10-20d -> Full 162d) + sắp xếp tăng dần
  const useLbKeogh = poolLen > 6;
  const envL = classifier._envL;
  const envU = classifier._envU;
  if (useLbKeogh) {
    buildKeoghEnvelopes(flatA, n, dim, band, envL, envU, queryMask);
    const useArmStage = dim >= 20 && classifier.armWeight > 0;

    for (let idx = 0; idx < poolLen; idx++) {
      candOrder[idx] = idx;
      const sample = candidatePool[idx];
      const m = sample.seqLen;
      if (m === 0) {
        lbScores[idx] = Infinity;
      } else if (sample.dim === dim && m <= n && (n - m) + 2 <= band) {
        lbScores[idx] = useArmStage
          ? computeLbKeoghArm(envL, envU, sample.flatSeq, n, m, dim, classifier.armWeight, queryMask | sample.nzMask)
          : computeLbKeogh(envL, envU, sample.flatSeq, n, m, dim, armW2, handW2, interW2, queryMask | sample.nzMask);
      } else {
        lbScores[idx] = -1;
      }
    }
    classifier._sortOrderByLb(candOrder, lbScores, poolLen);
  }

  // Tầng 2B: So khớp chuỗi Sakoe-Chiba DTW trên tập ứng viên với exact 2-stage LB pruning & early abandon
  const useFullStageCheck = useLbKeogh && dim >= 20 && classifier.armWeight > 0;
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

    classifier._ensureRowBuffers(m);

    const dist = sample.dim === dim
      ? computeDtwFlat(
          flatA, n, dirsA,
          sample.flatSeq, m, sample.flatDirs,
          dim, band,
          armW2, handW2, interW2,
          dirW, maxRowCost,
          classifier._prevRow, classifier._currRow,
          activeMask
        )
      : computeDtwDistance(inputSeq, sample.sequence, band, {
          directionWeight: dirW,
          armWeight: classifier.armWeight,
          handWeight: classifier.handWeight,
          interWeight: classifier.interWeight,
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
    const score = Math.max(0.01, Math.min(0.99, 1 - item.distance / Math.max(classifier.maxAllowedDistance, 1e-4)));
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
  if (bestDist > classifier.maxAllowedDistance) {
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
  const distancePenalty = Math.max(0, 1 - bestDist / classifier.maxAllowedDistance);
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
