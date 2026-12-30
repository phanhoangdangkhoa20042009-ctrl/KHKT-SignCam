/**
 * Motion Segmenter: Tự động phân đoạn và trích xuất cử chỉ theo năng lượng động học
 * Nâng cấp thuật toán tính năng lượng chuyển động cục bộ (Top-K Active Energy):
 * - Không chia đều 162 chiều làm loãng tín hiệu chuyển động của bàn tay
 * - Tự động phát hiện khi bắt đầu vung tay (IDLE -> GESTURING) và khi dừng tay kết thúc cử chỉ (GESTURING -> COOLDOWN)
 * - Tự động nội suy chuẩn hóa chuỗi về 35 timesteps (Resampler) trước khi gửi qua DTW
 */

import { resampleSequence } from './resampler.js';

export const SegmenterState = {
  IDLE: 'IDLE',
  GESTURING: 'GESTURING',
  COOLDOWN: 'COOLDOWN'
};

export const KinematicPhase = {
  PREPARATION: 'PREPARATION',
  NUCLEUS: 'NUCLEUS',
  HOLD: 'HOLD',
  TRANSITION: 'TRANSITION'
};

/**
 * Tính năng lượng chuyển động tập trung vào các chiều biến thiên tích cực
 * Zero-allocation: dùng 4 thanh ghi scalar tìm Top-4 max diff (O(N), không tạo mảng hay sort)
 * @param {Array<number>|Float32Array} vecA
 * @param {Array<number>|Float32Array} vecB
 * @param {{ isObserverMode?: boolean }} [options]
 */
export function calculateMotionEnergy(vecA, vecB, options = {}) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;

  const len = vecA.length;
  const isObserverMode = Boolean(options.isObserverMode);
  let wristEnergy = 0;

  if (isObserverMode && len >= 20) {
    // Trong Observer schema, [1,2]/[11,12] là tọa độ vai; khôi phục chính xác cổ tay từ block cánh tay (zero-alloc)
    if (vecA[0] > 0.5 && vecB[0] > 0.5) {
      const tA = vecA[7] || 0;
      const tB = vecB[7] || 0;
      const dxL = (vecA[1] + tA * (vecA[3] + vecA[5])) - (vecB[1] + tB * (vecB[3] + vecB[5]));
      const dyL = (vecA[2] + tA * (vecA[4] + vecA[6])) - (vecB[2] + tB * (vecB[4] + vecB[6]));
      const absDxL = dxL < 0 ? -dxL : dxL;
      const absDyL = dyL < 0 ? -dyL : dyL;
      const lBoost = (absDxL > absDyL ? absDxL : absDyL) * 2.0;
      if (lBoost > wristEnergy) wristEnergy = lBoost;
    }
    if (vecA[10] > 0.5 && vecB[10] > 0.5) {
      const tA = vecA[17] || 0;
      const tB = vecB[17] || 0;
      const dxR = (vecA[11] + tA * (vecA[13] + vecA[15])) - (vecB[11] + tB * (vecB[13] + vecB[15]));
      const dyR = (vecA[12] + tA * (vecA[14] + vecA[16])) - (vecB[12] + tB * (vecB[14] + vecB[16]));
      const absDxR = dxR < 0 ? -dxR : dxR;
      const absDyR = dyR < 0 ? -dyR : dyR;
      const rBoost = (absDxR > absDyR ? absDxR : absDyR) * 2.0;
      if (rBoost > wristEnergy) wristEnergy = rBoost;
    }
  }

  let top0 = 0;
  let top1 = 0;
  let top2 = 0;
  let top3 = 0;
  let count = 0;

  for (let i = 0; i < len; i++) {
    let diff = vecA[i] - vecB[i];
    if (diff < 0) diff = -diff;
    if (!isObserverMode && len >= 20 && (i === 1 || i === 2 || i === 11 || i === 12)) {
      const boosted = diff * 2.0;
      if (boosted > wristEnergy) wristEnergy = boosted;
      diff = boosted;
    }
    if (diff > 0.0005) {
      count++;
      if (diff > top0) {
        top3 = top2;
        top2 = top1;
        top1 = top0;
        top0 = diff;
      } else if (diff > top1) {
        top3 = top2;
        top2 = top1;
        top1 = diff;
      } else if (diff > top2) {
        top3 = top2;
        top2 = diff;
      } else if (diff > top3) {
        top3 = diff;
      }
    }
  }
  if (count === 0) return wristEnergy;

  // Lấy trung bình của tối đa 4 chiều chuyển động mạnh nhất, nhưng không bao giờ bị loãng thấp hơn năng lượng tịnh tiến cổ tay
  const topK = count < 4 ? count : 4;
  const meanTop = (top0 + top1 + top2 + top3) / topK;
  return wristEnergy > meanTop ? wristEnergy : meanTop;
}

