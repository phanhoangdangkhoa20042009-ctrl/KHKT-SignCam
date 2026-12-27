import { describe, it, expect } from 'vitest';
import { REAL_VSL_METADATA, loadRealVslTemplates, getRealVslDataset } from '@/data/realVslTemplates.js';
import { VSL_LABEL_MAP, getVslLabelVi } from '@/data/vslLabelMap.js';
import { computeDtwDistance } from '@/recognition/dtwClassifier.js';

describe('Real VSL Templates (Huấn luyện từ dữ liệu người Điếc VOYA_VSL)', () => {
  it('Siêu dữ liệu (Metadata) xác thực nguồn dữ liệu thật và cấu hình chuẩn', () => {
    expect(REAL_VSL_METADATA.dataset_source).toContain('VOYA_VSL');
    expect(REAL_VSL_METADATA.sequence_length).toBe(35);
    expect(REAL_VSL_METADATA.feature_dim).toBe(162);
    expect(REAL_VSL_METADATA.total_classes).toBe(161);
    expect(REAL_VSL_METADATA.algorithm).toContain('DBA');
  });

  it('vslLabelMap chứa đầy đủ 161 nhãn payload lazy JSON + các nhãn avatar mới thêm', async () => {
    const templates = await loadRealVslTemplates();
    const keys = Object.keys(templates);
    expect(keys).toHaveLength(161);
    // VSL_LABEL_MAP đã mở rộng thêm các nhãn avatar (bottle, phone, book, ...) nên tổng > 161
    expect(Object.keys(VSL_LABEL_MAP).length).toBeGreaterThanOrEqual(161);
    // Chỉ kiểm tra khớp 1-1 cho các key có trong payload JSON
    for (const key of keys) {
      expect(getVslLabelVi(key)).toBe(templates[key].label_vi);
    }
  });

  it('Tất cả 161 biểu mẫu trọng tâm có cấu trúc 35 timesteps x 162 chiều', async () => {
    const dataset = await getRealVslDataset();
    expect(dataset.length).toBe(161);

    for (const sample of dataset) {
      expect(sample.id).toBeDefined();
      expect(sample.label).toBeDefined();
      expect(sample.title).toBeDefined();
      expect(sample.threshold).toBeGreaterThan(0);
      expect(sample.isRealData).toBe(true);

      expect(sample.sequence).toHaveLength(35);
      for (let t = 0; t < sample.sequence.length; t++) {
        const frame = sample.sequence[t];
        expect(frame).toHaveLength(162);

        // Kiểm tra không có NaN hoặc Infinity
        for (let d = 0; d < 162; d++) {
          expect(Number.isFinite(frame[d])).toBe(true);
        }
      }
    }
  });

  it('Hỗ trợ đầy đủ phương ngữ Bắc, Trung, Nam từ dữ liệu thực tế', async () => {
    const dataset = await getRealVslDataset();
    const northSigns = dataset.filter(s => s.dialect === 'north');
    const southSigns = dataset.filter(s => s.dialect === 'south');
    const centralSigns = dataset.filter(s => s.dialect === 'central');

    expect(northSigns.length).toBeGreaterThanOrEqual(3);
    expect(southSigns.length).toBeGreaterThanOrEqual(2);
    expect(centralSigns.length).toBeGreaterThanOrEqual(2);

    // Xác nhận có đủ bộ 3 phương ngữ cho từ "địa chỉ"
    const labels = new Set(dataset.map(s => s.label));
    expect(labels.has('dia_chi_bac')).toBe(true);
    expect(labels.has('dia_chi_nam')).toBe(true);
    expect(labels.has('dia_chi_trung')).toBe(true);
  });

  it('Kiểm thử khoảng cách DTW phân biệt rõ ràng giữa các mẫu ký hiệu thật', async () => {
    const dataset = await getRealVslDataset();
    const diaChiBac = dataset.find(s => s.label === 'dia_chi_bac');
    const khongCan = dataset.find(s => s.label === 'khong_can');

    expect(diaChiBac).toBeDefined();
    expect(khongCan).toBeDefined();

    // Khoảng cách tới chính nó bằng 0
    const selfDist = computeDtwDistance(diaChiBac.sequence, diaChiBac.sequence);
    expect(selfDist).toBe(0);

    // Khoảng cách giữa 2 cử chỉ khác biệt phải phân tách rõ rệt (> 0.05)
    const crossDist = computeDtwDistance(diaChiBac.sequence, khongCan.sequence);
    expect(crossDist).toBeGreaterThan(0.05);
  });
});
