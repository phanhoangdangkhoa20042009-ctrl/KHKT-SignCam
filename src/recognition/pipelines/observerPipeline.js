/**
 * Observer Recognition Pipeline (Chế độ Quan sát / Góc nhìn thứ 3)
 * Chuyên biệt cho người bình thường nhìn người câm đối diện:
 * - Trích xuất cả dáng người (Pose: vai, khuỷu, cổ tay) và 2 bàn tay
 * - Đảm bảo phân loại chính xác khi góc nhìn đối diện có cả thân người
 * - Dataset cách ly với POV để không bị nhầm lẫn
 * - Hỗ trợ người đối diện thuận tay trái (Left-Hand Adaptability)
 */

import { extractObserverFrameVector } from '../features/observerFeatures.js';
import { detectStaticSign, matchStaticPosePrototypes } from '../staticSigns.js';
import { MotionSegmenter } from '../segmenter.js';
import { DtwGestureClassifier, FEATURE_LAYOUTS } from '../dtwClassifier.js';
import { DecisionGate } from '../decisionGate.js';
import { extractFacialActionUnits, FAU_VECTOR_DIM } from '../features/facialActionUnits.js';
import { NonManualGrammarEngine, GrammaticalMarkers } from '../features/nonManualGrammar.js';

export const REAL_VSL_GATE_THRESHOLDS = Object.freeze({
  'ensemble-signnet-dtw': Object.freeze({ minConfidence: 0.18, minMargin: 0.012 }),
  'signnet-real': Object.freeze({ minConfidence: 0.20, minMargin: 0.015 }),
  'real-dtw': Object.freeze({ minConfidence: 0.34, minMargin: 0.010 }),
  'static-dtw': Object.freeze({ minConfidence: 0.42, minMargin: 0.012 }),
  'static-prototype': Object.freeze({ minConfidence: 0.70, minMargin: 0.025 })
});

/**
 * Ensemble fusion of real DTW geometric candidate distribution and SignNet ONNX neural probabilities.
 * Returns calibrated top-1 prediction + top-5 `topCandidates` for Beam Search decoding.
 */