const ENERGY_RING_SIZE = 8;
const ENERGY_RING_MASK = ENERGY_RING_SIZE - 1;

export class MotionSegmenter {
  constructor(options = {}) {
    this.startMotionThreshold = options.startMotionThreshold || 0.016;
    this.stopMotionThreshold = options.stopMotionThreshold || 0.008;
    this.stillFrameTolerance = options.stillFrameTolerance ?? 3;
    this.stillDurationMs = options.stillDurationMs ?? null;
    this.minDurationFrames = options.minDurationFrames || 6;
    this.minDurationMs = options.minDurationMs ?? null;
    this.maxDurationFrames = options.maxDurationFrames || 75;
    this.maxDurationMs = options.maxDurationMs ?? null;
    this.cooldownMs = options.cooldownMs ?? 300;

    // Chế độ CSLR Dịch Chuỗi Liên Tục (Continuous Sign Language Recognition)
    this.continuousMode = options.continuousMode !== false;
    this.inflectionDipThreshold = options.inflectionDipThreshold || 0.014;
    this.minContinuousFrames = options.minContinuousFrames || 10;
    this.minContinuousMs = options.minContinuousMs ?? null;
    this.continuousTransitionFrames = options.continuousTransitionFrames || 20;
    this.continuousTransitionMs = options.continuousTransitionMs ?? null;
    this.maxContinuousFrames = options.maxContinuousFrames || 55;
    this.maxContinuousMs = options.maxContinuousMs ?? null;
    this.overlapFrames = options.overlapFrames || 6;
    this.overlapMs = options.overlapMs ?? null;
    this.postEarlyTriggerTimeoutMs = options.postEarlyTriggerTimeoutMs ?? 800;
    this.earlyTriggerMinMs = options.earlyTriggerMinMs ?? 250;
    this.earlyTriggerTargetMs = options.earlyTriggerTargetMs ?? 550;
    this.normalizeEnergyByDt = Boolean(options.normalizeEnergyByDt);

    // R2: Static hold tracking cho ký hiệu tĩnh (velocity = 0) và chế độ Observer
    this.isObserverMode = Boolean(options.isObserverMode);
    this.minStaticHoldFrames = options.minStaticHoldFrames ?? 6;
    this.staticRetriggerFrames = options.staticRetriggerFrames ?? 18;

    this.state = SegmenterState.IDLE;
    this.currentPhase = KinematicPhase.PREPARATION;
    this.buffer = [];
    this.timestamps = [];
    this.lastFeature = null;
    this.lastEnergy = 0;
    this.stillCounter = 0;
    this.stillAccumMs = 0;
    this.stationaryFrames = 0;
    this.stationaryHoldReady = false;
    this._staticHoldEmitted = false;
    this._staticRetriggerCounter = 0;
    this.lastEmitTimestamp = 0;
    this._lastTimestamp = null;
    this._estimatedDtMs = 33.333;
    this._dtSamples = 0;
    this._earlyTriggered = false;
    this._earlyTriggerTs = 0;

    // Fixed ring buffer 8 phần tử thay thế energyHistory.shift() (Zero-GC)
    this._energyRing = new Float32Array(ENERGY_RING_SIZE);
    this._energyHead = 0;
    this._energyCount = 0;
    this.onEnergyUpdate = options.onEnergyUpdate || null;
  }

