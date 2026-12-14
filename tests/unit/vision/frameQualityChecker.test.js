import { describe, it, expect } from 'vitest';
import { FrameQualityChecker } from '../../../src/vision/filters/frameQualityChecker.ts';

/**
 * Tao 21 landmark MediaPipe gia lap.
 * Thu tu: 0 = cuoi tay, 1-4 = cai, 5-8 = tro, 9-12 = giua, 13-16 = ap, 17-20 = ut.
 */
function makeHand({ x = 0.5, y = 0.5, scale = 1, curl = 0 } = {}) {
  const lm = [{ x, y, z: 0 }];
  for (let f = 0; f < 5; f++) {
    const bx = x + (f - 2) * 0.035 * scale;
    const by = y - 0.09 * scale;
    lm.push({ x: bx, y: by, z: 0 });
    lm.push({ x: bx, y: by - 0.04 * scale, z: 0 });
    lm.push({ x: bx, y: by - 0.07 * scale, z: 0 });
    // TIP: curl > 0.5 -> tip gan MCP (nam tay), curl = 0 -> xoe thang
    const tipY = curl > 0.5 ? by + 0.03 * scale : by - 0.10 * scale;
    lm.push({ x: bx, y: tipY, z: 0 });
  }
  return lm;
}

describe('FrameQualityChecker (Quality Gate 3)', () => {
  it('tay o giua khung hinh KHONG bi coi la sat mep', () => {
    const checker = new FrameQualityChecker();
    const flags = checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    expect(flags.leftHand.detected).toBe(true);
    expect(flags.leftHand.edgeProximity).toBeLessThan(0.2);
  });

  it('tay ap sat mep khung hinh bi danh dau edgeProximity cao', () => {
    const checker = new FrameQualityChecker();
    const flags = checker.checkFrame(0, 1000, makeHand({ x: 0.01, y: 0.5 }), null, null, 640, 480);
    expect(flags.leftHand.edgeProximity).toBeGreaterThan(0.8);
  });

  it('nam tay hop le KHONG bi coi la vai che', () => {
    const checker = new FrameQualityChecker();
    const flags = checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5, curl: 1 }), null, null, 640, 480);
    expect(flags.leftHand.detected).toBe(true);
    expect(flags.leftHand.clothConfusion).toBe(false);
  });

  it('landmark co lai sat nhau (vai che) bi coi la cloth confusion', () => {
    const checker = new FrameQualityChecker();
    const flags = checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5, scale: 0.05, curl: 1 }), null, null, 640, 480);
    expect(flags.leftHand.clothConfusion).toBe(true);
  });

  it('overallQuality chi tinh tren tay thuc su phat hien (1 tay van > 0)', () => {
    const checker = new FrameQualityChecker();
    const flags = checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    expect(flags.overallQuality).toBeGreaterThan(0);
  });

  it('khong co tay -> overallQuality = 0 va missingFrames tang dan', () => {
    const checker = new FrameQualityChecker();
    checker.checkFrame(0, 1000, null, null, null, 640, 480);
    const flags = checker.checkFrame(1, 1033, null, null, null, 640, 480);
    expect(flags.leftHand.detected).toBe(false);
    expect(flags.leftHand.missingFrames).toBe(2);
    expect(flags.overallQuality).toBe(0);
  });

  it('chuyen dong deu huong van giu stability cao (khong loai ky hieu nhanh)', () => {
    const checker = new FrameQualityChecker();
    checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    const flags = checker.checkFrame(1, 1033, makeHand({ x: 0.52, y: 0.5 }), null, null, 640, 480);
    expect(flags.leftHand.landmarkStability).toBeLessThan(1);
    expect(flags.leftHand.landmarkStability).toBeGreaterThan(0);
  });

  it('CALIBRATION: cu chay nhanh deu huong (0.04/frame) van duoc phep', () => {
    const checker = new FrameQualityChecker();
    checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    const flags = checker.checkFrame(1, 1033, makeHand({ x: 0.54, y: 0.5 }), null, null, 640, 480);
    // consistency = 1 (net ~ path), noiseRatio = 0.8 -> stability = 0.6
    expect(flags.leftHand.landmarkStability).toBeGreaterThanOrEqual(0.35);
    expect(flags.leftHand.landmarkStability).toBeGreaterThan(0.5);
  });

  it('CALIBRATION: tay rung dao huong -> stability thap (bi Quality Gate 3 chan)', () => {
    const checker = new FrameQualityChecker();
    checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    checker.checkFrame(1, 1033, makeHand({ x: 0.52, y: 0.5 }), null, null, 640, 480);
    checker.checkFrame(2, 1066, makeHand({ x: 0.48, y: 0.5 }), null, null, 640, 480);
    const flags = checker.checkFrame(3, 1099, makeHand({ x: 0.52, y: 0.5 }), null, null, 640, 480);
    // Rung don: net ~ 0 -> consistency thap -> stability < 0.35 (nguong chan trong main.js)
    expect(flags.leftHand.landmarkStability).toBeLessThan(0.35);
  });

  it('CALIBRATION: tay dung yen -> stability = 1', () => {
    const checker = new FrameQualityChecker();
    checker.checkFrame(0, 1000, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    const flags = checker.checkFrame(1, 1033, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    expect(flags.leftHand.landmarkStability).toBe(1);
  });

  it('reset() xoa lich su va bo dem missing frame', () => {
    const checker = new FrameQualityChecker();
    checker.checkFrame(0, 1000, null, null, null, 640, 480);
    checker.reset();
    const flags = checker.checkFrame(1, 1033, makeHand({ x: 0.5, y: 0.5 }), null, null, 640, 480);
    expect(flags.leftHand.missingFrames).toBe(0);
    expect(flags.leftHand.landmarkStability).toBe(1);
  });

  it('pose khong co visibility mac dinh duoc coi la nhin thay', () => {
    const checker = new FrameQualityChecker();
    const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const flags = checker.checkFrame(0, 1000, null, null, pose, 640, 480);
    expect(flags.pose.detected).toBe(true);
    expect(flags.pose.keyJointsVisible).toBe(6);
  });

  it('checkFrame tra ve dung frameIdx/timestamp de Gate 3 loc frame loi', () => {
    const checker = new FrameQualityChecker();
    const flags = checker.checkFrame(42, 12345, makeHand(), null, null, 640, 480);
    expect(flags.frameIdx).toBe(42);
    expect(flags.timestamp).toBe(12345);
  });

  it('REGRESSION: tay vao lai khung hinh sau khoang trong > 400ms khong bi so sanh voi vi tri cu', () => {
    const checker = new FrameQualityChecker();
    checker.checkFrame(0, 1000, makeHand({ x: 0.15, y: 0.5 }), null, null, 640, 480);
    // Tay roi khung hinh > 400ms
    checker.checkFrame(1, 1200, null, null, null, 640, 480);
    // Tay xuat hien lai o vi tri moi (0.75, 0.5) luc t = 1600ms
    const flags = checker.checkFrame(2, 1600, makeHand({ x: 0.75, y: 0.5 }), null, null, 640, 480);
    expect(flags.leftHand.detected).toBe(true);
    expect(flags.leftHand.landmarkStability).toBe(1);
    expect(flags.overallQuality).toBe(1);
  });
});
