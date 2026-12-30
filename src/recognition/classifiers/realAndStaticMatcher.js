/**
 * Real VSL Template Pool Matcher & Static Sign (R2) Matcher.
 */

import { classifyFeatureVectorShape, HandShapeClusters } from '../clusters/handShapeCluster.js';
import { frameDistance } from './dtwDistanceKernel.js';
import { computeDtwFlat, computeDtwDistance } from './dtwFlatSolver.js';
import {
  FRAME_ANGLE_INV_DIM,
  extractAngleInvariantFrameSignature,
  computeAngleInvariantFrameDistance,
  extractAngleInvariantSequenceSignatures,
  computeAngleInvariantFlatDistance
} from '../normalization/angleTolerance.js';

const ANGLE_INV_MAX_STEPS = 15;
const _queryInvFlatScratch = new Float32Array(ANGLE_INV_MAX_STEPS * FRAME_ANGLE_INV_DIM);
const _staticQuerySigScratch = new Float32Array(FRAME_ANGLE_INV_DIM);

export function predictRealTemplatePool(
  classifier,
  inputSeq,
  flatA,
  dirsA,
  queryMask,
  n,
  dim,
  queryLayout,
  options = {}
) {
  const pool = (classifier._mergedRealPool && classifier._mergedRealPool.length > 0)
    ? classifier._mergedRealPool
    : classifier.realDataset;
  if (!pool || pool.length === 0) return null;

  const armW2 = classifier.armWeight * classifier.armWeight;
  const handW2 = classifier.handWeight * classifier.handWeight;
  const interW2 = classifier.interWeight * classifier.interWeight;
  const dirW = classifier.directionWeight;
  const band = classifier.band;
  const effectiveMaxDist = options.maxAllowedDistance !== undefined
    ? options.maxAllowedDistance
    : Math.max(classifier.maxAllowedDistance, classifier.realMaxAllowedDistance);
  const topKLimit = Math.max(1, Number.isInteger(options.topK) ? options.topK : 5);
  const angleInvariantWeight = options.angleInvariantWeight !== undefined
    ? options.angleInvariantWeight
    : (classifier.angleInvariantWeight ?? 0.42);
  const useAngleTolerance = dim >= 162 && angleInvariantWeight > 0;
  let queryInvFlat = null;
  let queryInvSteps = 0;

  const bestByLabel = new Map();
  for (let i = 0; i < pool.length; i++) {
    const sample = pool[i];
    const m = sample.seqLen;
    if (m === 0) continue;
    classifier._ensureRowBuffers(m);
    const activeMask = queryMask | sample.nzMask;
    let dist = sample.dim === dim
      ? computeDtwFlat(
          flatA, n, dirsA,
          sample.flatSeq, m, sample.flatDirs,
          dim, band,
          armW2, handW2, interW2,
          dirW, Infinity,
          classifier._prevRow, classifier._currRow,
          activeMask
        )
      : computeDtwDistance(inputSeq, sample.sequence, band, {
          directionWeight: dirW,
          armWeight: classifier.armWeight,
          handWeight: classifier.handWeight,
          interWeight: classifier.interWeight,
          featureLayout: queryLayout
        });

    if (!Number.isFinite(dist)) continue;

    // SO(3) ±20°–30° camera angle & 5–20% pose variance tolerance (zero-GC cached):
    // Extract query signature ONCE per query and lazy-cache template signature ONCE on sample.
    if (useAngleTolerance && sample.dim >= 162 && dist > 0.35 && dist < effectiveMaxDist * 2.2) {
      if (!queryInvFlat) {
        const qPacked = extractAngleInvariantSequenceSignatures(inputSeq, ANGLE_INV_MAX_STEPS, _queryInvFlatScratch);
        queryInvFlat = qPacked.flat;
        queryInvSteps = qPacked.steps;
      }
      if (!sample._angleInvFlat) {
        const sPacked = extractAngleInvariantSequenceSignatures(sample.sequence, ANGLE_INV_MAX_STEPS);
        sample._angleInvFlat = sPacked.flat;
        sample._angleInvSteps = sPacked.steps;
      }
      const invDist = computeAngleInvariantFlatDistance(
        queryInvFlat, queryInvSteps,
        sample._angleInvFlat, sample._angleInvSteps
      );
      if (Number.isFinite(invDist) && invDist < dist) {
        dist = (1 - angleInvariantWeight) * dist + angleInvariantWeight * invDist;
      }
    }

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

  // Calibrated softmax over class minimum distances for ensemble fusion & Beam Search topCandidates (zero-GC buffer reuse)
  const tau = classifier.realSoftmaxTemp > 0.05 ? classifier.realSoftmaxTemp : 0.38;
  const minDist = best.distance;
  if (!classifier._realSoftmaxWeights || classifier._realSoftmaxWeights.length < ranked.length) {
    classifier._realSoftmaxWeights = new Float64Array(Math.max(ranked.length, 64));
  }
  const weights = classifier._realSoftmaxWeights;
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

/**
 * R2: Nhận diện ký hiệu tĩnh (velocity = 0) từ một khung đặc trưng 162 chiều.
 * Ưu tiên hình thái bàn tay [20..157] + quan hệ 2 tay [158..161], directionWeight = 0,
 * armWeight mặc định = 0 để không phụ thuộc vị trí khung hình hay schema cánh tay Observer/POV.
 */
export function predictStaticSample(classifier, frame162, options = {}) {
  const emptyResult = {
    label: 'unknown',
    title: 'Chưa rõ cử chỉ',
    confidence: 0,
    distance: Infinity,
    margin: 0,
    secondLabel: null,
    isStatic: true
  };

  if (!frame162 || frame162.length < 162 || classifier.dataset.length === 0) {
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
  const maxDist = options.maxAllowedDistance !== undefined ? options.maxAllowedDistance : classifier.maxStaticDistance;

  let candidatePool = classifier.staticSamples;
  if (candidatePool.length === 0) {
    // Live hold-pose fallback: real video VSL templates often have human jitter > staticMotionThreshold,
    // so when staticSamples is empty, match against realDataset midpoint/nucleus poses (unless explicitly disabled).
    if (options.includeDynamicFallback === false) {
      return emptyResult;
    }
    if (classifier.realDataset && classifier.realDataset.length > 0) {
      candidatePool = classifier.realDataset;
    } else if (options.includeDynamicFallback) {
      candidatePool = classifier.dataset;
    } else {
      return emptyResult;
    }
  }

  // Chỉ lọc theo cụm khi kho mẫu tĩnh lớn để tránh bỏ sót hình thái bàn tay ở ranh giới cụm
  if (classifier.useClustering && candidatePool.length > 200) {
    const targetCluster = classifyFeatureVectorShape(frame162);
    const primary = classifier.staticClusterMap.get(targetCluster) || [];
    const twoHanded = targetCluster !== HandShapeClusters.TWO_HANDED
      ? (classifier.staticClusterMap.get(HandShapeClusters.TWO_HANDED) || [])
      : [];
    const combined = [...primary, ...twoHanded];
    if (combined.length >= 3) {
      candidatePool = combined;
    }
  }

  const distOpts = { armWeight, handWeight, interWeight };
  const querySig = extractAngleInvariantFrameSignature(frame162, _staticQuerySigScratch);
  const angleBlend = options.angleInvariantWeight !== undefined
    ? options.angleInvariantWeight
    : (classifier.angleInvariantWeight ?? 0.45);

  // Zero-GC single-pass Top-K & inter-class second-best tracking (no per-sample object array allocation)
  const k = Math.max(1, classifier.k);
  if (!classifier._topKDist || classifier._topKDist.length < k) {
    classifier._topKDist = new Float64Array(k);
    classifier._topKSample = new Array(k);
  }
  if (!classifier._topKSample || classifier._topKSample.length < k) {
    classifier._topKSample = new Array(k);
  }
  const topKDist = classifier._topKDist;
  const topKSample = classifier._topKSample;
  let topKCount = 0;

  let bestDist = Infinity;
  let bestSample = null;
  let secondDist = Infinity;
  let secondLabel = null;

  for (let i = 0; i < candidatePool.length; i++) {
    const sample = candidatePool[i];
    const proto = sample.staticPrototype || sample.sequence[Math.floor(sample.sequence.length / 2)];
    let dist = frameDistance(frame162, proto, distOpts);
    if (angleBlend > 0 && proto && proto.length >= 162 && dist > 0.2) {
      if (!sample._angleInvProto) {
        sample._angleInvProto = extractAngleInvariantFrameSignature(proto);
      }
      const invDist = computeAngleInvariantFrameDistance(querySig, sample._angleInvProto, { armAngleWeight: armWeight > 0 ? 1.6 : 0 });
      if (Number.isFinite(invDist) && invDist < dist) {
        dist = (1 - angleBlend) * dist + angleBlend * invDist;
      }
    }

    if (dist < bestDist) {
      if (bestSample && sample.label !== bestSample.label && bestDist < secondDist) {
        secondDist = bestDist;
        secondLabel = bestSample.label;
      }
      bestDist = dist;
      bestSample = sample;
    } else if (bestSample && sample.label !== bestSample.label && dist < secondDist) {
      secondDist = dist;
      secondLabel = sample.label;
    }

    if (topKCount < k || dist < topKDist[k - 1]) {
      let pos = topKCount < k ? topKCount++ : k - 1;
      while (pos > 0 && dist < topKDist[pos - 1]) {
        topKDist[pos] = topKDist[pos - 1];
        topKSample[pos] = topKSample[pos - 1];
        pos--;
      }
      topKDist[pos] = dist;
      topKSample[pos] = sample;
    }
  }

  if (!bestSample) return emptyResult;
  const margin = secondDist < Infinity ? (secondDist - bestDist) : 1.0;

  if (bestDist > maxDist) {
    return {
      label: 'unknown',
      title: 'Chưa rõ cử chỉ',
      confidence: 0.1,
      distance: parseFloat(bestDist.toFixed(3)),
      margin: parseFloat(margin.toFixed(3)),
      secondLabel,
      isStatic: true
    };
  }

  const votes = {};
  const metaByLabel = {};
  let totalWeight = 0;

  for (let i = 0; i < topKCount; i++) {
    const match = topKSample[i];
    const weight = 1 / (topKDist[i] + 1e-4);
    votes[match.label] = (votes[match.label] || 0) + weight;
    if (!metaByLabel[match.label]) {
      metaByLabel[match.label] = match;
    }
    totalWeight += weight;
  }

  let winningLabel = bestSample.label;
  let maxWeight = 0;
  for (const [label, weight] of Object.entries(votes)) {
    if (weight > maxWeight) {
      maxWeight = weight;
      winningLabel = label;
    }
  }

  const rawRatio = maxWeight / totalWeight;
  const distanceScore = Math.max(0, 1 - bestDist / maxDist);
  const confidence = Math.min(0.99, rawRatio * 0.4 + distanceScore * 0.6);
  const winner = metaByLabel[winningLabel] || bestSample;

  return {
    label: winningLabel,
    title: winner.title || winningLabel,
    spokenVi: winner.spokenVi,
    spokenEn: winner.spokenEn,
    confidence: parseFloat(confidence.toFixed(3)),
    distance: parseFloat(bestDist.toFixed(3)),
    margin: parseFloat(margin.toFixed(3)),
    secondLabel,
    isStatic: true
  };
}
