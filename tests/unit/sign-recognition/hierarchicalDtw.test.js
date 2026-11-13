import { describe, it, expect } from 'vitest';
import { DtwGestureClassifier } from '@/recognition/dtwClassifier.js';
import { HandShapeClusters, classifyFeatureVectorShape } from '@/recognition/clusters/handShapeCluster.js';
import { getBaselineDataset } from '@/data/defaultDataset.js';

describe('Hierarchical Clustering DTW (Cây Phân Cấp Khử Nghẽn 200+ Mẫu)', () => {
  it('Phân loại chính xác các cụm HandShapeClusters từ đặc trưng vector', () => {
    // Vector với 5 ngón xòe (OPEN_PALM)
    const openFrame = new Array(162).fill(0);
    openFrame[157] = 1.0; // Right hand presence
    // Tip distances at offset 89 + 63 = 152
    openFrame[152] = 1.4;
    openFrame[153] = 1.6;
    openFrame[154] = 1.7;
    openFrame[155] = 1.5;
    openFrame[156] = 1.4;
    expect(classifyFeatureVectorShape(openFrame)).toBe(HandShapeClusters.OPEN_PALM);

    // Vector với nắm tay (FIST)
    const fistFrame = new Array(162).fill(0);
    fistFrame[157] = 1.0;
    fistFrame[152] = 1.1;
    fistFrame[153] = 0.85;
    fistFrame[154] = 0.85;
    fistFrame[155] = 0.85;
    fistFrame[156] = 0.85;
    expect(classifyFeatureVectorShape(fistFrame)).toBe(HandShapeClusters.FIST);

    // Vector với chữ V (V_SHAPE)
    const vFrame = new Array(162).fill(0);
    vFrame[157] = 1.0;
    vFrame[152] = 0.9;
    vFrame[153] = 1.6;
    vFrame[154] = 1.6;
    vFrame[155] = 0.85;
    vFrame[156] = 0.85;
    expect(classifyFeatureVectorShape(vFrame)).toBe(HandShapeClusters.V_SHAPE);
  });

  it('Xây dựng cây cụm thành công và phân bổ đều các mẫu vào Map', () => {
    const baseline = getBaselineDataset('pov');
    const classifier = new DtwGestureClassifier({ useClustering: true });
    classifier.loadDataset(baseline);

    expect(classifier.clusterMap.size).toBeGreaterThanOrEqual(3);
    expect(classifier.clusterMap.has(HandShapeClusters.OPEN_PALM)).toBe(true);
    expect(classifier.clusterMap.has(HandShapeClusters.FIST)).toBe(true);
  });

  it('Quy mô 200 mẫu: Hierarchical DTW lọc nhanh và nhận diện chính xác với độ trễ thấp', () => {
    const baseline = getBaselineDataset('pov').slice(0, 20);
    // Nhân bản lên 200 mẫu thử nghiệm áp lực
    const largeDataset = [];
    for (let rep = 0; rep < 10; rep++) {
      for (const s of baseline) {
        largeDataset.push({
          id: `${s.id}_rep_${rep}`,
          label: s.label,
          title: s.title,
          cluster: s.cluster,
          sequence: s.sequence.map(f => f.map(v => v + (Math.random() - 0.5) * 0.005))
        });
      }
    }
    expect(largeDataset.length).toBe(200);

    const classifier = new DtwGestureClassifier({ useClustering: true, k: 3 });
    classifier.loadDataset(largeDataset);

    // Kiểm tra mẫu 'xin_loi' (Cụm FIST)
    const targetSample = baseline.find(s => s.label === 'xin_loi');
    expect(targetSample).toBeDefined();

    const t0 = performance.now();
    const result = classifier.predict(targetSample.sequence);
    const duration = performance.now() - t0;

    expect(result.label).toBe('xin_loi');
    expect(result.confidence).toBeGreaterThan(0.70);
    // Thời gian thực thi DTW đã lọc qua cụm phải dưới 250ms trên môi trường test Node.js CPU đơn luồng
    expect(duration).toBeLessThan(250);
  });

  it('Task 2.4 (Ý tưởng 10): Tự động ngắt sớm (Early Gesture Exit) khi mới hoàn thành 65% thời lượng cử chỉ', () => {
    const baseline = getBaselineDataset('pov');
    const classifier = new DtwGestureClassifier({ useClustering: true });
    classifier.loadDataset(baseline);

    const targetSample = baseline.find(s => s.label === 'xin_loi');
    expect(targetSample).toBeDefined();

    // Cắt ngắn chuỗi mẫu xuống 22 frames (khoảng 63% thời lượng của 35 frames)
    const partialSeq = targetSample.sequence.slice(0, 22);

    const res = classifier.predictPartial(partialSeq);
    expect(res).not.toBeNull();
    expect(res.label).toBe('xin_loi');
    expect(res.isEarlyExit).toBe(true);
    expect(res.confidence).toBeGreaterThan(0.60);
  });
});
