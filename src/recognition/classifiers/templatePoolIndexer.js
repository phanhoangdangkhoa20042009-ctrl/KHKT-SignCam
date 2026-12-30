/**
 * Template Pool Indexer — Sample flattening, static-sign metadata extraction,
 * hierarchical hand-shape cluster indexing, candidate pool selection, and landmark presence checks.
 */

import { getSequenceCluster, HandShapeClusters } from '../clusters/handShapeCluster.js';
import {
  FEATURE_LAYOUTS,
  NZ_ALL,
  fillFlatSequenceAndDirs
} from './dtwDistanceKernel.js';

export function computeStaticMetadataFlat(flatSeq, seqLen, dim, staticMotionThreshold) {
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
    isStaticTemplate: maxRange < staticMotionThreshold,
    staticPrototype: prototype
  };
}

export function prepareSample(classifier, s) {
  const seq = s.sequence || [];
  const seqLen = seq.length;
  const dim = seqLen > 0 && seq[0] ? seq[0].length : 0;
  const flatSeq = new Float32Array(seqLen * dim);
  const flatDirs = new Float32Array(seqLen * 3);
  let nzMask = NZ_ALL;

  const rawSampleLayout = s.featureLayout || classifier.featureLayout;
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
  const { isStaticTemplate, staticPrototype } = classifier._computeStaticMetadataFlat(flatSeq, seqLen, dim);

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

export function buildClusterIndex(classifier) {
  classifier.clusterMap.clear();
  classifier._combinedClusterPools.clear();
  classifier.staticSamples = [];
  classifier.staticClusterMap.clear();
  classifier.realDataset = [];
  classifier.syntheticDataset = [];
  classifier.hasRealTemplates = false;

  let maxSeqLen = 64;
  for (const s of classifier.dataset) {
    if (s.seqLen > maxSeqLen) maxSeqLen = s.seqLen;
    if (s.isRealVsl) {
      classifier.realDataset.push(s);
      classifier.hasRealTemplates = true;
    } else {
      classifier.syntheticDataset.push(s);
    }
    const c = s.cluster || HandShapeClusters.OPEN_PALM;
    if (!classifier.clusterMap.has(c)) {
      classifier.clusterMap.set(c, []);
    }
    classifier.clusterMap.get(c).push(s);

    if (s.isStaticTemplate && s.staticPrototype) {
      classifier.staticSamples.push(s);
      if (!classifier.staticClusterMap.has(c)) {
        classifier.staticClusterMap.set(c, []);
      }
      classifier.staticClusterMap.get(c).push(s);
    }
  }

  // Precompute merged real + custom/non-overlapping synthetic pool ONCE (zero-GC hot loop)
  if (classifier.realDataset.length > 0) {
    const realLabels = new Set();
    for (let i = 0; i < classifier.realDataset.length; i++) {
      realLabels.add(classifier.realDataset[i].label);
    }
    const merged = classifier.realDataset.slice();
    for (let i = 0; i < classifier.syntheticDataset.length; i++) {
      const s = classifier.syntheticDataset[i];
      if (s && (s.isCustom || !realLabels.has(s.label))) {
        merged.push(s);
      }
    }
    classifier._mergedRealPool = merged;
  } else {
    classifier._mergedRealPool = [];
  }

  classifier._ensureRowBuffers(maxSeqLen);

  // Prebuild combined (primary + TWO_HANDED) pools once to avoid per-predict array spread
  const twoHanded = classifier.clusterMap.get(HandShapeClusters.TWO_HANDED) || [];
  for (const [c, primary] of classifier.clusterMap.entries()) {
    if (c === HandShapeClusters.TWO_HANDED) {
      classifier._combinedClusterPools.set(c, primary);
    } else {
      const combined = twoHanded.length > 0 ? [...primary, ...twoHanded] : primary;
      classifier._combinedClusterPools.set(c, combined);
    }
  }
}

export function selectCandidatePool(classifier, inputSeq) {
  if (!classifier.useClustering || classifier.dataset.length <= 12) {
    return classifier.dataset;
  }
  const targetCluster = getSequenceCluster(inputSeq);
  const combined = classifier._combinedClusterPools.get(targetCluster);
  if (combined && combined.length >= 3) {
    return combined;
  }
  const twoHanded = targetCluster !== HandShapeClusters.TWO_HANDED
    ? classifier.clusterMap.get(HandShapeClusters.TWO_HANDED)
    : null;
  if (twoHanded && twoHanded.length >= 3) {
    return twoHanded;
  }
  return classifier.dataset;
}

export function hasActiveLandmarks(inputSeq, dim) {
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