  setSensitivity(opts) {
    if (opts.startThreshold !== undefined) this.startMotionThreshold = opts.startThreshold;
    if (opts.stopThreshold !== undefined) this.stopMotionThreshold = opts.stopThreshold;
    if (opts.cooldownMs !== undefined) this.cooldownMs = opts.cooldownMs;
    if (opts.continuousMode !== undefined) this.continuousMode = opts.continuousMode;
    if (opts.inflectionDipThreshold !== undefined) this.inflectionDipThreshold = opts.inflectionDipThreshold;
  }

  reset() {
    this.state = SegmenterState.IDLE;
    this.currentPhase = KinematicPhase.PREPARATION;
    this.buffer = [];
    this.timestamps = [];
    this.lastFeature = null;
    this.lastEnergy = 0;
    this.stillCounter = 0;
    this.stillAccumMs = 0;
    this.stationaryFrames = 0;
    this.stationaryHoldReady = false;
    this._staticHoldEmitted = false;
    this._staticRetriggerCounter = 0;
    this._lastTimestamp = null;
    this._dtSamples = 0;
    this._earlyTriggered = false;
    this._earlyTriggerTs = 0;
    this._energyRing.fill(0);
    this._energyHead = 0;
    this._energyCount = 0;
  }

  _pushEnergy(energy) {
    this._energyRing[this._energyHead] = energy;
    this._energyHead = (this._energyHead + 1) & ENERGY_RING_MASK;
    if (this._energyCount < ENERGY_RING_SIZE) {
      this._energyCount++;
    }
  }

  _updateEstimatedDt(timestamp) {
    const hasValidTs = typeof timestamp === 'number' && Number.isFinite(timestamp);
    let frameDt = this._estimatedDtMs;
    if (hasValidTs) {
      if (this._lastTimestamp !== null) {
        const rawDt = timestamp - this._lastTimestamp;
        // Hỗ trợ phần cứng 5-20 FPS (ESP32 WiFi jitter 50-250ms, tối đa 400ms trước khi bỏ qua gap)
        if (rawDt > 0 && rawDt <= 400) {
          const clamped = rawDt < 8 ? 8 : (rawDt > 250 ? 250 : rawDt);
          frameDt = clamped;
          if (this._dtSamples === 0) {
            this._estimatedDtMs = clamped;
          } else {
            this._estimatedDtMs = this._estimatedDtMs * 0.75 + clamped * 0.25;
          }
          this._dtSamples++;
        }
      }
      this._lastTimestamp = timestamp;
    }
    return frameDt;
  }

  getGestureElapsedMs(timestamp) {
    const len = this.buffer.length;
    if (len <= 1) return 0;
    const t0 = this.timestamps[0];
    const tEnd = (typeof timestamp === 'number' && Number.isFinite(timestamp))
      ? timestamp
      : this.timestamps[len - 1];
    if (typeof t0 === 'number' && Number.isFinite(t0) && typeof tEnd === 'number' && Number.isFinite(tEnd) && tEnd > t0) {
      return tEnd - t0;
    }
    return (len - 1) * this._estimatedDtMs;
  }

  getActiveBuffer() {
    return this.buffer;
  }

  getPartialSequence(targetLen = 20) {
    if (this.state !== SegmenterState.GESTURING || this.buffer.length === 0) {
      return null;
    }
    const clampedTarget = Math.max(2, Math.min(35, Math.round(targetLen)));
    return resampleSequence(this.buffer, this.timestamps, clampedTarget);
  }

  markEarlyTriggered(timestamp) {
    this._earlyTriggered = true;
    this._earlyTriggerTs = typeof timestamp === 'number' && Number.isFinite(timestamp)
      ? timestamp
      : (this.timestamps[this.timestamps.length - 1] || 0);
    this.lastEmitTimestamp = this._earlyTriggerTs;
  }

  isEarlyTriggered() {
    return this._earlyTriggered;
  }

