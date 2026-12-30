/**
 * POV Recognition Pipeline
 * Pipeline chuyên biệt cho Góc nhìn thứ nhất (POV Mũ hoặc camera sau điện thoại):
 * - Phân loại cử chỉ của chính người đeo mũ
 * - Lọc bỏ bàn tay từ mép trên (Ego-filter)
 * - Tích hợp bộ chuyển đổi thuận tay trái (Left-Hand Adaptability)
 * - Kiểm tra ký hiệu động qua Segmenter + Hierarchical DTW, và ký hiệu tĩnh R2 (heuristic + static DTW fallback)
 */

import { extractPovFrameVector, isEgoHand } from '../features/povFeatures.js';
import {
  povToObserverFrameVector162,
  convertPovHandsSequenceToObserver162,
  clampPovPitchDeg,
  DEFAULT_HAT_POV_VIEWPOINT_OPTS
} from '../features/viewpointTransform.js';
import { detectStaticSign, matchStaticPosePrototypes } from '../staticSigns.js';
import { MotionSegmenter } from '../segmenter.js';
import { DtwGestureClassifier, FEATURE_LAYOUTS } from '../dtwClassifier.js';
import { DecisionGate } from '../decisionGate.js';
import { fuseDtwAndSignNet, REAL_VSL_GATE_THRESHOLDS } from './observerPipeline.js';

function resampleHandFrames(frames, targetLen = 35) {
  if (!Array.isArray(frames) || frames.length === 0) return [];
  if (frames.length === targetLen) return frames;
  const out = new Array(targetLen);
  const maxIdx = frames.length - 1;
  for (let i = 0; i < targetLen; i++) {
    const idx = Math.round((i / Math.max(1, targetLen - 1)) * maxIdx);
    out[i] = frames[idx];
  }
  return out;
}

export class PovPipeline {
  constructor(datasetStore, onEnergy = () => {}, options = {}) {
    this.datasetStore = datasetStore;
    this.isLeftHanded = false;
    this.povPitchDeg = clampPovPitchDeg(options.pitchDeg ?? DEFAULT_HAT_POV_VIEWPOINT_OPTS.pitchDeg);
    this.classifier = new DtwGestureClassifier({
      k: 3,
      maxAllowedDistance: 2.3,
      realMaxAllowedDistance: options.realMaxAllowedDistance ?? 3.85,
      featureLayout: FEATURE_LAYOUTS.POV,
      useClustering: true
    });
    this.segmenter = new MotionSegmenter({
      startMotionThreshold: 0.015,
      stopMotionThreshold: 0.008,
      stillFrameTolerance: 2,
      stillDurationMs: 32,
      minDurationFrames: 6,
      minDurationMs: 180,
      maxDurationFrames: 150,
      maxDurationMs: 2500,
      inflectionDipThreshold: 0.012,
      minContinuousFrames: 9,
      minContinuousMs: 300,
      continuousTransitionFrames: 32,
      continuousTransitionMs: 1050,
      maxContinuousFrames: 120,
      maxContinuousMs: 1800,
      overlapFrames: 4,
      overlapMs: 100,
      normalizeEnergyByDt: true,
      minStaticHoldFrames: 5,
      isObserverMode: false,
      onEnergyUpdate: onEnergy
    });
    this.gate = new DecisionGate({
      minConfidence: 0.65,
      minMargin: 0.012,
      debounceMs: 220,
      sameLabelCooldownMs: 1800,
      sourceThresholds: REAL_VSL_GATE_THRESHOLDS
    });
    this.minStaticConfirmFrames = options.minStaticConfirmFrames ?? 2;
    this.realVslStaticConfirmFrames = options.realVslStaticConfirmFrames ?? 4;
    this.staticSuppressAfterDynamicMs = options.staticSuppressAfterDynamicMs ?? 240;
    this._lastDynamicEndMs = -Infinity;
    this._staticCandidateLabel = null;
    this._staticCandidateCount = 0;
    this._earlyPollCounter = 0;
    this._earlyCandidateLabel = null;
    this._earlyCandidateCount = 0;
    this.staticPrototypes = Array.isArray(options.staticPrototypes) ? options.staticPrototypes : [];
    this._lastHandFrame = null;
    this._activeHandFrames = [];
    this.lastCompletedSequence = null;
    this.lastCompletedObserverSequence = null;
    this.lastCompletedDtwResult = null;
    this.signNetEngine = options.signNetEngine || null;
    this.onEnsembleResult = typeof options.onEnsembleResult === 'function' ? options.onEnsembleResult : null;
    this._ensembleBusy = false;
    this._pendingEnsemble = null;
    this.refresh();
  }

