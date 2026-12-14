/**
 * SpeechPracticeEngine
 * Động cơ luyện âm thời gian thực cho người khiếm thính:
 * - Thu âm micro và phân tích cao độ âm thanh (Pitch Detection bằng Autocorrelation)
 * - Đánh giá độ tròn vành rõ chữ và độ rung thanh quản
 * - Mô phỏng khẩu hình miệng trực quan (Viseme Visualizer)
 */

import { analyzeMouthShape, analyzeMouthShape3D, evaluateMouthAgainstTarget } from './mouthAnalyzer.js';
import { AirflowSimulator } from './airflowSimulator.js';
import { MultiFactorSpeechScorer } from './scoring/index.js';

export const ESP32_PROBE_TIMEOUT_MS = 250;
export const ESP32_NEGATIVE_CACHE_MS = 15000;
export const PROGRESS_THROTTLE_MS = 50;
const SUCCESS_COOLDOWN_MS = 2000;

let _esp32NegativeCacheUntil = 0;

export class SpeechPracticeEngine {
  static resetEsp32ProbeCache() {
    _esp32NegativeCacheUntil = 0;
  }

  constructor(options = {}) {
    this.audioCtx = null;
    this.analyser = null;
    this.micStream = null;
    this.isListening = false;
    this.animFrameId = null;

    this.currentPitch = 0;
    this.currentVolume = 0;
    this.matchScore = 0;
    this.feedbackText = 'Bấm "Bắt Đầu Luyện Âm" và soi gương phát âm trước microphone.';
    this.latestMouthEval = null;
    this.lastLandmarks = null;

    // Động cơ mô phỏng khí động học luồng hơi thở trực quan (Visual Airflow Simulator)
    this.airflowSimulator = new AirflowSimulator();

    // Bộ chấm điểm đa thành phần làm mịn EMA + Hold-to-Pass (450ms)
    this.scorer = new MultiFactorSpeechScorer(options.scorerOptions || {});
    this.passThreshold =
      typeof options.passThreshold === 'number' && Number.isFinite(options.passThreshold)
        ? Math.min(98, Math.max(40, Math.round(options.passThreshold)))
        : 80;
    this.progressThrottleMs =
      typeof options.progressThrottleMs === 'number' && Number.isFinite(options.progressThrottleMs)
        ? Math.max(0, options.progressThrottleMs)
        : PROGRESS_THROTTLE_MS;
    this._nowProvider = typeof options.nowProvider === 'function' ? options.nowProvider : null;
    this._lastProgressEmitMs = -Infinity;
    this._lastSuccessMs = -Infinity;
    this._waveformBuffer = null;
    this._autocorrBuffer = null;
    this.latestBreakdown = { mouth: null, breath: 0, pitch: 0, holdProgress: 0 };

    this.onProgress = options.onProgress || null;
    this.onSuccess = options.onSuccess || null;
  }

  _now() {
    if (this._nowProvider) return this._nowProvider();
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  /**
   * Cập nhật động ngưỡng điểm đạt (VD: hạ từ 80 xuống 68 khi LearnerCoach kích hoạt scaffolding)
   */
  setPassThreshold(threshold) {
    if (typeof threshold === 'number' && Number.isFinite(threshold)) {
      this.passThreshold = Math.min(98, Math.max(40, Math.round(threshold)));
    }
    return this.passThreshold;
  }

  _canPollLocalHttpBridge() {
    if (typeof window === 'undefined' || window.location?.protocol !== 'https:') {
      return true;
    }
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('signcam_allow_local_bridge') === 'true';
    } catch (_) {
      return false;
    }
  }

