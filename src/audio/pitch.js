/**
 * Real-time Pitch Detector (Thuật toán YIN)
 * Dành cho Chế độ Học phát âm:
 * Bắt tần số cơ bản F0 (Hz) từ micro để người câm điếc luyện âm và nhìn thấy biểu đồ tần số
 */

export class PitchDetector {
  constructor(audioContext) {
    this.ctx = audioContext || null;
    this.analyser = null;
    this.buffer = null;
    this.yinBuffer = null;
  }

  setup(stream) {
    if (!stream || typeof stream.getAudioTracks !== 'function' || stream.getAudioTracks().length === 0) {
      return false;
    }
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      }
      const source = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      source.connect(this.analyser);

      this.buffer = new Float32Array(this.analyser.fftSize);
      this.yinBuffer = new Float32Array(this.analyser.fftSize / 2);
      return true;
    } catch (err) {
      console.warn('[PitchDetector] Không thể khởi tạo audio source:', err);
      return false;
    }
  }

  detectPitch() {
    if (!this.analyser) return { pitch: -1, probability: 0 };

    this.analyser.getFloatTimeDomainData(this.buffer);

    // Tính năng lượng RMS
    let rms = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      rms += this.buffer[i] * this.buffer[i];
    }
    rms = Math.sqrt(rms / this.buffer.length);
    if (rms < 0.015) {
      // Quá yên tĩnh, không có tiếng nói
      return { pitch: -1, probability: 0, rms };
    }

    // Thuật toán YIN
    const halfLen = this.yinBuffer.length;
    this.yinBuffer[0] = 1;
    let runningSum = 0;

    for (let tau = 1; tau < halfLen; tau++) {
      let diff = 0;
      for (let i = 0; i < halfLen; i++) {
        const delta = this.buffer[i] - this.buffer[i + tau];
        diff += delta * delta;
      }
      runningSum += diff;
      this.yinBuffer[tau] = diff * tau / (runningSum || 1);
    }

    // Tìm điểm trũng đầu tiên dưới ngưỡng 0.15
    const threshold = 0.15;
    let tauEstimate = -1;
    for (let tau = 2; tau < halfLen; tau++) {
      if (this.yinBuffer[tau] < threshold) {
        while (tau + 1 < halfLen && this.yinBuffer[tau + 1] < this.yinBuffer[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    if (tauEstimate === -1) {
      return { pitch: -1, probability: 0, rms };
    }

    const pitch = this.ctx.sampleRate / tauEstimate;
    const probability = 1 - this.yinBuffer[tauEstimate];

    // Chỉ nhận diện dải tần số giọng nói người [70Hz -> 600Hz]
    if (pitch >= 70 && pitch <= 600) {
      return {
        pitch: Math.round(pitch),
        probability: parseFloat(probability.toFixed(2)),
        rms: parseFloat(rms.toFixed(3))
      };
    }

    return { pitch: -1, probability: 0, rms };
  }
}