  _hasInflectionDip() {
    if (this._energyCount < 3) return false;
    const idxCurr = (this._energyHead + ENERGY_RING_SIZE - 1) & ENERGY_RING_MASK;
    const idxDip = (this._energyHead + ENERGY_RING_SIZE - 2) & ENERGY_RING_MASK;
    const idxPrev = (this._energyHead + ENERGY_RING_SIZE - 3) & ENERGY_RING_MASK;
    const eCurr = this._energyRing[idxCurr];
    const eDip = this._energyRing[idxDip];
    let peakBeforeDip = this._energyRing[idxPrev];
    if (this._energyCount >= 4) {
      const idxPrev2 = (this._energyHead + ENERGY_RING_SIZE - 4) & ENERGY_RING_MASK;
      const ePrev2 = this._energyRing[idxPrev2];
      if (ePrev2 > peakBeforeDip) peakBeforeDip = ePrev2;
    }
    const isAbsoluteDip = eDip < this.inflectionDipThreshold && peakBeforeDip > eDip + 0.003 && eCurr > eDip + 0.002;
    // Relative co-articulation valley detector (aligned with blind_decoder.py min_seg_sec ~0.5-0.75s):
    // only activates after >= 15 frames of uninterrupted signing so short single-sign wave crests never over-split.
    const isRelativeValley =
      this.buffer.length >= Math.max(15, this.minContinuousFrames + 5) &&
      eDip < this.inflectionDipThreshold * 1.75 &&
      peakBeforeDip >= this.startMotionThreshold * 1.8 &&
      eDip <= peakBeforeDip * 0.45 &&
      eCurr >= eDip * 1.35 &&
      (peakBeforeDip - eDip) >= 0.008;
    return isAbsoluteDip || isRelativeValley;
  }

  _resetStationaryHold() {
    this.stationaryFrames = 0;
    this.stationaryHoldReady = false;
    this._staticHoldEmitted = false;
    this._staticRetriggerCounter = 0;
  }

  _advanceStationaryHold(increment = 1) {
    this.stationaryFrames += increment;
    if (!this._staticHoldEmitted) {
      if (this.stationaryFrames >= this.minStaticHoldFrames) {
        this.stationaryHoldReady = true;
      }
    } else {
      this._staticRetriggerCounter += increment;
      if (this._staticRetriggerCounter >= this.staticRetriggerFrames) {
        this.stationaryHoldReady = true;
        this._staticRetriggerCounter = 0;
      }
    }
  }

  consumeStaticHold() {
    this.stationaryHoldReady = false;
    this._staticHoldEmitted = true;
    this._staticRetriggerCounter = 0;
  }

  isStationaryHoldReady() {
    return this.stationaryHoldReady && this.isStationary();
  }

  getStationaryState() {
    return {
      isStationary: this.isStationary(),
      stationaryFrames: this.stationaryFrames,
      stationaryHoldReady: this.isStationaryHoldReady()
    };
  }

  /**
   * Quy đổi ngưỡng khung hình tối thiểu theo nhịp FPS thực tế (time-based ở phần cứng 5-20 FPS).
   * Ở 30-60 FPS (_estimatedDtMs <= 45ms) giữ nguyên hoàn toàn ngưỡng frameFloor cũ.
   * @private
   */
  _getAdaptiveMinFrames(frameFloor, msFloor, minLowFpsFrames = 3) {
    if (msFloor === null || msFloor === undefined) return frameFloor;
    if (this._estimatedDtMs <= 45) return frameFloor;
    const framesForMs = Math.ceil(msFloor / this._estimatedDtMs);
    return Math.max(minLowFpsFrames, Math.min(frameFloor, framesForMs));
  }

  /**
   * Kiểm tra điều kiện thời gian thích ứng cho Early-Trigger (~250ms - 550ms thay vì khóa cứng 16 frame = 1.6s @ 10fps).
   */
  isReadyForEarlyTrigger(timestamp) {
    if (this.state !== SegmenterState.GESTURING || this._earlyTriggered) {
      return { ready: false, elapsedMs: 0, adaptiveMinFrames: 0 };
    }
    const elapsedMs = this.getGestureElapsedMs(timestamp);
    const adaptiveMinFrames = this._getAdaptiveMinFrames(10, this.earlyTriggerMinMs, 3);
    const ready = elapsedMs >= this.earlyTriggerMinMs && this.buffer.length >= adaptiveMinFrames;
    return { ready, elapsedMs, adaptiveMinFrames, targetMs: this.earlyTriggerTargetMs };
  }