  setStaticPrototypes(prototypes) {
    this.staticPrototypes = Array.isArray(prototypes) ? prototypes : [];
  }

  setPovPitchDeg(pitchDeg) {
    this.povPitchDeg = clampPovPitchDeg(pitchDeg);
  }

  setSignNetEngine(engine, options = {}) {
    this.signNetEngine = engine || null;
    if (options && typeof options.onEnsembleResult === 'function') {
      this.onEnsembleResult = options.onEnsembleResult;
    }
  }

  _resetEarlyTriggerState() {
    this._earlyPollCounter = 0;
    this._earlyCandidateLabel = null;
    this._earlyCandidateCount = 0;
  }

  _tryEarlyTrigger(timestamp) {
    if (!this.segmenter.isGesturing() || this.segmenter.isEarlyTriggered()) {
      this._resetEarlyTriggerState();
      return null;
    }
    // When SignNet+DTW real ensemble is active, let the full gesture complete for neural+DTW fusion instead of premature DTW-only cut
    if (this.signNetEngine && typeof this.signNetEngine.isReady === 'function' && this.signNetEngine.isReady()) {
      return null;
    }
    const activeBuf = this.segmenter.getActiveBuffer();
    const elapsedMs = this.segmenter.getGestureElapsedMs(timestamp);
    if (elapsedMs < 250 || activeBuf.length < 10) {
      return null;
    }

    // Thăm dò mỗi 3 frame để giữ chi phí amortized < 1ms
    const pollIdx = this._earlyPollCounter++;
    if (pollIdx % 3 !== 0) {
      return null;
    }

    const targetLen = Math.max(12, Math.min(30, Math.round((elapsedMs / 850) * 35)));
    const partialSeq = this.segmenter.getPartialSequence(targetLen);
    if (!partialSeq) {
      this._earlyCandidateLabel = null;
      this._earlyCandidateCount = 0;
      return null;
    }

    const partial = this.classifier.predictPartial(partialSeq, {
      minFrames: 12,
      earlyThreshold: 1.25,
      minRatio: 1.55
    });

    if (!partial || !partial.label || partial.label === 'unknown' || partial.label === 'none') {
      this._earlyCandidateLabel = null;
      this._earlyCandidateCount = 0;
      return null;
    }

    const ratio = partial.ratio !== undefined
      ? partial.ratio
      : (partial.secondDistance !== undefined
          ? partial.secondDistance / (partial.distance + 1e-5)
          : (partial.distance + (partial.margin || 0)) / (partial.distance + 1e-5));

    // Hàng rào an toàn chống False Positive nghiêm ngặt:
    // margin >= 0.20 (hoặc khớp cực sát distance <= 0.35 với ratio >= 2.0 và margin >= 0.10)
    const passesMarginGuard =
      partial.margin >= 0.20 ||
      (partial.distance <= 0.35 && partial.margin >= 0.10 && ratio >= 2.0);
    const passesStrictGuards =
      partial.distance <= 1.25 &&
      ratio >= 1.55 &&
      passesMarginGuard &&
      partial.confidence >= 0.72;

    if (!passesStrictGuards) {
      this._earlyCandidateLabel = null;
      this._earlyCandidateCount = 0;
      return null;
    }

    // Yêu cầu 2 lần thăm dò liên tiếp đồng thuận cùng 1 nhãn
    if (this._earlyCandidateLabel === partial.label) {
      this._earlyCandidateCount++;
    } else {
      this._earlyCandidateLabel = partial.label;
      this._earlyCandidateCount = 1;
    }

    if (this._earlyCandidateCount < 2) {
      return null;
    }

    const requiredMargin = partial.distance <= 0.35 && ratio >= 2.0 ? 0.10 : 0.20;
    const gateRes = this.gate.evaluate(partial, timestamp, { minConfidence: 0.72, minMargin: requiredMargin });
    if (gateRes.pass) {
      this.segmenter.markEarlyTriggered(timestamp);
      this._resetEarlyTriggerState();
      this._lastDynamicEndMs = timestamp;
      this._activeHandFrames = [];
      this.lastCompletedSequence = null;
      this.lastCompletedObserverSequence = null;
      return { type: 'dynamic', isEarlyTrigger: true, ...gateRes.prediction };
    }
    return null;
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

  takeCompletedObserverSequence() {
    const seq = this.lastCompletedObserverSequence;
    this.lastCompletedObserverSequence = null;
    return seq;
  }

  getLastHandFrame() {
    return this._lastHandFrame;
  }

  /**
   * Project a single POV hand pair to an Observer-compatible 162-dim vector using viewpointTransform (30°-70° pitch).
   */
  toObserverFrameVector162(leftHand, rightHand, opts = {}) {
    return povToObserverFrameVector162(leftHand, rightHand, {
      ...DEFAULT_HAT_POV_VIEWPOINT_OPTS,
      pitchDeg: clampPovPitchDeg(opts.pitchDeg ?? this.povPitchDeg),
      isLeftHanded: opts.isLeftHanded !== undefined ? Boolean(opts.isLeftHanded) : this.isLeftHanded,
      ...opts
    });
  }

  /**
   * Parallel SignNet ONNX + DTW ensemble prediction on a completed POV sequence.
   * Uses native pov_162 when SignNet declares POV support (v4), or automatically feeds the
   * viewpointTransform Observer-162 projection for Observer-only SignNet models!
   */
  async predictEnsemble(povSequence, options = {}) {
    if (!povSequence || povSequence.length === 0) return null;
    const timestamp = options.timestamp ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const dtwPromise = Promise.resolve(
      options.dtwResult || this.classifier.predict(povSequence, { topK: 5 })
    );
    const engine = options.signNetEngine || this.signNetEngine;
    let signNetPromise = Promise.resolve(null);
    if (engine && typeof engine.isReady === 'function' && engine.isReady()) {
      const supportsNativePov = typeof engine.supportsPovView === 'function' && engine.supportsPovView();
      const obsSeq = options.observerSequence || this.lastCompletedObserverSequence;
      const signNetInput = (!supportsNativePov && obsSeq && obsSeq.length === povSequence.length)
        ? obsSeq
        : povSequence;
      signNetPromise = engine.predict(signNetInput, { topK: 5 }).catch(() => null);
    }

    const [dtwResult, signNetResult] = await Promise.all([dtwPromise, signNetPromise]);
    const fused = fuseDtwAndSignNet(dtwResult, signNetResult, {
      getLabelVi: engine && typeof engine.getLabelVi === 'function' ? (lbl) => engine.getLabelVi(lbl) : null
    });
    if (!fused) return null;

    if (options.applyGate === false) {
      return { type: 'dynamic', ...fused };
    }

    const gateRes = this.gate.evaluate(fused, timestamp);
    if (gateRes.pass) {
      return { type: 'dynamic', ...gateRes.prediction };
    }
    return options.returnRawOnReject ? { gated: false, reason: gateRes.reason, candidate: fused } : null;
  }

  _dispatchEnsembleAsync(povSequence, observerSequence, dtwResult, timestamp) {
    if (!this.onEnsembleResult) return;
    if (this._ensembleBusy) {
      this._pendingEnsemble = { povSequence, observerSequence, dtwResult, timestamp };
      return;
    }
    this._ensembleBusy = true;
    this.predictEnsemble(povSequence, { dtwResult, observerSequence, timestamp, applyGate: true })
      .then((detection) => {
        if (detection && this.onEnsembleResult) {
          this._lastDynamicEndMs = timestamp;
          this.onEnsembleResult(detection);
        }
      })
      .catch((err) => {
        console.warn('[PovPipeline] Ensemble prediction failed:', err);
      })
      .finally(() => {
        this._ensembleBusy = false;
        if (this._pendingEnsemble) {
          const next = this._pendingEnsemble;
          this._pendingEnsemble = null;
          this._dispatchEnsembleAsync(next.povSequence, next.observerSequence, next.dtwResult, next.timestamp);
        }
      });
  }

  processFrame(leftHand, rightHand, timestamp, options = {}) {
    const opts = { isLeftHanded: this.isLeftHanded, ...options };
    const egoLeft = leftHand && isEgoHand(leftHand, opts) ? leftHand : null;
    const egoRight = rightHand && isEgoHand(rightHand, opts) ? rightHand : null;
    const hasHands = Boolean(egoLeft || egoRight);
    const activeHand = this.isLeftHanded ? (egoLeft || egoRight) : (egoRight || egoLeft);
    this._lastHandFrame = hasHands ? { leftHand: egoLeft, rightHand: egoRight, timestamp } : null;
    if (!hasHands || !activeHand) {
      this._staticCandidateLabel = null;
      this._staticCandidateCount = 0;
      this._resetEarlyTriggerState();
      this.gate.evaluate(null, timestamp);
    }

    // Trích xuất vector đặc trưng POV 162 chiều trực tiếp từ landmarks (giữ nguyên quỹ đạo cổ tay & góc quay bàn tay;
    // handFeatures.js bên trong đã tự chuẩn hóa hình thái ngón tay theo cổ tay và palmScale).
    const featureVector = hasHands
      ? extractPovFrameVector(egoLeft, egoRight, opts)
      : extractPovFrameVector(null, null, opts);

    // Track raw hand frames alongside active gesture for viewpointTransform Observer-162 projection
    if (hasHands) {
      this._activeHandFrames.push({ leftHand: egoLeft, rightHand: egoRight });
      if (this._activeHandFrames.length > 160) {
        this._activeHandFrames.shift();
      }
    }

    // 2. Phân đoạn cử chỉ động (FSM Segmenter: theo dõi toàn bộ chuỗi hành động không bị ngắt quãng)
    const completedSequence = this.segmenter.processFrame(featureVector, timestamp, hasHands);
    if (completedSequence) {
      this._staticCandidateLabel = null;
      this._staticCandidateCount = 0;
      this._resetEarlyTriggerState();

      // M2 fix: build Observer-compatible 162-dim projection via viewpointTransform (30°-70° pitch + 2-bone IK arms)
      const pitchDeg = clampPovPitchDeg(opts.pitchDeg ?? this.povPitchDeg);
      const sampledHands = resampleHandFrames(this._activeHandFrames, completedSequence.length);
      this.lastCompletedObserverSequence = sampledHands.length === completedSequence.length
        ? convertPovHandsSequenceToObserver162(sampledHands, {
            ...DEFAULT_HAT_POV_VIEWPOINT_OPTS,
            pitchDeg,
            isLeftHanded: this.isLeftHanded
          })
        : null;
      this._activeHandFrames = this._activeHandFrames.slice(-4);

      const dtwResult = this.classifier.predict(completedSequence, { topK: 5 });
      if (dtwResult && dtwResult.isRealMatch && !dtwResult.source) {
        dtwResult.source = 'real-dtw';
      }
      this.lastCompletedDtwResult = dtwResult;

      // Parallel SignNet + DTW ensemble whenever SignNet is ready
      const signNetReady = Boolean(this.signNetEngine && typeof this.signNetEngine.isReady === 'function' && this.signNetEngine.isReady());
      if (signNetReady) {
        if (this.onEnsembleResult) {
          this.lastCompletedSequence = null;
          this._dispatchEnsembleAsync(completedSequence, this.lastCompletedObserverSequence, dtwResult, timestamp);
        } else {
          this.lastCompletedSequence = completedSequence;
        }
        return null;
      }

      const gateRes = this.gate.evaluate(dtwResult, timestamp);
      if (gateRes.pass) {
        this._lastDynamicEndMs = timestamp;
        this.lastCompletedSequence = null;
        return { type: 'dynamic', ...gateRes.prediction };
      }
      this.lastCompletedSequence = completedSequence;
      // Do NOT fall through into Step 4 static check on the exact frame a dynamic gesture completed!
      return null;
    }

    // 3. Nếu đang trong quá trình thực hiện chuỗi hành động động học -> Thử Early-Trigger streaming có kiểm soát & khóa tĩnh!
    if (this.segmenter.isGesturing() || !this.segmenter.isStationary()) {
      this._staticCandidateLabel = null;
      this._staticCandidateCount = 0;
      if (hasHands && this.segmenter.isGesturing()) {
        const earlyHit = this._tryEarlyTrigger(timestamp);
        if (earlyHit) return earlyHit;
      } else {
        this._resetEarlyTriggerState();
      }
      return null;
    }

    this._resetEarlyTriggerState();
    if (!hasHands && this._activeHandFrames.length > 0) {
      this._activeHandFrames = [];
    }

    // 4. Chỉ khi bàn tay ở trạng thái nghỉ / giữ yên thực sự (không vừa kết thúc cử chỉ động và vận tốc gần 0) mới kiểm tra ký hiệu tĩnh
    const inPostDynamicCooldown = (timestamp - this._lastDynamicEndMs) < this.staticSuppressAfterDynamicMs;
    const realVslActive = Boolean(this.classifier.hasRealTemplates || (this.signNetEngine && this.signNetEngine.isReady?.()));
    const maxStaticEnergy = realVslActive ? 0.008 : 0.014;
    const requiredStaticFrames = realVslActive
      ? Math.max(this.minStaticConfirmFrames, this.realVslStaticConfirmFrames)
      : this.minStaticConfirmFrames;
    const isNearZeroVelocity = (this.segmenter.lastEnergy ?? 0) <= maxStaticEnergy;
    if (activeHand && this.segmenter.isStationary() && !inPostDynamicCooldown) {
      // 4A. Fast-path Static Heuristic (yêu cầu vận tốc gần 0 + giữ ổn định tối thiểu requiredStaticFrames khung)
      const staticSign = isNearZeroVelocity ? detectStaticSign(activeHand) : null;
      if (staticSign && staticSign.confidence >= 0.85) {
        const candidateLabel = staticSign.label || staticSign.rule;
        if (this._staticCandidateLabel === candidateLabel) {
          this._staticCandidateCount++;
        } else {
          this._staticCandidateLabel = candidateLabel;
          this._staticCandidateCount = 1;
        }

        const isConfirmed = this._staticCandidateCount >= requiredStaticFrames
          || (!realVslActive && this.segmenter.stationaryFrames >= this.minStaticConfirmFrames);
        if (isConfirmed) {
          const gateRes = this.gate.evaluate({
            label: candidateLabel,
            alias: staticSign.alias || staticSign.rule,
            title: staticSign.title,
            confidence: staticSign.confidence,
            spokenVi: staticSign.spokenVi,
            spokenEn: staticSign.spokenEn,
            icon: staticSign.icon,
            isStatic: true
          }, timestamp);

          if (gateRes.pass) {
            this.segmenter.consumeStaticHold();
            return { type: 'static', ...gateRes.prediction };
          }
        }
        return null;
      }

      this._staticCandidateLabel = null;
      this._staticCandidateCount = 0;

      // 4B. Open-Vocab Static Pose Prototype Fallback (±20°–30° rotation & 5–20% pose variance tolerant)
      if (this.staticPrototypes.length > 0 && this.segmenter.isStationaryHoldReady()) {
        const protoPred = matchStaticPosePrototypes(activeHand, this.staticPrototypes, {
          isLeftHanded: this.isLeftHanded
        });
        if (protoPred) {
          const gateRes = this.gate.evaluate(protoPred, timestamp);
          if (gateRes.pass) {
            this.segmenter.consumeStaticHold();
            return { type: 'static', ...gateRes.prediction };
          }
        }
      }

      // 4C. R2 Stationary-Hold Fallback: Nhận diện toàn bộ ký hiệu tĩnh velocity=0 trong dataset (số đếm, chữ cái, real VSL hold-poses...)
      if (this.segmenter.isStationaryHoldReady()) {
        this.segmenter.consumeStaticHold();
        const staticPred = this.classifier.predictStatic(featureVector);
        if (staticPred && staticPred.label && staticPred.label !== 'unknown' && staticPred.label !== 'none') {
          const predWithSource = staticPred.source ? staticPred : { ...staticPred, source: 'static-dtw' };
          const gateRes = this.gate.evaluate(predWithSource, timestamp);
          if (gateRes.pass) {
            return { type: 'static', source: 'static-dtw', ...gateRes.prediction };
          }
        }
      }
    }

    return null;
  }
}
