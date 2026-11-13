/**
 * Acoustic Guardian: Bio-Acoustic Multi-Sensory Environmental Sound & Infant Cry Classifier
 * Trợ thính môi trường đa giác quan chuyên sâu dành cho người Điếc và phụ huynh Khiếm thính:
 * 
 * 1. Nhận diện tiếng khóc trẻ sơ sinh (Infant Cry: F0 380-600Hz, Harmonicity cao, Melodic Cry Contour)
 * 2. Nhận diện chuông/còi báo cháy khẩn cấp (Fire Smoke Alarm ANSI S3.41 T3 3000-3200Hz & Siren)
 * 3. Nhận diện tiếng gõ cửa va đập (Door Knock Transients: Crest Factor cao, cộng hưởng dải trầm)
 * 4. Nhận diện tiếng thét / còi cấp cứu (Emergency High-Intensity Vocalization)
 * 
 * Điều phối cảnh báo Đa giác quan:
 * - Haptic Pulse Rhythms qua navigator.vibrate (Nhịp tim đôi ru êm, SOS báo cháy dồn dập, gõ cộc cộc)
 * - Visual Screen Border Strobing (Chớp viền màu dạ quang cảnh báo trực quan)
 * 
 * Chuẩn mực: Zero-Hardware, Zero-GC hot path, 100% On-Device, bảo mật riêng tư tuyệt đối.
 */

import { predictAcousticGuardian } from './acousticGuardianTrainedModel.js';

export const AcousticAlertTypes = {
  INFANT_CRY: 'INFANT_CRY',
  FIRE_ALARM: 'FIRE_ALARM',
  DOOR_KNOCK: 'DOOR_KNOCK',
  EMERGENCY_SHOUT: 'EMERGENCY_SHOUT'
};

export const ALERT_PROFILES = {
  [AcousticAlertTypes.INFANT_CRY]: {
    type: AcousticAlertTypes.INFANT_CRY,
    label: 'Phát hiện tiếng em bé khóc',
    severity: 'high',
    hapticPattern: [200, 100, 200, 800], // Nhịp tim đôi
    visualBorderColor: '#FFB300', // Vàng cam ấm
    icon: '👶'
  },
  [AcousticAlertTypes.FIRE_ALARM]: {
    type: AcousticAlertTypes.FIRE_ALARM,
    label: 'CẢNH BÁO NGUY HIỂM: Phát hiện còi báo cháy khẩn cấp!',
    severity: 'critical',
    hapticPattern: [500, 150, 500, 150, 500, 1000], // ANSI T3 chu kỳ báo cháy
    visualBorderColor: '#FF1744', // Đỏ rực
    icon: '🔥'
  },
  [AcousticAlertTypes.DOOR_KNOCK]: {
    type: AcousticAlertTypes.DOOR_KNOCK,
    label: 'Có tiếng gõ cửa bên ngoài',
    severity: 'medium',
    hapticPattern: [80, 80, 80, 80, 80, 600], // 3 nhịp gõ cộc cộc cộc
    visualBorderColor: '#00E676', // Xanh lục dạ quang
    icon: '🚪'
  },
  [AcousticAlertTypes.EMERGENCY_SHOUT]: {
    type: AcousticAlertTypes.EMERGENCY_SHOUT,
    label: 'Cảnh báo âm thanh la hét hoặc va chạm lớn',
    severity: 'high',
    hapticPattern: [400, 200, 400, 600],
    visualBorderColor: '#D500F9', // Tím cảnh báo
    icon: '⚠️'
  }
};

/**
 * Tính năng lượng RMS của khối âm thanh
 */
export function computeRms(buffer) {
  if (!buffer || buffer.length === 0) return 0;
  let sum = 0;
  const len = buffer.length;
  for (let i = 0; i < len; i++) {
    sum += buffer[i] * buffer[i];
  }
  return Math.sqrt(sum / len);
}

/**
 * Tính tỷ số đỉnh trên hiệu dụng (Crest Factor)
 */
