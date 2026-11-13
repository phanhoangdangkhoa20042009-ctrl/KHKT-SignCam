/**
 * In-Air Acoustic FMCW Echolocation Sonar
 * Radar Phản xạ Sóng âm Không gian Sử dụng Loa & Micro Tiêu chuẩn (Zero-Hardware)
 * 
 * Nguyên lý hoạt động:
 * - Phát xung âm học quét tần tuyến tính (Linear Chirp FMCW) từ 18.5kHz đến 21.0kHz (Near-Ultrasound)
 * - Thu nhận tín hiệu phản xạ (Echo) qua microphone tích hợp
 * - Sử dụng Bộ lọc tương quan chéo (Cross-Correlation / Matched Filter) tính Time-of-Flight (ToF)
 * - Đo chính xác khoảng cách d = (v_sound * Delta_t) / 2 trong dải 0.5m - 2.5m (bảo vệ khi gặp cửa kính/vách tối)
 */

const SPEED_OF_SOUND = 343.0; // m/s tại 20°C
const DEFAULT_SAMPLE_RATE = 44100; // Hz
const CHIRP_START_FREQ = 18500;    // 18.5 kHz (ngoài ngưỡng nghe người lớn)
const CHIRP_END_FREQ = 21000;      // 21.0 kHz
const CHIRP_DURATION_SEC = 0.020;  // 20ms

export class AcousticEcholocationSonar {
  constructor(options = {}) {
    this.sampleRate = options.sampleRate || DEFAULT_SAMPLE_RATE;
    this.speedOfSound = options.speedOfSound || SPEED_OF_SOUND;
    this.chirpStartFreq = options.chirpStartFreq || CHIRP_START_FREQ;
    this.chirpEndFreq = options.chirpEndFreq || CHIRP_END_FREQ;
    this.chirpDurationSec = options.chirpDurationSec || CHIRP_DURATION_SEC;

    // Ngưỡng phát hiện cự ly
    this.minDistanceM = options.minDistanceM || 0.4;
    this.maxDistanceM = options.maxDistanceM || 2.8;

    // Tạo sẵn mẫu xung phát (Reference Chirp Template) chuẩn hóa
    this.chirpSampleCount = Math.round(this.sampleRate * this.chirpDurationSec);
    this.referenceChirp = new Float32Array(this.chirpSampleCount);
    this._generateReferenceChirp();

    // Mảng đệm tương quan chéo Zero-GC
    this.maxLagSamples = Math.round((this.maxDistanceM * 2 * this.sampleRate) / this.speedOfSound);
    this.correlationBuffer = new Float32Array(this.maxLagSamples);

    this.lastDetectedDistance = null;
    this.lastConfidence = 0;
  }

