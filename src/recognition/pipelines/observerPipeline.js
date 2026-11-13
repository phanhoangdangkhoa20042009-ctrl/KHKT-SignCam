/**
 * Observer Recognition Pipeline (Chế độ Quan sát / Góc nhìn thứ 3)
 * Chuyên biệt cho người bình thường nhìn người câm đối diện:
 * - Trích xuất cả dáng người (Pose: vai, khuỷu, cổ tay) và 2 bàn tay
 * - Đảm bảo phân loại chính xác khi góc nhìn đối diện có cả thân người
 * - Dataset cách ly với POV để không bị nhầm lẫn
 * - Hỗ trợ người đối diện thuận tay trái (Left-Hand Adaptability)
 */

import { extractObserverFrameVector } from '../features/observerFeatures.js';
import { detectStaticSign } from '../staticSigns.js';
import { MotionSegmenter } from '../segmenter.js';
import { DtwGestureClassifier } from '../dtwClassifier.js';
import { DecisionGate } from '../decisionGate.js';

export class ObserverPipeline {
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

  processFrame(poseLandmarks, leftHand, rightHand, timestamp, options = {}) {
    const opts = { isLeftHanded: this.isLeftHanded, ...options };
    const hasTracking = Boolean((leftHand || rightHand) && (!poseLandmarks || poseLandmarks.length >= 15));
    const activeHand = this.isLeftHanded ? (leftHand || rightHand) : (rightHand || leftHand);
    if (!hasTracking || !activeHand) {
      this.gate.evaluate(null, timestamp);
    }

    // 1. Trích xuất vector đặc trưng Observer 162 chiều
    const featureVector = extractObserverFrameVector(poseLandmarks, leftHand, rightHand, opts);

    // 2. Phân đoạn cử chỉ động (FSM Segmenter: thu thập toàn bộ chuỗi hành động chuyển động)
    const completedSequence = this.segmenter.processFrame(featureVector, timestamp, hasTracking);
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

    // 3. Nếu đang trong quá trình vung tay thực hiện chuỗi hành động -> Khóa hoàn toàn nhận diện tĩnh!
    if (this.segmenter.isGesturing() || !this.segmenter.isStationary()) {
      return null;
    }

    // 4. Chỉ khi bàn tay ở trạng thái nghỉ / giữ yên hoàn toàn mới kiểm tra ký hiệu tĩnh (Static Heuristic)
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
