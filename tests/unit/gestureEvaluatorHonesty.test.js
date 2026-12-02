import { describe, it, expect, vi } from 'vitest';
import { GestureEvaluator } from '../../src/domains/speech-tutor/gestureEvaluator.js';

// Bai CHIN_FORWARD nam trong nhom 10/24 bai roi nhanh default score=85 cua GestureEvaluator.
const chinLesson = { id: 'honesty_chin', title: 'Bai kiem tra trung thuc', targetRule: { type: 'CHIN_FORWARD', minScore: 76 } };

function makeLandmarks(curled) {
  const pts = [{ x: 0.5, y: 0.85, z: 0 }];
  const bases = [[0.3, 0.66], [0.38, 0.6], [0.5, 0.58], [0.62, 0.6], [0.72, 0.64]];
  for (let f = 0; f < 5; f++) {
    const [bx, by] = bases[f];
    for (let j = 1; j <= 4; j++) {
      if (curled) {
        // Nam dam: ngon gap lai, dau ngon quay xuong gan long ban tay
        pts.push({ x: bx + j * 0.012, y: by - 0.05 + j * 0.035, z: 0 });
      } else {
        pts.push({ x: bx + (f === 0 ? -j * 0.03 : 0), y: by - j * 0.07, z: 0 });
      }
    }
  }
  return pts;
}

describe('GestureEvaluator honesty - Phase 2', () => {
  it('doi chung: khong co tay thi 0 diem va khong qua bai', () => {
    const ev = new GestureEvaluator();
    const res = ev.evaluate(null, chinLesson);
    expect(res.score).toBe(0);
    expect(res.isPassed).toBe(false);
  });

  it('nam dam sai lech cho bai CHIN_FORWARD phai duoi nguong 76, khong duoc 85 mac dinh', () => {
    const ev = new GestureEvaluator();
    const res = ev.evaluate(makeLandmarks(true), chinLesson);
    expect(res.score).toBeLessThan(76);
    expect(res.isPassed).toBe(false);
  });

  it('giu nguyen nam dam 30 frame khong duoc ban onSuccess', () => {
    const ev = new GestureEvaluator();
    ev.onSuccess = vi.fn();
    const fist = makeLandmarks(true);
    for (let i = 0; i < 30; i++) ev.evaluate(fist, chinLesson);
    expect(ev.onSuccess).not.toHaveBeenCalled();
  });
});
