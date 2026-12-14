/**
 * MultiFactorSpeechScorer
 * Thuật toán chấm điểm phát âm đa thành phần nhân văn cho người Điếc / Khiếm Thính:
 * - 3 trụ cột độc lập: Khẩu hình (mouth 40%), Hơi thở/Âm lượng (breath 30%), Cao độ (pitch 30%)
 * - Tự động tái phân bổ công bằng (breath 55% + pitch 45%) khi không bật camera / không thấy mặt
 * - Dải dung sai cao độ rộng nhân văn (±65 Hz) dành cho người mới tập nói
 * - Làm mịn EMA (alpha = 0.28) chống kim điểm số giật loạn xạ từng frame
 * - Hold-to-Pass (450ms) tránh pass giả từ tiếng ho hoặc tiếng gõ bàn thoáng qua
 */

export const DEFAULT_ALPHA = 0.28;
export const DEFAULT_HOLD_DURATION_MS = 450;
export const DEFAULT_PASS_THRESHOLD = 80;
export const DEFAULT_PITCH_TOLERANCE_HZ = 65;

export const WEIGHTS_WITH_CAMERA = Object.freeze({
  mouth: 0.4,
  breath: 0.3,
  pitch: 0.3
});

export const WEIGHTS_AUDIO_ONLY = Object.freeze({
  mouth: 0,
  breath: 0.55,
  pitch: 0.45
});

/**
 * Giới hạn giá trị số trong khoảng [min, max], an toàn với NaN/null/undefined.
 */
