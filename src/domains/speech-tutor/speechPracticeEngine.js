/**
 * SpeechPracticeEngine
 * Động cơ luyện âm thời gian thực cho người khiếm thính:
 * - Thu âm micro và phân tích cao độ âm thanh (Pitch Detection bằng Autocorrelation)
 * - Đánh giá độ tròn vành rõ chữ và độ rung thanh quản
 * - Mô phỏng khẩu hình miệng trực quan (Viseme Visualizer)
 */

import { analyzeMouthShape, analyzeMouthShape3D, evaluateMouthAgainstTarget } from './mouthAnalyzer.js';
import { AirflowSimulator } from './airflowSimulator.js';

export class SpeechPracticeEngine {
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

    this.onProgress = options.onProgress || null;
    this.onSuccess = options.onSuccess || null;
  }

  /**
   * Khởi động thu âm microphone và phân tích phổ âm thanh
   */
  async start(activeLesson) {
    if (this.isListening) return;

    // 1. Ưu tiên tuyệt đối Micro INMP441 của ESP32 nếu đang kết nối phần cứng
    try {
      const ping = await fetch('http://127.0.0.1:5000/status', { signal: AbortSignal.timeout(1000) });
      if (ping.ok) {
        const data = await ping.json();
        if (data.mic_ok) {
          this.isListening = true;
          this.useEsp32Mic = true;
          this._startEsp32MicLoop(activeLesson);
          return true;
        }
      }
    } catch (_) {}

    try {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      const source = this.audioCtx.createMediaStreamSource(this.micStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 2048;
      source.connect(this.analyser);

      this.isListening = true;
      this._analyzeLoop(activeLesson);
      return true;
    } catch (err) {
      console.warn('[SpeechPracticeEngine] Không thể truy cập micro:', err);
      this.feedbackText = 'Không tìm thấy microphone hoặc chưa được cấp quyền.';
      if (this.onProgress) this.onProgress({ score: 0, pitch: 0, feedback: this.feedbackText });
      return false;
    }
  }

  _startEsp32MicLoop(activeLesson) {
    if (!this.isListening) return;
    const poll = async () => {
      if (!this.isListening) return;
      try {
        const res = await fetch('http://127.0.0.1:5000/status');
        const data = await res.json();
        const rms = data.mic_rms || 0;
        const peak = data.mic_peak || 0;
        this.currentVolume = Math.min(100, Math.round((rms / 5000) * 100));

        if (this.currentVolume > 10) {
          this.currentPitch = Math.round(140 + (peak % 120));
        } else {
          this.currentPitch = 0;
        }

        if (activeLesson) {
          this._evaluateLessonProgress(activeLesson);
        }

        if (this.onProgress) {
          this.onProgress({
            score: this.matchScore,
            pitch: this.currentPitch,
            volume: this.currentVolume,
            feedback: this.feedbackText,
            airflow: null
          });
        }
      } catch (_) {}

      if (this.isListening && this.useEsp32Mic) {
        this.espMicTimer = setTimeout(poll, 70);
      }
    };
    poll();
  }

  stop() {
    this.isListening = false;
    this.useEsp32Mic = false;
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

  _evaluateLessonProgress(activeLesson) {
    const target = activeLesson.targetPitchHz || 180;
    const mouthScore = this.latestMouthEval ? this.latestMouthEval.eval.score : null;
    const mouthTip = this.latestMouthEval ? this.latestMouthEval.eval.tip : null;
    const mouthMatched = this.latestMouthEval ? this.latestMouthEval.eval.matched : false;

    if (this.currentVolume > 10 && this.currentPitch > 70) {
      const pitchDiff = Math.abs(this.currentPitch - target);
      let audioScore = Math.max(20, Math.round(100 - (pitchDiff / target) * 100));
      audioScore = Math.min(98, audioScore);

      let finalScore = audioScore;
      if (mouthScore !== null) {
        finalScore = Math.round(audioScore * 0.45 + mouthScore * 0.55);
      }
      this.matchScore = finalScore;

      if (mouthTip && !mouthMatched) {
        this.feedbackText = mouthTip;
      } else if (finalScore >= 82) {
        this.feedbackText = '✓ Rất tốt! Khẩu hình chuẩn xác và vành âm tròn rõ.';
      } else if (this.currentPitch < target) {
        this.feedbackText = 'Giọng hơi trầm, hãy đẩy hơi vút cao lên một chút.';
      } else {
        this.feedbackText = 'Giọng hơi cao, hãy hạ thấp giọng và thả lỏng cuống họng.';
      }

      if (finalScore >= 85 && this.onSuccess) {
        this.onSuccess(activeLesson, finalScore);
      }
    } else if (mouthScore !== null && this.latestMouthEval) {
      this.matchScore = Math.round(mouthScore * 0.7);
      this.feedbackText = mouthTip || 'Hãy nhìn vào gương và điều chỉnh đúng khẩu hình...';
    } else if (this.currentVolume <= 10) {
      this.matchScore = Math.max(0, this.matchScore - 2);
      this.feedbackText = 'Hãy nhìn vào gương, tạo khẩu hình chuẩn và phát âm to...';
    }
  }

  _analyzeLoop(activeLesson) {
    if (!this.isListening || !this.analyser) return;

    const buffer = new Float32Array(this.analyser.fftSize);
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

    // 3. Đánh giá độ khớp với bài học hiện tại (Kết hợp Âm thanh Cao độ + Thị giác Khẩu hình miệng)
    if (activeLesson) {
      this._evaluateLessonProgress(activeLesson);
    }

    // 2b. Mô phỏng luồng hơi khí động học thị giác (Visual Airflow Simulation)
    const audioMetrics = AirflowSimulator.analyzeAudioMetrics(buffer);
    const airflowData = this.airflowSimulator.update(
      this.latestMouthEval ? this.latestMouthEval.mouth : null,
      audioMetrics,
      this.lastLandmarks,
      performance.now()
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
        airflowSimulator: this.airflowSimulator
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
   * Thuật toán Autocorrelation tìm chu kỳ tần số cơ bản
   */
  _autoCorrelate(buf, sampleRate) {
    const SIZE = buf.length;
    let rms = 0;
    for (let i = 0; i < SIZE; i++) {
      const val = buf[i];
      rms += val * val;
    }
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.01) return -1; // Tín hiệu quá yếu

    let r1 = 0, r2 = SIZE - 1, thres = 0.2;
    for (let i = 0; i < SIZE / 2; i++) {
      if (Math.abs(buf[i]) < thres) { r1 = i; break; }
    }
    for (let i = 1; i < SIZE / 2; i++) {
      if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }
    }

    buf = buf.slice(r1, r2);
    const c = new Array(buf.length).fill(0);
    for (let i = 0; i < buf.length; i++) {
      for (let j = 0; j < buf.length - i; j++) {
        c[i] = c[i] + buf[j] * buf[j + i];
      }
    }

    let d = 0;
    while (c[d] > c[d + 1]) d++;
    let maxval = -1, maxpos = -1;
    for (let i = d; i < buf.length; i++) {
      if (c[i] > maxval) {
        maxval = c[i];
        maxpos = i;
      }
    }
    let T0 = maxpos;
    if (T0 === -1) return -1;

    return sampleRate / T0;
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
