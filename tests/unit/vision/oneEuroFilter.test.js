import { describe, it, expect } from 'vitest';
import {
  OneEuroFilter1D,
  OneEuroFilter2D,
  OneEuroFilter3D,
  HandOneEuroFilter
} from '../../../src/vision/filters/oneEuroFilter.ts';

function variance(arr) {
  const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
  return arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length;
}

describe('One-Euro Filter (temporal smoothing)', () => {
  it('mau dau tien di qua nguyen goc', () => {
    const f = new OneEuroFilter1D();
    expect(f.filter(0.5, 0)).toBe(0.5);
  });

  it('du lieu khong doi -> gia tri khong doi', () => {
    const f = new OneEuroFilter1D();
    f.filter(0.5, 0);
    expect(f.filter(0.5, 16)).toBeCloseTo(0.5, 5);
  });

  it('nhieu dau vao duoc lam muot (bien phong khong nho hon bien nhieu)', () => {
    const f = new OneEuroFilter1D({ minCutoff: 0.5, beta: 0.0 });
    const inputs = [];
    const outputs = [];
    for (let i = 0; i < 60; i++) {
      const noisy = 0.5 + (i % 2 === 0 ? 0.02 : -0.02);
      inputs.push(noisy);
      outputs.push(f.filter(noisy, i * 16));
    }
    expect(variance(outputs)).toBeLessThan(variance(inputs));
  });

  it('reset() dua bo loc ve trang thai dau', () => {
    const f = new OneEuroFilter1D();
    f.filter(1, 0);
    f.reset();
    expect(f.filter(0.25, 100)).toBe(0.25);
  });

  it('bo loc 2D/3D tra ve toa do day du', () => {
    const f2 = new OneEuroFilter2D();
    const r2 = f2.filter(0.4, 0.6, 0);
    expect(r2.x).toBeCloseTo(0.4, 5);
    expect(r2.y).toBeCloseTo(0.6, 5);

    const f3 = new OneEuroFilter3D();
    const r3 = f3.filter(0.4, 0.6, 0.2, 0);
    expect(r3.x).toBeCloseTo(0.4, 5);
    expect(r3.z).toBeCloseTo(0.2, 5);
  });

  it('HandOneEuroFilter loc duoc 21 landmark va giu nguyen do dai', () => {
    const f = new HandOneEuroFilter();
    const lm = Array.from({ length: 21 }, (_, i) => ({ x: i * 0.01, y: 0.5, z: 0 }));
    const out = f.filterLandmarks(lm, 1000);
    expect(out).toHaveLength(21);
    expect(out[0].x).toBeCloseTo(lm[0].x, 5);
    out.forEach((p, i) => expect(p.y).toBeCloseTo(lm[i].y, 5));
  });

  it('HandOneEuroFilter tra ve nguyen input khi khong du 21 diem', () => {
    const f = new HandOneEuroFilter();
    const lm = [{ x: 0.1, y: 0.2 }];
    expect(f.filterLandmarks(lm, 1000)).toBe(lm);
  });

  it('setConfig() ap dung cho ca 2 nhom (canh tay + ngon tay)', () => {
    const f = new HandOneEuroFilter();
    f.setConfig({ minCutoff: 0.2, beta: 0.001 }, { minCutoff: 3.0, beta: 0.03 });
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const out = f.filterLandmarks(lm, 1000);
    expect(out).toHaveLength(21);
  });
});