export function clampScore(value, min = 0, max = 100) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export class MultiFactorSpeechScorer {
  constructor(options = {}) {
    this.alpha =
      typeof options.alpha === 'number' && options.alpha > 0 && options.alpha <= 1
        ? options.alpha
        : DEFAULT_ALPHA;

    this.holdDurationMs =
      typeof options.holdDurationMs === 'number' && options.holdDurationMs > 0
        ? options.holdDurationMs
        : DEFAULT_HOLD_DURATION_MS;

    this.defaultPassThreshold =
      typeof options.passThreshold === 'number' && Number.isFinite(options.passThreshold)
        ? clampScore(options.passThreshold, 0, 100)
        : DEFAULT_PASS_THRESHOLD;

    this.pitchToleranceHz =
      typeof options.pitchToleranceHz === 'number' && options.pitchToleranceHz > 0
        ? options.pitchToleranceHz
        : DEFAULT_PITCH_TOLERANCE_HZ;

    this.weightsWithCamera = options.weightsWithCamera || WEIGHTS_WITH_CAMERA;
    this.weightsAudioOnly = options.weightsAudioOnly || WEIGHTS_AUDIO_ONLY;

    this.reset();
  }

  /**
   * Đặt lại trạng thái EMA, bộ đếm giữ hơi Hold-to-Pass và lịch sử âm lượng.
   */
  reset() {
    this._emaTotal = null;
    this._holdStartMs = null;
    this._prevVolume = null;
  }

  /**
   * Chấm trụ cột hơi thở / âm lượng (0..100):
   * - Quá nhỏ (<= 6): 0 điểm (mất tiếng / nền nhiễu)
   * - Đủ lực tự nhiên (35..78): 100 điểm
   * - Quá gắt vỡ tiếng (> 88): giảm nhẹ để khuyến khích đẩy hơi đều, không gào thét
   * - Biến động quá mạnh giữa 2 frame đang phát âm: trừ nhẹ độ ổn định
   */
  _scoreBreath(volume) {
    const vol = clampScore(volume, 0, 100);
    if (vol <= 6) return 0;

    let base;
    if (vol < 25) {
      base = ((vol - 6) / 19) * 85;
    } else if (vol < 35) {
      base = 85 + ((vol - 25) / 10) * 15;
    } else if (vol <= 78) {
      base = 100;
    } else if (vol <= 88) {
      base = 100 - ((vol - 78) / 10) * 15;
    } else {
      base = 85 - ((vol - 88) / 12) * 30;
    }

    let instabilityPenalty = 0;
    if (this._prevVolume !== null && this._prevVolume >= 15 && vol >= 15) {
      const delta = Math.abs(vol - this._prevVolume);
      if (delta > 35) {
        instabilityPenalty = Math.min(15, ((delta - 35) / 35) * 15);
      }
    }

    return Math.round(clampScore(base - instabilityPenalty, 0, 100));
  }

  /**
   * Chấm trụ cột cao độ (0..100) với dung sai rộng nhân văn ±65 Hz.
   */
  _scorePitch(pitchHz, targetPitchHz, volume) {
    const vol = clampScore(volume, 0, 100);
    if (vol <= 6 || typeof pitchHz !== 'number' || !Number.isFinite(pitchHz) || pitchHz <= 50) {
      return 0;
    }

    const target =
      typeof targetPitchHz === 'number' && Number.isFinite(targetPitchHz) && targetPitchHz > 0
        ? targetPitchHz
        : 180;

    const diff = Math.abs(pitchHz - target);
    const tol = this.pitchToleranceHz;

    if (diff <= tol) {
      return Math.round(100 - (diff / tol) * 22);
    }

    const beyond = diff - tol;
    return Math.round(Math.max(20, 78 - (beyond / (tol * 2)) * 58));
  }

  /**
   * Đánh giá 1 khung hình âm thanh + khẩu hình thời gian thực.
   *
   * @param {Object} input
   * @param {number|null} [input.mouthScore] - Điểm khẩu hình miệng (0..100)
   * @param {boolean} [input.hasMouthData] - Camera có nhận diện được khuôn mặt hay không
   * @param {number} [input.volume] - Âm lượng chuẩn hóa (0..100)
   * @param {number} [input.pitchHz] - Cao độ F0 hiện tại (Hz)
   * @param {number} [input.targetPitchHz] - Cao độ mục tiêu của bài học (Hz)
   * @param {number} [input.passThreshold] - Ngưỡng đạt động (VD từ LearnerCoach scaffolding)
   * @param {number} [input.now] - Mốc thời gian hiện tại (ms)
   * @returns {{ total: number, mouth: number|null, breath: number, pitch: number, rawTotal: number, holdProgress: number, isPassSustained: boolean }}
   */
  evaluateFrame({
    mouthScore = null,
    hasMouthData,
    volume = 0,
    pitchHz = 0,
    hasPitchData,
    targetPitchHz = 180,
    passThreshold,
    now
  } = {}) {
    const mouthAvailable =
      typeof hasMouthData === 'boolean'
        ? hasMouthData
        : typeof mouthScore === 'number' && Number.isFinite(mouthScore);

    const pitchAvailable =
      typeof hasPitchData === 'boolean'
        ? hasPitchData
        : pitchHz !== null;

    const mouth = mouthAvailable ? Math.round(clampScore(mouthScore, 0, 100)) : null;
    const breath = this._scoreBreath(volume);
    const pitch = pitchAvailable ? this._scorePitch(pitchHz, targetPitchHz, volume) : null;

    let rawTotalFloat;
    if (mouthAvailable && pitchAvailable) {
      rawTotalFloat =
        mouth * this.weightsWithCamera.mouth +
        breath * this.weightsWithCamera.breath +
        pitch * this.weightsWithCamera.pitch;
    } else if (!mouthAvailable && pitchAvailable) {
      rawTotalFloat =
        breath * this.weightsAudioOnly.breath +
        pitch * this.weightsAudioOnly.pitch;
    } else if (mouthAvailable && !pitchAvailable) {
      const denom = this.weightsWithCamera.mouth + this.weightsWithCamera.breath;
      rawTotalFloat = denom > 0
        ? (mouth * this.weightsWithCamera.mouth + breath * this.weightsWithCamera.breath) / denom
        : breath;
    } else {
      rawTotalFloat = breath;
    }

    if (this._emaTotal === null) {
      this._emaTotal = rawTotalFloat;
    } else {
      this._emaTotal = this.alpha * rawTotalFloat + (1 - this.alpha) * this._emaTotal;
    }

    const rawTotal = Math.round(clampScore(rawTotalFloat, 0, 100));
    const total = Math.round(clampScore(this._emaTotal, 0, 100));

    const timestamp =
      typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    const threshold =
      typeof passThreshold === 'number' && Number.isFinite(passThreshold)
        ? clampScore(passThreshold, 0, 100)
        : this.defaultPassThreshold;

    let holdProgress = 0;
    let isPassSustained = false;

    if (total >= threshold) {
      if (this._holdStartMs === null) {
        this._holdStartMs = timestamp;
      }
      const elapsed = Math.max(0, timestamp - this._holdStartMs);
      holdProgress = Math.min(1, elapsed / this.holdDurationMs);
      isPassSustained = elapsed >= this.holdDurationMs;
    } else {
      this._holdStartMs = null;
    }

    this._prevVolume = clampScore(volume, 0, 100);

    return {
      total,
      mouth,
      breath,
      pitch,
      rawTotal,
      holdProgress,
      isPassSustained
    };
  }
}
