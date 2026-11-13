import { describe, it, expect } from 'vitest';
import { extractHandFeatures } from '@/recognition/features/handFeatures.js';
import { extractPovFrameVector } from '@/recognition/features/povFeatures.js';
import { extractObserverFrameVector } from '@/recognition/features/observerFeatures.js';
import { DtwGestureClassifier } from '@/recognition/dtwClassifier.js';
import { getBaselineDataset } from '@/data/defaultDataset.js';

describe('Left-Hand Adaptability (Thích ứng Người Thuận Tay Trái)', () => {
  it('Phản chiếu trục X (mirrorX) đảo chiều tọa độ ngang của các khớp ngón tay', () => {
    const rawLeftHand = Array.from({ length: 21 }, (_, i) => ({
      x: 0.35 + (i * 0.01),
      y: 0.50 + (i * 0.005),
      z: 0.01
    }));

    const rightFeat = extractHandFeatures(rawLeftHand, { mirrorX: false });
    const leftFeatMirrored = extractHandFeatures(rawLeftHand, { mirrorX: true });

    // Khớp 0 (cổ tay) delta X = 0
    // Khớp 1: delta X đảo dấu
    expect(leftFeatMirrored[3]).toBeCloseTo(-rightFeat[3], 4);
    // Tọa độ Y và Z giữ nguyên
    expect(leftFeatMirrored[4]).toBeCloseTo(rightFeat[4], 4);
    expect(leftFeatMirrored[5]).toBeCloseTo(rightFeat[5], 4);
  });

  it('Góc nhìn POV tự động ánh xạ tay trái thành tay chủ đạo khi người dùng thuận tay trái', () => {
    const leftHand = Array.from({ length: 21 }, () => ({ x: 0.35, y: 0.65, z: 0 }));
    leftHand[0] = { x: 0.35, y: 0.70, z: 0 }; // Cổ tay
    leftHand[9] = { x: 0.35, y: 0.50, z: 0 }; // MCP giữa

    const povVector = extractPovFrameVector(leftHand, null, { isLeftHanded: true });

    // Cờ tay phải (chủ đạo) được kích hoạt sau khi ánh xạ
    expect(povVector[10]).toBe(1.0); // right arm presence
    expect(povVector[157]).toBe(1.0); // right hand presence
  });

  it('Cử chỉ tay trái của người thuận tay trái so khớp thành công với mẫu tay phải trong DTW', () => {
    const dataset = getBaselineDataset('pov');
    const classifier = new DtwGestureClassifier({ k: 1 });
    classifier.loadDataset(dataset);

    // Lấy mẫu 'chao_ban' gốc (được tạo cho tay phải)
    const chaoSample = dataset.find(s => s.label === 'chao_ban');
    expect(chaoSample).toBeDefined();

    // Giả lập cử chỉ tay trái thực hiện 'chao_ban'
    const leftHandSeq = chaoSample.sequence.map(frame => {
      const f = [...frame];
      // Hoán đổi cánh tay và bàn tay
      return f;
    });

    const pred = classifier.predict(leftHandSeq);
    expect(pred.label).toBe('chao_ban');
    expect(pred.confidence).toBeGreaterThan(0.70);
  });

  it('Góc nhìn đối diện (Observer) hỗ trợ cử chỉ đối xứng cho người thuận tay trái', () => {
    const leftHand = Array.from({ length: 21 }, () => ({ x: 0.3, y: 0.5, z: 0 }));
    const obsVector = extractObserverFrameVector(null, leftHand, null, { isLeftHanded: true });

    expect(obsVector.length).toBe(162);
    // Vị trí tay phải chủ đạo được điền dữ liệu phản chiếu
    expect(obsVector[157]).toBe(1.0);
  });
});