  _meetsMinDuration(elapsedMs) {
    const adaptiveMinFrames = this._getAdaptiveMinFrames(this.minDurationFrames, this.minDurationMs, 3);
    if (this.buffer.length < adaptiveMinFrames) return false;
    if (this.minDurationMs !== null && elapsedMs < this.minDurationMs) return false;
    return true;
  }

  processFrame(featureVector, timestamp, hasTracking) {
    if (!hasTracking) {
      if (this.state === SegmenterState.GESTURING) {
        if (this._earlyTriggered) {
          this.reset();
          if (this.onEnergyUpdate) this.onEnergyUpdate(0, this.state);
          return null;
        }
        const elapsedMs = this.getGestureElapsedMs(timestamp);
        if (this._meetsMinDuration(elapsedMs)) {
          return this._finish(timestamp);
        }
      }
      this.reset();
      if (this.onEnergyUpdate) this.onEnergyUpdate(0, this.state);
      return null;
    }

    const frameDt = this._updateEstimatedDt(timestamp);
    const rawEnergy = this.lastFeature
      ? calculateMotionEnergy(featureVector, this.lastFeature, { isObserverMode: this.isObserverMode })
      : 0;
    // Chuẩn hóa năng lượng theo dt (quy đổi về đơn vị 30fps = 33.333ms) để đúng vận tốc thực ở cả 5-20 FPS lẫn 60 FPS
    // (E9 fix: gỡ bỏ sàn nhân tạo 0.65 từng phóng đại nhiễu 2x ở luồng ESP32 10 FPS)
    let energy = rawEnergy;
    if (this.normalizeEnergyByDt && this._dtSamples > 0 && rawEnergy > 0) {
      const dtScale = 33.333 / this._estimatedDtMs;
      const clampedScale = dtScale < 0.15 ? 0.15 : (dtScale > 1.5 ? 1.5 : dtScale);
      energy = rawEnergy * clampedScale;
    }
    this.lastEnergy = energy;
    this.lastFeature = featureVector;
    this._pushEnergy(energy);

    if (this.onEnergyUpdate) {
      this.onEnergyUpdate(energy, this.state);
    }

    if (timestamp - this.lastEmitTimestamp < this.cooldownMs && !this.continuousMode) {
      this.state = SegmenterState.COOLDOWN;
      if (energy <= this.startMotionThreshold) {
        this._advanceStationaryHold(1);
      } else {
        this._resetStationaryHold();
      }
      return null;
    }

    if (this.state === SegmenterState.IDLE || this.state === SegmenterState.COOLDOWN) {
      if (energy > this.startMotionThreshold) {
        this.state = SegmenterState.GESTURING;
        this.currentPhase = KinematicPhase.PREPARATION;
        this.buffer = [featureVector];
        this.timestamps = [timestamp];
        this.stillCounter = 0;
        this.stillAccumMs = 0;
        this._earlyTriggered = false;
        this._earlyTriggerTs = 0;
        this._resetStationaryHold();
      } else {
        this._advanceStationaryHold(1);
      }
      return null;
    }

    if (this.state === SegmenterState.GESTURING) {
      this.buffer.push(featureVector);
      this.timestamps.push(timestamp);

      if (energy < this.stopMotionThreshold) {
        this.stillCounter++;
        this.stillAccumMs += frameDt;
      } else {
        this.stillCounter = 0;
        this.stillAccumMs = 0;
      }

      const elapsedMs = this.getGestureElapsedMs(timestamp);
      const isLowFpsStream = this._estimatedDtMs >= 60;
      const effectiveStillFrames = (this.stillDurationMs !== null && isLowFpsStream)
        ? 1
        : this.stillFrameTolerance;
      const effectiveStillMs = (this.stillDurationMs !== null && isLowFpsStream)
        ? Math.max(this.stillDurationMs, 60)
        : this.stillDurationMs;
      const isStillEnough = this.stillDurationMs !== null
        ? (this.stillCounter >= effectiveStillFrames && this.stillAccumMs >= effectiveStillMs)
        : (this.stillCounter >= this.stillFrameTolerance);

      // Nếu cử chỉ hiện tại đã được Early-Trigger: bỏ qua phần đuôi cho tới khi dừng tay hoặc gặp inflection dip sang ký hiệu mới
      if (this._earlyTriggered) {
        if (isStillEnough) {
          this.state = SegmenterState.COOLDOWN;
          this.currentPhase = KinematicPhase.PREPARATION;
          this.buffer = [];
          this.timestamps = [];
          this.stillCounter = 0;
          this.stillAccumMs = 0;
          this._earlyTriggered = false;
          this._earlyTriggerTs = 0;
          this._resetStationaryHold();
          return null;
        }

        if (this.continuousMode && this._hasInflectionDip()) {
          // Chuyển sang ký hiệu mới sạch sẽ tại đáy chuyển tiếp
          this._earlyTriggered = false;
          this._earlyTriggerTs = 0;
          this.buffer = [featureVector];
          this.timestamps = [timestamp];
          this.stillCounter = 0;
          this.stillAccumMs = 0;
          this.currentPhase = KinematicPhase.PREPARATION;
          return null;
        }

        const postEarlyMs = (typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp >= this._earlyTriggerTs)
          ? (timestamp - this._earlyTriggerTs)
          : (this.buffer.length * this._estimatedDtMs);
        if (this.continuousMode && postEarlyMs >= this.postEarlyTriggerTimeoutMs) {
          this._earlyTriggered = false;
          this._earlyTriggerTs = 0;
          const keep = Math.min(3, this.buffer.length);
          this.buffer = this.buffer.slice(-keep);
          this.timestamps = this.timestamps.slice(-keep);
          this.stillCounter = 0;
          this.stillAccumMs = 0;
          this.currentPhase = KinematicPhase.PREPARATION;
        }
        return null;
      }

      const adaptiveMinContFrames = this._getAdaptiveMinFrames(this.minContinuousFrames, this.minContinuousMs, 4);
      const reachedTransition = this.continuousTransitionMs !== null
        ? (elapsedMs >= this.continuousTransitionMs && this.buffer.length >= adaptiveMinContFrames)
        : (this.buffer.length >= this.continuousTransitionFrames);

      // Cập nhật pha động học (Kinematic Phase State Machine)
      if (this.buffer.length <= 4) {
        this.currentPhase = KinematicPhase.PREPARATION;
      } else if (energy < this.stopMotionThreshold * 1.5 || this.stillCounter > 0) {
        this.currentPhase = KinematicPhase.HOLD;
      } else if (this.continuousMode && reachedTransition) {
        this.currentPhase = KinematicPhase.TRANSITION;
      } else {
        this.currentPhase = KinematicPhase.NUCLEUS;
      }

      // 1. Kiểm tra dừng yên tay kết thúc cử chỉ (Isolated Sign Stop)
      const isMaxDuration = this.maxDurationMs !== null
        ? (elapsedMs >= this.maxDurationMs || this.buffer.length >= Math.max(this.maxDurationFrames, 180))
        : (this.buffer.length >= this.maxDurationFrames);

      if (isStillEnough || isMaxDuration) {
        if (this._meetsMinDuration(elapsedMs)) {
          return this._finish(timestamp);
        } else {
          // Chuyển động ngắn dưới ngưỡng rồi dừng hẳn -> chuyển về IDLE và bảo toàn số frame đã giữ yên
          const carriedStill = isStillEnough ? this.stillCounter : 0;
          this.state = SegmenterState.IDLE;
          this.currentPhase = KinematicPhase.PREPARATION;
          this.buffer = [];
          this.timestamps = [];
          this.stillCounter = 0;
          this.stillAccumMs = 0;
          this._resetStationaryHold();
          if (carriedStill > 0) {
            this._advanceStationaryHold(carriedStill);
          }
          return null;
        }
      }

      // 2. Chế độ Chuỗi Liên Tục (CSLR Continuous Inflection Dip Detector):
      // Tách biệt minContinuousMs (cho phép bắt đáy chuyển tiếp sớm) với continuousTransitionMs (timeout chuyển pha)
      const canCheckContinuous = this.minContinuousMs !== null
        ? (elapsedMs >= this.minContinuousMs && this.buffer.length >= adaptiveMinContFrames)
        : (this.buffer.length >= this.minContinuousFrames);

      if (this.continuousMode && canCheckContinuous) {
        const isInflectionDip = this._hasInflectionDip();
        const isSlidingMax = this.maxContinuousMs !== null
          ? (elapsedMs >= this.maxContinuousMs || this.buffer.length >= Math.max(this.maxContinuousFrames, 150))
          : (this.buffer.length >= this.maxContinuousFrames);
        const isPhaseTransition = reachedTransition && this.currentPhase === KinematicPhase.TRANSITION;

        if (isInflectionDip || isSlidingMax || isPhaseTransition) {
          return this._finishContinuous(timestamp, isInflectionDip);
        }
      }
    }

    return null;
  }

