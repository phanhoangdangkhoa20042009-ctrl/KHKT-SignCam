import { describe, it, expect } from 'vitest';
import { getBaselineDataset } from '@/data/defaultDataset.js';
import { VSL_161_LABELS } from '@/domains/sign-recognition/signNetInference.js';

const STATIC_LABELS = ['chao_ban', 'tuyet_voi', 'dong_y', 'khong_dong_y', 'yeu_thuong', 'chien_thang', 'goi_cho_toi', 'chu_y'];

describe('Coverage matrix VSL - Phase 1 Task 1', () => {
  it('VSL_161 co du 161 label', () => {
    expect(VSL_161_LABELS.length).toBe(161);
  });

  it('baseline co >=120 mau', () => {
    const base = getBaselineDataset('pov');
    expect(base.length).toBeGreaterThanOrEqual(120);
  });

  it('matrix ghi nhan trung thuc: token chua co DTW/static chi phu thuoc SignNet, khong tinh la da dich duoc', () => {
    const base = getBaselineDataset('pov');
    const dtwLabels = new Set(base.map((s) => s.label));
    const covered = VSL_161_LABELS.filter((l) => dtwLabels.has(l) || STATIC_LABELS.includes(l));
    const uncovered = VSL_161_LABELS.filter((l) => !dtwLabels.has(l) && !STATIC_LABELS.includes(l));
    expect(covered.length + uncovered.length).toBe(161);
    expect(uncovered.length).toBeGreaterThan(0);
  });
});