  /**
   * Probe nhanh cầu USB ESP32 với timeout 250ms và cache kết quả âm tính 15s
   */
  async _probeEsp32Mic(nowOverride) {
    if (!this._canPollLocalHttpBridge()) {
      return false;
    }
    const now = typeof nowOverride === 'number' && Number.isFinite(nowOverride) ? nowOverride : this._now();
    if (now < _esp32NegativeCacheUntil) {
      return false;
    }

    let timeoutId = null;
    try {
      let signal;
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        signal = AbortSignal.timeout(ESP32_PROBE_TIMEOUT_MS);
      } else if (typeof AbortController !== 'undefined') {
        const controller = new AbortController();
        signal = controller.signal;
        timeoutId = setTimeout(() => controller.abort(), ESP32_PROBE_TIMEOUT_MS);
      }

      const ping = await fetch('http://127.0.0.1:5000/status', signal ? { signal } : undefined);
      if (ping && ping.ok) {
        const data = await ping.json();
        if (data && data.mic_ok) {
          _esp32NegativeCacheUntil = 0;
          return true;
        }
      }
    } catch (_) {
      // Cầu USB ESP32 không sẵn sàng — cache kết quả âm tính để lần bấm sau phản hồi tức thì
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
    }

    _esp32NegativeCacheUntil = now + ESP32_NEGATIVE_CACHE_MS;
    return false;
  }

  /**
   * Khởi động thu âm microphone và phân tích phổ âm thanh
   */
  async start(activeLesson) {
    if (this.isListening) return;

    this.scorer.reset();
    this._lastProgressEmitMs = -Infinity;
    this._lastSuccessMs = -Infinity;
    this.latestBreakdown = { mouth: null, breath: 0, pitch: 0, holdProgress: 0 };

    // 1. Ưu tiên tuyệt đối Micro INMP441 của ESP32 nếu đang kết nối phần cứng (probe nhanh 250ms + cache âm tính 15s)
    const esp32MicReady = await this._probeEsp32Mic();
    if (esp32MicReady) {
      this.isListening = true;
      this.useEsp32Mic = true;
      this._startEsp32MicLoop(activeLesson);
      return true;
    }

    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();

      const source = this.audioCtx.createMediaStreamSource(this.micStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 2048;
      source.connect(this.analyser);

      this.isListening = true;
      this._analyzeLoop(activeLesson);
      return true;
    } catch (err) {
      if (this.micStream) {
        this.micStream.getTracks().forEach(t => t.stop());
        this.micStream = null;
      }
      if (this.audioCtx && this.audioCtx.state !== 'closed') {
        try {
          const closeResult = this.audioCtx.close();
          if (closeResult && typeof closeResult.catch === 'function') {
            closeResult.catch(() => {});
          }
        } catch (_) {}
        this.audioCtx = null;
      }
      console.warn('[SpeechPracticeEngine] Không thể truy cập micro:', err);
      this.feedbackText = 'Không tìm thấy microphone hoặc chưa được cấp quyền.';
      if (this.onProgress) this.onProgress({ score: 0, pitch: 0, feedback: this.feedbackText });
      return false;
    }
  }

  _startEsp32MicLoop(activeLesson) {
    if (!this.isListening || !this._canPollLocalHttpBridge()) return;
    const poll = async () => {
      if (!this.isListening) return;
      let timeoutId = null;
      try {
        let signal;
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
          signal = AbortSignal.timeout(500);
        } else if (typeof AbortController !== 'undefined') {
          const controller = new AbortController();
          signal = controller.signal;
          timeoutId = setTimeout(() => controller.abort(), 500);
        }

        const res = await fetch('http://127.0.0.1:5000/status', signal ? { signal } : undefined);
        const data = await res.json();
        const rms = data.mic_rms || 0;
        this.currentVolume = Math.min(100, Math.round((rms / 5000) * 100));
        // ESP32 bridge chỉ gửi RMS/peak, không có dữ liệu cao độ F0
        this.currentPitch = null;

        const now = this._now();
        if (activeLesson) {
          this._evaluateLessonProgress(activeLesson, now);
        }

        if (this.onProgress) {
          this.onProgress({
            score: this.matchScore,
            pitch: this.currentPitch,
            volume: this.currentVolume,
            feedback: this.feedbackText,
            airflow: null,
            breakdown: { ...this.latestBreakdown }
          });
        }
      } catch (_) {
      } finally {
        if (timeoutId !== null) clearTimeout(timeoutId);
      }

      if (this.isListening && this.useEsp32Mic) {
        this.espMicTimer = setTimeout(poll, 70);
      }
    };
    poll();
  }

  stop() {
    this.isListening = false;
    this.useEsp32Mic = false;
    this.scorer.reset();
    this._lastProgressEmitMs = -Infinity;
    this._lastSuccessMs = -Infinity;
    this._waveformBuffer = null;
    if (this.espMicTimer) {
      clearTimeout(this.espMicTimer);
      this.espMicTimer = null;
    }
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach(t => t.stop());
      this.micStream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close();
      this.audioCtx = null;
    }
  }

  _evaluateLessonProgress(activeLesson, nowOverride) {
    const now = typeof nowOverride === 'number' && Number.isFinite(nowOverride) ? nowOverride : this._now();
    const target = activeLesson.targetPitchHz || 180;
    const hasMouthData = Boolean(
      this.latestMouthEval &&
      this.latestMouthEval.mouth &&
      this.latestMouthEval.mouth.detected
    );
    const mouthScore = hasMouthData && this.latestMouthEval.eval ? this.latestMouthEval.eval.score : null;
    const mouthTip = this.latestMouthEval && this.latestMouthEval.eval ? this.latestMouthEval.eval.tip : null;
    const mouthMatched = Boolean(this.latestMouthEval && this.latestMouthEval.eval && this.latestMouthEval.eval.matched);

    const hasPitchData = !this.useEsp32Mic && this.currentPitch !== null;
    const result = this.scorer.evaluateFrame({
      mouthScore,
      hasMouthData,
      volume: this.currentVolume,
      pitchHz: this.currentPitch,
      hasPitchData,
      targetPitchHz: target,
      passThreshold: this.passThreshold,
      now
    });

    this.matchScore = result.total;
    this.latestBreakdown = {
      mouth: result.mouth,
      breath: result.breath,
      pitch: result.pitch,
      holdProgress: result.holdProgress
    };

    if (result.isPassSustained) {
      this.feedbackText = '✓ Rất tốt! Khẩu hình chuẩn xác, luồng hơi và cao độ đều giữ rất ổn định.';
    } else if (result.total >= this.passThreshold && result.holdProgress > 0) {
      this.feedbackText = '✨ Rất tốt! Giữ đều hơi thêm một chút nữa nhé...';
    } else if (this.currentVolume > 8 && (!hasPitchData || this.currentPitch > 60)) {
      if (mouthTip && !mouthMatched) {
        this.feedbackText = mouthTip;
      } else if (result.total >= this.passThreshold) {
        this.feedbackText = '✓ Rất tốt! Khẩu hình chuẩn xác và vành âm tròn rõ.';
      } else if (!hasPitchData) {
        this.feedbackText = 'Hãy giữ khẩu hình chuẩn và đẩy hơi đều vào micro...';
      } else if (this.currentPitch < target) {
        this.feedbackText = 'Giọng hơi trầm, hãy đẩy hơi vút cao lên một chút.';
      } else {
        this.feedbackText = 'Giọng hơi cao, hãy hạ thấp giọng và thả lỏng cuống họng.';
      }
    } else if (hasMouthData) {
      this.feedbackText = mouthTip || 'Hãy nhìn vào gương, giữ khẩu hình và đẩy hơi đều vào micro...';
    } else {
      this.feedbackText = 'Hãy nhìn vào gương, tạo khẩu hình chuẩn và phát âm to...';
    }

    if (result.isPassSustained && this.onSuccess && now - this._lastSuccessMs >= SUCCESS_COOLDOWN_MS) {
      this._lastSuccessMs = now;
      this.onSuccess(activeLesson, result.total);
    }

    return result;
  }

  _analyzeLoop(activeLesson, nowOverride) {
    if (!this.isListening || !this.analyser) return;

    const now = typeof nowOverride === 'number' && Number.isFinite(nowOverride) ? nowOverride : this._now();
    const elapsedSinceEmit = now - this._lastProgressEmitMs;
    if (elapsedSinceEmit >= 0 && elapsedSinceEmit < this.progressThrottleMs) {
      this.animFrameId = requestAnimationFrame(() => this._analyzeLoop(activeLesson));
      return;
    }
    this._lastProgressEmitMs = now;

    if (!this._waveformBuffer || this._waveformBuffer.length !== this.analyser.fftSize) {
      this._waveformBuffer = new Float32Array(this.analyser.fftSize);
    }
    const buffer = this._waveformBuffer;
    this.analyser.getFloatTimeDomainData(buffer);

    // 1. Tính âm lượng RMS (Energy)
    let sumSquares = 0;
    for (let i = 0; i < buffer.length; i++) {
      sumSquares += buffer[i] * buffer[i];
    }
    const rms = Math.sqrt(sumSquares / buffer.length);
    this.currentVolume = Math.min(100, Math.round(rms * 400));

    // 2. Thuật toán phát hiện cao độ Pitch (Autocorrelation)
    const pitch = this._autoCorrelate(buffer, this.audioCtx.sampleRate);
    if (pitch !== -1 && this.currentVolume > 8) {
      this.currentPitch = Math.round(pitch);
    } else if (this.currentVolume <= 8) {
      this.currentPitch = 0;
    }

    // 3. Đánh giá độ khớp với bài học hiện tại (Kết hợp Khẩu hình + Hơi thở + Cao độ với EMA & Hold-to-Pass)
    if (activeLesson) {
      this._evaluateLessonProgress(activeLesson, now);
    }

    // 2b. Mô phỏng luồng hơi khí động học thị giác (Visual Airflow Simulation)
    const audioMetrics = AirflowSimulator.analyzeAudioMetrics(buffer);
    const airflowData = this.airflowSimulator.update(
      this.latestMouthEval ? this.latestMouthEval.mouth : null,
      audioMetrics,
      this.lastLandmarks,
      now
    );

    if (this.onProgress) {
      this.onProgress({
        score: this.matchScore,
        pitch: this.currentPitch,
        volume: this.currentVolume,
        feedback: this.feedbackText,
        waveformBuffer: buffer,
        rms: rms,
        mouthMetrics: this.latestMouthEval ? this.latestMouthEval.mouth : null,
        airflow: airflowData,
        airflowSimulator: this.airflowSimulator,
        breakdown: { ...this.latestBreakdown }
      });
    }

    this.animFrameId = requestAnimationFrame(() => this._analyzeLoop(activeLesson));
  }

  /**
   * Cập nhật tọa độ khuôn mặt thời gian thực từ FaceLandmarker để đo đạc khẩu hình
   */
  setMouthLandmarks(faceLandmarks, activeLesson) {
    if (!faceLandmarks || !activeLesson) return null;
    this.lastLandmarks = faceLandmarks;
    const mouth = analyzeMouthShape3D(faceLandmarks);
    const evalRes = evaluateMouthAgainstTarget(mouth, activeLesson.visemeType, activeLesson.phoneme);
    this.latestMouthEval = { mouth, eval: evalRes };
    return this.latestMouthEval;
  }

  /**
   * Thuật toán Autocorrelation tìm chu kỳ tần số cơ bản (giới hạn dải F0 giọng người 65–600 Hz)
   */
  _autoCorrelate(buf, sampleRate) {
    if (!buf || !buf.length || typeof sampleRate !== 'number' || !Number.isFinite(sampleRate) || sampleRate <= 0) {
      return -1;
    }

    const SIZE = buf.length;
    let rms = 0;
    for (let i = 0; i < SIZE; i++) {
      const val = buf[i];
      if (!Number.isFinite(val)) return -1;
      rms += val * val;
    }
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.01) return -1; // Tín hiệu quá yếu

    let r1 = 0;
    let r2 = SIZE - 1;
    const thres = 0.2;
    for (let i = 0; i < SIZE / 2; i++) {
      if (Math.abs(buf[i]) < thres) { r1 = i; break; }
    }
    for (let i = 1; i < SIZE / 2; i++) {
      if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }
    }

    const len = r2 - r1;
    if (len < 4) return -1;

    // Chỉ quét độ trễ trong dải tần số giọng người (65 Hz – 600 Hz) để tránh O(N^2) toàn buffer
    const minLag = Math.max(1, Math.floor(sampleRate / 600));
    const maxLag = Math.min(len - 1, Math.ceil(sampleRate / 65));
    if (maxLag <= minLag) return -1;

    if (!this._autocorrBuffer || this._autocorrBuffer.length <= maxLag) {
      this._autocorrBuffer = new Float32Array(maxLag + 1);
    }
    const c = this._autocorrBuffer;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let sum = 0;
      const limit = len - lag;
      for (let j = 0; j < limit; j++) {
        sum += buf[r1 + j] * buf[r1 + j + lag];
      }
      c[lag] = sum;
    }

    let d = minLag;
    while (d < maxLag && c[d] > c[d + 1]) {
      d++;
    }
    if (d >= maxLag) return -1;

    let maxval = 0;
    let maxpos = -1;
    for (let lag = d; lag <= maxLag; lag++) {
      if (c[lag] > maxval) {
        maxval = c[lag];
        maxpos = lag;
      }
    }

    if (maxpos <= 0 || maxval <= 0) return -1;

    // Nội suy parabol quanh đỉnh để nâng độ chính xác F0
    let T0 = maxpos;
    if (maxpos > minLag && maxpos < maxLag) {
      const x1 = c[maxpos - 1];
      const x2 = c[maxpos];
      const x3 = c[maxpos + 1];
      const a = (x1 + x3 - 2 * x2) / 2;
      const b = (x3 - x1) / 2;
      if (a < 0) {
        const shift = -b / (2 * a);
        if (Number.isFinite(shift) && Math.abs(shift) <= 1) {
          T0 = maxpos + shift;
        }
      }
    }

    if (!Number.isFinite(T0) || T0 <= 0) return -1;
    const freq = sampleRate / T0;
    return Number.isFinite(freq) ? freq : -1;
  }

  /**
   * Sinh SVG biểu diễn khẩu hình miệng trực quan sinh động
   */
  static getVisemeSVG(visemeType) {
    switch (visemeType) {
      case 'OPEN_WIDE':
        // Há miệng tròn to (Âm A)
        return `
          <svg viewBox="0 0 100 70" width="100%" height="100%">
            <!-- Viền môi ngoài -->
            <ellipse cx="50" cy="35" rx="36" ry="24" fill="#FF5376" />
            <!-- Khoang miệng trong -->
            <ellipse cx="50" cy="35" rx="28" ry="18" fill="#450A0A" />
            <!-- Hàm răng trên -->
            <path d="M 28 27 Q 50 32 72 27 L 72 22 Q 50 24 28 22 Z" fill="#FFFFFF" />
            <!-- Lưỡi hạ thấp -->
            <path d="M 32 44 Q 50 36 68 44 Q 50 51 32 44 Z" fill="#F87171" />
          </svg>
        `;
      case 'ROUND_O':
        // Chúm tròn môi (Âm O / Ô)
        return `
          <svg viewBox="0 0 100 70" width="100%" height="100%">
            <circle cx="50" cy="35" r="24" fill="#FF5376" />
            <circle cx="50" cy="35" r="16" fill="#450A0A" />
            <ellipse cx="50" cy="42" rx="10" ry="6" fill="#F87171" />
          </svg>
        `;
      case 'SPREAD_SMILE':
        // Môi dẹt sang 2 bên (Âm E / I)
        return `
          <svg viewBox="0 0 100 70" width="100%" height="100%">
            <path d="M 12 35 Q 50 16 88 35 Q 50 54 12 35 Z" fill="#FF5376" />
            <path d="M 18 35 Q 50 24 82 35 Q 50 46 18 35 Z" fill="#450A0A" />
            <!-- Răng khép hẹp -->
            <path d="M 22 34 Q 50 28 78 34 L 78 36 Q 50 42 22 36 Z" fill="#FFFFFF" />
          </svg>
        `;
      case 'LIP_CLOSED':
      default:
        // Môi ngậm khép chặt (Âm M / B / P)
        return `
          <svg viewBox="0 0 100 70" width="100%" height="100%">
            <path d="M 15 35 Q 50 22 85 35 Q 50 48 15 35 Z" fill="#FF5376" />
            <line x1="20" y1="35" x2="80" y2="35" stroke="#991B1B" stroke-width="3" stroke-linecap="round" />
          </svg>
        `;
    }
  }
}
