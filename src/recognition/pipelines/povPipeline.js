/**
 * POV Recognition Pipeline
 * Pipeline chuyên biệt cho Góc nhìn thứ nhất (POV Mũ hoặc camera sau điện thoại):
 * - Phân loại cử chỉ của chính người đeo mũ
 * - Lọc bỏ bàn tay từ mép trên (Ego-filter)
 * - Tích hợp bộ chuyển đổi thuận tay trái (Left-Hand Adaptability)
 * - Kiểm tra ký hiệu tĩnh trước, sau đó mới qua Segmenter và Hierarchical DTW
 * - Phase 2: Rotation + Scale Invariant Normalization trước khi extract features
 */

import { extractPovFrameVector, isEgoHand } from '../features/povFeatures.js';
import { detectStaticSign } from '../staticSigns.js';
import { MotionSegmenter } from '../segmenter.js';
import { DtwGestureClassifier } from '../dtwClassifier.js';
import { DecisionGate } from '../decisionGate.js';
import { normalizeLandmarksBeforeFeatures } from '../normalization/rotationInvariant.js';
import { normalizeLandmarksScale } from '../normalization/scaleInvariant.js';

export class PovPipeline {
  constructor(datasetStore, onEnergy = () => {}) {
    this.datasetStore = datasetStore;
    this.isLeftHanded = false;
    this.classifier = new DtwGestureClassifier({ k: 3, maxAllowedDistance: 2.3, useClustering: true });
    this.segmenter = new MotionSegmenter({
      startMotionThreshold: 0.030,
      stopMotionThreshold: 0.014,
      onEnergyUpdate: onEnergy
    });
    this.gate = new DecisionGate({ minConfidence: 0.65, debounceMs: 700 });
    this.lastCompletedSequence = null;
    this.refresh();
  }

  setLeftHanded(enabled) {
    this.isLeftHanded = Boolean(enabled);
  }

  refresh() {
    this.classifier.loadDataset(this.datasetStore.getSamples());
  }

  takeCompletedSequence() {
    const seq = this.lastCompletedSequence;
    this.lastCompletedSequence = null;
    return seq;
  }

  /**
   * Normalize landmarks: rotation + scale invariant
   * Returns normalized landmarks + metadata for debugging
   */
  _normalizeLandmarks(leftHand, rightHand, pose = null) {
    // 1. Rotation normalization (canonical frame alignment)
    const rotationNorm = normalizeLandmarksBeforeFeatures({ leftHand, rightHand, pose });
    
    // 2. Scale normalization (unit palm scale)
    const scaleNorm = normalizeLandmarksScale({ 
      leftHand: rotationNorm.leftHand, 
      rightHand: rotationNorm.rightHand, 
      pose: rotationNorm.pose 
    });

    return {
      leftHand: scaleNorm.leftHand,
      rightHand: scaleNorm.rightHand,
      pose: scaleNorm.pose,
      meta: {
        leftMeta: rotationNorm.leftMeta,
        rightMeta: rotationNorm.rightMeta,
        scaleUsed: scaleNorm._scaleUsed
      }
    };
  }

  processFrame(leftHand, rightHand, timestamp, options = {}) {
    const opts = { isLeftHanded: this.isLeftHanded, ...options };
    const egoLeft = leftHand && isEgoHand(leftHand, opts) ? leftHand : null;
    const egoRight = rightHand && isEgoHand(rightHand, opts) ? rightHand : null;
    const hasHands = Boolean(egoLeft || egoRight);
    const activeHand = this.isLeftHanded ? (egoLeft || egoRight) : (egoRight || egoLeft);
    if (!hasHands || !activeHand) {
      this.gate.evaluate(null, timestamp);
    }

    // NORMALIZATION LAYER: Rotation + Scale invariant trước khi extract features
    let featureVector = null;
    let normActiveHand = null;
    if (hasHands) {
      const normalized = this._normalizeLandmarks(egoLeft, egoRight, null);
      normActiveHand = this.isLeftHanded ? (normalized.leftHand || normalized.rightHand) : (normalized.rightHand || normalized.leftHand);
      
      // 1. Trích xuất vector đặc trưng POV 162 chiều từ landmarks đã normalize
      featureVector = extractPovFrameVector(normalized.leftHand, normalized.rightHand, opts);
    } else {
      featureVector = extractPovFrameVector(null, null, opts);
    }

    // 2. Phân đoạn cử chỉ động (FSM Segmenter: theo dõi toàn bộ chuỗi hành động không bị ngắt quãng)
    const completedSequence = this.segmenter.processFrame(featureVector, timestamp, hasHands);
    if (completedSequence) {
      const dtwResult = this.classifier.predict(completedSequence);
      const gateRes = this.gate.evaluate(dtwResult, timestamp);
      if (gateRes.pass) {
        this.lastCompletedSequence = null;
        return { type: 'dynamic', ...gateRes.prediction };
      }
      // Phase 1 Task 2: DTW khong qua thi giu chuoi 35x162 cho SignNet fallback o main loop, khong tu du doan o day.
      this.lastCompletedSequence = completedSequence;
    }

    // 3. Nếu đang trong quá trình thực hiện chuỗi hành động động học -> Khóa hoàn toàn nhận diện tĩnh!
    if (this.segmenter.isGesturing() || !this.segmenter.isStationary()) {
      return null;
    }

    // 4. Chỉ khi bàn tay ở trạng thái nghỉ / giữ yên hoàn toàn mới kiểm tra ký hiệu tĩnh (Static Heuristic)
    // Static sign detection dùng landmarks gốc (chưa normalize) vì detectStaticSign dùng geometry thuần
    if (activeHand && this.segmenter.isStationary()) {
      const staticSign = detectStaticSign(activeHand);
      if (staticSign && staticSign.confidence >= 0.85) {
        const gateRes = this.gate.evaluate({
          label: staticSign.label || staticSign.rule,
          alias: staticSign.alias || staticSign.rule,
          title: staticSign.title,
          confidence: staticSign.confidence,
          spokenVi: staticSign.spokenVi,
          spokenEn: staticSign.spokenEn,
          icon: staticSign.icon,
          isStatic: true
        }, timestamp);

        if (gateRes.pass) {
          return { type: 'static', ...gateRes.prediction };
        }
      }
    }

    return null;
  }
}
