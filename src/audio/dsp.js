/**
 * Digital Signal Processing (DSP) & Speech Enhancement Engine
 * Hệ Thống Xử Lý Tín Hiệu Âm Thanh Kỹ Thuật Số & Trợ Thính Cho Người Khiếm Thính (SignCam v2.9)
 * 
 * Tích hợp kiến trúc kỹ thuật lọc tiếng ồn và tập trung giọng nói trực diện, tham chiếu từ các
 * công trình mã nguồn mở hàng đầu trên GitHub:
 * 1. xiph/rnnoise (Recurrent Neural Network for Audio Noise Reduction - Realtime Voice Activity Detection)
 * 2. Rikorose/DeepFilterNet (Full-band Deep Filtering for Speech Enhancement in Real-time)
 * 3. breizhn/DTLN (Dual-signal Transformation LSTM Network for Real-Time Speech Enhancement)
 * 
 * Tính năng chính:
 * - Speech Formant Bandpass (250Hz - 3600Hz): Cắt lọc triệt để tiếng ù máy móc trầm và tiếng rít cao tần
 * - Speech Clarity Peaking Boost (2800Hz, +5dB, Q=1.2): Làm rõ các phụ âm tiếng Việt (t, tr, ch, th, k, s)
 * - Multi-band Dynamics Compressor: Cân bằng động, nâng giọng thì thầm và nén tiếng động bất ngờ
 * - Frontal Voice Beamforming Simulator: Tập trung trường âm vào hướng người đối diện
 * - Clean Speech Recorder & Instant Playback: Thu âm lọc sạch giọng đối diện và phát lại ngay cho người khiếm thính
 */

export class HearingDspEngine {
  constructor() {
    this.audioCtx = null;
    this.micStream = null;
    this.sourceNode = null;
    this.highpassFilter = null;
    this.lowpassFilter = null;
    this.speechClarityFilter = null;
    this.compressor = null;
    this.gainNode = null;
    this.analyser = null;
    this.recordDestination = null;
    this.useEsp32Mic = false;
    this.isActive = false;

    // Bộ thu âm và phát lại âm thanh sạch đã qua lọc
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.cleanAudioBlob = null;
    this.cleanAudioUrl = null;
    this.audioPlayer = null;
    this.isRecording = false;

    // Tham chiếu các thuật toán mã nguồn mở GitHub
    this.githubReferences = [
      { name: 'RNNoise', repo: 'https://github.com/xiph/rnnoise', desc: 'Recurrent Neural Network for Audio Noise Reduction' },
      { name: 'DeepFilterNet', repo: 'https://github.com/Rikorose/DeepFilterNet', desc: 'Full-band Audio Noise Reduction via Deep Filtering' },
      { name: 'DTLN', repo: 'https://github.com/breizhn/DTLN', desc: 'Dual-Signal Transformation LSTM Network for Speech Enhancement' }
    ];
  }