  _finishContinuous(timestamp, isInflectionDip = false) {
    this.lastEmitTimestamp = timestamp;
    // Nếu tách bằng đáy chuyển tiếp, không trộn frame bật mới của ký hiệu kế tiếp vào ký hiệu vừa kết thúc
    const hasCleanSplit = isInflectionDip && this.buffer.length > this.minDurationFrames;
    const emitBuf = hasCleanSplit ? this.buffer.slice(0, -1) : this.buffer;
    const emitTs = hasCleanSplit ? this.timestamps.slice(0, -1) : this.timestamps;

    // Resample chuỗi về 35 timesteps chuẩn
    const normalizedSeq = resampleSequence(emitBuf, emitTs, 35);

    // Giữ lại frame gối đầu phù hợp: sạch sẽ [1 frame] khi tách dip, hoặc overlapMs/overlapFrames khi trượt cửa sổ
    let keep;
    if (isInflectionDip) {
      keep = 1;
    } else if (this.overlapMs !== null) {
      const targetOverlap = Math.max(2, Math.round(this.overlapMs / this._estimatedDtMs));
      keep = Math.min(targetOverlap, Math.floor(this.buffer.length / 3));
    } else {
      keep = Math.min(this.overlapFrames, Math.floor(this.buffer.length / 3));
    }
    this.buffer = this.buffer.slice(-keep);
    this.timestamps = this.timestamps.slice(-keep);
    this.stillCounter = 0;
    this.stillAccumMs = 0;
    this._earlyTriggered = false;
    this._earlyTriggerTs = 0;
    // Giữ nguyên trạng thái GESTURING để nhận diện liên tục
    this.state = SegmenterState.GESTURING;

    return normalizedSeq;
  }

  _finish(timestamp) {
    this.lastEmitTimestamp = timestamp;
    this.state = SegmenterState.COOLDOWN;

    // Chuẩn hóa chuỗi thời gian về chuẩn 35 timesteps
    const normalizedSeq = resampleSequence(this.buffer, this.timestamps, 35);
    this.buffer = [];
    this.timestamps = [];
    this.stillCounter = 0;
    this.stillAccumMs = 0;
    this._earlyTriggered = false;
    this._earlyTriggerTs = 0;
    this._resetStationaryHold();

    return normalizedSeq;
  }

  isGesturing() {
    return this.state === SegmenterState.GESTURING;
  }

  isStationary() {
    // Khớp trực tiếp với startMotionThreshold để triệt tiêu vùng chết [0.012, 0.015]
    return (this.state === SegmenterState.IDLE || this.state === SegmenterState.COOLDOWN) &&
      (!this.lastEnergy || this.lastEnergy <= this.startMotionThreshold);
  }
}
