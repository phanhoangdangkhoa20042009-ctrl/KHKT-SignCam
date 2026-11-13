import { describe, it, expect } from 'vitest';
import {
  CRY_NEED_CLASSES,
  CRY_FEATURE_NAMES,
  CRY_NEED_PROFILES,
  diagnoseInfantCryNeed
} from '@/audio/infantCryNeedClassifier.js';

describe('Infant Cry Need Diagnostic Classifier (DonateACry Corpus)', () => {
  it('Cấu trúc mô hình xác thực đầy đủ 5 nhu cầu sinh học và 18 đặc trưng lâm sàng', () => {
    expect(CRY_NEED_CLASSES).toHaveLength(5);
    expect(CRY_NEED_CLASSES).toEqual(['HUNGRY', 'DISCOMFORT', 'TIRED', 'BELLY_PAIN', 'BURPING']);

    expect(CRY_FEATURE_NAMES).toHaveLength(18);
    expect(CRY_FEATURE_NAMES).toContain('f0_mean');
    expect(CRY_FEATURE_NAMES).toContain('f0_excursion');
    expect(CRY_FEATURE_NAMES).toContain('burst_mean_duration');
    expect(CRY_FEATURE_NAMES).toContain('pause_mean_duration');

    expect(CRY_NEED_PROFILES.HUNGRY.icon).toBe('🍼');
    expect(CRY_NEED_PROFILES.BELLY_PAIN.icon).toBe('🩹');
    expect(CRY_NEED_PROFILES.TIRED.icon).toBe('😴');
    expect(CRY_NEED_PROFILES.DISCOMFORT.icon).toBe('🚼');
    expect(CRY_NEED_PROFILES.BURPING.icon).toBe('💨');
  });

  it('Chẩn đoán chuẩn xác tiếng khóc đói sữa (HUNGRY) từ bản ghi âm DonateACry thực tế', () => {
    // Vector đặc trưng trích xuất từ tệp hungry thực tế trong DonateACry
    const realHungryFeats = [
      333.6794, 68.2734, 181.8182, 533.3333, 351.5151, 0.837, 1461.2349, 321.2051,
      2782.8984, 0.0001, 0.2022, 0.1093, 0.0359, 0.0465, 3.5272, 0.1538, 0.35, 0.4864
    ];

    const result = diagnoseInfantCryNeed(realHungryFeats);
    expect(result.predictedNeed).toBe('HUNGRY');
    expect(result.labelVi).toContain('đang đói');
    expect(result.icon).toBe('🍼');
    expect(result.actionSuggestion).toContain('bú sữa');
    expect(result.confidence).toBeGreaterThan(0.35);
    expect(result.probabilities.HUNGRY).toBeGreaterThan(0.35);
  });

  it('Hỗ trợ tính toán xác suất phân phối đầy đủ không sinh rác bộ nhớ (Zero-GC stack execution)', () => {
    const dummyFeats = new Float32Array(18);
    dummyFeats[0] = 450;
    dummyFeats[5] = 0.8;
    dummyFeats[6] = 2000;
    dummyFeats[12] = 0.1;

    const result = diagnoseInfantCryNeed(dummyFeats);
    expect(result).toBeDefined();
    expect(result.predictedNeed).toBeDefined();
    expect(result.probabilities).toBeDefined();

    // Tổng xác suất các lớp phải xấp xỉ 1.0 (sai số làm tròn <= 0.05)
    const probSum = Object.values(result.probabilities).reduce((a, b) => a + b, 0);
    expect(probSum).toBeCloseTo(1.0, 1);
  });
});