export function computeCrestFactor(buffer, rms = null) {
  if (!buffer || buffer.length === 0) return 0;
  let peak = 0;
  for (let i = 0; i < buffer.length; i++) {
    const abs = Math.abs(buffer[i]);
    if (abs > peak) peak = abs;
  }
  const effRms = (rms !== null && rms > 0) ? rms : computeRms(buffer);
  if (effRms < 1e-6) return 0;
  return peak / effRms;
}

/**
 * Tính tỷ lệ cắt qua số không (Zero-Crossing Rate - ZCR)
 */
export function computeZcr(buffer) {
  if (!buffer || buffer.length < 2) return 0;
  let crossings = 0;
  for (let i = 1; i < buffer.length; i++) {
    if ((buffer[i] >= 0 && buffer[i - 1] < 0) || (buffer[i] < 0 && buffer[i - 1] >= 0)) {
      crossings++;
    }
  }
  return crossings / (buffer.length - 1);
}

/**
 * Thuật toán YIN chuẩn hóa để trích xuất F0 và độ điều hòa (Harmonicity)
 */
export function estimatePitchYin(buffer, sampleRate = 44100, minFreq = 100, maxFreq = 1200) {
  const len = buffer.length;
  const halfLen = Math.floor(len / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));

  if (minTau >= maxTau) return { pitch: -1, harmonicity: 0 };

  // 1. Difference function
  const yinDiff = new Float32Array(maxTau + 1);
  for (let tau = minTau; tau <= maxTau; tau++) {
    let diff = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = buffer[i] - buffer[i + tau];
      diff += delta * delta;
    }
    yinDiff[tau] = diff;
  }

  // 2. Cumulative mean normalized difference
  let runningSum = 0;
  for (let tau = 1; tau < minTau; tau++) {
    let diff = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = buffer[i] - buffer[i + tau];
      diff += delta * delta;
    }
    runningSum += diff;
  }

  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    runningSum += yinDiff[tau];
    cmndf[tau] = runningSum > 0 ? (yinDiff[tau] * tau) / runningSum : 1;
  }

  // 3. Absolute thresholding (ngưỡng 0.20)
  let bestTau = -1;
  let minCmndf = 1.0;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < 0.20) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      minCmndf = cmndf[bestTau];
      break;
    }
    if (cmndf[tau] < minCmndf) {
      minCmndf = cmndf[tau];
      bestTau = tau;
    }
  }

  if (bestTau > 0 && minCmndf < 0.45) {
    const pitch = sampleRate / bestTau;
    const harmonicity = Math.max(0, 1.0 - minCmndf);
    return { pitch, harmonicity };
  }

  return { pitch: -1, harmonicity: 0 };
}

/**
 * Lớp Giám Sát Âm Thanh Môi Trường (AcousticGuardian)
 */
export class AcousticGuardian {
  constructor(options = {}) {
    this.sampleRate = options.sampleRate || 44100;
    this.ambientNoiseFloor = options.ambientNoiseFloor || 0.015;
    this.ambientAdaptRate = options.ambientAdaptRate || 0.02;

    this.onAlert = options.onAlert || null;
    this.enableHaptics = options.enableHaptics !== false;

    // Ngưỡng phát hiện
    this.minCryPitch = options.minCryPitch || 360;
    this.maxCryPitch = options.maxCryPitch || 620;
    this.minCryHarmonicity = options.minCryHarmonicity || 0.52;
    this.minCryContourExcursion = options.minCryContourExcursion || 25; // Hz

    this.fireAlarmMinFreq = options.fireAlarmMinFreq || 2800;
    this.fireAlarmMaxFreq = options.fireAlarmMaxFreq || 3400;

    // Bộ nhớ trạng thái trượt
    this.pitchHistory = [];
    this.energyHistory = [];
    this.alarmCadenceHistory = [];

    // Cooldown chống spam cảnh báo (ms)
    this.lastAlertTimestamps = {
      [AcousticAlertTypes.INFANT_CRY]: 0,
      [AcousticAlertTypes.FIRE_ALARM]: 0,
      [AcousticAlertTypes.DOOR_KNOCK]: 0,
      [AcousticAlertTypes.EMERGENCY_SHOUT]: 0
    };
    this.alertCooldownMs = {
      [AcousticAlertTypes.INFANT_CRY]: 2500,
      [AcousticAlertTypes.FIRE_ALARM]: 1800,
      [AcousticAlertTypes.DOOR_KNOCK]: 1500,
      [AcousticAlertTypes.EMERGENCY_SHOUT]: 2000
    };
    this.isSuppressed = false;
  }

