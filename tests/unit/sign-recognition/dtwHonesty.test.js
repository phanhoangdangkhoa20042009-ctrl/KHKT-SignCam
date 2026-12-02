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
});
