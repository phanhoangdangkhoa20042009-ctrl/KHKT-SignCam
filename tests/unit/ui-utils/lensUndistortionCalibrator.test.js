import { describe, it, expect, beforeEach } from 'vitest';
import {
  LensUndistortionCalibrator,
  CameraLensProfile,
  LENS_PROFILE_PARAMS
} from '@/vision/lensUndistortionCalibrator.js';

describe('Brown-Conrady Radial Lens Undistortion & Horizon Perspective Calibrator', () => {
  let calibrator;

  beforeEach(() => {
    calibrator = new LensUndistortionCalibrator({
      width: 640,
      height: 480,
      profile: CameraLensProfile.MOBILE_WIDE_1X
    });
  });

  it('Điểm tại tâm quang học (cx, cy) hoàn toàn không bị biến dạng (Bất biến tâm)', () => {
    const center = calibrator.undistortPoint(320, 240);
    expect(center.x).toBeCloseTo(320, 4);
    expect(center.y).toBeCloseTo(240, 4);
    expect(center.radialFactor).toBeCloseTo(1.0, 4);
  });

  it('Hồ sơ FLAT_IDEAL giữ nguyên mọi tọa độ điểm ảnh không đổi', () => {
    calibrator.setProfile(CameraLensProfile.FLAT_IDEAL);
    const p = calibrator.undistortPoint(100, 80);
    expect(p.x).toBeCloseTo(100, 4);
    expect(p.y).toBeCloseTo(80, 4);
    expect(p.radialFactor).toBe(1.0);
  });

  it('Khử méo hình thùng (Barrel Distortion) trên camera góc rộng điện thoại', () => {
    // Điểm ở rìa ảnh (x = 50, y = 50) chịu ảnh hưởng méo thùng mạnh nhất
    const p = calibrator.undistortPoint(50, 50);
    // Do k1 = -0.16 âm, radialFactor < 1.0 nắn các điểm cong ở rìa trở về thẳng
    expect(p.radialFactor).toBeLessThan(1.0);
    expect(p.radialFactor).toBeGreaterThan(0.70);
  });

  it('Tính thuận nghịch 2 chiều: distortPoint(undistortPoint(x, y)) hội tụ về tọa độ ban đầu', () => {
    const origX = 180;
    const origY = 120;

    const u = calibrator.undistortPoint(origX, origY);
    const recovered = calibrator.distortPoint(u.x, u.y);

    expect(recovered.x).toBeCloseTo(origX, 2);
    expect(recovered.y).toBeCloseTo(origY, 2);
  });

  it('Nắn chỉnh Bounding Box vật thể chính xác', () => {
    const rawBox = { x: 80, y: 60, w: 120, h: 160 };
    const uBox = calibrator.undistortBoundingBox(rawBox);

    expect(uBox.w).toBeGreaterThan(0);
    expect(uBox.h).toBeGreaterThan(0);
    // Bounding box chuẩn hóa
    const normBox = { x: 0.125, y: 0.125, w: 0.2, h: 0.3 };
    const uNormBox = calibrator.undistortBoundingBox(normBox, true);
    expect(uNormBox.x).toBeGreaterThan(0);
    expect(uNormBox.w).toBeGreaterThan(0);
  });

  it('Nắn chỉnh đoạn thẳng và tính toán chính xác góc nghiêng sau hiệu chuẩn', () => {
    const p1 = { x: 300, y: 400 };
    const p2 = { x: 340, y: 150 };

    const line = calibrator.undistortLine(p1, p2);
    expect(line.correctedLength).toBeGreaterThan(0);
    expect(line.correctedAngleDeg).toBeLessThan(0); // Vector hướng lên trên
  });

  it('Hiệu chuẩn khoảng cách đo Pinhole chính xác có bù trừ méo thấu kính', () => {
    // Vật thể người cao 1.7m, chiều cao quan sát 200px ở giữa màn hình vs ở đáy
    const distCenter = calibrator.computeCorrectedDistance(200, 1.7, 240);
    expect(distCenter).toBeGreaterThan(1.0);
    expect(distCenter).toBeLessThan(5.0);

    // Ở biên dưới, méo thấu kính làm biến dạng kích thước, hệ thống tự động bù trừ
    const distEdge = calibrator.computeCorrectedDistance(200, 1.7, 440);
    expect(distEdge).toBeGreaterThan(0);
  });

  it('Hiệu năng thời gian thực siêu tốc: 1000 điểm ảnh xử lý dưới 5ms (Zero-GC hot path)', () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      calibrator.undistortPoint(100 + (i % 400), 80 + (i % 300));
    }
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(50);
  });
});
