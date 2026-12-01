import { describe, it, expect } from 'vitest';
import { QualityGate1 } from '../../../src/recognition/evaluation/qualityGate1.ts';
import { QualityGate2 } from '../../../src/recognition/evaluation/qualityGate2.ts';
import { QualityGate3 } from '../../../src/recognition/evaluation/qualityGate3.ts';

function metric(label, recall, support = 10) {
  return {
    label,
    top1: recall,
    top5: 1,
    precision: recall,
    recall,
    f1: recall,
    support,
    confusionWith: new Map()
  };
}

function handFlags(overrides = {}) {
  return {
    detected: true,
    confidence: 0.9,
    edgeProximity: 0.1,
    clothConfusion: false,
    landmarkStability: 0.95,
    missingFrames: 0,
    ...overrides
  };
}

function frameFlag(frameIdx, overrides = {}) {
  return {
    frameIdx,
    timestamp: frameIdx * 33,
    leftHand: handFlags(),
    rightHand: handFlags({ detected: false, confidence: 0, edgeProximity: 1, landmarkStability: 0 }),
    pose: { detected: true, confidence: 0.9, keyJointsVisible: 6 },
    overallQuality: 0.95,
    ...overrides
  };
}

const goodSplit = {
  trainSigners: ['s1', 's2'],
  valSigners: ['s3'],
  testSigners: ['s4'],
  signerMetadata: new Map()
};

describe('Quality Gate 1 - Signer Independent Evaluation', () => {
  it('tinh metric per-class dung cho ma tran nhon nhau', () => {
    const gate = new QualityGate1();
    const metrics = gate.computePerClassMetrics([[10, 0], [0, 10]], ['a', 'b']);
    expect(metrics).toHaveLength(2);
    expect(metrics[0].precision).toBe(1);
    expect(metrics[0].recall).toBe(1);
    expect(metrics[0].f1).toBe(1);
    expect(metrics[0].support).toBe(10);
  });

  it('PASS khi ma tran nhon nhau va split hop le', () => {
    const gate = new QualityGate1();
    const res = gate.evaluate(goodSplit, [[10, 0], [0, 10]], ['a', 'b']);
    expect(res.passed).toBe(true);
    expect(res.balancedAccuracy).toBe(1);
    expect(res.top1Accuracy).toBe(1);
    expect(res.warnings).toHaveLength(0);
  });

  it('FAIL khi classifier nhieu va canh bao nhieu nhat giua 2 lop', () => {
    const gate = new QualityGate1();
    const res = gate.evaluate(goodSplit, [[6, 4], [4, 6]], ['a', 'b']);
    expect(res.passed).toBe(false);
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('phat hien signer bi trung giua cac tap', () => {
    const gate = new QualityGate1();
    const badSplit = { ...goodSplit, valSigners: ['s1'] };
    const res = gate.evaluate(badSplit, [[10, 0], [0, 10]], ['a', 'b']);
    expect(res.passed).toBe(false);
    expect(res.warnings.some((w) => w.includes('Signer overlap'))).toBe(true);
  });

  it('split sinh ra co tinh lap (deterministic) va khong trung signer', () => {
    const gate = new QualityGate1();
    const signers = Array.from({ length: 10 }, (_, i) => `s${i}`);
    const meta = new Map();
    const s1 = gate.createSignerIndependentSplit(signers, meta);
    const s2 = gate.createSignerIndependentSplit(signers, meta);
    expect(s1.testSigners).toEqual(s2.testSigners);
    expect(s1.trainSigners).toEqual(s2.trainSigners);
    expect(s1.trainSigners.length).toBeGreaterThan(0);
    const all = [...s1.trainSigners, ...s1.valSigners, ...s1.testSigners];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('Quality Gate 2 - Loss Curve & Overfitting', () => {
  it('PHAT HIEN overfitting khi val accuracy gap lon', () => {
    const gate = new QualityGate2();
    const res = gate.evaluate(
      [1.0, 0.5],
      [1.1, 0.6],
      [metric('a', 1.0), metric('b', 1.0)],
      2,
      [metric('a', 0.5), metric('b', 0.5)]
    );
    expect(res.overfittingGap).toBeCloseTo(0.5, 5);
    expect(res.passed).toBe(false);
    expect(res.warnings.some((w) => w.includes('Overfitting gap'))).toBe(true);
  });

  it('canh bao khi thieu val metrics (khong gia lap valAcc = trainAcc)', () => {
    const gate = new QualityGate2();
    const res = gate.evaluate([1.0, 0.5], [1.1, 0.6], [metric('a', 1.0)], 2, null);
    expect(res.warnings.some((w) => w.includes('val per-class metrics'))).toBe(true);
    expect(res.passed).toBe(false);
  });

  it('PASS khi train = val va val loss giam dan', () => {
    const gate = new QualityGate2();
    const res = gate.evaluate(
      [1.0, 0.5],
      [1.1, 0.6],
      [metric('a', 1.0), metric('b', 1.0)],
      2,
      [metric('a', 1.0), metric('b', 1.0)]
    );
    expect(res.overfittingGap).toBe(0);
    expect(res.passed).toBe(true);
  });

  it('bat early stopping khi val loss khong giam qua nhieu epoch', () => {
    const gate = new QualityGate2({ patienceEpochs: 2 });
    // Epoch 1: val loss giam -> improved. Epoch 2 + 3: khong giam -> trigger early stop
    gate.evaluate([1.0], [1.0], [metric('a', 1.0)], 1, [metric('a', 1.0)]);
    gate.evaluate([1.0], [1.0], [metric('a', 1.0)], 2, [metric('a', 1.0)]);
    const res = gate.evaluate([1.0], [1.0], [metric('a', 1.0)], 3, [metric('a', 1.0)]);
    expect(res.earlyStoppingTriggered).toBe(true);
    expect(res.passed).toBe(false);
  });
});

describe('Quality Gate 3 - MediaPipe Quality Control', () => {
  it('tinh ty le phat hien tay va danh sach frame loi', () => {
    const gate = new QualityGate3();
    const flags = [
      frameFlag(0),
      frameFlag(1, {
        leftHand: handFlags({ clothConfusion: true }),
        overallQuality: 0.2
      })
    ];
    const res = gate.evaluate(flags);
    expect(res.mpQualityStats.handDetectionRate).toBe(1);
    expect(res.mpQualityStats.clothConfusionRate).toBeCloseTo(0.5, 5);
    expect(res.failedFrames).toContain(1);
    expect(res.passed).toBe(false);
  });

  it('PASS khi moi frame chat luong tot', () => {
    const gate = new QualityGate3();
    const res = gate.evaluate([frameFlag(0), frameFlag(1), frameFlag(2)]);
    expect(res.passed).toBe(true);
    expect(res.warnings).toHaveLength(0);
  });

  it('FAIL khi khong co flag nao', () => {
    const gate = new QualityGate3();
    const res = gate.evaluate([]);
    expect(res.passed).toBe(false);
    expect(res.warnings.length).toBeGreaterThan(0);
  });
});