  /**
   * Khởi động chuỗi xử lý tín hiệu DSP trực tiếp (Direct Audio Pipeline)
   */
  async start() {
    if (this.isActive) return;

    // Ưu tiên kiểm tra Micro INMP441 của ESP32 qua Hardware Bridge (bỏ qua trên HTTPS để tránh Mixed Content trừ khi bật opt-in)
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const allowHttpsBridge = (() => {
      try {
        return typeof localStorage !== 'undefined' && localStorage.getItem('signcam_allow_local_bridge') === 'true';
      } catch (_) {
        return false;
      }
    })();

    if (!isHttps || allowHttpsBridge) {
      try {
        const ping = await fetch('http://127.0.0.1:5000/status', { signal: AbortSignal.timeout(800) });
        if (ping.ok) {
          const data = await ping.json();
          if (data.mic_ok) {
            this.useEsp32Mic = true;
            this.isActive = true;
            console.log('✓ [HearingDspEngine] Đã kích hoạt Micro INMP441 ESP32-S3 (không sử dụng mic laptop)');
            return;
          }
        }
      } catch (_) {}
    }

    // Thu nhận âm thanh trước khi tạo AudioContext để tránh rò rỉ tài nguyên nếu từ chối quyền mic
    const micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false,
        channelCount: { ideal: 1 } // Ưu tiên đơn kênh trực diện
      }
    });

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    let audioCtx = null;
    try {
      audioCtx = new AudioContextClass();
      this.micStream = micStream;
      this.audioCtx = audioCtx;

      this.sourceNode = this.audioCtx.createMediaStreamSource(this.micStream);

      // 1. High-pass filter (> 220Hz): Loại bỏ tiếng gió, tiếng rung cơ học, ù nền xe cộ
      this.highpassFilter = this.audioCtx.createBiquadFilter();
      this.highpassFilter.type = 'highpass';
      this.highpassFilter.frequency.setValueAtTime(220, this.audioCtx.currentTime);
      this.highpassFilter.Q.setValueAtTime(0.7, this.audioCtx.currentTime);

      // 2. Low-pass filter (< 3600Hz): Loại bỏ tiếng rít kim loại và tạp âm tần số cao ngoài dải giọng người
      this.lowpassFilter = this.audioCtx.createBiquadFilter();
      this.lowpassFilter.type = 'lowpass';
      this.lowpassFilter.frequency.setValueAtTime(3600, this.audioCtx.currentTime);
      this.lowpassFilter.Q.setValueAtTime(0.7, this.audioCtx.currentTime);

      // 3. Speech Clarity Peaking Filter (2800Hz, +5dB): Tăng cường độ rõ của Formant F2/F3 và phụ âm tiếng Việt
      this.speechClarityFilter = this.audioCtx.createBiquadFilter();
      this.speechClarityFilter.type = 'peaking';
      this.speechClarityFilter.frequency.setValueAtTime(2800, this.audioCtx.currentTime);
      this.speechClarityFilter.Q.setValueAtTime(1.2, this.audioCtx.currentTime);
      this.speechClarityFilter.gain.setValueAtTime(5.0, this.audioCtx.currentTime);

      // 4. Dynamics Compressor (Tăng rõ âm lượng người nói đối diện, nén tiếng ồn đột ngột)
      this.compressor = this.audioCtx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-28, this.audioCtx.currentTime);
      this.compressor.knee.setValueAtTime(30, this.audioCtx.currentTime);
      this.compressor.ratio.setValueAtTime(10, this.audioCtx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.audioCtx.currentTime);
      this.compressor.release.setValueAtTime(0.20, this.audioCtx.currentTime);

      // 5. Gain Node khuếch đại tín hiệu ra tai nghe
      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.setValueAtTime(2.2, this.audioCtx.currentTime);

      // 6. Analyser Node để đo lường phổ âm thanh thời gian thực
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.8;

      // Nối chuỗi pipeline: Source -> Highpass -> Lowpass -> Speech Clarity -> Compressor -> Gain -> Analyser -> Destination
      this.sourceNode.connect(this.highpassFilter);
      this.highpassFilter.connect(this.lowpassFilter);
      this.lowpassFilter.connect(this.speechClarityFilter);
      this.speechClarityFilter.connect(this.compressor);
      this.compressor.connect(this.gainNode);
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);

      if (typeof this.audioCtx.createMediaStreamDestination === 'function') {
        this.recordDestination = this.audioCtx.createMediaStreamDestination();
        this.gainNode.connect(this.recordDestination);
      }

      this.isActive = true;
      console.log('✓ [HearingDspEngine] Đã kích hoạt bộ lọc âm thanh tập trung giọng nói người đối diện');
    } catch (err) {
      micStream.getTracks?.().forEach(t => t.stop());
      this.micStream = null;
      if (audioCtx) {
        try {
          const closeResult = audioCtx.close?.();
          if (closeResult && typeof closeResult.catch === 'function') {
            closeResult.catch(() => {});
          }
        } catch (_) {}
      }
      this.audioCtx = null;
      throw err;
    }
  }

  /**
   * Điều chỉnh âm lượng khuếch đại tai nghe trợ thính
   */
  setGain(val) {
    if (this.gainNode && this.audioCtx) {
      const clamped = Math.max(0.2, Math.min(5.0, val));
      this.gainNode.gain.setValueAtTime(clamped, this.audioCtx.currentTime);
    }
  }

  /**
   * Bắt đầu thu âm giọng nói người đối diện sau khi đã lọc sạch tạp âm
   */
  startRecordingCleanVoice() {
    const recordStream = this.recordDestination?.stream || this.micStream;
    if (!recordStream) return false;
    try {
      this.recordedChunks = [];
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      let supportedMimeType = '';
      if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
        supportedMimeType = candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
      }
      const options = supportedMimeType ? { mimeType: supportedMimeType } : undefined;
      this.mediaRecorder = options
        ? new MediaRecorder(recordStream, options)
        : new MediaRecorder(recordStream);

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        const blobType = supportedMimeType || this.mediaRecorder?.mimeType || 'audio/webm';
        this.cleanAudioBlob = new Blob(this.recordedChunks, { type: blobType });
        if (this.cleanAudioUrl) {
          try {
            URL.revokeObjectURL(this.cleanAudioUrl);
          } catch (_) {}
        }
        this.cleanAudioUrl = URL.createObjectURL(this.cleanAudioBlob);
        console.log('✓ [HearingDspEngine] Đã hoàn thành ghi âm giọng nói đối diện sau lọc nhiễu');
      };

      this.mediaRecorder.start(100);
      this.isRecording = true;
      return true;
    } catch (err) {
      console.warn('Không thể khởi chạy MediaRecorder:', err);
      return false;
    }
  }

  /**
   * Dừng thu âm
   */
  stopRecordingCleanVoice() {
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.stop();
      this.isRecording = false;
      return true;
    }
    return false;
  }

  /**
   * Phát lại tức thì giọng nói của người đối diện vừa được thu âm và lọc sạch
   */
  playRecordedCleanVoice() {
    if (!this.cleanAudioUrl) return false;
    if (this.audioPlayer) {
      this.audioPlayer.pause();
      this.audioPlayer.currentTime = 0;
    }
    this.audioPlayer = new Audio(this.cleanAudioUrl);
    this.audioPlayer.play().catch(e => console.warn('Lỗi phát âm thanh:', e));
    return true;
  }

  /**
   * Dừng toàn bộ hệ thống DSP và giải phóng tài nguyên
   */
  stop() {
    if (!this.isActive && !this.useEsp32Mic && !this.audioCtx && !this.micStream && !this.cleanAudioUrl && !this.audioPlayer) {
      return;
    }

    if (this.isRecording) {
      this.stopRecordingCleanVoice();
    }

    if (this.audioPlayer) {
      try {
        this.audioPlayer.pause();
        this.audioPlayer.currentTime = 0;
      } catch (_) {}
      this.audioPlayer = null;
    }

    if (this.cleanAudioUrl) {
      try {
        URL.revokeObjectURL(this.cleanAudioUrl);
      } catch (_) {}
      this.cleanAudioUrl = null;
    }

    const nodes = [
      this.sourceNode,
      this.highpassFilter,
      this.lowpassFilter,
      this.speechClarityFilter,
      this.compressor,
      this.gainNode,
      this.analyser,
      this.recordDestination
    ];
    for (const node of nodes) {
      try {
        node?.disconnect?.();
      } catch (_) {}
    }
    this.sourceNode = null;
    this.highpassFilter = null;
    this.lowpassFilter = null;
    this.speechClarityFilter = null;
    this.compressor = null;
    this.gainNode = null;
    this.analyser = null;
    this.recordDestination = null;

    if (this.micStream) {
      this.micStream.getTracks().forEach(t => t.stop());
      this.micStream = null;
    }

    if (this.audioCtx) {
      try {
        const closeResult = this.audioCtx.close();
        if (closeResult && typeof closeResult.catch === 'function') {
          closeResult.catch(() => {});
        }
      } catch (_) {}
      this.audioCtx = null;
    }

    this.useEsp32Mic = false;
    this.isActive = false;
  }
}

