import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  audioContextManager,
  getSharedAudioContext,
  getAudioSubBus,
  setSpeechActive,
  setEmergencyAlertActive
} from '@/audio/audioContextManager.js';
import { ToneGenerator } from '@/audio/tones.js';
import { BinauralHrtfSonar } from '@/blind/binauralHrtfSonar.js';
import { SpatialSonarRadar } from '@/blind/spatialSonarRadar.js';
import { SpeechSpeaker } from '@/audio/speechSpeaker.js';
import { AcousticGuardian, AcousticAlertTypes } from '@/audio/acousticGuardian.js';
import { AffectiveProsodyEngine } from '@/audio/affectiveProsodyEngine.js';
import { LensUndistortionCalibrator } from '@/vision/lensUndistortionCalibrator.js';
import { CrosswalkNavigator } from '@/blind/crosswalkNavigator.js';
import { OpticalExpansionTracker } from '@/blind/opticalExpansion.js';
import { VietnameseCurrencyDetector } from '@/blind/currencyDetector.js';
import { VslBeamSearchDecoder } from '@/recognition/vslBeamSearchDecoder.js';
import { SentenceBuilder } from '@/conversation/sentenceBuilder.js';

describe('Kiểm định Tích hợp Toàn diện, Chống Xung đột & Hiệu năng 60 FPS (Integration, Conflict & Stress Test)', () => {
  beforeEach(() => {
    audioContextManager.resetForTesting();
  });

  afterEach(() => {
    audioContextManager.resetForTesting();
  });

  describe('1. Kiểm soát Tài nguyên Web Audio & Chống Tràn Quota Context (Zero-Contention)', () => {
    it('tất cả các module âm thanh chia sẻ 1 AudioContext duy nhất, không tạo context thừa', () => {
      const toneGen = new ToneGenerator();
      const binaural = new BinauralHrtfSonar();
      const radar = new SpatialSonarRadar();
      const speaker = new SpeechSpeaker();

      toneGen._ensureContext();
      binaural._ensureAudioGraph();
      radar._ensureAudioContext();

      // Tất cả module phải dùng chung 1 instance AudioContext duy nhất
      const sharedCtx = getSharedAudioContext();
      expect(toneGen.ctx).toBe(sharedCtx);
      expect(binaural.audioCtx).toBe(sharedCtx);
      expect(radar.audioCtx).toBe(sharedCtx);
      expect(speaker.audioCtx).toBe(sharedCtx);

      // Trình duyệt chỉ cấp tối đa 4-6 AudioContext, việc dùng chung đảm bảo 100% không bao giờ lỗi quota
      expect(sharedCtx).toBeDefined();
      expect(typeof sharedCtx.createGain).toBe('function');
    });

    it('tạo lập đầy đủ các nhánh Sub-bus độc lập (master, speech, sonar, guardian, tones, dsp)', () => {
      const masterBus = getAudioSubBus('master');
      const speechBus = getAudioSubBus('speech');
      const sonarBus = getAudioSubBus('sonar');
      const guardianBus = getAudioSubBus('guardian');
      const tonesBus = getAudioSubBus('tones');
      const dspBus = getAudioSubBus('dsp');

      expect(masterBus).toBeDefined();
      expect(speechBus).toBeDefined();
      expect(sonarBus).toBeDefined();
      expect(guardianBus).toBeDefined();
      expect(tonesBus).toBeDefined();
      expect(dspBus).toBeDefined();

      // Các bus con phải khác nhau
      expect(speechBus).not.toBe(sonarBus);
      expect(sonarBus).not.toBe(tonesBus);
    });
  });

  describe('2. Chống Dội Âm & Ưu tiên Âm thanh (Acoustic Echo Cancellation & Priority Ducking)', () => {
    it('khi TTS nói, tự động nén âm lượng Sonar và tạm khóa micro AcousticGuardian', () => {
      const guardian = new AcousticGuardian({ sampleRate: 44100 });
      audioContextManager.registerGuardian(guardian);

      const sonarBus = getAudioSubBus('sonar');
      expect(sonarBus.gain.value).toBe(1.0);
      expect(guardian.isSuppressed).toBe(false);

      // Kích hoạt phát âm giọng nói (TTS active)
      setSpeechActive(true);

      expect(guardian.isSuppressed).toBe(true);
      expect(sonarBus.gain.value).toBeLessThanOrEqual(0.25); // Đã bị duck xuống 25%

      // Trong lúc nói, micro thu được âm thanh cường độ lớn (tiếng người đọc)
      // Tạo block âm thanh mô phỏng tiếng người nói tần số 480Hz
      const loudAudioBlock = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) {
        loudAudioBlock[i] = 0.3 * Math.sin((2 * Math.PI * 480 * i) / 44100);
      }

      // Do đang bị suppress, guardian TUYỆT ĐỐI KHÔNG kích hoạt cảnh báo nhầm (No False Positive)
      const alertWhileSpeaking = guardian.processAudioBlock(loudAudioBlock, 1000);
      expect(alertWhileSpeaking).toBeNull();

      // Kết thúc phát âm giọng nói
      setSpeechActive(false);

      expect(guardian.isSuppressed).toBe(false);
      expect(sonarBus.gain.value).toBe(1.0); // Âm lượng sonar được hoàn trả đầy đủ
    });

    it('khi có còi báo cháy khẩn cấp, tự động nén toàn bộ âm thanh nền để tập trung cảnh báo', () => {
      const sonarBus = getAudioSubBus('sonar');
      const tonesBus = getAudioSubBus('tones');
      const dspBus = getAudioSubBus('dsp');

      expect(sonarBus.gain.value).toBe(1.0);
      expect(tonesBus.gain.value).toBe(1.0);

      // Kích hoạt chuông báo khẩn cấp
      setEmergencyAlertActive(true);

      expect(sonarBus.gain.value).toBeLessThanOrEqual(0.15);
      expect(tonesBus.gain.value).toBeLessThanOrEqual(0.15);
      expect(dspBus.gain.value).toBeLessThanOrEqual(0.15);

      // Tắt báo khẩn cấp
      setEmergencyAlertActive(false);

      expect(sonarBus.gain.value).toBe(1.0);
      expect(tonesBus.gain.value).toBe(1.0);
      expect(dspBus.gain.value).toBe(1.0);
    });
  });

  describe('3. Đo đạc Độ trễ Frame 60 FPS & Benchmark Không Có Rác Bộ Nhớ (Zero-Lag & Stress Test)', () => {
    it('chuỗi xử lý liên hoàn chạy 250 frames liên tục giữ độ trễ trung bình < 2.5ms (ngân sách 16.6ms)', () => {
      const lensCalibrator = new LensUndistortionCalibrator();
      const crosswalk = new CrosswalkNavigator();
      const opticalExpansion = new OpticalExpansionTracker();
      const currency = new VietnameseCurrencyDetector();
      const prosody = new AffectiveProsodyEngine();
      const guardian = new AcousticGuardian();

      const TOTAL_FRAMES = 250;
      const frameLatencies = [];

      // Tạo sẵn buffer giả lập kích thước 320x240 để tránh cấp phát trong vòng lặp test
      const dummyImageData = {
        width: 320,
        height: 240,
        data: new Uint8ClampedArray(320 * 240 * 4)
      };
      // Giả lập vạch kẻ đường trên ảnh
      for (let y = 140; y < 230; y += 15) {
        for (let x = 80; x < 240; x++) {
          const idx = (y * 320 + x) * 4;
          dummyImageData.data[idx] = 230;
          dummyImageData.data[idx + 1] = 230;
          dummyImageData.data[idx + 2] = 230;
          dummyImageData.data[idx + 3] = 255;
        }
      }

      // Giả lập audio block
      const audioBlock = new Float32Array(512);
      for (let i = 0; i < 512; i++) {
        audioBlock[i] = 0.02 * Math.sin(i * 0.1);
      }

      // Giả lập AU vector
      const dummyAuVector = new Float32Array([0.1, 0.0, 0.0, 0.1, 0.15, 0.0, 0.1]);

      // Khởi động trước (JIT Warm-up 10 frames để V8 TurboFan hoàn tất tối ưu)
      for (let w = 0; w < 10; w++) {
        lensCalibrator.undistortPoint(0.5, 0.5);
        crosswalk.processFrame(dummyImageData, 100);
        opticalExpansion.updateTrack('threat_1', { x: 0.4, y: 0.4, w: 0.2, h: 0.3 }, 100);
        currency.detectCurrency({ width: 145, height: 65 }, { h: 215, s: 70, v: 80 });
        prosody.processFrame(dummyAuVector, 0.05);
        guardian.processAudioBlock(audioBlock, 100);
      }

      // Bắt đầu vòng lặp Stress Benchmark
      for (let f = 0; f < TOTAL_FRAMES; f++) {
        const frameTime = 1000 + f * 16.66;
        const t0 = performance.now();

        // 1. Lens unwarp (5 điểm)
        for (let p = 0; p < 5; p++) {
          lensCalibrator.undistortPoint(0.4 + p * 0.05, 0.5 + p * 0.05);
        }

        // 2. Crosswalk navigation
        crosswalk.processFrame(dummyImageData, frameTime);

        // 3. Optical expansion looming tracking
        opticalExpansion.updateTrack('threat_1', { x: 0.4, y: 0.4, w: 0.2 + f * 0.0005, h: 0.3 + f * 0.0005 }, frameTime);

        // 4. Currency detector
        currency.detectCurrency({ width: 145, height: 65 }, { h: 215, s: 70, v: 80 });

        // 5. Affective prosody engine
        prosody.processFrame(dummyAuVector, 0.05);

        // 6. Acoustic guardian
        guardian.processAudioBlock(audioBlock, frameTime);

        const t1 = performance.now();
        frameLatencies.push(t1 - t0);
      }

      expect(frameLatencies.length).toBe(TOTAL_FRAMES);

      const avgLatency = frameLatencies.reduce((a, b) => a + b, 0) / TOTAL_FRAMES;
      const sortedLatencies = [...frameLatencies].sort((a, b) => a - b);
      const p95Latency = sortedLatencies[Math.floor(TOTAL_FRAMES * 0.95)];
      const overBudgetFrames = frameLatencies.filter(l => l > 16.66).length;

      // Tiêu chuẩn nghiêm ngặt cho 60 FPS:
      // 1. Độ trễ trung bình của toàn bộ các thuật toán nâng cấp phải < 2.5ms (chỉ chiếm ~15% của 16.6ms)
      expect(avgLatency).toBeLessThan(2.5);

      // 2. Không có frame nào bị nghẽn bất thường do thuật toán (cho phép tối đa 2 frame do V8 GC / CPU scheduling khi chạy đồng thời 53 files)
      expect(overBudgetFrames).toBeLessThanOrEqual(2);

      // 3. Khung hình phân vị 95% (p95 latency) vẫn phải < 12.0ms (nằm an toàn trong ngân sách 16.66ms)
      expect(p95Latency).toBeLessThan(12.0);
    });
  });

  describe('4. Tính Đồng Bộ & Nhất Quán Giữa Nhận Diện Ký Hiệu & Cảm Xúc Giọng Nói (End-to-End Coherence)', () => {
    it('luồng nhận diện kết hợp Beam Search Decoder, SentenceBuilder và Prosody Engine diễn ra trơn tru', () => {
      const decoder = new VslBeamSearchDecoder({ beamWidth: 4 });
      let outputSentence = '';
      const sentenceBuilder = new SentenceBuilder({
        bufferWindowMs: 2000,
        onSentenceReady: (res) => {
          outputSentence = res.text;
        }
      });
      const prosodyEngine = new AffectiveProsodyEngine();

      // Giả lập phát hiện cử chỉ: chao -> ban
      decoder.step([
        { token: 'chao', confidence: 0.92 },
        { token: 'tam_biet', confidence: 0.05 }
      ], 100);

      decoder.step([
        { token: 'ban', confidence: 0.88 },
        { token: 'toi', confidence: 0.08 }
      ], 300);

      const decoded = decoder.getBestHypothesis();
      expect(decoded.tokens).toContain('chao');
      expect(decoded.tokens).toContain('ban');

      // Đưa vào sentenceBuilder
      decoded.tokens.forEach((tok, idx) => sentenceBuilder.addToken(tok, 1000 + idx * 300));

      // Giả lập biểu cảm khuôn mặt vui tươi (Cười: AU12 lớn)
      // auVector: [au1, au2, au4, au5, au12, au15, au25]
      const joyfulAuVector = new Float32Array([0.1, 0.0, 0.0, 0.1, 0.85, 0.0, 0.2]);

      const prosody = prosodyEngine.processFrame(joyfulAuVector, 0.15);

      expect(prosody.emotion).toBe('JOYFUL');
      expect(prosody.prosody.pitch).toBeGreaterThanOrEqual(1.05); // Tông giọng cao hơn khi vui
      expect(prosody.prosody.rate).toBeGreaterThanOrEqual(1.0);

      // Kiểm tra câu tự nhiên được sinh ra
      const synRes = sentenceBuilder.synthesizeSentence();
      expect(synRes).toBeDefined();
      expect(synRes.text.length).toBeGreaterThan(0);
      expect(synRes.text.toLowerCase()).toContain('chào');
    });
  });
});
