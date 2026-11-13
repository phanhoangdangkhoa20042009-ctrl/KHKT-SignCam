import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TactileVocoder, VocoderModes } from '@/blind/tactileVocoder.js';

describe('TactileVocoder (DeafBlind Audio-to-Haptic DSP)', () => {
  let vocoder;

  beforeEach(() => {
    vocoder = new TactileVocoder({
      sampleRate: 44100,
      fftSize: 512,
      onsetThreshold: 0.10,
      cooldownMs: 80
    });
  });

  function createMockFft(options = {}) {
    // 256 bins
    const data = new Uint8Array(256).fill(0);
    // options: { lowVal, midVal, highVal }
    const { lowVal = 0, midVal = 0, highVal = 0 } = options;

    // Low bins (80-300Hz): bins 1 - 4
    for (let i = vocoder.lowBinStart; i <= vocoder.lowBinEnd; i++) {
      data[i] = lowVal;
    }
    // Mid bins (300-2500Hz): bins 5 - 29
    for (let i = vocoder.midBinStart; i <= vocoder.midBinEnd; i++) {
      data[i] = midVal;
    }
    // High bins (2500-8000Hz): bins 30 - 93
    for (let i = vocoder.highBinStart; i <= vocoder.highBinEnd; i++) {
      data[i] = highVal;
    }

    return data;
  }

  it('Khởi tạo đúng các dải tần số sinh học (Low, Mid, High bins)', () => {
    expect(vocoder.lowBinStart).toBeGreaterThanOrEqual(1);
    expect(vocoder.lowBinEnd).toBeGreaterThan(vocoder.lowBinStart);
    expect(vocoder.midBinStart).toBe(vocoder.lowBinEnd + 1);
    expect(vocoder.highBinStart).toBe(vocoder.midBinEnd + 1);
  });

  it('Trích xuất chính xác năng lượng 3 dải tần số [0..1]', () => {
    const fft = createMockFft({ lowVal: 200, midVal: 50, highVal: 10 });
    const bands = vocoder.extractEnergyBands(fft);

    expect(bands.low).toBeGreaterThan(0.70);
    expect(bands.mid).toBeLessThan(0.30);
    expect(bands.high).toBeLessThan(0.15);
  });

  it('Phát hiện tiếng còi/báo động nguy hiểm (ENVIRONMENTAL_ALERT) khi có năng lượng cao đột biến', () => {
    vocoder.setMode(VocoderModes.ENVIRONMENTAL_ALERT);
    vocoder.enable(true);

    // Frame 1: Yên lặng
    const quiet = createMockFft({ lowVal: 5, midVal: 5, highVal: 5 });
    vocoder.processAudioFrame(quiet, 1000);

    // Frame 2: Tiếng còi xe lớn ở dải High (val = 220)
    const horn = createMockFft({ lowVal: 10, midVal: 50, highVal: 220 });
    const res = vocoder.processAudioFrame(horn, 1100);

    expect(res.active).toBe(true);
    expect(res.alertLevel).toBe('HIGH');
    expect(res.pattern).toEqual([250, 80, 250]);
  });

  it('Nhận diện nhịp điệu tiếng nói (SPEECH_RHYTHM) và điều chế thời lượng rung phù hợp', () => {
    vocoder.setMode(VocoderModes.SPEECH_RHYTHM);

    // Baseline yên tĩnh
    vocoder.processAudioFrame(createMockFft({ lowVal: 0, midVal: 0, highVal: 0 }), 1000);

    // Tiếng người nói: Mid và Low tăng mạnh (nguyên âm /a/, /o/)
    const speech = createMockFft({ lowVal: 120, midVal: 150, highVal: 20 });
    const res = vocoder.processAudioFrame(speech, 1100);

    expect(res.active).toBe(true);
    expect(res.pattern).not.toBeNull();
    expect(res.pattern[0]).toBeGreaterThanOrEqual(30);
    expect(res.pattern[0]).toBeLessThanOrEqual(80);
  });

  it('Tôn trọng khoảng cách làm nguội Cooldown chống quá tải motor rung', () => {
    vocoder.setMode(VocoderModes.MUSIC_BEAT);

    // Lần 1: Nhịp bass
    vocoder.processAudioFrame(createMockFft({ lowVal: 0, midVal: 0, highVal: 0 }), 1000);
    const res1 = vocoder.processAudioFrame(createMockFft({ lowVal: 180, midVal: 10, highVal: 0 }), 1050);
    expect(res1.active).toBe(true);

    // Lần 2: 20ms sau (nhỏ hơn cooldownMs = 80ms) -> Không được kích hoạt lại
    const res2 = vocoder.processAudioFrame(createMockFft({ lowVal: 200, midVal: 10, highVal: 0 }), 1070);
    expect(res2.active).toBe(false);
  });

  it('An toàn tuyệt đối khi navigator.vibrate không khả dụng (Zero-Hardware Fallback)', () => {
    // Không ném lỗi
    expect(vocoder.triggerHaptic([50])).toBe(false);
  });
});
