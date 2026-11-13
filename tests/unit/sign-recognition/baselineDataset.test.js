import { describe, it, expect } from 'vitest';
import { getBaselineDataset, TIME_STEPS, FEATURE_DIM } from '@/data/defaultDataset.js';
import { DatasetStore } from '@/data/datasetStore.js';

describe('Baseline Dataset & DatasetStore Seeding', () => {
  it('Tập mẫu cơ sở chứa đầy đủ 10 nhóm cử chỉ với cấu trúc 35 timesteps x 162 chiều', () => {
    const dataset = getBaselineDataset('pov');
    expect(dataset.length).toBeGreaterThanOrEqual(20);

    for (const sample of dataset) {
      expect(sample.label).toBeDefined();
      expect(sample.sequence).toHaveLength(TIME_STEPS);
      for (const frame of sample.sequence) {
        expect(frame).toHaveLength(FEATURE_DIM);
      }
    }
  });

  it('DatasetStore tự động nạp mẫu cơ bản khi bộ nhớ trống', () => {
    const store = new DatasetStore('test_virtual_store');
    const samples = store.getSamples();
    expect(samples.length).toBeGreaterThanOrEqual(20);
    expect(samples[0].label).toBe('chao_ban');
  });

  it('resetToDefault() khôi phục lại kho mẫu đầy đủ', () => {
    const store = new DatasetStore('test_virtual_store_2');
    store.clearAll();
    expect(store.getSamples().length).toBe(0);

    store.resetToDefault();
    expect(store.getSamples().length).toBeGreaterThanOrEqual(20);
  });

  it('Quy mô mở rộng 120+ mẫu chuẩn hóa và tích hợp đủ 29 chữ cái ngón tay Fingerspelling', () => {
    const dataset = getBaselineDataset('pov');
    expect(dataset.length).toBeGreaterThanOrEqual(120);

    const labels = new Set(dataset.map(s => s.label));
    
    // Kiểm tra 29 chữ cái ngón tay
    const letters = [
      'letter_a', 'letter_aw', 'letter_aa', 'letter_b', 'letter_c', 'letter_d', 'letter_dd',
      'letter_e', 'letter_ee', 'letter_g', 'letter_h', 'letter_i', 'letter_k', 'letter_l',
      'letter_m', 'letter_n', 'letter_o', 'letter_ow', 'letter_oo', 'letter_p', 'letter_q',
      'letter_r', 'letter_s', 'letter_t', 'letter_u', 'letter_uw', 'letter_v', 'letter_x', 'letter_y'
    ];
    letters.forEach(letter => {
      expect(labels.has(letter)).toBe(true);
    });

    // Kiểm tra các từ vựng giao tiếp, y tế, số đếm
    const commonSigns = ['chao_ban', 'cam_on', 'xin_loi', 'can_nuoc', 'doi_bung', 'cap_cuu', 'kham_benh', 'dong_y', 'so_1', 'so_10'];
    commonSigns.forEach(sign => {
      expect(labels.has(sign)).toBe(true);
    });
  });
});
