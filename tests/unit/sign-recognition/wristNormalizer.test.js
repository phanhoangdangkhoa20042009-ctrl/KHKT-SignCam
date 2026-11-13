import { describe, it, expect } from 'vitest';
import { 
  normalizeHandLandmarksWristCentric, 
  extractWristCentricVector,
  normalizeTorsoAnchoredWrist,
  extractDualCoordinateVector
} from '@/recognition/features/wristCentricNormalizer.js';

describe('Wrist-Centric Normalization (Kế thừa từ VSL-Recognition)', () => {
  it('phải tịnh tiến gốc cổ tay về (0,0,0) và chuẩn hóa tỉ lệ bàn tay', () => {
    // Giả lập 21 điểm mốc với khoảng cách cổ tay - ngón giữa = 0.2
    const mockLandmarks = Array.from({ length: 21 }, (_, i) => ({
      x: 0.5 + i * 0.01,
      y: 0.6 + i * 0.02,
      z: 0.0
    }));

    const normalized = normalizeHandLandmarksWristCentric(mockLandmarks);
    expect(normalized).not.toBeNull();
    expect(normalized.length).toBe(21);

    // Điểm cổ tay (index 0) phải luôn là (0, 0, 0)
    expect(normalized[0].x).toBe(0);
    expect(normalized[0].y).toBe(0);
    expect(normalized[0].z).toBe(0);
  });

  it('phải duy trì tính bất biến khi bàn tay phóng to hoặc thu nhỏ (xa / gần camera)', () => {
    // Bàn tay ở cự ly gần (kích thước lớn gấp 2 lần)
    const handNear = Array.from({ length: 21 }, (_, i) => ({
      x: 0.2 + i * 0.04,
      y: 0.3 + i * 0.06,
      z: 0.0
    }));

    // Bàn tay ở cự ly xa (kích thước nhỏ hơn)
    const handFar = Array.from({ length: 21 }, (_, i) => ({
      x: 0.2 + i * 0.02,
      y: 0.3 + i * 0.03,
      z: 0.0
    }));

    const normNear = normalizeHandLandmarksWristCentric(handNear);
    const normFar = normalizeHandLandmarksWristCentric(handFar);

    // Vector sau chuẩn hóa phải tương đương nhau bất kể khoảng cách camera
    for (let i = 0; i < 21; i++) {
      expect(Math.abs(normNear[i].x - normFar[i].x)).toBeLessThan(0.01);
      expect(Math.abs(normNear[i].y - normFar[i].y)).toBeLessThan(0.01);
    }
  });

  it('phải trích xuất vector Float32Array 63 phần tử', () => {
    const mockLandmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0.0 }));
    const vec = extractWristCentricVector(mockLandmarks);
    expect(vec).toBeInstanceOf(Float32Array);
    expect(vec.length).toBe(63);
  });

  it('normalizeTorsoAnchoredWrist phải tính tọa độ cổ tay so với tâm ngực và độ rộng vai', () => {
    const wrist = { x: 0.5, y: 0.3, z: 0.0 }; // Tay ở vị trí cằm
    const mockPose = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0.0 }));
    mockPose[11] = { x: 0.4, y: 0.5, z: 0.0 }; // Vai trái
    mockPose[12] = { x: 0.6, y: 0.5, z: 0.0 }; // Vai phải

    const anchored = normalizeTorsoAnchoredWrist(wrist, mockPose);
    expect(anchored).toBeDefined();
    expect(anchored.x).toBeCloseTo(0.0, 2); // Chính giữa hai vai
    expect(anchored.y).toBeLessThan(0); // Cao hơn ngực (y < 0)
  });

  it('extractDualCoordinateVector phải xuất vector 66 chiều (63 tay + 3 ngực)', () => {
    const mockHand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0.0 }));
    const mockPose = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0.0 }));
    mockPose[11] = { x: 0.4, y: 0.5, z: 0.0 };
    mockPose[12] = { x: 0.6, y: 0.5, z: 0.0 };

    const dualVec = extractDualCoordinateVector(mockHand, mockPose);
    expect(dualVec).toBeInstanceOf(Float32Array);
    expect(dualVec.length).toBe(66);
  });
});
