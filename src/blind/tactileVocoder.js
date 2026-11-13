/**
 * Tactile Vocoder Engine for DeafBlind Users
 * 
 * Bộ giải mã & điều chế tín hiệu âm thanh sang nhịp rung xúc giác thời gian thực cho người Điếc-Khiếm thị.
 * Nguyên lý hoạt động (Zero-Hardware, On-Device):
 * - Phân rã phổ tần số âm thanh (STFT) thành 3 dải băng thông sinh học chính:
 *   + Low Band (80Hz - 300Hz): Âm cơ bản (F0), độ trầm, âm hữu thanh, nhịp trống bass
 *   + Mid Band (300Hz - 2500Hz): Nguyên âm, Formants F1-F2 của giọng nói
 *   + High Band (2500Hz - 8000Hz): Phụ âm xát/bật hơi (/s/, /t/, /p/), còi xe, tiếng chuông báo động
 * 
 * - Thuật toán phát hiện khởi phát âm thanh (Spectral Flux Onset Detection)
 * - Điều chế xung rung xúc giác (Tactile Pulse-Width Modulation - TPWM) qua API navigator.vibrate
 * - 4 chế độ hoạt động:
 *   1. SPEECH_RHYTHM: Cảm nhận nhịp điệu và âm tiết khi có người đối diện đang nói
 *   2. ENVIRONMENTAL_ALERT: Báo động khẩn cấp khi có tiếng còi xe, còi báo cháy hoặc tiếng nổ
 *   3. MUSIC_BEAT: Cảm nhận tiết tấu nhịp đập âm nhạc
 *   4. PHONETIC_FEEDBACK: Trợ năng cảm nhận rung thanh quản khi tự luyện phát âm
 */

export const VocoderModes = {
  SPEECH_RHYTHM: 'SPEECH_RHYTHM',
  ENVIRONMENTAL_ALERT: 'ENVIRONMENTAL_ALERT',
  MUSIC_BEAT: 'MUSIC_BEAT',
  PHONETIC_FEEDBACK: 'PHONETIC_FEEDBACK'
};

export class TactileVocoder {
  /**
   * @param {Object} options
   * @param {number} [options.sampleRate=44100] - Tần số lấy mẫu âm thanh (Hz)
   * @param {number} [options.fftSize=512] - Kích thước biến đổi FFT (bins = 256)
   * @param {number} [options.onsetThreshold=0.15] - Ngưỡng phát hiện khởi phát âm thanh
   * @param {number} [options.cooldownMs=120] - Khoảng cách tối thiểu giữa 2 lần kích hoạt rung
   */
  constructor(options = {}) {
    this.sampleRate = options.sampleRate || 44100;
    this.fftSize = options.fftSize || 512;
    this.binCount = this.fftSize / 2;
    this.binWidthHz = this.sampleRate / this.fftSize;
    this.onsetThreshold = options.onsetThreshold || 0.15;
    this.cooldownMs = options.cooldownMs || 120;

    this.currentMode = VocoderModes.SPEECH_RHYTHM;
    this.isEnabled = false;
    this.lastTriggerTime = 0;
    this.prevSpectralFlux = 0;

    // Vùng đệm tĩnh Zero-GC
    this._prevMagnitudes = new Float32Array(this.binCount);

    // Tính chỉ số bin cho 3 dải tần số:
    // Low: 80 - 300Hz
    this.lowBinStart = Math.max(1, Math.floor(80 / this.binWidthHz));
    this.lowBinEnd = Math.min(this.binCount - 1, Math.ceil(300 / this.binWidthHz));

    // Mid: 300 - 2500Hz
    this.midBinStart = this.lowBinEnd + 1;
    this.midBinEnd = Math.min(this.binCount - 1, Math.ceil(2500 / this.binWidthHz));

    // High: 2500 - 8000Hz
    this.highBinStart = this.midBinEnd + 1;
    this.highBinEnd = Math.min(this.binCount - 1, Math.ceil(8000 / this.binWidthHz));

    // Lịch sử năng lượng dải tần phục vụ Sub-band Onset Detection
    this.prevLowEnergy = 0;
    this.prevMidEnergy = 0;
    this.prevHighEnergy = 0;
  }

  setMode(mode) {
    if (Object.values(VocoderModes).includes(mode)) {
      this.currentMode = mode;
    }
  }

  enable(enabled = true) {
    this.isEnabled = Boolean(enabled);
  }

  /**
   * Trích xuất năng lượng 3 dải tần số từ mảng phổ tần số Uint8Array / Float32Array
   * @param {Uint8Array|Float32Array} freqData - Phổ biên độ tần số từ Web Audio AnalyserNode
   * @returns {{ low: number, mid: number, high: number, total: number }} [0..1]
   */
  extractEnergyBands(freqData) {
    if (!freqData || freqData.length < this.binCount) {
      return { low: 0, mid: 0, high: 0, total: 0 };
    }

    let sumLow = 0, countLow = 0;
    for (let i = this.lowBinStart; i <= this.lowBinEnd; i++) {
      const val = freqData[i] > 1.0 ? freqData[i] / 255.0 : freqData[i];
      sumLow += val * val;
      countLow++;
    }

    let sumMid = 0, countMid = 0;
    for (let i = this.midBinStart; i <= this.midBinEnd; i++) {
      const val = freqData[i] > 1.0 ? freqData[i] / 255.0 : freqData[i];
      sumMid += val * val;
      countMid++;
    }

    let sumHigh = 0, countHigh = 0;
    for (let i = this.highBinStart; i <= this.highBinEnd; i++) {
      const val = freqData[i] > 1.0 ? freqData[i] / 255.0 : freqData[i];
      sumHigh += val * val;
      countHigh++;
    }

    const lowEnergy = countLow > 0 ? Math.sqrt(sumLow / countLow) : 0;
    const midEnergy = countMid > 0 ? Math.sqrt(sumMid / countMid) : 0;
    const highEnergy = countHigh > 0 ? Math.sqrt(sumHigh / countHigh) : 0;
    const totalEnergy = (lowEnergy + midEnergy + highEnergy) / 3.0;

    return {
      low: parseFloat(lowEnergy.toFixed(3)),
      mid: parseFloat(midEnergy.toFixed(3)),
      high: parseFloat(highEnergy.toFixed(3)),
      total: parseFloat(totalEnergy.toFixed(3))
    };
  }