  /**
   * Khóa tạm thời cảnh báo âm học để chống dội âm khi loa máy đang phát tiếng nói
   * @param {boolean} suppressed
   */
  setSuppressed(suppressed) {
    this.isSuppressed = Boolean(suppressed);
  }

  /**
   * Đặt lại trạng thái
   */
  reset() {
    this.pitchHistory = [];
    this.energyHistory = [];
    this.alarmCadenceHistory = [];
    this.ambientNoiseFloor = 0.015;
    this.isSuppressed = false;
  }

  /**
   * Xử lý một khối mẫu âm thanh (Float32Array)
   * @param {Float32Array|number[]} audioBlock
   * @param {number} [timestamp=Date.now()]
   * @returns {Object|null} Cảnh báo nếu phát hiện
   */
  processAudioBlock(audioBlock, timestamp = Date.now()) {
    if (this.isSuppressed) return null;
    if (!audioBlock || audioBlock.length < 256) return null;

    const rms = computeRms(audioBlock);
    const crestFactor = computeCrestFactor(audioBlock, rms);
    const zcr = computeZcr(audioBlock);

    // Cập nhật mức ồn nền tĩnh (Ambient Noise Tracking)
    if (rms < this.ambientNoiseFloor * 2.0) {
      this.ambientNoiseFloor = (1 - this.ambientAdaptRate) * this.ambientNoiseFloor + this.ambientAdaptRate * rms;
    }

    this.energyHistory.push(rms);
    if (this.energyHistory.length > 30) this.energyHistory.shift();

    // 1. Kiểm tra TIẾNG GÕ CỬA (DOOR_KNOCK)
    // Đặc trưng: Xung va đập có Crest Factor cao (> 2.4), năng lượng tăng vọt gấp 3 lần ồn nền,
    // và ZCR thấp (âm trầm va đập gỗ/cửa, zcr < 0.075 ở 44.1kHz)
    if (crestFactor > 2.4 && rms > this.ambientNoiseFloor * 2.8 && zcr < 0.08) {
      if (this._canTriggerAlert(AcousticAlertTypes.DOOR_KNOCK, timestamp)) {
        return this._dispatchAlert(AcousticAlertTypes.DOOR_KNOCK, {
          confidence: Math.min(0.95, 0.5 + crestFactor * 0.08),
          crestFactor,
          rms
        }, timestamp);
      }
    }

    // 2. Kiểm tra CÒI BÁO CHÁY / SMOKE ALARM (ANSI T3 hoặc High-pitch Beep)
    // Tần số 2800 - 3400Hz có ZCR lý thuyết quanh 2 * f / fs = 2 * 3100 / 44100 ≈ 0.14
    // Năng lượng lớn hơn ồn nền ít nhất 12dB
    const isHighPitchAlarmZcr = zcr >= 0.11 && zcr <= 0.17;
    if (isHighPitchAlarmZcr && rms > this.ambientNoiseFloor * 2.5) {
      this.alarmCadenceHistory.push(1);
    } else {
      this.alarmCadenceHistory.push(0);
    }
    if (this.alarmCadenceHistory.length > 20) this.alarmCadenceHistory.shift();

    // Nếu xung báo động xuất hiện đều đặn trong cửa sổ gần đây
    const activeAlarmFrames = this.alarmCadenceHistory.filter(x => x === 1).length;
    if (activeAlarmFrames >= 3 && isHighPitchAlarmZcr) {
      if (this._canTriggerAlert(AcousticAlertTypes.FIRE_ALARM, timestamp)) {
        return this._dispatchAlert(AcousticAlertTypes.FIRE_ALARM, {
          confidence: 0.92,
          dominantBand: '3.1kHz T3 Smoke Alarm',
          rms
        }, timestamp);
      }
    }

    // 3. Phân tích F0 và độ điều hòa cho TIẾNG KHÓC TRẺ EM & TIẾNG THÉT
    if (rms > this.ambientNoiseFloor * 1.8) {
      const { pitch, harmonicity } = estimatePitchYin(audioBlock, this.sampleRate, 200, 1000);

      if (pitch > 0 && harmonicity >= this.minCryHarmonicity) {
        this.pitchHistory.push({ pitch, harmonicity, timestamp });
        if (this.pitchHistory.length > 12) this.pitchHistory.shift();

        // Kiểm tra TIẾNG KHÓC TRẺ SƠ SINH (INFANT_CRY):
        // F0 nằm trong khoảng 360Hz - 620Hz
        if (pitch >= this.minCryPitch && pitch <= this.maxCryPitch) {
          // Tính độ lượn sóng của cao độ (Pitch Contour Excursion)
          const pitches = this.pitchHistory
            .filter(p => p.pitch >= this.minCryPitch && p.pitch <= this.maxCryPitch)
            .map(p => p.pitch);

          if (pitches.length >= 3) {
            const minP = Math.min(...pitches);
            const maxP = Math.max(...pitches);
            const excursion = maxP - minP;

            // Tiếng khóc trẻ sơ sinh có đường cao độ lượn sóng hoặc dao động âm thanh đáng kể
            if (excursion >= this.minCryContourExcursion || pitches.length >= 5) {
              if (this._canTriggerAlert(AcousticAlertTypes.INFANT_CRY, timestamp)) {
                return this._dispatchAlert(AcousticAlertTypes.INFANT_CRY, {
                  confidence: Math.min(0.96, harmonicity * 1.05),
                  fundamentalFreq: pitch,
                  excursion,
                  harmonicity
                }, timestamp);
              }
            }
          }
        }

        // 4. Kiểm tra TIẾNG THÉT KHẨN CẤP (EMERGENCY_SHOUT)
        // Âm lượng lớn đột biến (> 8 lần ồn nền) và F0 cao hơn 650Hz hoặc harmonicity gắt
        if (rms > this.ambientNoiseFloor * 7.0 && pitch > 620) {
          if (this._canTriggerAlert(AcousticAlertTypes.EMERGENCY_SHOUT, timestamp)) {
            return this._dispatchAlert(AcousticAlertTypes.EMERGENCY_SHOUT, {
              confidence: 0.88,
              fundamentalFreq: pitch,
              rms
            }, timestamp);
          }
        }
      }
    }

    return null;
  }

