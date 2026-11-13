import { describe, it, expect } from 'vitest';
import { MultiPointSmoother, OneEuroFilter } from '@/vision/smoothing.js';
import { SkeletonRenderer } from '@/ui/render/skeletonRenderer.js';
import { HandRoiClahe } from '@/vision/claheEnhancer.js';

describe('MultiPointSmoother & SkeletonRenderer Tracking', () => {
  it('MultiPointSmoother.smooth nhận hai bàn tay và trả về { left, right } hợp lệ', () => {
    const smoother = new MultiPointSmoother();
    const fakeLeft = Array.from({ length: 21 }, () => ({ x: 0.3, y: 0.5, z: 0 }));
    const fakeRight = Array.from({ length: 21 }, () => ({ x: 0.7, y: 0.5, z: 0 }));

    const res = smoother.smooth(fakeLeft, fakeRight, 1000);

    expect(res).toBeDefined();
    expect(res.left).toBeDefined();
    expect(res.left).toHaveLength(21);
    expect(res.right).toBeDefined();
    expect(res.right).toHaveLength(21);
    expect(res.left[0].x).toBeCloseTo(0.3, 2);
    expect(res.right[0].x).toBeCloseTo(0.7, 2);
  });

  it('MultiPointSmoother hỗ trợ kênh đơn lẻ smooth(channelId, points)', () => {
    const smoother = new MultiPointSmoother();
    const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const smoothed = smoother.smooth('test_channel', points);

    expect(Array.isArray(smoothed)).toBe(true);
    expect(smoothed).toHaveLength(21);
  });

  it('SkeletonRenderer khởi tạo và render khung xương không phát sinh lỗi', () => {
    // Giả lập Canvas ảo
    const canvas = {
      width: 640,
      height: 480,
      getContext: () => ({
        clearRect: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        stroke: () => {},
        fill: () => {},
        arc: () => {},
        save: () => {},
        restore: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        fillText: () => {},
        measureText: () => ({ width: 60 }),
        setLineDash: () => {},
        closePath: () => {}
      })
    };

    const renderer = new SkeletonRenderer(canvas);
    const hand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));

    expect(() => {
      renderer.render({
        leftHand: hand,
        rightHand: hand,
        pose: null,
        viewMode: 'pov',
        isMirrored: false
      });
    }).not.toThrow();
  });

  it('OneEuroFilter triệt tiêu rung giật (jitter) hiệu quả khi tín hiệu đứng yên', () => {
    const filter = new OneEuroFilter(60, 0.5, 0.005, 1.0);
    const rawSignals = [];
    const filteredSignals = [];
    for (let i = 0; i < 50; i++) {
      const noise = (Math.sin(i * 1.5) * 0.02);
      const val = 0.5 + noise;
      rawSignals.push(val);
      filteredSignals.push(filter.filter(val, 60));
    }
    const varRaw = rawSignals.reduce((acc, v) => acc + (v - 0.5) ** 2, 0) / rawSignals.length;
    const varFiltered = filteredSignals.slice(20).reduce((acc, v) => acc + (v - 0.5) ** 2, 0) / 30;
    expect(varFiltered).toBeLessThan(varRaw * 0.25);
  });

  it('OneEuroFilter mở rộng tần số cắt khi có gia tốc lớn để giảm độ trễ', () => {
    const filter = new OneEuroFilter(60, 0.5, 0.5, 1.0, 0.05);
    filter.filter(0, 60);
    const step1 = filter.filter(1.0, 60, 50.0);
    expect(step1).toBeGreaterThan(0.3);
  });
});

describe('Task 1.5 (Ý tưởng 5): Cân bằng sáng thích ứng cục bộ Hand-ROI CLAHE', () => {
  it('tăng cường độ tương phản cho vùng ảnh thiếu sáng / ngược sáng', () => {
    const clahe = new HandRoiClahe({ clipLimit: 2.5 });
    const width = 64;
    const height = 64;
    const data = new Uint8ClampedArray(width * height * 4);

    // Tạo ảnh giả lập vùng da tối ngược sáng (r, g, b ~ 30..40)
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 35;     // R
      data[i + 1] = 30; // G
      data[i + 2] = 25; // B
      data[i + 3] = 255;// A
    }

    const res = clahe.enhance({ data, width, height }, { x: 10, y: 10, width: 44, height: 44 });
    expect(res.enhanced).toBe(true);
    expect(res.durationMs).toBeLessThan(15); // Xử lý siêu tốc < 15ms

    // Sau khi cân bằng, các pixel trong ROI được kéo giãn độ sáng
    const sampleIdx = (20 * width + 20) * 4;
    expect(data[sampleIdx]).toBeGreaterThan(35); // Độ sáng tăng lên
  });

  it('xử lý an toàn khi không truyền bbox (tự động bao phủ toàn ảnh)', () => {
    const clahe = new HandRoiClahe();
    const width = 32;
    const height = 32;
    const data = new Uint8ClampedArray(width * height * 4).fill(50);
    const res = clahe.enhance({ data, width, height });
    expect(res.enhanced).toBe(true);
  });
});
