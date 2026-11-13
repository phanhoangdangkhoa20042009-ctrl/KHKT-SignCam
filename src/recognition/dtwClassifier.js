/**
 * Dynamic Time Warping (DTW) Classifier với Cây Phân Cấp (Hierarchical Clustering)
 * - Tầng 1: Lọc nhanh ứng viên theo hình thái bàn tay (Hand Shape Cluster: Open Palm, Fist, Pinch, V-Shape, Two-Handed...)
 * - Tầng 2: Căn chỉnh thời gian phi tuyến tính với dải Sakoe-Chiba (Sakoe-Chiba Banded DTW)
 * - Giảm chi phí tính toán từ O(N * L * W) xuống O((N/K) * L * W), giải quyết triệt để nghẽn khung hình khi kho mẫu đạt 200+ từ.
 * - Hỗ trợ Few-shot learning và chống phát nhầm bằng kiểm tra biên độ khoảng cách (Margin gating).
 */

import { SAKOE_CHIBA_BAND } from '../config/constants.js';
import { getSequenceCluster, HandShapeClusters } from './clusters/handShapeCluster.js';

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

  // Phân rã vector 162 chiều thành 3 thành phần có trọng số độc lập:
  // 1. Arm & Body Location (indices 0..19): Tọa độ không gian cổ tay, khuỷu tay, góc nâng vai
  // 2. Hand Shape Morphology (indices 20..157): Khớp xương và 5 đầu ngón tay
  // 3. Inter-hand Relations (indices 158..len-1): Khoảng cách và độ lệch tương đối 2 tay
  let sArm = 0;
  for (let i = 0; i < 20; i++) {
    const diff = v1[i] - v2[i];
    sArm += diff * diff;
  }
  const dArm = Math.sqrt(sArm);

  let sHand = 0;
  const handEnd = Math.min(len, 158);
  for (let i = 20; i < handEnd; i++) {
    const diff = v1[i] - v2[i];
    sHand += diff * diff;
  }
  const dHand = Math.sqrt(sHand);

  let sInter = 0;
  for (let i = handEnd; i < len; i++) {
    const diff = v1[i] - v2[i];
    sInter += diff * diff;
  }
  const dInter = Math.sqrt(sInter);

  // Khuếch đại vị trí không gian cánh tay/cơ thể (armWeight = 3.5):
  // Cân bằng trọng số giữa 20 chiều cánh tay và 138 chiều ngón tay,
  // đảm bảo cử chỉ ở cằm (y=0.25) và ngực (y=0.60) tách biệt rạch ròi ngay cả khi cùng thế tay.
  const armWeight = options.armWeight !== undefined ? options.armWeight : 3.5;
  const handWeight = options.handWeight !== undefined ? options.handWeight : 1.0;
  const interWeight = options.interWeight !== undefined ? options.interWeight : 1.5;

  return Math.sqrt(
    (armWeight * dArm) ** 2 +
    (handWeight * dHand) ** 2 +
    (interWeight * dInter) ** 2
  );
}

/**
 * Trích xuất vector vận tốc có hướng giữa 2 frame liên tiếp
 * Ưu tiên tọa độ cổ tay (Global Wrist Coordinate) hoặc các chiều tọa độ cơ sở
 */