  /**
   * Sinh xung quét tần tuyến tính (Linear FMCW Chirp Template)
   * s(t) = sin(2*pi * (f0*t + (B / (2*T)) * t^2))
   */
  _generateReferenceChirp() {
    const T = this.chirpDurationSec;
    const f0 = this.chirpStartFreq;
    const f1 = this.chirpEndFreq;
    const k = (f1 - f0) / T; // Tốc độ quét tần (Chirp sweep rate)

    for (let i = 0; i < this.chirpSampleCount; i++) {
      const t = i / this.sampleRate;
      const phase = 2 * Math.PI * (f0 * t + 0.5 * k * t * t);
      // Áp dụng cửa sổ Tukey/Hann làm mịn 2 đầu biên để tránh tiếng "tách" loa
      const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (this.chirpSampleCount - 1)));
      this.referenceChirp[i] = Math.sin(phase) * window;
    }
  }

  /**
   * Lấy tín hiệu xung phát dưới dạng Float32Array để đưa vào AudioBuffer
   * @returns {Float32Array}
   */
  getReferenceChirp() {
    return this.referenceChirp;
  }

  /**
   * Tính toán tương quan chéo giữa tín hiệu thu được từ mic và xung chuẩn phát đi
   * R_xy(lag) = sum_i rx[i + lag] * ref[i]
   * @param {Float32Array} rxBuffer - Tín hiệu thu âm từ microphone (độ dài >= chirpSampleCount + maxLag)
   * @returns {{ distanceM: number|null, confidence: number, tofSeconds: number }}
   */
  processEcho(rxBuffer) {
    if (!rxBuffer || rxBuffer.length < this.chirpSampleCount + 50) {
      return { distanceM: null, confidence: 0, tofSeconds: 0 };
    }

    const minLag = Math.max(1, Math.round((this.minDistanceM * 2 * this.sampleRate) / this.speedOfSound));
    const maxLag = Math.min(this.maxLagSamples, rxBuffer.length - this.chirpSampleCount);

    let maxCorrelation = 0;
    let bestLag = -1;

    // Tính năng lượng xung tham chiếu để chuẩn hóa
    let refEnergy = 0;
    for (let i = 0; i < this.chirpSampleCount; i++) {
      refEnergy += this.referenceChirp[i] * this.referenceChirp[i];
    }
    const normFactor = Math.sqrt(refEnergy) || 1e-6;

    // Quét tương quan chéo tìm đỉnh sóng phản xạ (Echo Peak)
    for (let lag = minLag; lag < maxLag; lag++) {
      let sum = 0;
      let rxEnergy = 0;

      for (let i = 0; i < this.chirpSampleCount; i++) {
        const rxVal = rxBuffer[lag + i];
        sum += rxVal * this.referenceChirp[i];
        rxEnergy += rxVal * rxVal;
      }

      const score = sum / (normFactor * (Math.sqrt(rxEnergy) + 1e-6));
      this.correlationBuffer[lag] = score;

      if (score > maxCorrelation) {
        maxCorrelation = score;
        bestLag = lag;
      }
    }

    // Kiểm tra tính hợp lệ của đỉnh phản xạ: Ngưỡng phát hiện tin cậy > 0.18
    const confidence = Math.min(1.0, Math.max(0, maxCorrelation));

    if (confidence >= 0.18 && bestLag > 0) {
      // Nội suy parabol đỉnh (Sub-sample parabolic peak interpolation) để tăng độ chính xác cự ly
      let refinedLag = bestLag;
      if (bestLag > minLag && bestLag < maxLag - 1) {
        const y0 = this.correlationBuffer[bestLag - 1];
        const y1 = this.correlationBuffer[bestLag];
        const y2 = this.correlationBuffer[bestLag + 1];
        const denom = (y0 - 2 * y1 + y2);
        if (Math.abs(denom) > 1e-6) {
          refinedLag += (y0 - y2) / (2 * denom);
        }
      }

      const tofSeconds = refinedLag / this.sampleRate;
      const rawDist = (this.speedOfSound * tofSeconds) / 2;
      const distanceM = parseFloat(Math.max(this.minDistanceM, Math.min(this.maxDistanceM, rawDist)).toFixed(2));

      this.lastDetectedDistance = distanceM;
      this.lastConfidence = confidence;

      return {
        distanceM,
        confidence,
        tofSeconds
      };
    }

    this.lastDetectedDistance = null;
    this.lastConfidence = confidence;

    return {
      distanceM: null,
      confidence,
      tofSeconds: 0
    };
  }

  /**
   * Tạo tín hiệu sóng phản xạ nhân tạo phục vụ mô phỏng và kiểm thử (Synthetic Echo Generator)
   * @param {number} targetDistanceM - Khoảng cách vật cản mô phỏng
   * @param {number} snrDb - Tỷ lệ tín hiệu trên nhiễu (dB)
   * @returns {Float32Array}
   */
  generateSyntheticEcho(targetDistanceM = 1.0, snrDb = 20) {
    const lagSamples = Math.round((targetDistanceM * 2 * this.sampleRate) / this.speedOfSound);
    const totalLength = this.chirpSampleCount + lagSamples + 200;
    const rx = new Float32Array(totalLength);

    // 1. Tín hiệu xuyên âm trực tiếp từ loa sang mic (Crosstalk at lag 0)
    for (let i = 0; i < this.chirpSampleCount; i++) {
      rx[i] += this.referenceChirp[i] * 0.8;
    }

    // 2. Tín hiệu phản xạ từ vật cản (Echo at lagSamples) với suy hao theo bình phương cự ly
    const echoAtten = Math.min(0.7, 0.4 / (targetDistanceM * targetDistanceM + 0.1));
    for (let i = 0; i < this.chirpSampleCount; i++) {
      rx[lagSamples + i] += this.referenceChirp[i] * echoAtten;
    }

    // 3. Nhiễu nền ngẫu nhiên Gaussian
    const noiseAmp = Math.pow(10, -snrDb / 20) * 0.1;
    for (let i = 0; i < totalLength; i++) {
      rx[i] += (Math.random() - 0.5) * noiseAmp;
    }

    return rx;
  }
}