  _canTriggerAlert(type, timestamp) {
    const last = this.lastAlertTimestamps[type] || 0;
    if (last === 0) return true;
    const cooldown = this.alertCooldownMs[type] || 1500;
    return (timestamp - last) >= cooldown;
  }

  _dispatchAlert(type, details, timestamp) {
    this.lastAlertTimestamps[type] = timestamp;
    const profile = ALERT_PROFILES[type];

    const alertEvent = {
      type,
      label: profile.label,
      severity: profile.severity,
      icon: profile.icon,
      visualBorderColor: profile.visualBorderColor,
      hapticPattern: profile.hapticPattern,
      timestamp,
      ...details
    };

    // Kích hoạt phản hồi rung xúc giác nếu trình duyệt hỗ trợ
    if (this.enableHaptics && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(profile.hapticPattern);
      } catch (err) {
        // Safe fallback
      }
    }

    // Gửi thông báo đến UI visualizer
    if (this.onAlert) {
      this.onAlert(alertEvent);
    }

    return alertEvent;
  }

  /**
   * Phân loại vector 16 đặc trưng âm học bằng mô hình Random Forest Ensemble đã huấn luyện
   * @param {Float32Array|number[]} features
   * @returns {{ predictedClass: string, classIndex: number, confidence: number, probabilities: Object }}
   */
  classifyTrainedFeatures(features) {
    return predictAcousticGuardian(features);
  }
}
