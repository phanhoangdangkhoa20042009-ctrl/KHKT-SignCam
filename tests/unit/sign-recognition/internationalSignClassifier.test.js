import { describe, it, expect } from 'vitest';
import {
  predictInternationalSign,
  extractScaleInvariantHandFeatures,
  INTERNATIONAL_SIGN_CLASSES,
  INTERNATIONAL_SIGN_TRANSLATIONS
} from '@/recognition/internationalSignClassifier.js';

describe('InternationalSignClassifier (InSing1 6,500 Real Samples On-Device Model)', () => {
  it('Xuất đầy đủ 13 lớp thủ ngữ quốc tế và từ điển ánh xạ sang VSL / tiếng Việt', () => {
    expect(INTERNATIONAL_SIGN_CLASSES).toEqual([
      'Hello',
      'I',
      'You',
      'Eat',
      'Drink',
      'Love',
      'Thank You',
      'Nice',
      'Meet',
      'Everything',
      'Great',
      'Sorry',
      'And'
    ]);

    for (const cls of INTERNATIONAL_SIGN_CLASSES) {
      expect(INTERNATIONAL_SIGN_TRANSLATIONS[cls]).toBeDefined();
      expect(INTERNATIONAL_SIGN_TRANSLATIONS[cls].vi).toBeTruthy();
      expect(INTERNATIONAL_SIGN_TRANSLATIONS[cls].vsl_gloss).toBeTruthy();
    }
  });

  it('extractScaleInvariantHandFeatures trích xuất vector 88 chiều từ cấu trúc tọa độ MediaPipe', () => {
    const rightHand = [];
    const leftHand = [];
    for (let i = 0; i < 21; i++) {
      rightHand.push({ x: 10 + i * 2, y: 20 + i * 3 });
      leftHand.push({ x: 100 + i * 2, y: 120 + i * 3 });
    }

    const feat = extractScaleInvariantHandFeatures(rightHand, leftHand);
    expect(feat.length).toBe(88);
    expect(feat[0]).toBe(1.0);  // Has right hand
    expect(feat[41]).toBe(1.0); // Has left hand
    expect(Number.isFinite(feat[82])).toBe(true);
    expect(Number.isFinite(feat[84])).toBe(true);
  });

  it('Hoạt động an toàn với chỉ 1 tay phải hoặc 1 tay trái', () => {
    const rightHand = [];
    for (let i = 0; i < 21; i++) {
      rightHand.push({ x: 50 + i, y: 60 + i });
    }

    const feat = extractScaleInvariantHandFeatures(rightHand, null);
    expect(feat.length).toBe(88);
    expect(feat[0]).toBe(1.0);
    expect(feat[41]).toBe(0.0); // Không có tay trái
  });

  it('Dự đoán với vector rỗng / số 0 mà không crash và trả về nhãn hợp lệ', () => {
    const zeroVec = new Float32Array(88);
    const res = predictInternationalSign(zeroVec);

    expect(INTERNATIONAL_SIGN_CLASSES).toContain(res.predictedClass);
    expect(res.viTranslation).toBeTruthy();
    expect(res.vslGloss).toBeTruthy();
    expect(res.confidence).toBeGreaterThanOrEqual(0);

    const probSum = Object.values(res.probabilities).reduce((a, b) => a + b, 0);
    expect(probSum).toBeCloseTo(1.0, 1);
  });

  it('Kiểm thử hiệu năng thời gian thực: latency < 0.2ms / frame', () => {
    const vec = new Float32Array(88);
    vec.fill(0.5);

    const start = performance.now();
    const iterations = 500;
    for (let i = 0; i < iterations; i++) {
      predictInternationalSign(vec);
    }
    const elapsed = performance.now() - start;
    const avgLatency = elapsed / iterations;
    expect(avgLatency).toBeLessThan(0.2); // Tốc độ xử lý cực cao, đảm bảo 60 FPS
  });
});
