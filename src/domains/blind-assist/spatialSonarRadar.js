/**
 * SpatialSonarRadar
 * Radar âm thanh không gian 3D (Spatial Web Audio Sonar Radar) cho Người Khiếm Thị (Ý tưởng 21)
 * 
 * - Sử dụng Web Audio API (PannerNode / StereoPannerNode) biến webcam thường thành sonar âm học định vị 3D.
 * - Ánh xạ vị trí ngang (X) và chiều sâu khoảng cách (Z) thành âm thanh stereo trái/phải và âm sắc dồn dập.
 * - Phát xung Sonar 880 Hz (A5). Càng tiến lại gần vật thể, nhịp ping càng dồn dập (từ 1500ms xuống 180ms).
 */

import { getSharedAudioContext, getAudioSubBus } from '@/domains/audio-dsp/audioContextManager.js';

export class SpatialSonarRadar {
  constructor(options = {}) {
    this.audioCtx = options.audioCtx || null;
    this.panner = null;
    this.masterGain = null;
    this.isActive = false;
    this.pulseTimer = null;
    this.pingFrequencyHz = options.pingFrequencyHz || 880; // Tần số xung Sonar chuẩn 880Hz
    this.currentPingFrequency = this.pingFrequencyHz;
    this.currentTarget = null;
    this.volume = options.volume !== undefined ? options.volume : 0.25;
  }

  _ensureAudioContext() {
    if (!this.audioCtx) {
      this.audioCtx = getSharedAudioContext();
    }
    if (!this.audioCtx) return false;
    if (this.audioCtx.state === 'suspended') {
      try {
        this.audioCtx.resume();
      } catch {}
    }

    if (!this.masterGain) {
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.audioCtx.currentTime || 0);
      const bus = getAudioSubBus('sonar') || this.audioCtx.destination;
      this.masterGain.connect(bus);
    }

