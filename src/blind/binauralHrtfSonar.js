/**
 * Binaural Anthropometric HRTF Sonar Engine for Blind Users
 * 
 * Radar Âm học 3D Không gian Nhị nhĩ Cá nhân hóa theo Nhân trắc học Đầu
 * Cơ sở khoa học & Toán học (Zero-Hardware, On-Device):
 * - Mô hình hình cầu Woodworth-Schlosberg (Woodworth-Schlosberg Spherical Head Model):
 *   + Bán kính đầu người a (mặc định 0.0875m = 8.75cm, tự động chuẩn hóa từ FaceMesh landmarks)
 *   + Độ trễ liên nhĩ (Interaural Time Difference - ITD):
 *     tau(theta) = (a / c) * (sin|theta| + |theta|) trên tai đối bên (contralateral ear)
 *     với c = 343 m/s, độ trễ cực đại tau_max ~ 0.655ms
 *   + Chênh lệch mức âm liên nhĩ (Interaural Level Difference - ILD):
 *     Hiệu ứng bóng đổ của đầu (Head Shadow Effect) làm suy giảm tần số cao > 1500Hz ở tai xa
 *   + Vết lõm quang phổ vành tai (Pinna Elevation Spectral Notch):
 *     f_notch(phi) = 7000 + 40 * phi_deg (Hz) giúp phân biệt chướng ngại vật trên cao (cành cây nhô,
 *     bảng hiệu tầm trán) so với chướng ngại vật dưới thấp (bậc thềm, hố ga)
 * 
 * - Hoàn toàn không cần tai nghe đắt tiền hay cảm biến ngoài: Hoạt động trên mọi tai nghe stereo thường.
 */

import { getSharedAudioContext, getAudioSubBus } from '../audio/audioContextManager.js';

export const SPEED_OF_SOUND = 343.0; // m/s tại 20°C
export const DEFAULT_HEAD_RADIUS_M = 0.0875; // 8.75 cm (chuẩn nhân trắc học người trưởng thành)

export class BinauralHrtfSonar {
  /**
   * @param {Object} options
   * @param {number} [options.headRadiusM=0.0875] - Bán kính đầu người (mét)
   * @param {number} [options.baseFreqHz=880] - Tần số xung ping Sonar cơ bản (Hz, nốt A5)
   * @param {number} [options.volume=0.3] - Mức âm lượng [0..1]
   * @param {AudioContext} [options.audioCtx] - Web Audio Context dùng chung
   */
  constructor(options = {}) {
    this.headRadiusM = options.headRadiusM || DEFAULT_HEAD_RADIUS_M;
    this.speedOfSound = SPEED_OF_SOUND;
    this.baseFreqHz = options.baseFreqHz || 880;
    this.volume = options.volume !== undefined ? options.volume : 0.3;

    this.audioCtx = options.audioCtx || null;
    this.masterGain = null;
    this.isActive = false;
    this.pulseTimer = null;
    this.currentTarget = null;

    // Các node âm thanh nhị nhĩ (Binaural Node Network)
    this.leftDelay = null;
    this.rightDelay = null;
    this.leftFilter = null;
    this.rightFilter = null;
    this.leftGain = null;
    this.rightGain = null;
    this.elevationFilter = null;
    this.merger = null;
  }

  /**
   * Cập nhật kích thước bán kính đầu đo được từ FaceMesh landmarks
   * @param {number} earToEarDistanceM - Khoảng cách đo được giữa 2 vành tai
   */
  setAnthropometricHeadSize(earToEarDistanceM) {
    if (earToEarDistanceM && earToEarDistanceM > 0.05 && earToEarDistanceM < 0.16) {
      this.headRadiusM = earToEarDistanceM / 2.0;
    }
  }

