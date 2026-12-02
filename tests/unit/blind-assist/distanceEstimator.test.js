import { describe, it, expect } from 'vitest';
import { focalPxFromHfov, estimateSizeDistance, estimateGroundDistance, fuseDistances, distanceToZone, medianOf, createDistanceSmoother, calibrateFocalPx, estimateForDetection } from '@/domains/blind-assist/distanceEstimator.js';
describe('distanceEstimator - Khoang cach that Blind', () => {
  it('focal tu HFOV: 640px, 60 do -> khoang 554.26px; HFOV sai tra null', () => {
    expect(focalPxFromHfov(640, 60)).toBeCloseTo(554.26, 1);
    expect(focalPxFromHfov(640, 0)).toBeNull();
    expect(focalPxFromHfov(0, 60)).toBeNull();
  });
  it('kich thuoc: nguoi 1.7m, cao 340px, focal 520 -> 2.6m; du lieu thieu tra null', () => {
    expect(estimateSizeDistance(1.7, 340, 520)).toBeCloseTo(2.6, 5);
    expect(estimateSizeDistance(1.7, 0, 520)).toBeNull();
    expect(estimateSizeDistance(1.7, 340, 0)).toBeNull();
  });
  it('mat dat: camera 1.45m, pitch 20 do, day bbox 0.981 -> quanh 1.5m, sai so duoi 0.3m', () => {
    const d = estimateGroundDistance(0.98125, 480, 1.45, 20, 520);
    expect(d).not.toBeNull();
    expect(Math.abs(d - 1.5)).toBeLessThanOrEqual(0.3);
    expect(estimateGroundDistance(0.5, 480, 1.45, 0, 520)).toBeNull();
    expect(estimateGroundDistance(0.98, 480, null, 20, 520)).toBeNull();
  });
  it('hop nhat: lech nho thi fused 0.6/0.4, lech tren 0.5m thi chi bao zone', () => {
    const f = fuseDistances(1.4, 1.6);
    expect(f.method).toBe('fused');
    expect(f.distanceM).toBeCloseTo(1.52, 5);
    const z = fuseDistances(1.0, 2.0);
    expect(z.method).toBe('zone');
    expect(z.disagreement).toBe(true);
    expect(z.zone).toBe('medium');
    expect(fuseDistances(null, null).method).toBe('none');
  });
  it('zone theo nguong critical 1.1m va warning 2.6m da co', () => {
    expect(distanceToZone(1.0)).toBe('near');
    expect(distanceToZone(1.5)).toBe('medium');
    expect(distanceToZone(3.0)).toBe('far');
    expect(distanceToZone(null)).toBe('unknown');
  });
  it('trung vi va smoother loai nhieu bbox lon bat thuong', () => {
    expect(medianOf([3, 1, 2])).toBe(2);
    expect(medianOf([1, 2, 3, 4])).toBe(2.5);
    const s = createDistanceSmoother(11);
    s.push('person|CENTER', 1.4);
    s.push('person|CENTER', 1.6);
    expect(s.push('person|CENTER', 10)).toBe(1.6);
    expect(s.push('person|CENTER', null)).toBeNull();
  });
  it('hieu chuan focal tu vat mau do bang thuoc: 2.0m, 221px, 1.7m -> 260px', () => {
    expect(calibrateFocalPx({ distanceM: 2.0, pixelHeight: 221, realHeightM: 1.7 })).toBeCloseTo(260, 5);
    expect(calibrateFocalPx({ distanceM: 2.0 })).toBeNull();
  });
  it('estimateForDetection: nguoi cao 442px o 480p, focal 520 -> 2.0m bang phuong phap kich thuoc', () => {
    const det = { label: 'person', box: { y: 0, h: 442 / 480, centerX: 0.5 } };
    const r = estimateForDetection(det, 480, { focalPx: 520 });
    expect(r.method).toBe('size');
    expect(r.distanceM).toBeCloseTo(2.0, 5);
  });
});
