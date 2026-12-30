/**
 * Dynamic Time Warping (DTW) Classifier với Cây Phân Cấp (Hierarchical Clustering)
 * - Tầng 1: Lọc nhanh ứng viên theo hình thái bàn tay (Hand Shape Cluster: Open Palm, Fist, Pinch, V-Shape, Two-Handed...)
 * - Tầng 2: Căn chỉnh thời gian phi tuyến tính với dải Sakoe-Chiba (Sakoe-Chiba Banded DTW)
 * - Giảm chi phí tính toán từ O(N * L * W) xuống O((N/K) * L * W), giải quyết triệt để nghẽn khung hình khi kho mẫu đạt 200+ từ.
 * - Hỗ trợ Few-shot learning và chống phát nhầm bằng kiểm tra biên độ khoảng cách (Margin gating).
 *
 * Façade preserving 100% of the public API and `DtwGestureClassifier` prototype contract.
 */

import { SAKOE_CHIBA_BAND } from '../config/constants.js';
import {
  frameDistance,
  FEATURE_LAYOUTS,
  extractDirectionVector,
  computeCovarianceWeightedDistance
} from './classifiers/dtwDistanceKernel.js';
import { sortOrderByLb } from './classifiers/lbKeoghEnvelopes.js';
import { computeDtwDistance } from './classifiers/dtwFlatSolver.js';
import {
  computeStaticMetadataFlat,
  prepareSample,
  buildClusterIndex,
  selectCandidatePool,
  hasActiveLandmarks
} from './classifiers/templatePoolIndexer.js';
import {
  predictRealTemplatePool,
  predictStaticSample
} from './classifiers/realAndStaticMatcher.js';
import { predictDynamicSequence } from './classifiers/dtwSequenceMatcher.js';
import { predictPartialSequence } from './classifiers/partialPrefixMatcher.js';

export {
  frameDistance,
  FEATURE_LAYOUTS,
  extractDirectionVector,
  computeCovarianceWeightedDistance,
  computeDtwDistance
};

export class DtwGestureClassifier {
  constructor(options = {}) {
    this.k = options.k || 3;
    this.band = options.band || SAKOE_CHIBA_BAND;
    this.maxAllowedDistance = options.maxAllowedDistance || 2.4;
    this.realMaxAllowedDistance = options.realMaxAllowedDistance ?? 3.85;
    this.realSoftmaxTemp = options.realSoftmaxTemp ?? 0.38;
    this.angleInvariantWeight = options.angleInvariantWeight ?? 0.42;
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
    this._mergedRealPool = [];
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
    this._realSoftmaxWeights = new Float64Array(64);
    this._topKDist = new Float64Array(Math.max(1, this.k));
    this._topKLabel = new Array(Math.max(1, this.k));
    this._topKTitle = new Array(Math.max(1, this.k));
    this._topKSample = new Array(Math.max(1, this.k));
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
    sortOrderByLb(order, lbScores, len);
  }

  _ensureRowBuffers(m) {
    if (this._prevRow.length < m + 1) {
      const nextCap = Math.max(m + 1, this._prevRow.length * 2);
      this._prevRow = new Float32Array(nextCap);
      this._currRow = new Float32Array(nextCap);
    }
  }

  _computeStaticMetadataFlat(flatSeq, seqLen, dim) {
    return computeStaticMetadataFlat(flatSeq, seqLen, dim, this.staticMotionThreshold);
  }

  _prepareSample(s) {
    return prepareSample(this, s);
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
    buildClusterIndex(this);
  }

  _selectCandidatePool(inputSeq) {
    return selectCandidatePool(this, inputSeq);
  }

  _hasActiveLandmarks(inputSeq, dim) {
    return hasActiveLandmarks(inputSeq, dim);
  }

  _predictRealTemplatePool(inputSeq, flatA, dirsA, queryMask, n, dim, queryLayout, options = {}) {
    return predictRealTemplatePool(this, inputSeq, flatA, dirsA, queryMask, n, dim, queryLayout, options);
  }

  predict(inputSeq, options = {}) {
    return predictDynamicSequence(this, inputSeq, options);
  }

  predictStatic(frame162, options = {}) {
    return predictStaticSample(this, frame162, options);
  }

  predictPartial(partialSeq, options = {}) {
    return predictPartialSequence(this, partialSeq, options);
  }
}