  /**
   * Tính toán độ trễ liên nhĩ ITD theo mô hình Woodworth-Schlosberg
   * @param {number} azimuthRad - Góc phương vị ngang [-PI/2 .. +PI/2] (- là trái, + là phải)
   * @returns {{ leftDelaySec: number, rightDelaySec: number, deltaItdSec: number }}
   */
  computeItd(azimuthRad) {
    const clampedAzimuth = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, azimuthRad));
    const absAzimuth = Math.abs(clampedAzimuth);

    // Công thức Woodworth: tau = (a / c) * (sin(theta) + theta)
    const tau = (this.headRadiusM / this.speedOfSound) * (Math.sin(absAzimuth) + absAzimuth);

    let leftDelaySec = 0;
    let rightDelaySec = 0;

    if (clampedAzimuth > 0) {
      // Vật ở bên phải -> Âm thanh đến tai phải trước, tai trái bị trễ tau
      rightDelaySec = 0;
      leftDelaySec = tau;
    } else if (clampedAzimuth < 0) {
      // Vật ở bên trái -> Âm thanh đến tai trái trước, tai phải bị trễ tau
      leftDelaySec = 0;
      rightDelaySec = tau;
    }

    return {
      leftDelaySec,
      rightDelaySec,
      deltaItdSec: tau
    };
  }

  /**
   * Tính toán chênh lệch mức âm liên nhĩ ILD & tần số cắt bóng đổ của đầu
   * @param {number} azimuthRad - Góc phương vị ngang [-PI/2 .. +PI/2]
   * @returns {{
   *   leftGain: number,
   *   rightGain: number,
   *   leftCutoffHz: number,
   *   rightCutoffHz: number
   * }}
   */
  computeIld(azimuthRad) {
    const clampedAzimuth = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, azimuthRad));
    const sinAbs = Math.sin(Math.abs(clampedAzimuth));

    // Hệ số suy giảm tai đối bên theo mô hình tán xạ Rayleigh (Rayleigh Head Shadow Diffraction)
    const contraGainFactor = Math.max(0.35, 1.0 - 0.65 * sinAbs);
    // Tần số cắt suy giảm dải cao tai xa: 5000Hz (90 deg) đến 20000Hz (0 deg)
    const contraCutoffHz = Math.round(20000 - 15000 * sinAbs);

    let leftGain = 1.0;
    let rightGain = 1.0;
    let leftCutoffHz = 20000;
    let rightCutoffHz = 20000;

    if (clampedAzimuth > 0) {
      // Vật lệch phải: Tai trái là tai xa (contralateral)
      leftGain = contraGainFactor;
      leftCutoffHz = contraCutoffHz;
    } else if (clampedAzimuth < 0) {
      // Vật lệch trái: Tai phải là tai xa
      rightGain = contraGainFactor;
      rightCutoffHz = contraCutoffHz;
    }

    return {
      leftGain: parseFloat(leftGain.toFixed(3)),
      rightGain: parseFloat(rightGain.toFixed(3)),
      leftCutoffHz,
      rightCutoffHz
    };
  }

  /**
   * Tính tần số vết lõm quang phổ vành tai (Pinna Elevation Notch)
   * @param {number} elevationRad - Góc ngẩng theo phương dọc [-PI/4 .. +PI/4] (- là dưới thấp, + là trên cao)
   * @returns {number} Tần số notch (Hz) trong dải 5800Hz - 8800Hz
   */
  computeElevationNotchHz(elevationRad) {
    const clampedElev = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, elevationRad));
    const elevDeg = (clampedElev * 180) / Math.PI;
    // f = 7200Hz + 40Hz * elevDeg
    const notchHz = Math.round(7200 + 40 * elevDeg);
    return Math.max(5400, Math.min(9200, notchHz));
  }

  /**
   * Tính chu kỳ nhịp ping Sonar dồn dập theo khoảng cách cự ly
   * @param {number} distanceM - Khoảng cách (mét)
   * @returns {number} Chu kỳ (ms) [160 .. 1400]
   */
  computePulseInterval(distanceM = 1.5) {
    const d = Math.max(0.3, Math.min(3.8, distanceM));
    const norm = (d - 0.3) / 3.5;
    return Math.max(160, Math.min(1400, Math.round(160 + norm * 1240)));
  }

  /**
   * Tính tần số Doppler shift trượt cao độ âm thanh khi sắp va chạm (TTC ngắn)
   * @param {number|null} ttcSeconds - Thời gian va chạm (giây)
   * @returns {number}
   */
  computeDopplerFrequency(ttcSeconds = null) {
    if (ttcSeconds === null || ttcSeconds === undefined || !Number.isFinite(ttcSeconds) || ttcSeconds <= 0.05 || ttcSeconds >= 2.0) {
      return this.baseFreqHz;
    }
    const clamped = Math.max(0.3, Math.min(2.0, ttcSeconds));
    const factor = (2.0 - clamped) / 1.7; // 0 at 2.0s, 1 at 0.3s
    return Math.round(this.baseFreqHz + factor * 480);
  }

  /**
   * Khởi tạo đồ thị Web Audio API nhị nhĩ (Binaural Node Graph)
   */
  _ensureAudioGraph() {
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

      // Kênh hợp nhất Stereo 2 kênh
      this.merger = this.audioCtx.createChannelMerger(2);
      this.merger.connect(this.masterGain);

      // Kênh Trái: Delay -> BiquadFilter (Head shadow) -> Gain -> Merger(0)
      this.leftDelay = this.audioCtx.createDelay(0.01);
      this.leftFilter = this.audioCtx.createBiquadFilter();
      this.leftFilter.type = 'lowpass';
      this.leftGain = this.audioCtx.createGain();

      this.leftDelay.connect(this.leftFilter);
      this.leftFilter.connect(this.leftGain);
      this.leftGain.connect(this.merger, 0, 0);

      // Kênh Phải: Delay -> BiquadFilter (Head shadow) -> Gain -> Merger(1)
      this.rightDelay = this.audioCtx.createDelay(0.01);
      this.rightFilter = this.audioCtx.createBiquadFilter();
      this.rightFilter.type = 'lowpass';
      this.rightGain = this.audioCtx.createGain();

      this.rightDelay.connect(this.rightFilter);
      this.rightFilter.connect(this.rightGain);
      this.rightGain.connect(this.merger, 0, 1);

      // Bộ lọc Vành tai Pinna Elevation Notch chung (trước khi tách kênh)
      this.elevationFilter = this.audioCtx.createBiquadFilter();
      this.elevationFilter.type = 'notch';
      this.elevationFilter.Q.setValueAtTime(3.0, this.audioCtx.currentTime);

      this.elevationFilter.connect(this.leftDelay);
      this.elevationFilter.connect(this.rightDelay);
    }

    return true;
  }

  /**
   * Cập nhật mục tiêu và kích hoạt/dừng sonar
   * @param {Object|null} target - { centerX, centerY, distanceM, ttcSeconds, label }
   */
  updateTarget(target) {
    this.currentTarget = target;
    if (target && !this.isActive) {
      this.start();
    } else if (!target && this.isActive) {
      this.stop();
    }
  }

  start() {
    this.isActive = true;
    this._scheduleNextPulse();
  }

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
   * Phát 1 xung ping Sonar 3D Binaural hoàn chỉnh
   */
  emitPing() {
    if (!this._ensureAudioGraph() || !this.audioCtx) return;

    try {
      const target = this.currentTarget || { centerX: 0.5, centerY: 0.5, distanceM: 1.5 };
      const centerX = target.centerX !== undefined ? target.centerX : 0.5;
      const centerY = target.centerY !== undefined ? target.centerY : 0.5;
      const distM = target.distanceM || 1.5;

      // Chuyển đổi tọa độ màn hình [0..1] sang góc Azimuth và Elevation (radians)
      // Azimuth: centerX 0 (trái) -> -PI/3, 0.5 -> 0, 1 (phải) -> +PI/3
      const azimuthRad = (centerX - 0.5) * (Math.PI * 0.66);
      // Elevation: centerY 0 (trên cao) -> +PI/6, 1 (dưới sàn) -> -PI/6
      const elevationRad = -(centerY - 0.5) * (Math.PI * 0.45);

      const itd = this.computeItd(azimuthRad);
      const ild = this.computeIld(azimuthRad);
      const notchHz = this.computeElevationNotchHz(elevationRad);
      const pingFreq = this.computeDopplerFrequency(target.ttcSeconds);

      const now = this.audioCtx.currentTime;

      // Cập nhật các node Web Audio theo thời gian thực
      this.leftDelay.delayTime.setValueAtTime(itd.leftDelaySec, now);
      this.rightDelay.delayTime.setValueAtTime(itd.rightDelaySec, now);

      this.leftFilter.frequency.setValueAtTime(ild.leftCutoffHz, now);
      this.rightFilter.frequency.setValueAtTime(ild.rightCutoffHz, now);

      this.leftGain.gain.setValueAtTime(ild.leftGain, now);
      this.rightGain.gain.setValueAtTime(ild.rightGain, now);

      this.elevationFilter.frequency.setValueAtTime(notchHz, now);

      // Tạo xung âm thanh Sine
      const osc = this.audioCtx.createOscillator();
      const pingEnv = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(pingFreq, now);

      if (target.ttcSeconds && target.ttcSeconds < 1.4) {
        osc.frequency.exponentialRampToValueAtTime(Math.min(1500, pingFreq * 1.08), now + 0.05);
      }

      // Envelope nhịp ping sinh học (55ms)
      pingEnv.gain.setValueAtTime(0.001, now);
      pingEnv.gain.exponentialRampToValueAtTime(0.35, now + 0.010);
      pingEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(pingEnv);
      pingEnv.connect(this.elevationFilter);

      osc.start(now);
      osc.stop(now + 0.06);
    } catch (e) {
      console.warn('[BinauralHrtfSonar] Lỗi phát xung ping nhị nhĩ:', e);
    }
  }
}
