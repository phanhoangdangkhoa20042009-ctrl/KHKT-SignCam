import { describe, it, expect } from 'vitest';
import {
  detectStaticSign,
  FingerspellingDebouncer,
  extractHandGeometryDescriptor,
  computeStaticPoseSimilarity
} from '@/recognition/staticSigns.js';

describe('staticSigns - Geometric Rules', () => {
  it('Phát hiện ký hiệu OK khi ngón cái và ngón trỏ chạm nhau', () => {
    // 21 khớp giả lập OK sign
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    lm[0] = { x: 0.5, y: 0.8, z: 0 }; // cổ tay
    lm[9] = { x: 0.5, y: 0.5, z: 0 }; // mcp
    lm[4] = { x: 0.5, y: 0.3, z: 0 }; // ngón cái
    lm[8] = { x: 0.51, y: 0.31, z: 0 }; // ngón trỏ chạm ngón cái
    lm[12] = { x: 0.45, y: 0.1, z: 0 }; // ngón giữa xòe cao
    lm[16] = { x: 0.40, y: 0.1, z: 0 }; // ngón áp út xòe cao
    lm[20] = { x: 0.35, y: 0.1, z: 0 }; // ngón út xòe cao

    const res = detectStaticSign(lm);
    expect(res).not.toBeNull();
    expect(res.rule).toBe('OK');
  });

  it('Bàn tay không có cử chỉ đặc biệt trả về null', () => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(detectStaticSign(lm)).toBeNull();
  });
});

describe('Task 3.3 (Ý tưởng 13): Bộ đệm chống dội đánh vần ngón tay (Fingerspelling Debounce)', () => {
  it('chỉ ghi nhận ký tự khi bàn tay giữ ổn định ít nhất 120ms', () => {
    const debouncer = new FingerspellingDebouncer({ stabilityWindowMs: 120 });

    // 0ms: Bắt đầu xuất hiện 'A'
    expect(debouncer.process('A', 1000)).toBeNull();
    // 60ms sau: Chưa đủ 120ms -> Bỏ qua
    expect(debouncer.process('A', 1060)).toBeNull();
    // 130ms sau: Đã đủ 130ms >= 120ms -> Ghi nhận thành công
    const res = debouncer.process('A', 1130);
    expect(res).not.toBeNull();
    expect(res.letter).toBe('A');
  });

  it('chống dội lặp cùng ký tự khi chưa có khoảng chuyển tiếp (Transition Gap)', () => {
    const debouncer = new FingerspellingDebouncer({ stabilityWindowMs: 120, duplicateCooldownMs: 400 });

    // Ghi nhận ký tự 'O' thứ nhất
    debouncer.process('O', 1000);
    expect(debouncer.process('O', 1130)).not.toBeNull();

    // Giữ nguyên tay thêm 100ms nữa không có chuyển động tay -> Không bắn lặp lại 'O'
    expect(debouncer.process('O', 1230, 0.01)).toBeNull();

    // Người dùng nhấc tay/chuyển tiếp ngón (handMovement > 0.08)
    debouncer.process('O', 1300, 0.12);
    // Sau khi ổn định 120ms tiếp theo -> Ghi nhận chữ 'O' thứ hai hợp lệ
    const secondO = debouncer.process('O', 1430, 0.02);
    expect(secondO).not.toBeNull();
    expect(secondO.letter).toBe('O');
  });
});

function buildOpenHand3D(scale = 1.0, offsetX = 0.5, offsetY = 0.6, mirrorX = false) {
  const s = scale * 0.1;
  const xDir = mirrorX ? -1 : 1;
  const raw = [
    [0.0, 0.0, 0.0],
    [-0.4, -0.2, -0.05], [-0.7, -0.5, -0.08], [-1.0, -0.8, -0.10], [-1.2, -1.1, -0.12],
    [-0.5, -1.0, 0.0], [-0.52, -1.5, 0.0], [-0.54, -1.9, 0.0], [-0.56, -2.3, 0.0],
    [-0.15, -1.0, 0.0], [-0.15, -1.55, 0.0], [-0.15, -2.0, 0.0], [-0.15, -2.4, 0.0],
    [0.2, -1.0, 0.0], [0.22, -1.5, 0.0], [0.24, -1.9, 0.0], [0.26, -2.3, 0.0],
    [0.55, -0.95, 0.0], [0.58, -1.35, 0.0], [0.60, -1.65, 0.0], [0.62, -1.95, 0.0]
  ];
  return raw.map(([x, y, z]) => ({
    x: offsetX + xDir * x * s,
    y: offsetY + y * s,
    z: z * s
  }));
}

function buildFistHand3D() {
  const lm = buildOpenHand3D(1.0, 0.5, 0.6, false);
  for (const base of [5, 9, 13, 17]) {
    const mcp = lm[base];
    lm[base + 1] = { x: mcp.x, y: mcp.y - 0.02, z: -0.045 };
    lm[base + 2] = { x: mcp.x, y: mcp.y + 0.02, z: -0.040 };
    lm[base + 3] = { x: mcp.x, y: mcp.y + 0.05, z: -0.015 };
  }
  return lm;
}

describe('Static/Pose-Only Geometry Descriptor (s02_geometry aligned)', () => {
  it('trích xuất 15 góc gập + 4 góc xòe + pháp tuyến đơn vị bất biến tỷ lệ 0.5x–2.0x và bất biến tay trái/phải', () => {
    const refHand = buildOpenHand3D(1.0, 0.5, 0.6, false);
    const halfScale = buildOpenHand3D(0.5, 0.2, 0.8, false);
    const doubleScale = buildOpenHand3D(2.0, 0.8, 0.4, false);
    const leftMirrored = buildOpenHand3D(1.2, 0.3, 0.5, true);

    const dRef = extractHandGeometryDescriptor(refHand, { handedness: 'Right' });
    const dHalf = extractHandGeometryDescriptor(halfScale, { handedness: 'Right' });
    const dDouble = extractHandGeometryDescriptor(doubleScale, { handedness: 'Right' });
    const dLeft = extractHandGeometryDescriptor(leftMirrored, { handedness: 'Left' });

    expect(dRef).not.toBeNull();
    expect(dRef.flexion15).toHaveLength(15);
    expect(dRef.spread4).toHaveLength(4);
    const pNormLen = Math.hypot(...dRef.palmNormal);
    expect(pNormLen).toBeCloseTo(1.0, 5);

    expect(computeStaticPoseSimilarity(dRef, dHalf)).toBeGreaterThanOrEqual(0.999);
    expect(computeStaticPoseSimilarity(dRef, dDouble)).toBeGreaterThanOrEqual(0.999);
    expect(computeStaticPoseSimilarity(dRef, dLeft)).toBeGreaterThanOrEqual(0.999);
  });

  it('phân tách rõ tư thế bàn tay mở (open palm) với nắm tay (fist)', () => {
    const dOpen = extractHandGeometryDescriptor(buildOpenHand3D(), { handedness: 'Right' });
    const dFist = extractHandGeometryDescriptor(buildFistHand3D(), { handedness: 'Right' });

    expect(dOpen.curls5.slice(1).every((c) => c < 0.25)).toBe(true);
    expect(dFist.curls5.slice(1).every((c) => c > 0.60)).toBe(true);
    expect(computeStaticPoseSimilarity(dOpen, dFist)).toBeLessThan(0.65);
  });
});
