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
 */
export function calculateMotionEnergy(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;

  const diffs = [];
  for (let i = 0; i < vecA.length; i++) {
    const diff = Math.abs(vecA[i] - vecB[i]);
    if (diff > 0.0005) diffs.push(diff);
  }
  if (diffs.length === 0) return 0;

  // Lấy trung bình của 20 chiều chuyển động mạnh nhất (các khớp ngón tay và cổ tay)
  diffs.sort((a, b) => b - a);
  const topK = Math.min(20, diffs.length);
  let sum = 0;
  for (let i = 0; i < topK; i++) {
    sum += diffs[i];
  }
  return sum / topK;
}

export class MotionSegmenter {
  constructor(options = {}) {
    this.startMotionThreshold = options.startMotionThreshold || 0.032;
    this.stopMotionThreshold = options.stopMotionThreshold || 0.014;
    this.stillFrameTolerance = options.stillFrameTolerance || 5;
    this.minDurationFrames = options.minDurationFrames || 6;
    this.maxDurationFrames = options.maxDurationFrames || 75;
    this.cooldownMs = options.cooldownMs || 550;

    // Chế độ CSLR Dịch Chuỗi Liên Tục (Continuous Sign Language Recognition)
    this.continuousMode = options.continuousMode !== false;
    this.inflectionDipThreshold = options.inflectionDipThreshold || 0.026;
    this.minContinuousFrames = options.minContinuousFrames || 10;
    this.maxContinuousFrames = options.maxContinuousFrames || 55;
    this.overlapFrames = options.overlapFrames || 6;

    this.state = SegmenterState.IDLE;
    this.currentPhase = KinematicPhase.PREPARATION;
    this.buffer = [];
    this.timestamps = [];
    this.lastFeature = null;
    this.stillCounter = 0;
    this.lastEmitTimestamp = 0;
    this.energyHistory = [];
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
    this.stillCounter = 0;
    this.energyHistory = [];
  }

  processFrame(featureVector, timestamp, hasTracking) {
    if (!hasTracking) {
      if (this.state === SegmenterState.GESTURING && this.buffer.length >= this.minDurationFrames) {
        return this._finish(timestamp);
      }
      this.reset();
      if (this.onEnergyUpdate) this.onEnergyUpdate(0, this.state);
      return null;
    }

    const energy = this.lastFeature ? calculateMotionEnergy(featureVector, this.lastFeature) : 0;
    this.lastEnergy = energy;
    this.lastFeature = featureVector;

    this.energyHistory.push(energy);
    if (this.energyHistory.length > 8) {
      this.energyHistory.shift();
    }

    if (this.onEnergyUpdate) {
      this.onEnergyUpdate(energy, this.state);
    }

    if (timestamp - this.lastEmitTimestamp < this.cooldownMs && !this.continuousMode) {
      this.state = SegmenterState.COOLDOWN;
      return null;
    }

    if (this.state === SegmenterState.IDLE || this.state === SegmenterState.COOLDOWN) {
      if (energy > this.startMotionThreshold) {
        this.state = SegmenterState.GESTURING;
        this.currentPhase = KinematicPhase.PREPARATION;
        this.buffer = [featureVector];
        this.timestamps = [timestamp];
        this.stillCounter = 0;
      }
      return null;
    }

    if (this.state === SegmenterState.GESTURING) {
      this.buffer.push(featureVector);
      this.timestamps.push(timestamp);

      if (energy < this.stopMotionThreshold) {
        this.stillCounter++;
      } else {
        this.stillCounter = 0;
      }

      // Cập nhật pha động học (Kinematic Phase State Machine)
      if (this.buffer.length <= 4) {
        this.currentPhase = KinematicPhase.PREPARATION;
      } else if (energy < this.stopMotionThreshold * 1.5 || this.stillCounter > 0) {
        this.currentPhase = KinematicPhase.HOLD;
      } else if (this.continuousMode && this.buffer.length >= 18) {
        this.currentPhase = KinematicPhase.TRANSITION;
      } else {
        this.currentPhase = KinematicPhase.NUCLEUS;
      }

      // 1. Kiểm tra dừng yên tay kết thúc cử chỉ (Isolated Sign Stop)
      const isStillEnough = this.stillCounter >= this.stillFrameTolerance;
      const isMaxDuration = this.buffer.length >= this.maxDurationFrames;

      if (isStillEnough || isMaxDuration) {
        if (this.buffer.length >= this.minDurationFrames) {
          return this._finish(timestamp);
        } else {
          this.reset();
          return null;
        }
      }

      // 2. Chế độ Chuỗi Liên Tục (CSLR Continuous Inflection Dip Detector):
      // Khi người dùng ký hiệu liên tục (như phiên dịch viên truyền hình) mà không dừng tay 5 frame,
      // bắt điểm cực tiểu động học (Kinetic Valley/Dip) khi chuyển từ ký hiệu này sang ký hiệu khác:
      if (this.continuousMode && this.buffer.length >= this.minContinuousFrames) {
        const hist = this.energyHistory;
        const n = hist.length;

        let isInflectionDip = false;
        if (n >= 3) {
          const ePrev = hist[n - 3];
          const eDip = hist[n - 2];
          const eCurr = hist[n - 1];
          // Đáy cực tiểu thấp hơn ngưỡng và có sự phục hồi vận tốc sang ký hiệu mới
          if (eDip < this.inflectionDipThreshold && ePrev > eDip + 0.003 && eCurr > eDip + 0.002) {
            isInflectionDip = true;
          }
        }

        const isSlidingMax = this.buffer.length >= this.maxContinuousFrames;
        const isPhaseTransition = this.buffer.length >= 18 && this.currentPhase === KinematicPhase.TRANSITION;

        if (isInflectionDip || isSlidingMax || isPhaseTransition) {
          return this._finishContinuous(timestamp);
        }
      }
    }

    return null;
  }

  _finishContinuous(timestamp) {
    this.lastEmitTimestamp = timestamp;
    // Resample chuỗi về 35 timesteps chuẩn
    const normalizedSeq = resampleSequence(this.buffer, this.timestamps, 35);

    // Giữ lại các frame gối đầu (overlap) để không bị đứt đoạn cử chỉ tiếp theo
    const keep = Math.min(this.overlapFrames, Math.floor(this.buffer.length / 3));
    this.buffer = this.buffer.slice(-keep);
    this.timestamps = this.timestamps.slice(-keep);
    this.stillCounter = 0;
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

    return normalizedSeq;
  }

  isGesturing() {
    return this.state === SegmenterState.GESTURING;
  }

  isStationary() {
    return (this.state === SegmenterState.IDLE || this.state === SegmenterState.COOLDOWN) && 
      (!this.lastEnergy || this.lastEnergy < this.stopMotionThreshold * 1.5);
  }
}