export function fuseDtwAndSignNet(dtwResult, signNetResult, options = {}) {
  const getLabelVi = typeof options.getLabelVi === 'function' ? options.getLabelVi : null;
  const dtwCands = Array.isArray(dtwResult?.topCandidates) ? dtwResult.topCandidates : [];
  const hasDtwValid = Boolean(dtwResult && dtwResult.label && dtwResult.label !== 'unknown' && dtwResult.label !== 'none');
  const hasDtwReal = Boolean(dtwResult?.isRealMatch) && dtwCands.length > 0;

  const rawSnCands = Array.isArray(signNetResult?.topK)
    ? signNetResult.topK
    : (Array.isArray(signNetResult?.topCandidates)
        ? signNetResult.topCandidates
        : (Array.isArray(signNetResult?.top3)
            ? signNetResult.top3.map(t => ({
                label: t.label,
                classIndex: t.classIndex,
                confidence: t.prob,
                score: t.prob,
                prob: t.prob
              }))
            : []));
  const hasSn = Boolean(
    signNetResult &&
    signNetResult.label &&
    signNetResult.label !== 'unknown' &&
    signNetResult.label !== 'none' &&
    rawSnCands.length > 0
  );

  if (!hasSn && !hasDtwValid) {
    return null;
  }

  if (!hasSn) {
    return {
      ...dtwResult,
      source: hasDtwReal ? 'real-dtw' : (dtwResult.source || 'dynamic-dtw'),
      topCandidates: dtwCands.slice(0, 5)
    };
  }

  // If SignNet is ready and DTW has no real templates (synthetic only or empty), trust SignNet cleanly
  const hasAnyRealDtwSignal = hasDtwReal || (dtwCands.length > 0 && dtwResult?.isRealPool === true && dtwCands[0]?.distance < 4.5);
  if (!hasAnyRealDtwSignal) {
    const topCandidates = rawSnCands.slice(0, 5).map(c => {
      const conf = Number((c.confidence ?? c.prob ?? c.score ?? 0).toFixed(4));
      const title = (getLabelVi && getLabelVi(c.label)) || c.label;
      return {
        label: c.label,
        title,
        confidence: conf,
        score: conf,
        signNetScore: conf,
        dtwScore: 0
      };
    });
    const bestLabel = signNetResult.label;
    const title = (getLabelVi && getLabelVi(bestLabel)) || bestLabel;
    return {
      label: bestLabel,
      title,
      spokenVi: title,
      confidence: signNetResult.confidence,
      margin: signNetResult.margin,
      source: 'signnet-real',
      signNetLabel: bestLabel,
      dtwLabel: hasDtwValid ? dtwResult.label : null,
      agreed: false,
      topCandidates
    };
  }

  const wSn = options.signNetWeight ?? (hasDtwReal ? 0.56 : 0.74);
  const wDtw = options.dtwWeight ?? (1 - wSn);
  const agreementBonusWeight = options.agreementBonusWeight ?? 0.14;

  const merged = new Map();
  for (const c of rawSnCands) {
    if (!c || !c.label) continue;
    const pSn = Number(c.score ?? c.prob ?? c.confidence ?? 0);
    const title = (getLabelVi && getLabelVi(c.label)) || c.label;
    merged.set(c.label, {
      label: c.label,
      title,
      spokenVi: title,
      pSn,
      pDtw: 0,
      dtwDistance: Infinity
    });
  }

  for (const c of dtwCands) {
    if (!c || !c.label) continue;
    const softDtw = Number(c.score ?? c.confidence ?? 0);
    const dist = Number.isFinite(c.distance) ? c.distance : 2.0;
    const distQuality = Math.max(0.15, Math.min(1.0, 1 - dist / 4.2));
    const pDtw = softDtw * distQuality;
    const existing = merged.get(c.label);
    if (existing) {
      existing.pDtw = pDtw;
      existing.dtwDistance = dist;
      if (c.title && c.title !== c.label) existing.title = c.title;
      if (c.spokenVi) existing.spokenVi = c.spokenVi;
    } else {
      merged.set(c.label, {
        label: c.label,
        title: c.title || (getLabelVi && getLabelVi(c.label)) || c.label,
        spokenVi: c.spokenVi || c.title || (getLabelVi && getLabelVi(c.label)) || c.label,
        pSn: 0,
        pDtw,
        dtwDistance: dist
      });
    }
  }

  const ranked = [];
  for (const entry of merged.values()) {
    let rawScore = wSn * entry.pSn + wDtw * entry.pDtw;
    if (entry.pSn >= 0.08 && entry.pDtw >= 0.06) {
      rawScore += agreementBonusWeight * Math.sqrt(entry.pSn * entry.pDtw);
    }
    ranked.push({ ...entry, rawScore });
  }
  ranked.sort((a, b) => b.rawScore - a.rawScore);

  if (ranked.length === 0) return null;

  const best = ranked[0];
  const second = ranked.length > 1 ? ranked[1] : null;
  const top1Raw = best.rawScore;
  const top2Raw = second ? second.rawScore : 0;
  const margin = Number(Math.max(0, top1Raw - top2Raw).toFixed(4));
  const agreed = Boolean(hasDtwValid && signNetResult.label === dtwResult.label);
  const boost = (best.pSn > 0 && best.pDtw > 0) ? 1.18 : 1.0;
  const calibratedConfidence = Number(Math.min(0.99, Math.max(0.01, top1Raw * boost)).toFixed(4));

  const topCandidates = ranked.slice(0, 5).map((item, idx) => {
    const itemBoost = (item.pSn > 0 && item.pDtw > 0) ? 1.18 : 1.0;
    const conf = idx === 0
      ? calibratedConfidence
      : Number(Math.min(0.99, Math.max(0.01, item.rawScore * itemBoost)).toFixed(4));
    return {
      label: item.label,
      title: item.title,
      spokenVi: item.spokenVi,
      confidence: conf,
      score: Number(item.rawScore.toFixed(4)),
      signNetScore: Number(item.pSn.toFixed(4)),
      dtwScore: Number(item.pDtw.toFixed(4)),
      ...(Number.isFinite(item.dtwDistance) ? { distance: Number(item.dtwDistance.toFixed(3)) } : {})
    };
  });

  return {
    label: best.label,
    title: best.title,
    spokenVi: best.spokenVi,
    confidence: calibratedConfidence,
    margin,
    ...(Number.isFinite(best.dtwDistance) ? { distance: Number(best.dtwDistance.toFixed(3)) } : {}),
    isRealMatch: hasDtwReal,
    source: 'ensemble-signnet-dtw',
    signNetLabel: signNetResult.label,
    dtwLabel: hasDtwValid ? dtwResult.label : null,
    agreed,
    topCandidates
  };
}