    if (!this.panner) {
      if (typeof this.audioCtx.createStereoPanner === 'function') {
        this.panner = this.audioCtx.createStereoPanner();
        this.panner.connect(this.masterGain);
      } else if (typeof this.audioCtx.createPanner === 'function') {
        this.panner = this.audioCtx.createPanner();
        this.panner.panningModel = 'HRTF';
        this.panner.distanceModel = 'inverse';
        this.panner.connect(this.masterGain);
      }
    }
    return true;
  }

  /**
   * Tính toán tham số không gian 3D từ tọa độ ngang (centerX) và khoảng cách (distanceM)
   * @param {number} centerX - Tọa độ ngang chuẩn hóa [0, 1] (0.5 là chính giữa)
   * @param {number} distanceM - Khoảng cách ước tính (mét)
   * @returns {Object} { pan, positionX, positionY, positionZ }
   */
  computeSpatialParameters(centerX = 0.5, distanceM = 1.5) {
    const deltaX = centerX - 0.5; // [-0.5, +0.5]
    const pan = Math.max(-1.0, Math.min(1.0, deltaX * 2.0));
    const positionX = deltaX * 4.5;
    const positionY = 0;
    const positionZ = -Math.max(0.2, Math.min(6.0, distanceM));

    return { pan, positionX, positionY, positionZ };
  }

  /**
   * Tính chu kỳ nhịp xung ping (ms) theo khoảng cách:
   * Người đứng càng gần, nhịp xung ping càng dồn dập
   * @param {number} distanceM 
   * @returns {number} Chu kỳ (ms) trong khoảng [180, 1500]
   */
  computePulseInterval(distanceM = 2.0) {
    const clampedDist = Math.max(0.3, Math.min(4.0, distanceM));
    // Khoảng cách 0.3m -> ~180ms, Khoảng cách 4.0m -> ~1500ms
    const normalized = (clampedDist - 0.3) / 3.7;
    return Math.max(180, Math.min(1500, Math.round(180 + normalized * 1320)));
  }

  /**
   * Tính toán tần số Doppler shift trượt cao độ âm thanh khi thời gian va chạm TTC ngắn
   * @param {number} baseHz - Tần số cơ sở (mặc định 880Hz)
   * @param {number|null} ttcSeconds - Thời gian va chạm (giây)
   * @returns {number} Tần số Doppler (Hz)
   */
  static computeDopplerFrequency(baseHz = 880, ttcSeconds = null) {
    if (ttcSeconds === null || ttcSeconds === undefined || !Number.isFinite(ttcSeconds) || ttcSeconds <= 0.05 || ttcSeconds >= 2.0) {
      return baseHz;
    }
    const clampedTtc = Math.max(0.3, Math.min(2.0, ttcSeconds));
    const factor = (2.0 - clampedTtc) / (2.0 - 0.3); // 0 at 2.0s, 1 at 0.3s
    // Tăng tần số từ baseHz lên dải 1100Hz - 1320Hz khi nguy cấp
    return Math.round(baseHz + factor * 440);
  }

  /**
   * Cập nhật thông tin vật thể cần phát Sonar định vị
   * @param {Object|null} target - { centerX, distanceM, area, label, ttcSeconds }
   */
  updateTarget(target) {
    this.currentTarget = target;
    if (target && target.ttcSeconds !== undefined) {
      this.currentPingFrequency = SpatialSonarRadar.computeDopplerFrequency(this.pingFrequencyHz, target.ttcSeconds);
    } else {
      this.currentPingFrequency = this.pingFrequencyHz;
    }
    if (target && !this.isActive) {
      this.start();
    } else if (!target && this.isActive) {
      this.stop();
    }
  }

  /**
   * Bắt đầu vòng lặp phát xung Sonar
   */
  start() {
    this.isActive = true;
    this._scheduleNextPulse();
  }

  /**
   * Dừng radar sonar
   */
  stop() {
    this.isActive = false;
    if (this.pulseTimer) {
      clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
  }

  _scheduleNextPulse() {
    if (!this.isActive) return;

    const dist = this.currentTarget ? (this.currentTarget.distanceM || 1.5) : 2.0;
    const interval = this.computePulseInterval(dist);

    this.pulseTimer = setTimeout(() => {
      if (this.isActive) {
        this.emitPing();
        this._scheduleNextPulse();
      }
    }, interval);
  }

  /**
   * Phát 1 xung Sonar 880Hz (kèm hiệu ứng trượt Doppler khi TTC ngắn) với độ lệch stereo hoặc vị trí 3D
   */
  emitPing() {
    if (!this._ensureAudioContext() || !this.audioCtx) return;

    try {
      const target = this.currentTarget || { centerX: 0.5, distanceM: 1.5 };
      const { pan, positionX, positionY, positionZ } = this.computeSpatialParameters(
        target.centerX !== undefined ? target.centerX : 0.5,
        target.distanceM || 1.5
      );

      const now = this.audioCtx.currentTime;

      // Cập nhật vị trí panning
      if (this.panner) {
        if (this.panner.pan && typeof this.panner.pan.setValueAtTime === 'function') {
          this.panner.pan.setValueAtTime(pan, now);
        } else if (this.panner.positionX) {
          this.panner.positionX.setValueAtTime(positionX, now);
          this.panner.positionY.setValueAtTime(positionY, now);
          this.panner.positionZ.setValueAtTime(positionZ, now);
        }
      }

      // Tạo âm thanh xung Sonar ngắn (65ms) với tần số Doppler
      const osc = this.audioCtx.createOscillator();
      const pingGain = this.audioCtx.createGain();

      const freq = this.currentPingFrequency || this.pingFrequencyHz;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (target.ttcSeconds && target.ttcSeconds < 1.4) {
        // Trượt nhẹ cao độ tạo cảm giác âm thanh va chạm Doppler
        osc.frequency.exponentialRampToValueAtTime(Math.min(1450, freq * 1.05), now + 0.05);
      }

      // Ramp gain để tạo tiếng "bíp" sinh học tròn trịa
      pingGain.gain.setValueAtTime(0.001, now);
      pingGain.gain.exponentialRampToValueAtTime(0.3, now + 0.012);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(pingGain);
      if (this.panner) {
        pingGain.connect(this.panner);
      } else {
        pingGain.connect(this.masterGain);
      }

      osc.start(now);
      osc.stop(now + 0.07);
    } catch (e) {
      console.warn('[SpatialSonarRadar] Lỗi phát xung Sonar Web Audio:', e.message || e);
    }
  }
}
