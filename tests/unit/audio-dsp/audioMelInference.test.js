import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AudioMelInference, AUDIO_15_CLASSES } from '@/domains/audio-dsp/audioMelInference.js';

describe('AudioMelInference - Web Runtime ONNX Audio Spectrogram Classifier', () => {
  let inference;

  beforeEach(() => {
    inference = new AudioMelInference();
  });

  it('Khởi tạo với 15 lớp âm thanh môi trường và kích thước phổ 1x128x64', () => {
    expect(AUDIO_15_CLASSES).toHaveLength(15);
    expect(inference.numClasses).toBe(15);
    expect(inference.freqBins).toBe(128);
    expect(inference.timeSteps).toBe(64);
  });

  it('Từ chối mảng phổ không đúng kích thước 8192 phần tử', async () => {
    const invalidSpectrogram = new Float32Array(5000);
    await expect(inference.predict(invalidSpectrogram)).rejects.toThrow(/kích thước/i);
  });

  it('Nhận diện chính xác còi khẩn cấp và gắn cờ isEmergency', async () => {
    const mockLogits = new Float32Array(15).fill(0.1);
    mockLogits[0] = 8.0; // siren (còi khẩn cấp)

    const mockSession = {
      run: vi.fn().mockResolvedValue({
        class_logits: { data: mockLogits },
      })
    };
    inference.session = mockSession;

    const dummySpectrogram = new Float32Array(128 * 64).fill(0.1);
    const result = await inference.predict(dummySpectrogram);

    expect(result).toBeDefined();
    expect(result.className).toBe('siren');
    expect(result.isEmergency).toBe(true);
    expect(result.confidence).toBeGreaterThan(0.8);
    expect(result.top3).toHaveLength(3);
  });

  it('Chế độ Fallback hoạt động khi session chưa nạp', async () => {
    const dummySpectrogram = new Float32Array(128 * 64).fill(0.1);
    const result = await inference.predict(dummySpectrogram);

    expect(result).toBeDefined();
    expect(result.className).toBeDefined();
    expect(result.isFallback).toBe(true);
  });
});
