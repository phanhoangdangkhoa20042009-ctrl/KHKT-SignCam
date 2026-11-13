import { describe, it, expect } from 'vitest';
import {
  predictCurrencyDenomination,
  extractCurrencyFeatures,
  CURRENCY_CLASSES,
  CURRENCY_METADATA
} from '@/blind/vietnameseCurrencyClassifier.js';

describe('VietnameseCurrencyClassifier (On-Device Banknote Classifier for the Blind)', () => {
  it('Xuất đầy đủ 6 mệnh giá tiền Polymer và siêu dữ liệu âm thanh/kích thước', () => {
    expect(CURRENCY_CLASSES).toEqual([
      '10000',
      '20000',
      '50000',
      '100000',
      '200000',
      '500000'
    ]);

    for (const denom of CURRENCY_CLASSES) {
      expect(CURRENCY_METADATA[denom]).toBeDefined();
      expect(CURRENCY_METADATA[denom].spokenText).toBeTruthy();
      expect(CURRENCY_METADATA[denom].colorName).toBeTruthy();
    }
  });

  it('extractCurrencyFeatures trích xuất vector 10 chiều từ kích thước và HSV', () => {
    const dim = { width: 220, height: 100 };
    const hsv = { h: 210, s: 0.65, v: 0.50 };
    const feat = extractCurrencyFeatures(dim, hsv);

    expect(feat.length).toBe(10);
    expect(feat[0]).toBeCloseTo(2.20, 2); // aspect ratio
    expect(feat[1]).toBeCloseTo(210 / 360, 2); // hue norm
    expect(feat[2]).toBeCloseTo(0.65, 2);
    expect(feat[3]).toBeCloseTo(0.50, 2);
    expect(Number.isFinite(feat[4])).toBe(true);
    expect(Number.isFinite(feat[5])).toBe(true);
  });

  it('Dự đoán chính xác tờ 500.000 VNĐ (Xanh ngọc nhạt, Saturation thấp, Value cao)', () => {
    const dim = { width: 233, height: 100 }; // Aspect 2.33
    const color = { h: 188, s: 0.28, v: 0.75 };
    const feat = extractCurrencyFeatures(dim, color);
    const res = predictCurrencyDenomination(feat);

    expect(res.predictedDenomination).toBe('500000');
    expect(res.value).toBe(500000);
    expect(res.spokenText).toBe('Năm trăm nghìn đồng');
    expect(res.confidence).toBeGreaterThan(0.60);
  });

  it('Dự đoán chính xác tờ 20.000 VNĐ (Xanh biển đậm, Saturation cao, Value vừa)', () => {
    const dim = { width: 209, height: 100 }; // Aspect 2.09
    const color = { h: 215, s: 0.70, v: 0.48 };
    const feat = extractCurrencyFeatures(dim, color);
    const res = predictCurrencyDenomination(feat);

    expect(res.predictedDenomination).toBe('20000');
    expect(res.value).toBe(20000);
    expect(res.spokenText).toBe('Hai mươi nghìn đồng');
    expect(res.confidence).toBeGreaterThan(0.60);
  });

  it('Dự đoán chính xác tờ 200.000 VNĐ (Đỏ gạch, Hue gần 0)', () => {
    const dim = { width: 227, height: 100 };
    const color = { h: 12, s: 0.65, v: 0.55 };
    const feat = extractCurrencyFeatures(dim, color);
    const res = predictCurrencyDenomination(feat);

    expect(res.predictedDenomination).toBe('200000');
    expect(res.value).toBe(200000);
    expect(res.spokenText).toBe('Hai trăm nghìn đồng');
  });

  it('Dự đoán chính xác tờ 100.000 VNĐ (Xanh lá cây đậm)', () => {
    const dim = { width: 221, height: 100 };
    const color = { h: 115, s: 0.55, v: 0.50 };
    const feat = extractCurrencyFeatures(dim, color);
    const res = predictCurrencyDenomination(feat);

    expect(res.predictedDenomination).toBe('100000');
    expect(res.value).toBe(100000);
  });

  it('Dự đoán chính xác tờ 50.000 VNĐ (Hồng tím)', () => {
    const dim = { width: 215, height: 100 };
    const color = { h: 335, s: 0.55, v: 0.65 };
    const feat = extractCurrencyFeatures(dim, color);
    const res = predictCurrencyDenomination(feat);

    expect(res.predictedDenomination).toBe('50000');
    expect(res.value).toBe(50000);
  });

  it('Dự đoán chính xác tờ 10.000 VNĐ (Vàng nâu)', () => {
    const dim = { width: 220, height: 100 };
    const color = { h: 38, s: 0.45, v: 0.48 };
    const feat = extractCurrencyFeatures(dim, color);
    const res = predictCurrencyDenomination(feat);

    expect(res.predictedDenomination).toBe('10000');
    expect(res.value).toBe(10000);
  });

  it('Xử lý an toàn với vector 0 và kiểm tra xác suất xấp xỉ 1.0', () => {
    const zeroVec = new Float32Array(10);
    const res = predictCurrencyDenomination(zeroVec);

    expect(CURRENCY_CLASSES).toContain(res.predictedDenomination);
    const probSum = Object.values(res.probabilities).reduce((a, b) => a + b, 0);
    expect(probSum).toBeCloseTo(1.0, 1);
  });

  it('Hiệu năng thời gian thực 60 FPS: latency < 0.2ms / frame', () => {
    const feat = new Float32Array(10);
    feat.fill(0.5);

    const start = performance.now();
    const iters = 500;
    for (let i = 0; i < iters; i++) {
      predictCurrencyDenomination(feat);
    }
    const avg = (performance.now() - start) / iters;
    expect(avg).toBeLessThan(0.2);
  });
});
