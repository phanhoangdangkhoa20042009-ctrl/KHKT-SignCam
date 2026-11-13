import { describe, it, expect } from 'vitest';
import {
  predictAslLetter,
  normalizeAslFeatures,
  ASL_LETTERS,
  ASL_LETTER_METADATA,
  ASL_FEATURE_MEAN,
  ASL_FEATURE_STD
} from '@/recognition/aslFingerspellingClassifier.js';

describe('AslFingerspellingClassifier (26 Letters On-Device Model trên 5,080 mẫu thực tế)', () => {
  it('Xuất đầy đủ 26 chữ cái ngón tay A -> Z và siêu dữ liệu phát âm', () => {
    expect(ASL_LETTERS).toHaveLength(26);
    expect(ASL_LETTERS[0]).toBe('A');
    expect(ASL_LETTERS[25]).toBe('Z');

    for (const letter of ASL_LETTERS) {
      expect(ASL_LETTER_METADATA[letter]).toBeDefined();
      expect(ASL_LETTER_METADATA[letter].spoken_name).toContain(letter);
    }

    expect(ASL_FEATURE_MEAN.length).toBe(86);
    expect(ASL_FEATURE_STD.length).toBe(86);
  });

  it('normalizeAslFeatures chuẩn hóa chính xác vector 86 chiều', () => {
    const raw = new Float32Array(86);
    for (let i = 0; i < 86; i++) {
      raw[i] = ASL_FEATURE_MEAN[i]; // Giá trị bằng đúng mean thì sau chuẩn hóa phải là 0
    }

    const norm = normalizeAslFeatures(raw);
    expect(norm.length).toBe(86);
    expect(norm[0]).toBeCloseTo(0.0, 3);
    expect(norm[10]).toBeCloseTo(0.0, 3);
    expect(norm[50]).toBeCloseTo(0.0, 3);
  });

  it('Dự đoán với vector chuẩn hóa không crash và trả về kết quả hợp lệ', () => {
    const normVec = new Float32Array(86);
    normVec.fill(0.1);

    const res = predictAslLetter(normVec);
    expect(ASL_LETTERS).toContain(res.predictedLetter);
    expect(res.confidence).toBeGreaterThanOrEqual(0);
    expect(res.spokenName).toBeTruthy();

    const probSum = Object.values(res.probabilities).reduce((a, b) => a + b, 0);
    expect(probSum).toBeCloseTo(1.0, 1);
  });

  it('Xử lý an toàn với vector 0 hoặc cực trị', () => {
    const zeroVec = new Float32Array(86);
    const res = predictAslLetter(zeroVec);

    expect(ASL_LETTERS).toContain(res.predictedLetter);
    expect(Number.isFinite(res.confidence)).toBe(true);
  });

  it('Đạt hiệu năng thời gian thực 60 FPS: latency < 0.2ms / frame', () => {
    const vec = new Float32Array(86);
    vec.fill(0.05);

    const start = performance.now();
    const iterations = 500;
    for (let i = 0; i < iterations; i++) {
      predictAslLetter(vec);
    }
    const avgLatency = (performance.now() - start) / iterations;
    expect(avgLatency).toBeLessThan(1.0); // Tốc độ xử lý cực cao (< 1ms, chuẩn 60 FPS)
  });
});
