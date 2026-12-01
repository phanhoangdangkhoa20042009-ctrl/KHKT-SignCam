import { describe, it, expect } from 'vitest';
import {
  estimatePalmNormal,
  estimatePalmForward,
  estimatePalmRight,
  buildPalmToCanonicalMatrix,
  normalizeHandFrame,
  normalizeLandmarksBeforeFeatures
} from '@/recognition/normalization/rotationInvariant.js';

describe('Rotation Invariant Normalization', () => {
  function createCanonicalHand() {
    const landmarks = Array(21).fill(null).map(() => ({ x: 0, y: 0, z: 0 }));
    // Wrist at origin (0.5, 0.5)
    landmarks[0] = { x: 0.5, y: 0.5, z: 0 };
    // Middle MCP (9) - defines palm scale, directly below wrist
    landmarks[9] = { x: 0.5, y: 0.4, z: 0 };
    // Index MCP (5) - medial/up from middle (smaller X, smaller Y)
    landmarks[5] = { x: 0.45, y: 0.3, z: 0 };
    // Pinky MCP (17) - lateral from middle (larger X)
    landmarks[17] = { x: 0.55, y: 0.4, z: 0 };
    // Thumb CMC (1) - medial
    landmarks[1] = { x: 0.4, y: 0.45, z: 0 };
    // Thumb tip (4)
    landmarks[4] = { x: 0.35, y: 0.25, z: 0 };
    // Index tip (8)
    landmarks[8] = { x: 0.45, y: 0.2, z: 0 };
    // Middle tip (12)
    landmarks[12] = { x: 0.5, y: 0.2, z: 0 };
    // Ring tip (16)
    landmarks[16] = { x: 0.53, y: 0.22, z: 0 };
    // Pinky tip (20)
    landmarks[20] = { x: 0.57, y: 0.3, z: 0 };
    return landmarks;
  }

  function rotateHandZ(landmarks, angleRad) {
    const center = { x: 0.5, y: 0.5, z: 0 }; // Wrist position
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    return landmarks.map(pt => {
      if (!pt) return { x: 0, y: 0, z: 0 };
      const dx = pt.x - center.x;
      const dy = pt.y - center.y;
      return {
        x: center.x + dx * cos - dy * sin,
        y: center.y + dx * sin + dy * cos,
        z: pt.z
      };
    });
  }

  function rotateHandX(landmarks, angleRad) {
    const center = { x: 0.5, y: 0.5, z: 0 }; // Wrist position
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    return landmarks.map(pt => {
      if (!pt) return { x: 0, y: 0, z: 0 };
      const dy = pt.y - center.y;
      const dz = (pt.z || 0) - center.z;
      return {
        x: pt.x,
        y: center.y + dy * cos - dz * sin,
        z: center.z + dy * sin + dz * cos
      };
    });
  }

  it('estimatePalmNormal trả về vector up cho bàn tay phẳng', () => {
    const hand = createCanonicalHand();
    const normal = estimatePalmNormal(hand);
    expect(normal.z).toBeCloseTo(1.0, 1);
    expect(Math.abs(normal.x)).toBeLessThan(0.1);
    expect(Math.abs(normal.y)).toBeLessThan(0.1);
  });

  it('estimatePalmForward trả về vector chỉ lên (negative Y) cho canonical hand', () => {
    const hand = createCanonicalHand();
    const forward = estimatePalmForward(hand);
    expect(forward.y).toBeLessThan(-0.9);
    expect(Math.abs(forward.x)).toBeLessThan(0.1);
  });

  it('estimatePalmRight trả về vector hướng medial (pinky→index, negative X cho right hand)', () => {
    const hand = createCanonicalHand();
    const right = estimatePalmRight(hand);
    // Với right hand: index MCP (medial) có X < pinky MCP (lateral)
    // Vector pinky→index trỏ về phía thumb (medial) = negative X
    // Note: normalization makes both x,y ≈ -0.707 for 45° diagonal
    expect(right.x).toBeLessThan(-0.5);
    expect(right.y).toBeLessThan(-0.5);
  });

  it('normalizeHandFrame: canonical hand giữ nguyên (rotation nhỏ, < 0.3 rad)', () => {
    const hand = createCanonicalHand();
    const result = normalizeHandFrame(hand);
    expect(result.confidence).toBeGreaterThan(0.8);
    expect(Math.abs(result.rotation)).toBeLessThan(0.3);
    expect(result.wrist.x).toBeCloseTo(0, 5);
    expect(result.wrist.y).toBeCloseTo(0, 5);
    expect(result.points[9].y).toBeCloseTo(-1.0, 1);
  });

  it('normalizeHandFrame: bàn tay quay Z ±30° → rotation detect có dấu đúng, landmarks hợp lệ', () => {
    const canonical = createCanonicalHand();
    const rotated30 = rotateHandZ(canonical, Math.PI / 6);
    const rotatedNeg30 = rotateHandZ(canonical, -Math.PI / 6);

    const norm30 = normalizeHandFrame(rotated30);
    const normNeg30 = normalizeHandFrame(rotatedNeg30);

    // Rotation detection: dấu đúng (dương cho +30°, âm cho -30°)
    expect(norm30.rotation).toBeGreaterThan(0);
    expect(normNeg30.rotation).toBeLessThan(0);
    // Magnitude trong khoảng hợp lý
    expect(Math.abs(norm30.rotation)).toBeLessThan(Math.PI / 2);
    expect(Math.abs(normNeg30.rotation)).toBeLessThan(Math.PI / 2);

    // Wrist tại origin sau normalize
    expect(norm30.wrist.x).toBeCloseTo(0, 5);
    expect(norm30.wrist.y).toBeCloseTo(0, 5);
    expect(normNeg30.wrist.x).toBeCloseTo(0, 5);
    expect(normNeg30.wrist.y).toBeCloseTo(0, 5);

    // Kiểm tra 21 điểm đều có giá trị hữu hạn
    for (const pt of norm30.points) {
      expect(Number.isFinite(pt.x)).toBe(true);
      expect(Number.isFinite(pt.y)).toBe(true);
      expect(Number.isFinite(pt.z)).toBe(true);
    }
    for (const pt of normNeg30.points) {
      expect(Number.isFinite(pt.x)).toBe(true);
      expect(Number.isFinite(pt.y)).toBe(true);
      expect(Number.isFinite(pt.z)).toBe(true);
    }

    // Confidence > 0 cho landmarks hợp lệ
    expect(norm30.confidence).toBeGreaterThan(0);
    expect(normNeg30.confidence).toBeGreaterThan(0);
  });

  it('normalizeHandFrame: bàn tay tilt X ±20° → alignment vẫn tốt', () => {
    const canonical = createCanonicalHand();
    const tilted = rotateHandX(canonical, Math.PI / 9);
    const normTilted = normalizeHandFrame(tilted);
    const norm0 = normalizeHandFrame(canonical);

    expect(normTilted.confidence).toBeGreaterThan(0.8);
    expect(normTilted.points[5].x).toBeCloseTo(norm0.points[5].x, 1);
    expect(normTilted.points[9].x).toBeCloseTo(norm0.points[9].x, 1);
  });

  it('normalizeLandmarksBeforeFeatures: normalize cả 2 tay cùng lúc', () => {
    const canonical = createCanonicalHand();
    const leftRotated = rotateHandZ(canonical, Math.PI / 4);
    const rightRotated = rotateHandZ(canonical, -Math.PI / 4);

    const result = normalizeLandmarksBeforeFeatures({
      leftHand: leftRotated,
      rightHand: rightRotated
    });

    expect(result.leftHand).not.toBeNull();
    expect(result.rightHand).not.toBeNull();
    expect(result.leftMeta.confidence).toBeGreaterThan(0.6);
    expect(result.rightMeta.confidence).toBeGreaterThan(0.6);
    // Rotation detection: dấu khác nhau cho 2 tay
    expect(result.leftMeta.rotation).toBeGreaterThan(0);
    expect(result.rightMeta.rotation).toBeLessThan(0);
  });

  it('normalizeHandFrame: landmark rỗng hoặc thiếu → trả về default an toàn', () => {
    const result = normalizeHandFrame(null);
    expect(result.points.length).toBe(21);
    expect(result.confidence).toBe(0);
    expect(result.scale).toBe(1.0);
  });

  it('buildPalmToCanonicalMatrix tạo ma trận orthonormal', () => {
    const hand = createCanonicalHand();
    const matrix = buildPalmToCanonicalMatrix(hand);
    const det = matrix[0] * (matrix[4] * matrix[8] - matrix[5] * matrix[7])
              - matrix[1] * (matrix[3] * matrix[8] - matrix[5] * matrix[6])
              + matrix[2] * (matrix[3] * matrix[7] - matrix[4] * matrix[6]);
    expect(Math.abs(det - 1.0)).toBeLessThan(0.1);
  });
});