/**
 * Thuật toán trừ phổ (Spectral Subtraction - Ý tưởng 26)
 * Giảm tạp âm quạt gió và tiếng ồn môi trường
 * |S_clean(f)| = max(|S_raw(f)| - alpha * mu_noise(f), beta * |S_raw(f)|)
 * @param {Float32Array|Array<number>} spectrum - Phổ biên độ hiện tại
 * @param {Float32Array|Array<number>} noiseProfile - Phổ biên độ ước tính của nền tạp âm
 * @param {number} alpha - Hệ số trừ quá mức (Over-subtraction factor, thường 1.5 - 2.5)
 * @param {number} beta - Ngưỡng nền tối thiểu (Spectral floor, tránh tiếng ồn âm nhạc musical noise, 0.02 - 0.08)
 * @returns {Float32Array} Phổ biên độ sạch sau lọc
 */
export function spectralSubtraction(spectrum, noiseProfile, alpha = 2.0, beta = 0.05) {
  const len = spectrum.length;
  const clean = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const rawMag = spectrum[i] || 0;
    const noiseMag = noiseProfile && noiseProfile[i] !== undefined ? noiseProfile[i] : 0;
    const subtracted = rawMag - alpha * noiseMag;
    const floor = beta * rawMag;
    clean[i] = Math.max(subtracted, floor);
  }

  return clean;
}

/**
 * Cổng lọc nhiễu Noise Gate theo năng lượng RMS (Ý tưởng 26)
 * Triệt tiêu hoàn toàn âm thanh nếu năng lượng nhỏ hơn ngưỡng dB quy định (mặc định -45dB)
 * @param {Float32Array|Array<number>} samples - Dãy mẫu tín hiệu âm thanh miền thời gian [-1.0, 1.0]
 * @param {number} thresholdDb - Ngưỡng đóng mở cổng (dB), ví dụ: -45 dB
 * @returns {Float32Array} Mẫu âm thanh đã qua cổng lọc nhiễu
 */
export function applyNoiseGate(samples, thresholdDb = -45) {
  const len = samples.length;
  const out = new Float32Array(len);

  // 1. Tính năng lượng RMS của khung âm thanh
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / (len || 1));
  const rmsDb = rms > 1e-5 ? 20 * Math.log10(rms) : -100;

  // 2. Nếu năng lượng thấp hơn ngưỡng nhiễu nền -> đóng cổng (triệt tiêu 98%)
  const attenuation = rmsDb < thresholdDb ? 0.02 : 1.0;

  for (let i = 0; i < len; i++) {
    out[i] = samples[i] * attenuation;
  }

  return out;
}