  /**
   * Tính toán biến thiên quang phổ (Spectral Flux) để phát hiện Onset âm thanh
   * @param {Uint8Array|Float32Array} freqData
   * @returns {number}
   */
  computeSpectralFlux(freqData) {
    if (!freqData || freqData.length < this.binCount) return 0;

    let flux = 0;
    for (let i = 0; i < this.binCount; i++) {
      const val = freqData[i] > 1.0 ? freqData[i] / 255.0 : freqData[i];
      const diff = val - this._prevMagnitudes[i];
      // Chỉ tích lũy năng lượng gia tăng bán sóng dương (Half-wave rectification)
      if (diff > 0) {
        flux += diff;
      }
      this._prevMagnitudes[i] = val;
    }

    const activeBins = Math.max(1, this.highBinEnd);
    return flux / activeBins;
  }

  /**
   * Xử lý một khung hình âm thanh và sinh mẫu xung xúc giác
   * @param {Uint8Array|Float32Array} freqData - Dữ liệu tần số
   * @param {number} timestamp - Thời gian hiện tại (ms)
   * @returns {{
   *   active: boolean,
   *   mode: string,
   *   pattern: number[]|null,
   *   energyBands: { low: number, mid: number, high: number, total: number },
   *   isOnset: boolean,
   *   alertLevel: 'NONE' | 'LOW' | 'HIGH'
   * }}
   */
  processAudioFrame(freqData, timestamp = performance.now()) {
    const energy = this.extractEnergyBands(freqData);
    const flux = this.computeSpectralFlux(freqData);

    const isLowOnset = (energy.low - this.prevLowEnergy) > 0.15;
    const isMidOnset = (energy.mid - this.prevMidEnergy) > 0.15;
    const isHighOnset = (energy.high - this.prevHighEnergy) > 0.15;
    const isOnset = flux > this.onsetThreshold || isLowOnset || isMidOnset || isHighOnset;

    let pattern = null;
    let alertLevel = 'NONE';
    let shouldTrigger = false;

    // 1. Chế độ Báo động Môi trường (ENVIRONMENTAL_ALERT)
    if (this.currentMode === VocoderModes.ENVIRONMENTAL_ALERT) {
      // Tiếng còi xe hoặc còi báo cháy: Năng lượng High hoặc Mid vượt ngưỡng đột ngột
      if (energy.high > 0.45 || (energy.mid > 0.50 && isOnset)) {
        alertLevel = 'HIGH';
        pattern = [250, 80, 250]; // Rung kép khẩn cấp
        shouldTrigger = true;
      } else if (energy.total > 0.35) {
        alertLevel = 'LOW';
        pattern = [100];
        shouldTrigger = true;
      }
    }
    // 2. Chế độ Cảm nhận Tiết tấu Nhạc (MUSIC_BEAT)
    else if (this.currentMode === VocoderModes.MUSIC_BEAT) {
      // Nhịp trống bass hoặc drop: Năng lượng dải trầm Low gia tăng đột biến (Onset)
      if (energy.low > 0.35 && (isOnset || isLowOnset)) {
        pattern = [Math.round(40 + energy.low * 60)]; // Rung theo lực gõ
        shouldTrigger = true;
      }
    }
    // 3. Chế độ Nhịp điệu Lời nói (SPEECH_RHYTHM)
    else if (this.currentMode === VocoderModes.SPEECH_RHYTHM) {
      // Khi có người đang nói (Voiced Speech): Năng lượng tập trung ở dải Low + Mid
      if ((energy.low > 0.20 || energy.mid > 0.22) && isOnset) {
        // Thời lượng rung tỷ lệ thuận với độ ngân âm tiết (30ms - 80ms)
        const duration = Math.min(80, Math.max(30, Math.round(energy.mid * 90)));
        pattern = [duration];
        shouldTrigger = true;
      }
    }
    // 4. Chế độ Luyện Âm Xúc giác (PHONETIC_FEEDBACK)
    else if (this.currentMode === VocoderModes.PHONETIC_FEEDBACK) {
      if (energy.low > 0.25) {
        // Phản hồi rung liên tục mô phỏng thanh quản
        pattern = [50];
        shouldTrigger = true;
      }
    }

    // Cập nhật lịch sử năng lượng cho frame tiếp theo
    this.prevLowEnergy = energy.low;
    this.prevMidEnergy = energy.mid;
    this.prevHighEnergy = energy.high;

    // Cooldown bảo vệ motor rung và trải nghiệm xúc giác
    let active = false;
    if (shouldTrigger && pattern && (timestamp - this.lastTriggerTime >= this.cooldownMs)) {
      this.lastTriggerTime = timestamp;
      active = true;
      if (this.isEnabled) {
        this.triggerHaptic(pattern);
      }
    }

    return {
      active,
      mode: this.currentMode,
      pattern: active ? pattern : null,
      energyBands: energy,
      isOnset,
      alertLevel
    };
  }

  /**
   * Kích hoạt motor rung qua Vibration API an toàn
   * @param {number[]} pattern
   */
  triggerHaptic(pattern) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator && pattern) {
      try {
        navigator.vibrate(pattern);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
