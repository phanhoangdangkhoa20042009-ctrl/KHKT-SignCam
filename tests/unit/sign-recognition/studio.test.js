import { describe, it, expect, beforeEach } from 'vitest';
import { DatasetStore } from '@/data/datasetStore.js';
import { HandShapeClusters } from '@/recognition/clusters/handShapeCluster.js';

describe('Studio Recording & Dataset Augmentation Engine', () => {
  let store;

  beforeEach(() => {
    store = new DatasetStore('test_studio_store');
    // Clear in-memory samples for testing
    store.samples = [];
  });

  it('tạo đủ 6 biến thể (Gốc + 5 Data Augmentation) khi thêm mẫu mới', () => {
    // Sequence 35 frames x 162 dimensions
    const dummySequence = Array.from({ length: 35 }, () => Array(162).fill(0.1));
    // Mô phỏng ngón trỏ duỗi để rơi vào cluster INDEX_POINT
    dummySequence[0][42] = 0.5; // index tip y
    dummySequence[0][41] = 0.5; // index tip x

    store.addSampleWithAugmentation('chao_ban', 'Chào bạn', dummySequence, {
      spokenVi: 'Chào bạn',
      spokenEn: 'Hello'
    });

    const samples = store.getSamples();
    expect(samples.length).toBe(6);

    const tags = samples.map(s => s.tag);
    expect(tags).toContain('original');
    expect(tags).toContain('fast');
    expect(tags).toContain('slow');
    expect(tags).toContain('scale_up');
    expect(tags).toContain('scale_down');
    expect(tags).toContain('jitter');

    // Mọi mẫu đều phải có cluster hợp lệ và độ dài 35 frames
    samples.forEach(s => {
      expect(s.cluster).toBeDefined();
      expect(s.sequence.length).toBe(35);
      expect(s.label).toBe('chao_ban');
      expect(s.title).toBe('Chào bạn');
    });
  });

  it('tự động gán nhãn phân cụm ngón tay HandShapeCluster chuẩn xác', () => {
    // Nắm tay (FIST): các ngón gập (y tip > y pip)
    const fistFrame = Array(162).fill(0.5);
    // Index tip y > pip y
    fistFrame[42] = 0.7; fistFrame[40] = 0.4;
    // Middle tip y > pip y
    fistFrame[45] = 0.7; fistFrame[43] = 0.4;
    // Ring tip y > pip y
    fistFrame[48] = 0.7; fistFrame[46] = 0.4;
    // Pinky tip y > pip y
    fistFrame[51] = 0.7; fistFrame[49] = 0.4;

    const fistSeq = Array.from({ length: 35 }, () => [...fistFrame]);
    store.addSampleWithAugmentation('nam_dam', 'Nắm đấm', fistSeq);

    const firstSample = store.getSamples()[0];
    expect(firstSample.cluster).toBe(HandShapeClusters.FIST);
  });
});
