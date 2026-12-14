import { describe, it, expect } from 'vitest';
import { DtwGestureClassifier } from '@/recognition/dtwClassifier.js';
import { getBaselineDataset } from '@/data/defaultDataset.js';
import { PovPipeline } from '@/recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from '@/recognition/pipelines/observerPipeline.js';

describe('DTW honesty - Phase 1 Task 3', () => {
  it('baseline replay phai tra dung label voi distance nho', () => {
    const base = getBaselineDataset('pov');
    const clf = new DtwGestureClassifier({ k: 3, maxAllowedDistance: 2.3, useClustering: true });
    clf.loadDataset(base);
    const sample = base[0];
    const res = clf.predict(sample.sequence);
    expect(res.label).toBe(sample.label);
    expect(res.distance).toBeLessThan(0.5);
    expect(res.confidence).toBeGreaterThanOrEqual(0.65);
  });

  it('chuoi 0 khong duoc tra label tu tin', () => {
    const base = getBaselineDataset('pov');
    const clf = new DtwGestureClassifier({ k: 3, maxAllowedDistance: 2.3, useClustering: true });
    clf.loadDataset(base);
    const zeroSeq = Array.from({ length: 35 }, () => Array(162).fill(0));
    const res = clf.predict(zeroSeq);
    expect(res.label === 'unknown' || res.label === 'none' || res.confidence < 0.65 || res.distance > 2.3).toBe(true);
  });

  it('pipeline chi cho lay lastCompletedSequence 1 lan', () => {
    const base = getBaselineDataset('pov');
    const store = { getSamples: () => base };
    const pov = new PovPipeline(store);
    const obs = new ObserverPipeline(store);
    expect(pov.takeCompletedSequence()).toBeNull();
    expect(obs.takeCompletedSequence()).toBeNull();
    const seq = Array.from({ length: 35 }, () => Array(162).fill(0));
    pov.lastCompletedSequence = seq;
    expect(pov.takeCompletedSequence()).toBe(seq);
    expect(pov.takeCompletedSequence()).toBeNull();
  });

  it('replay chuoi landmark dong (xin_loi) qua PovPipeline phai bat duoc dynamic gesture', () => {
    const base = getBaselineDataset('pov');
    const store = { getSamples: () => base };
    const pov = new PovPipeline(store);

    const makeFist = (wx, wy) => {
      const pts = [{ x: wx, y: wy, z: 0 }];
      const angles = [-0.55, -0.22, 0, 0.22, 0.45];
      const tips = [1.1, 0.85, 0.85, 0.85, 0.85];
      const palm = 0.10;
      for (let f = 0; f < 5; f++) {
        const a = angles[f];
        const tipR = tips[f] * palm;
        const mcpR = f === 0 ? 0.035 : 0.095;
        for (let j = 1; j <= 4; j++) {
          const r = mcpR + (tipR - mcpR) * ((j - 1) / 3);
          pts.push({ x: wx + Math.sin(a) * r, y: wy - Math.cos(a) * r, z: -0.005 * j });
        }
      }
      return pts;
    };

    let ts = 1000;
    const dynamicDetections = [];
    for (let i = 0; i < 25; i++) {
      const p = i / 24;
      const wx = 0.5 + Math.cos(p * Math.PI * 2) * 0.08;
      const wy = 0.55 + Math.sin(p * Math.PI * 2) * 0.08;
      const d = pov.processFrame(null, makeFist(wx, wy), ts, { isWebcamMode: true });
      if (d && d.type === 'dynamic') dynamicDetections.push(d);
      ts += 33;
    }
    for (let i = 0; i < 8; i++) {
      const d = pov.processFrame(null, makeFist(0.58, 0.55), ts, { isWebcamMode: true });
      if (d && d.type === 'dynamic') dynamicDetections.push(d);
      ts += 33;
    }

    expect(dynamicDetections.length).toBeGreaterThanOrEqual(1);
    expect(dynamicDetections[0].label).toBe('xin_loi');
    expect(dynamicDetections[0].confidence).toBeGreaterThanOrEqual(0.65);
  });
});
