import { describe, it, expect, beforeEach } from 'vitest';
import { OpticalExpansionTracker } from '@/blind/opticalExpansion.js';

describe('OpticalExpansionTracker (Lee Tau Hypothesis Looming & TTC)', () => {
  let tracker;

  beforeEach(() => {
    tracker = new OpticalExpansionTracker({
      historySize: 8,
      criticalTtcSec: 1.5,
      warningTtcSec: 3.0,
      minExpansionRate: 0.04
    });
  });

  it('Trả về SAFE và ttcSeconds null khi chưa đủ 4 frames', () => {
    const res1 = tracker.updateTrack('car_1', { x: 0.4, y: 0.4, w: 0.1, h: 0.1 }, 1000);
    expect(res1.ttcSeconds).toBeNull();
    expect(res1.isLooming).toBe(false);
    expect(res1.threatLevel).toBe('SAFE');

    const res2 = tracker.updateTrack('car_1', { x: 0.4, y: 0.4, w: 0.11, h: 0.11 }, 1033);
    expect(res2.ttcSeconds).toBeNull();
  });

  it('Tính toán chính xác Time-to-Collision (TTC) và báo động nguy hiểm khi vật thể phóng nhanh', () => {
    // Mô phỏng vật thể phóng nhanh về phía camera:
    // r(t) = w = 0.10 + 0.15 * t (giãn nở tuyến tính với dr/dt = 0.15/giây)
    // Tại t = 1.0s, r = 0.25, TTC lý thuyết = r / (dr/dt) = 0.25 / 0.15 = 1.67s
    let lastRes = null;
    for (let i = 0; i < 6; i++) {
      const tSec = i * 0.05; // 50ms mỗi frame
      const r = 0.10 + 0.15 * tSec;
      lastRes = tracker.updateTrack('bike_1', { x: 0.5, y: 0.5, w: r, h: r }, 1000 + i * 50);
    }

    expect(lastRes.isLooming).toBe(true);
    expect(lastRes.ttcSeconds).not.toBeNull();
    // TTC khoảng 0.7s - 2.5s (nguy cơ va chạm cận kề)
    expect(lastRes.ttcSeconds).toBeGreaterThan(0.5);
    expect(lastRes.ttcSeconds).toBeLessThan(3.0);
    expect(['WARNING', 'CRITICAL']).toContain(lastRes.threatLevel);
  });

  it('Báo động CRITICAL khi TTC < 1.5s', () => {
    // Tốc độ giãn nở cực nhanh dr/dt = 0.40/s
    let lastRes = null;
    for (let i = 0; i < 6; i++) {
      const tSec = i * 0.05;
      const r = 0.10 + 0.40 * tSec;
      lastRes = tracker.updateTrack('runner_1', { x: 0.5, y: 0.5, w: r, h: r }, 1000 + i * 50);
    }

    expect(lastRes.isLooming).toBe(true);
    expect(lastRes.threatLevel).toBe('CRITICAL');
    expect(lastRes.ttcSeconds).toBeLessThanOrEqual(1.5);
  });

  it('Kháng hoàn toàn số âm khi vật thể đang lùi xa dần (Retreating)', () => {
    // Kích thước thu nhỏ dần: r(t) = 0.30 - 0.05 * t
    let lastRes = null;
    for (let i = 0; i < 6; i++) {
      const tSec = i * 0.05;
      const r = 0.30 - 0.05 * tSec;
      lastRes = tracker.updateTrack('car_leaving', { x: 0.5, y: 0.5, w: r, h: r }, 1000 + i * 50);
    }

    expect(lastRes.isLooming).toBe(false);
    expect(lastRes.ttcSeconds).toBeNull();
    expect(lastRes.threatLevel).toBe('SAFE');
  });

  it('Xử lý an toàn khi box rỗng hoặc kích thước <= 0', () => {
    const res = tracker.updateTrack('invalid', { x: 0, y: 0, w: 0, h: 0 }, 1000);
    expect(res.ttcSeconds).toBeNull();
    expect(res.isLooming).toBe(false);
  });
});