export function extractDirectionVector(currFrame, prevFrame) {
  if (!currFrame || !prevFrame) return { dx: 0, dy: 0, mag: 0 };
  
  let xIdx = 0;
  let yIdx = 1;
  
  // Nếu là vector POV/Observer (162 chiều):
  // Cổ tay phải tại index 11, 12; Cổ tay trái tại index 1, 2
  if (currFrame.length >= 20) {
    const rightPresence = currFrame[10] || 0;
    if (rightPresence > 0.5) {
      xIdx = 11;
      yIdx = 12;
    } else {
      xIdx = 1;
      yIdx = 2;
    }
  }

  const dx = (currFrame[xIdx] || 0) - (prevFrame[xIdx] || 0);
  const dy = (currFrame[yIdx] || 0) - (prevFrame[yIdx] || 0);
  const mag = Math.sqrt(dx * dx + dy * dy);

  return { dx, dy, mag };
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

export function computeDtwDistance(seqA, seqB, band = SAKOE_CHIBA_BAND, options = {}) {
  const n = seqA.length;
  const m = seqB.length;
  if (n === 0 || m === 0) return Infinity;

  const effectiveBand = Math.max(band, Math.abs(n - m) + 2);
  const directionWeight = options.directionWeight !== undefined ? options.directionWeight : 0.65;

  // Tính toán trước vector vận tốc có hướng cho từng frame trong chuỗi
  const dirsA = new Array(n);
  dirsA[0] = { dx: 0, dy: 0, mag: 0 };
  for (let i = 1; i < n; i++) {
    dirsA[i] = extractDirectionVector(seqA[i], seqA[i - 1]);
  }

  const dirsB = new Array(m);
  dirsB[0] = { dx: 0, dy: 0, mag: 0 };
  for (let j = 1; j < m; j++) {
    dirsB[j] = extractDirectionVector(seqB[j], seqB[j - 1]);
  }

  let prevRow = new Float32Array(m + 1).fill(Infinity);
  let currRow = new Float32Array(m + 1).fill(Infinity);
  prevRow[0] = 0;

  for (let i = 1; i <= n; i++) {
    currRow.fill(Infinity);
    const jStart = Math.max(1, i - effectiveBand);
    const jEnd = Math.min(m, i + effectiveBand);

    const dirA = dirsA[i - 1];

    for (let j = jStart; j <= jEnd; j++) {
      let cost;
      const dirB = dirsB[j - 1];

      if (options.varianceWeights) {
        cost = computeCovarianceWeightedDistance(
          seqA[i - 1],
          seqB[j - 1],
          options.varianceWeights,
          dirA,
          dirB,
          options
        );
      } else {
        const baseCost = frameDistance(seqA[i - 1], seqB[j - 1], options);
        
        // Phạt theo hướng chuyển động (Directional Cosine Penalty):
        // Nếu cả hai tay đều đang chuyển động đáng kể nhưng ngược chiều nhau
        let dirPenalty = 0;
        if (dirA.mag > 0.005 && dirB.mag > 0.005 && directionWeight > 0) {
          const dot = dirA.dx * dirB.dx + dirA.dy * dirB.dy;
          const cosSim = dot / (dirA.mag * dirB.mag + 1e-6);
          // cosSim = 1 (cùng hướng, phạt = 0)
          // cosSim = 0 (vuông góc, phạt nhẹ)
          // cosSim = -1 (ngược hướng hoàn toàn, phạt cực nặng)
          if (cosSim < 0.3) {
            dirPenalty = (1 - cosSim) * directionWeight;
          }
        }
        cost = baseCost + dirPenalty;
      }

      const minPrev = Math.min(prevRow[j], currRow[j - 1], prevRow[j - 1]);
      currRow[j] = cost + minPrev;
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
    this.directionWeight = options.directionWeight !== undefined ? options.directionWeight : 0.65;
    this.armWeight = options.armWeight !== undefined ? options.armWeight : 3.5;
    this.handWeight = options.handWeight !== undefined ? options.handWeight : 1.0;
    this.interWeight = options.interWeight !== undefined ? options.interWeight : 1.5;
    this.useClustering = options.useClustering !== false;
    this.clusterMap = new Map();
    this.dataset = [];
  }

  loadDataset(samples) {
    if (Array.isArray(samples)) {
      this.dataset = samples.map(s => {
        const cluster = s.cluster || getSequenceCluster(s.sequence);
        return {
          ...s,
          cluster,
          sequence: s.sequence.map(f => [...f])
        };
      });
      this._buildClusterIndex();
    }
  }

  _buildClusterIndex() {
    this.clusterMap.clear();
    for (const s of this.dataset) {
      const c = s.cluster || HandShapeClusters.OPEN_PALM;
      if (!this.clusterMap.has(c)) {
        this.clusterMap.set(c, []);
      }
      this.clusterMap.get(c).push(s);
    }
  }

  predict(inputSeq) {
    if (this.dataset.length === 0) {
      return {
        label: 'none',
        title: 'Chưa có mẫu',
        confidence: 0,
        distance: Infinity,
        margin: 0
      };
    }

    // Tầng 1: Chọn danh sách mẫu ứng viên qua bộ lọc phân cấp Hand Shape Cluster
    let candidatePool = this.dataset;

    if (this.useClustering && this.dataset.length > 12) {
      const targetCluster = getSequenceCluster(inputSeq);
      const primaryCandidates = this.clusterMap.get(targetCluster) || [];
      const twoHandedCandidates = targetCluster !== HandShapeClusters.TWO_HANDED ? (this.clusterMap.get(HandShapeClusters.TWO_HANDED) || []) : [];

      const combined = [...primaryCandidates, ...twoHandedCandidates];

      // Nếu nhóm cụm có ít nhất 3 mẫu, ta chỉ so khớp chi tiết DTW trên nhóm này
      if (combined.length >= 3) {
        candidatePool = combined;
      }
    }

    // Tầng 2: So khớp chuỗi Sakoe-Chiba DTW trên tập ứng viên đã lọc
    const distances = candidatePool.map(sample => ({
      label: sample.label,
      title: sample.title,
      distance: computeDtwDistance(inputSeq, sample.sequence, this.band, {
        directionWeight: this.directionWeight,
        armWeight: this.armWeight,
        handWeight: this.handWeight,
        interWeight: this.interWeight
      })
    }));

    distances.sort((a, b) => a.distance - b.distance);
    const best = distances[0];
    const second = distances[1] || { distance: best.distance + 1.0 };
    const margin = second.distance - best.distance;

    // Nếu khoảng cách vượt ngưỡng từ chối
    if (best.distance > this.maxAllowedDistance) {
      return {
        label: 'unknown',
        title: 'Chưa rõ cử chỉ',
        confidence: 0.1,
        distance: best.distance,
        margin
      };
    }

    // Bầu chọn kNN
    const topK = distances.slice(0, Math.min(this.k, distances.length));
    const votes = {};
    const titles = {};
    let totalWeight = 0;

    for (const match of topK) {
      const weight = 1 / (match.distance + 1e-4);
      votes[match.label] = (votes[match.label] || 0) + weight;
      titles[match.label] = match.title;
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
    const distancePenalty = Math.max(0, 1 - best.distance / this.maxAllowedDistance);
    const confidence = Math.min(0.99, rawRatio * 0.4 + distancePenalty * 0.6);

    return {
      label: winningLabel,
      title: titles[winningLabel] || winningLabel,
      confidence: parseFloat(confidence.toFixed(3)),
      distance: parseFloat(best.distance.toFixed(3)),
      margin: parseFloat(margin.toFixed(3))
    };
  }

  /**
   * Task 2.4 (Ý tưởng 10): Tự động ngắt sớm (Early Gesture Exit)
   * Nhận diện chuỗi cử chỉ dở dang (Prefix DTW) khi mới thực hiện 60-70% thời lượng.
   * Điều kiện kích hoạt: D_best < earlyThreshold VÀ (D_second / D_best) > 1.6
   * 
   * @param {Array<Array<number>>} partialSeq - Chuỗi cử chỉ ngắn (>= 18-24 frames)
   * @param {Object} options - Tùy chọn { minFrames: 18, earlyThreshold: 1.25, minRatio: 1.6 }
   * @returns {Object|null}
   */
  predictPartial(partialSeq, options = {}) {
    const minFrames = options.minFrames || 18;
    if (!partialSeq || partialSeq.length < minFrames || this.dataset.length === 0) {
      return null;
    }

    const earlyThreshold = options.earlyThreshold || 1.25;
    const minRatio = options.minRatio || 1.6;

    // Lấy pool ứng viên theo cụm
    let candidatePool = this.dataset;
    if (this.useClustering && this.dataset.length > 12) {
      const targetCluster = getSequenceCluster(partialSeq);
      const primaryCandidates = this.clusterMap.get(targetCluster) || [];
      const twoHandedCandidates = targetCluster !== HandShapeClusters.TWO_HANDED ? (this.clusterMap.get(HandShapeClusters.TWO_HANDED) || []) : [];
      const combined = [...primaryCandidates, ...twoHandedCandidates];
      if (combined.length >= 3) {
        candidatePool = combined;
      }
    }

    // Cắt mẫu chuẩn về độ dài tương ứng để so khớp prefix DTW
    const L = partialSeq.length;
    const distances = candidatePool.map(sample => {
      const prefixSample = sample.sequence.slice(0, L);
      return {
        label: sample.label,
        title: sample.title,
        distance: computeDtwDistance(partialSeq, prefixSample, this.band, {
          directionWeight: this.directionWeight,
          armWeight: this.armWeight,
          handWeight: this.handWeight,
          interWeight: this.interWeight
        })
      };
    });

    distances.sort((a, b) => a.distance - b.distance);
    const best = distances[0];
    const second = distances[1] || { distance: best.distance + 2.0 };
    const ratio = second.distance / (best.distance + 1e-5);
    const margin = second.distance - best.distance;

    // Kiểm tra điều kiện ngắt sớm: Khoảng cách đủ nhỏ và vượt trội rõ rệt so với mẫu thứ 2
    if (best.distance <= earlyThreshold && ratio >= minRatio) {
      const confidence = Math.min(0.99, Math.max(0.65, 1 - best.distance / 2.0));
      return {
        label: best.label,
        title: best.title || best.label,
        confidence: parseFloat(confidence.toFixed(3)),
        distance: parseFloat(best.distance.toFixed(3)),
        margin: parseFloat(margin.toFixed(3)),
        isEarlyExit: true,
        framesProcessed: L
      };
    }

    return null;
  }
}
