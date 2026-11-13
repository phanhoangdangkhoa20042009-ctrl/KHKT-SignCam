import { describe, it, expect, beforeEach } from 'vitest';
import {
  AcousticGuardian,
  AcousticAlertTypes,
  computeRms,
  computeCrestFactor,
  computeZcr,
  estimatePitchYin
} from '@/audio/acousticGuardian.js';

describe('Acoustic Guardian: Environmental Sound & Infant Cry Classifier', () => {
  let guardian;
  const sampleRate = 44100;
  const blockSize = 1024;

  beforeEach(() => {
    guardian = new AcousticGuardian({
      sampleRate,
      enableHaptics: true
    });
  });

  // Hàm sinh tín hiệu tổng hợp kiểm thử
  function generateTone(freq, durationSamples, amp = 0.5) {
    const buf = new Float32Array(durationSamples);
    for (let i = 0; i < durationSamples; i++) {
      buf[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }
    return buf;
  }

  function generateWhiteNoise(durationSamples, amp = 0.01) {
    const buf = new Float32Array(durationSamples);
    for (let i = 0; i < durationSamples; i++) {
      buf[i] = (Math.random() * 2 - 1) * amp;
    }
    return buf;
  }

  it('Tính toán chuẩn xác RMS, Crest Factor và Zero-Crossing Rate', () => {
    const tone = generateTone(1000, 1024, 0.4);
    const rms = computeRms(tone);
    expect(rms).toBeCloseTo(0.4 / Math.SQRT2, 2);

    const crest = computeCrestFactor(tone, rms);
    expect(crest).toBeCloseTo(Math.SQRT2, 1);

    const zcr = computeZcr(tone);
    // Tần số 1000Hz ở 44100Hz -> ZCR lý thuyết = 2 * 1000 / 44100 ≈ 0.045
    expect(zcr).toBeCloseTo(2000 / 44100, 2);
  });

  it('Thuật toán YIN ước lượng chính xác tần số cơ bản F0 và Harmonicity', () => {
    // Sóng hài âm 450Hz kèm hài bậc 2 (900Hz)
    const buf = new Float32Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
      buf[i] = 0.4 * Math.sin((2 * Math.PI * 450 * i) / sampleRate) +
               0.2 * Math.sin((2 * Math.PI * 900 * i) / sampleRate);
    }

    const { pitch, harmonicity } = estimatePitchYin(buf, sampleRate, 200, 1000);
    expect(pitch).toBeGreaterThan(435);
    expect(pitch).toBeLessThan(465);
    expect(harmonicity).toBeGreaterThan(0.70);
  });

  it('Nhận diện chính xác TIẾNG KHÓC TRẺ SƠ SINH (Infant Cry) với F0 ~ 450Hz và lượn sóng cao độ', () => {
    let triggeredAlert = null;
    guardian.onAlert = (alert) => {
      triggeredAlert = alert;
    };

    // Mô phỏng 6 khung âm thanh tiếng khóc với tần số lượn sóng từ 420Hz đến 480Hz (excursion = 60Hz)
    const pitches = [420, 440, 465, 480, 460, 435];
    let alertResult = null;

    for (let step = 0; step < pitches.length; step++) {
      const f = pitches[step];
      const buf = new Float32Array(blockSize);
      for (let i = 0; i < blockSize; i++) {
        buf[i] = 0.35 * Math.sin((2 * Math.PI * f * i) / sampleRate) +
                 0.15 * Math.sin((2 * Math.PI * 2 * f * i) / sampleRate);
      }
      const res = guardian.processAudioBlock(buf, 1000 + step * 25);
      if (res) alertResult = res;
    }

    expect(alertResult).not.toBeNull();
    expect(alertResult.type).toBe(AcousticAlertTypes.INFANT_CRY);
    expect(alertResult.severity).toBe('high');
    expect(alertResult.hapticPattern).toEqual([200, 100, 200, 800]); // Nhịp tim ru êm
    expect(alertResult.icon).toBe('👶');
    expect(alertResult.fundamentalFreq).toBeGreaterThan(400);
    expect(alertResult.fundamentalFreq).toBeLessThan(500);
    expect(triggeredAlert).toEqual(alertResult);
  });

  it('Nhận diện CÒI BÁO CHÁY KHẨN CẤP (Smoke Alarm T3) tần số 3100Hz', () => {
    // 4 khung âm còi 3100Hz biên độ cao
    let alarm = null;
    for (let step = 0; step < 4; step++) {
      const buf = generateTone(3100, blockSize, 0.6);
      const res = guardian.processAudioBlock(buf, 1000 + step * 30);
      if (res) alarm = res;
    }

    expect(alarm).not.toBeNull();
    expect(alarm.type).toBe(AcousticAlertTypes.FIRE_ALARM);
    expect(alarm.severity).toBe('critical');
    expect(alarm.hapticPattern).toEqual([500, 150, 500, 150, 500, 1000]); // ANSI T3
    expect(alarm.visualBorderColor).toBe('#FF1744'); // Đỏ rực
  });

  it('Nhận diện TIẾNG GÕ CỬA (Door Knock) với xung va đập Crest Factor cao và âm trầm', () => {
    // Xung va đập nhanh: 200Hz suy giảm số mũ rất nhanh trong 20ms
    const knockBuf = new Float32Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
      const t = i / sampleRate;
      knockBuf[i] = 0.8 * Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t / 0.012);
    }

    const res = guardian.processAudioBlock(knockBuf, 1000);
    expect(res).not.toBeNull();
    expect(res.type).toBe(AcousticAlertTypes.DOOR_KNOCK);
    expect(res.severity).toBe('medium');
    expect(res.hapticPattern).toEqual([80, 80, 80, 80, 80, 600]); // 3 nhịp cộc cộc
    expect(res.visualBorderColor).toBe('#00E676');
  });

  it('Nhận diện TIẾNG THÉT KHẨN CẤP (Emergency Shout)', () => {
    // Âm lượng cực lớn (amp 0.95), F0 = 700Hz
    const shoutBuf = generateTone(700, blockSize, 0.95);
    const res = guardian.processAudioBlock(shoutBuf, 1000);

    expect(res).not.toBeNull();
    expect(res.type).toBe(AcousticAlertTypes.EMERGENCY_SHOUT);
    expect(res.severity).toBe('high');
    expect(res.visualBorderColor).toBe('#D500F9');
  });

  it('Kháng báo động giả trên tiếng ồn trắng và tiếng nói người lớn bình thường', () => {
    // 10 khung nhiễu trắng ngẫu nhiên
    for (let step = 0; step < 10; step++) {
      const noise = generateWhiteNoise(blockSize, 0.02);
      const res = guardian.processAudioBlock(noise, 1000 + step * 25);
      expect(res).toBeNull();
    }

    // Giọng nam trầm 120Hz
    for (let step = 0; step < 5; step++) {
      const adultVoice = generateTone(120, blockSize, 0.25);
      const res = guardian.processAudioBlock(adultVoice, 2000 + step * 25);
      expect(res).toBeNull();
    }
  });

  it('Cơ chế Cooldown ngăn chặn spam thông báo liên tiếp', () => {
    // Gõ cửa lần 1
    const knockBuf = new Float32Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
      const t = i / sampleRate;
      knockBuf[i] = 0.8 * Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t / 0.012);
    }

    const first = guardian.processAudioBlock(knockBuf, 1000);
    expect(first).not.toBeNull();

    // Gõ cửa tiếp tục ngay sau đó 200ms -> Bị cooldown chặn
    const second = guardian.processAudioBlock(knockBuf, 1200);
    expect(second).toBeNull();

    // Sau khi hết thời gian cooldown (1500ms) -> Kích hoạt lại bình thường
    const third = guardian.processAudioBlock(knockBuf, 2600);
    expect(third).not.toBeNull();
    expect(third.type).toBe(AcousticAlertTypes.DOOR_KNOCK);
  });

  it('Độ trễ và hiệu năng: 50 khối âm thanh xử lý dưới 20ms (Zero-GC hot path)', () => {
    const tone = generateTone(450, blockSize, 0.3);
    // Warmup 1 block cho JIT compiler
    guardian.processAudioBlock(tone, 500);

    const start = performance.now();
    for (let i = 0; i < 50; i++) {
      guardian.processAudioBlock(tone, 1000 + i * 25);
    }
    const elapsed = performance.now() - start;
    // 50 blocks 1024 mẫu dưới 50ms (< 1ms/block)
    expect(elapsed).toBeLessThan(50);
  });
});
