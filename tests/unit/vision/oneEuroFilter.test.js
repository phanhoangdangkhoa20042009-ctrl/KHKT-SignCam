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

  it('REGRESSION: derivative edx theo doi dung van toc thuc va bat bien tinh tien (sua loi xPrev)', () => {
    // Neu dung sai this.xPrev thay vi this.dxPrev, tin hieu dung yen tai x=100
    // se tao ra edx ~ 90+ thay vi 0!
    const fStatic = new OneEuroFilter1D();
    fStatic.filter(100.0, 0);
    for (let i = 1; i <= 10; i++) {
      fStatic.filter(100.0, i * 16.67);
    }
    expect(Math.abs(fStatic.getLastDerivative())).toBeLessThan(1e-9);

    // Hai duong ramp cung van toc v = 2.0/s nhung khac vi tri goc (0.1 vs 50.1)
    // phai cho cung edx va cung do lech tracking (bat bien tinh tien).
    const fA = new OneEuroFilter1D({ minCutoff: 1.8, beta: 12.0, dCutoff: 1.0 });
    const fB = new OneEuroFilter1D({ minCutoff: 1.8, beta: 12.0, dCutoff: 1.0 });
    const v = 2.0;
    let outA = 0;
    let outB = 0;
    for (let i = 0; i <= 30; i++) {
      const tMs = i * 16.67;
      const tSec = tMs / 1000;
      outA = fA.filter(0.1 + v * tSec, tMs);
      outB = fB.filter(50.1 + v * tSec, tMs);
    }
    expect(fA.getLastDerivative()).toBeCloseTo(fB.getLastDerivative(), 4);
    // Steady-state lag makes (x - xPrev)/dt slightly above v=2.0 (~2.53),
    // still tightly bounded and strictly translation-invariant across x0=0.1 vs 50.1
    expect(fA.getLastDerivative()).toBeGreaterThan(1.5);
    expect(fA.getLastDerivative()).toBeLessThan(3.0);
    expect((outB - 50.1)).toBeCloseTo((outA - 0.1), 4);
  });

  it('REGRESSION: buoc nhay nhanh hoi tu >= 90% trong 2 frame (< 35ms @ 60fps) nhung van khu nhieu khi dung yen', () => {
    const f = new OneEuroFilter1D();
    f.filter(0.2, 0);
    const frame1 = f.filter(0.5, 16.67);
    const frame2 = f.filter(0.5, 33.34);

    // Hoi tu >= 90% cua buoc nhay 0.3 trong <= 33.34ms (< 35ms)
    expect((frame1 - 0.2) / 0.3).toBeGreaterThan(0.65);
    expect((frame2 - 0.2) / 0.3).toBeGreaterThanOrEqual(0.90);

    // Nhieu rung nho (+/- 0.005) khi dung yen van duoc khu manh (> 90% giam phuong sai)
    const fRest = new OneEuroFilter1D();
    const raw = [];
    const smooth = [];
    for (let i = 0; i < 60; i++) {
      const val = 0.5 + (i % 2 === 0 ? 0.005 : -0.005);
      raw.push(val);
      smooth.push(fRest.filter(val, i * 16.67));
    }
    expect(variance(smooth.slice(10))).toBeLessThan(variance(raw.slice(10)) * 0.1);
  });

  it('REGRESSION: khoang trong dt > 500ms reset ngay lap tuc (khong ghost-lag khi tay vao lai khung hinh)', () => {
    const f = new OneEuroFilter1D();
    f.filter(0.1, 1000);
    f.filter(0.12, 1016);

    // Tay bien mat 600ms roi xuat hien lai o vi tri moi 0.85 -> snap tuc thi
    const snapped = f.filter(0.85, 1616);
    expect(snapped).toBe(0.85);
    expect(f.getLastDerivative()).toBe(0);

    // Timestamp trung hoac lui khong lam hong bo loc
    expect(f.filter(0.99, 1616)).toBe(0.85);
    expect(f.filter(0.99, 1500)).toBe(0.85);
    // Frame hop le tiep theo van chay binh thuong
    const next = f.filter(0.85, 1633);
    expect(next).toBeCloseTo(0.85, 5);
  });

  it('REGRESSION: HandOneEuroFilter bam kip buoc nhay nhanh toan ban tay trong 2 frame (< 35ms)', () => {
    const hf = new HandOneEuroFilter();
    const makePose = (x) => Array.from({ length: 21 }, (_, i) => ({ x: x + i * 0.002, y: 0.5, z: 0 }));

    hf.filterLandmarks(makePose(0.2), 1000);
    hf.filterLandmarks(makePose(0.5), 1016.67);
    const out2 = hf.filterLandmarks(makePose(0.5), 1033.34);

    // Ca co tay (0) va dau ngon tro (8) deu hoi tu nhanh
    expect((out2[0].x - 0.2) / 0.3).toBeGreaterThan(0.85);
    expect((out2[8].x - (0.2 + 8 * 0.002)) / 0.3).toBeGreaterThan(0.90);
  });
});