export class ObserverPipeline {
  constructor(datasetStore, onEnergy = () => {}, options = {}) {
    this.datasetStore = datasetStore;
    this.isLeftHanded = false;
    // M5 fix: explicitly use featureLayout: 'observer' so velocity reads wristRel [5,6]/[15,16], NOT stationary shoulders!
    this.classifier = new DtwGestureClassifier({
      k: 3,
      maxAllowedDistance: 2.3,
      realMaxAllowedDistance: options.realMaxAllowedDistance ?? 3.85,
      featureLayout: FEATURE_LAYOUTS.OBSERVER,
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
      isObserverMode: true,
      onEnergyUpdate: onEnergy
    });
    this.gate = new DecisionGate({
      minConfidence: 0.65,
      minMargin: 0.012,
      debounceMs: 220,
      sameLabelCooldownMs: 1800,
      sourceThresholds: REAL_VSL_GATE_THRESHOLDS
    });
    // Keep fast 2-frame static trigger in synthetic/fingerspelling mode (<150ms),
    // while requiring sustained 4-frame near-zero hold (~130ms @ 30fps) + post-dynamic cooldown only after a PASSED dynamic sign.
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
    this.nmmEngine = new NonManualGrammarEngine();
    this._fauScratch = new Float32Array(FAU_VECTOR_DIM);
    this.lastNmmState = { marker: GrammaticalMarkers.NEUTRAL, confidence: 0 };
    this.lastCompletedSequence = null;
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
      this.lastCompletedSequence = null;
      return { type: 'dynamic', isEarlyTrigger: true, ...gateRes.prediction, nmmState: this.getNmmState() };
    }
    return null;
  }

  getNmmState() {
    return { ...this.lastNmmState };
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
   * Parallel SignNet ONNX + DTW ensemble prediction on a completed 35x162 Observer sequence.
   */
  async predictEnsemble(sequence, options = {}) {
    if (!sequence || sequence.length === 0) return null;
    const timestamp = options.timestamp ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const dtwPromise = Promise.resolve(
      options.dtwResult || this.classifier.predict(sequence, { topK: 5 })
    );
    const engine = options.signNetEngine || this.signNetEngine;
    const signNetPromise = (engine && typeof engine.isReady === 'function' && engine.isReady())
      ? engine.predict(sequence, { topK: 5 }).catch(() => null)
      : Promise.resolve(null);

    const [dtwResult, signNetResult] = await Promise.all([dtwPromise, signNetPromise]);
    const fused = fuseDtwAndSignNet(dtwResult, signNetResult, {
      getLabelVi: engine && typeof engine.getLabelVi === 'function' ? (lbl) => engine.getLabelVi(lbl) : null
    });
    if (!fused) return null;

    if (options.applyGate === false) {
      return { type: 'dynamic', ...fused, nmmState: this.getNmmState() };
    }

    const gateRes = this.gate.evaluate(fused, timestamp);
    if (gateRes.pass) {
      return { type: 'dynamic', ...gateRes.prediction, nmmState: this.getNmmState() };
    }
    return options.returnRawOnReject ? { gated: false, reason: gateRes.reason, candidate: fused } : null;
  }

  _dispatchEnsembleAsync(sequence, dtwResult, timestamp) {
    if (!this.onEnsembleResult) return;
    if (this._ensembleBusy) {
      // Queue latest completed sign instead of silently dropping it during continuous multi-sign sentences
      this._pendingEnsemble = { sequence, dtwResult, timestamp };
      return;
    }
    this._ensembleBusy = true;
    this.predictEnsemble(sequence, { dtwResult, timestamp, applyGate: true })
      .then((detection) => {
        if (detection && this.onEnsembleResult) {
          this._lastDynamicEndMs = timestamp;
          this.onEnsembleResult(detection);
        }
      })
      .catch((err) => {
        console.warn('[ObserverPipeline] Ensemble prediction failed:', err);
      })
      .finally(() => {
        this._ensembleBusy = false;
        if (this._pendingEnsemble) {
          const next = this._pendingEnsemble;
          this._pendingEnsemble = null;
          this._dispatchEnsembleAsync(next.sequence, next.dtwResult, next.timestamp);
        }
      });
  }

  processFrame(poseLandmarks, leftHand, rightHand, timestamp, options = {}) {
    const opts = { isLeftHanded: this.isLeftHanded, ...options };

    // 0. Cập nhật Non-Manual Grammar (NMM: lông mày, miệng, góc đầu) nếu có faceLandmarks hoặc fauVector
    if (options.fauVector || (options.faceLandmarks && options.faceLandmarks.length >= 468)) {
      const fau = options.fauVector || extractFacialActionUnits(options.faceLandmarks, this._fauScratch);
      const nmmRes = this.nmmEngine.processFrame(fau, timestamp);
      this.lastNmmState = {
        marker: nmmRes.grammaticalMarker || GrammaticalMarkers.NEUTRAL,
        confidence: nmmRes.confidence || 0
      };
    }

    const hasTracking = Boolean((leftHand || rightHand) && (!poseLandmarks || poseLandmarks.length >= 15));
    const activeHand = this.isLeftHanded ? (leftHand || rightHand) : (rightHand || leftHand);
    if (!hasTracking || !activeHand) {
      this._staticCandidateLabel = null;
      this._staticCandidateCount = 0;
      this._resetEarlyTriggerState();
      this.gate.evaluate(null, timestamp);
    }

    // 1. Trích xuất vector đặc trưng Observer 162 chiều
    const featureVector = extractObserverFrameVector(poseLandmarks, leftHand, rightHand, opts);

    // 2. Phân đoạn cử chỉ động (FSM Segmenter: thu thập toàn bộ chuỗi hành động chuyển động)
    const completedSequence = this.segmenter.processFrame(featureVector, timestamp, hasTracking);
    if (completedSequence) {
      this._staticCandidateLabel = null;
      this._staticCandidateCount = 0;
      this._resetEarlyTriggerState();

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
          this._dispatchEnsembleAsync(completedSequence, dtwResult, timestamp);
        } else {
          this.lastCompletedSequence = completedSequence;
        }
        return null;
      }

      const gateRes = this.gate.evaluate(dtwResult, timestamp);
      if (gateRes.pass) {
        this._lastDynamicEndMs = timestamp;
        this.lastCompletedSequence = null;
        return { type: 'dynamic', ...gateRes.prediction, nmmState: this.getNmmState() };
      }
      this.lastCompletedSequence = completedSequence;
      // Do NOT fall through into Step 4 static check on the exact frame a dynamic gesture completed!
      return null;
    }

    // 3. Nếu đang trong quá trình vung tay thực hiện chuỗi hành động -> Thử Early-Trigger streaming có kiểm soát & khóa tĩnh!
    if (this.segmenter.isGesturing() || !this.segmenter.isStationary()) {
      this._staticCandidateLabel = null;
      this._staticCandidateCount = 0;
      if (hasTracking && this.segmenter.isGesturing()) {
        const earlyHit = this._tryEarlyTrigger(timestamp);
        if (earlyHit) return earlyHit;
      } else {
        this._resetEarlyTriggerState();
      }
      return null;
    }

    this._resetEarlyTriggerState();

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
            return { type: 'static', ...gateRes.prediction, nmmState: this.getNmmState() };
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
            return { type: 'static', ...gateRes.prediction, nmmState: this.getNmmState() };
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
            return { type: 'static', source: 'static-dtw', ...gateRes.prediction, nmmState: this.getNmmState() };
          }
        }
      }
    }

    return null;
  }
}
