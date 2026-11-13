import { describe, it, expect } from 'vitest';
import {
  ACOUSTIC_TARGET_CLASSES,
  ACOUSTIC_FEATURE_NAMES,
  ACOUSTIC_TREES,
  predictAcousticGuardian
} from '@/audio/acousticGuardianTrainedModel.js';

describe('Acoustic Guardian Trained Model (On-Device Random Forest trên ESC-50)', () => {
  it('Cấu trúc mô hình xác thực đầy đủ 6 lớp âm thanh và 16 đặc trưng âm học', () => {
    expect(ACOUSTIC_TARGET_CLASSES).toHaveLength(6);
    expect(ACOUSTIC_TARGET_CLASSES).toContain('AMBIENT');
    expect(ACOUSTIC_TARGET_CLASSES).toContain('INFANT_CRY');
    expect(ACOUSTIC_TARGET_CLASSES).toContain('FIRE_ALARM');
    expect(ACOUSTIC_TARGET_CLASSES).toContain('DOOR_KNOCK');
    expect(ACOUSTIC_TARGET_CLASSES).toContain('CAR_HORN');
    expect(ACOUSTIC_TARGET_CLASSES).toContain('GLASS_BREAK');

    expect(ACOUSTIC_FEATURE_NAMES).toHaveLength(16);
    expect(ACOUSTIC_TREES).toHaveLength(15);
  });

  it('Dự đoán chuẩn xác âm thanh em bé khóc (INFANT_CRY) từ dữ liệu thực tế', () => {
    // Vector đặc trưng trích xuất từ tệp crying_baby thực tế trong ESC-50
    const cryFeatures = [
      0.1252, 0.1151, 10.0383, 2.9453, 0.0508, 0.0347, 2514.0137, 2022.632,
      5105.6514, 0.0, 428.1553, 111.8392, 0.9125, 0.6197, 0.0, 0.3431
    ];

    const result = predictAcousticGuardian(cryFeatures);
    expect(result.probabilities.INFANT_CRY).toBeGreaterThan(0.35);
    expect(result.confidence).toBeGreaterThan(0.3);
  });

  it('Dự đoán chuẩn xác tiếng gõ cửa (DOOR_KNOCK) từ dữ liệu thực tế', () => {
    // Vector đặc trưng trích xuất từ tệp door_wood_knock thực tế trong ESC-50
    const knockFeatures = [
      0.0539, 0.0886, 5.6407, 1.7363, 0.0072, 0.0091, 5367.7578, 4832.2358,
      9460.915, 0.0, 3675.0, 1592.2158, 0.9002, 0.5634, 14.0, 0.01
    ];

    const result = predictAcousticGuardian(knockFeatures);
    expect(result.predictedClass).toBe('DOOR_KNOCK');
    expect(result.probabilities.DOOR_KNOCK).toBeGreaterThan(0.5);
  });

  it('Dự đoán chuẩn xác âm thanh kính vỡ (GLASS_BREAK) từ dữ liệu thực tế', () => {
    // Vector đặc trưng trích xuất từ tệp glass_breaking thực tế trong ESC-50
    const glassFeatures = [
      0.0953, 0.1453, 8.7307, 1.9203, 0.0853, 0.1098, 7295.1157, 3250.3108,
      13739.2754, 0.0, 3675.0, 796.6735, 0.9783, 0.385, 0.0, 0.012
    ];

    const result = predictAcousticGuardian(glassFeatures);
    expect(result.probabilities.GLASS_BREAK).toBeGreaterThan(0.3);
  });

  it('Phân loại chính xác tiếng máy hút bụi thành AMBIENT (chống báo động giả)', () => {
    // Vector đặc trưng trích xuất từ tệp vacuum_cleaner thực tế trong ESC-50
    const vacuumFeatures = [
      0.2716, 0.0468, 4.0721, 2.997, 0.2003, 0.0272, 4416.4458, 413.0316,
      8373.7363, 0.0001, 558.2278, 183.0729, 0.6941, 0.9108, 0.0, 0.9818
    ];

    const result = predictAcousticGuardian(vacuumFeatures);
    expect(result.predictedClass).toBe('AMBIENT');
    expect(result.probabilities.AMBIENT).toBeGreaterThan(0.5);
  });
});
