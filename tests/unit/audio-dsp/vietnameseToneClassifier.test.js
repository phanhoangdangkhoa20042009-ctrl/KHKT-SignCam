import { describe, it, expect } from 'vitest';
import {
  predictVietnameseTone,
  extractToneFeatures,
  VIETNAMESE_TONE_CLASSES,
  VIETNAMESE_TONE_METADATA
} from '@/audio/vietnameseToneClassifier.js';

describe('VietnameseToneClassifier (On-Device 6-Tone Classifier for Speech Therapy)', () => {
  it('Xuất đầy đủ 6 thanh điệu tiếng Việt và siêu dữ liệu âm học (IPA, lời khuyên)', () => {
    expect(VIETNAMESE_TONE_CLASSES).toEqual([
      'NGANG',
      'HUYEN',
      'SAC',
      'HOI',
      'NGA',
      'NANG'
    ]);

    for (const tone of VIETNAMESE_TONE_CLASSES) {
      expect(VIETNAMESE_TONE_METADATA[tone]).toBeDefined();
      expect(VIETNAMESE_TONE_METADATA[tone].name_vi).toBeTruthy();
      expect(VIETNAMESE_TONE_METADATA[tone].advice).toBeTruthy();
    }
  });

  it('extractToneFeatures trích xuất vector 16 đặc trưng âm học chuẩn hóa từ mảng F0', () => {
    const f0Track = [200, 202, 198, 201, 200, 203, 199, 201, 200, 202];
    const feat = extractToneFeatures(f0Track, 350);

    expect(feat.length).toBe(16);
    expect(feat[0]).toBeCloseTo(1.0, 1); // Mean F0 ratio gần 1.0
    expect(Number.isFinite(feat[4])).toBe(true);
    expect(Number.isFinite(feat[12])).toBe(true);
  });

  it('Dự đoán chính xác THANH NGANG khi cao độ F0 bằng phẳng', () => {
    const flatF0 = new Float32Array(16);
    flatF0.fill(200);

    const feat = extractToneFeatures(flatF0, 400);
    const res = predictVietnameseTone(feat);

    expect(res.predictedTone).toBe('NGANG');
    expect(res.confidence).toBeGreaterThan(0.60);
    expect(res.probabilities.NGANG).toBeGreaterThan(0.60);
  });

  it('Dự đoán chính xác THANH HUYỀN khi cao độ rơi dần từ đầu đến cuối', () => {
    const fallingF0 = new Float32Array(16);
    for (let i = 0; i < 16; i++) {
      fallingF0[i] = 210 - i * 3.5; // 210 -> 157.5 Hz
    }

    const feat = extractToneFeatures(fallingF0, 400);
    const res = predictVietnameseTone(feat);

    expect(res.predictedTone).toBe('HUYEN');
    expect(res.confidence).toBeGreaterThan(0.60);
  });

  it('Dự đoán chính xác THANH SẮC khi cao độ vút mạnh lên về cuối', () => {
    const risingF0 = new Float32Array(16);
    for (let i = 0; i < 16; i++) {
      risingF0[i] = 195 + (i * i) * 0.4; // 195 -> 297 Hz
    }

    const feat = extractToneFeatures(risingF0, 400);
    const res = predictVietnameseTone(feat);

    expect(res.predictedTone).toBe('SAC');
    expect(res.confidence).toBeGreaterThan(0.60);
  });

  it('Dự đoán chính xác THANH HỎI khi cao độ trầm xuống đáy rồi uốn nhẹ lên', () => {
    const dippingF0 = new Float32Array(16);
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      // Trầm ở t=0.5 rồi vút nhẹ lên
      dippingF0[i] = 200 * (1 - t) * (1 - t) + 2 * 148 * (1 - t) * t + 215 * t * t;
    }

    const feat = extractToneFeatures(dippingF0, 420);
    const res = predictVietnameseTone(feat);

    expect(res.predictedTone).toBe('HOI');
    expect(res.confidence).toBeGreaterThan(0.50);
  });

  it('Xử lý an toàn với vector rỗng / số 0', () => {
    const zeroVec = new Float32Array(16);
    const res = predictVietnameseTone(zeroVec);

    expect(VIETNAMESE_TONE_CLASSES).toContain(res.predictedTone);
    expect(res.nameVi).toBeTruthy();

    const probSum = Object.values(res.probabilities).reduce((a, b) => a + b, 0);
    expect(probSum).toBeCloseTo(1.0, 1);
  });

  it('Hiệu năng thời gian thực cho luyện âm: latency < 0.2ms / lượt', () => {
    const feat = new Float32Array(16);
    feat.fill(1.0);

    const start = performance.now();
    const iters = 500;
    for (let i = 0; i < iters; i++) {
      predictVietnameseTone(feat);
    }
    const avg = (performance.now() - start) / iters;
    expect(avg).toBeLessThan(0.2);
  });
});
