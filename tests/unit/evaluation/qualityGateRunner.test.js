import { describe, it, expect } from 'vitest';
import { QualityGate4 } from '../../../src/recognition/evaluation/qualityGate4.ts';
import { QualityGateRunner } from '../../../src/recognition/evaluation/qualityGateRunner.ts';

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

function frameFlag(frameIdx) {
  return {
    frameIdx,
    timestamp: frameIdx * 33,
    leftHand: {
      detected: true,
      confidence: 0.9,
      edgeProximity: 0.1,
      clothConfusion: false,
      landmarkStability: 0.95,
      missingFrames: 0
    },
    rightHand: {
      detected: false,
      confidence: 0,
      edgeProximity: 1,
      clothConfusion: false,
      landmarkStability: 0,
      missingFrames: 0
    },
    pose: { detected: true, confidence: 0.9, keyJointsVisible: 6 },
    overallQuality: 0.95
  };
}

const goodSplit = {
  trainSigners: ['s1', 's2'],
  valSigners: ['s3'],
  testSigners: ['s4'],
  signerMetadata: new Map()
};

describe('Quality Gate 4 - Robot 3D Validation', () => {
  it('PASS khi tat ca chi so trong nguong', () => {
    const gate = new QualityGate4();
    const res = gate.evaluate(0.05, 0.95, 10, -5, 40, 10, 10, 0.95, 0.5);
    expect(res.passed).toBe(true);
    expect(res.warnings).toHaveLength(0);
  });

  it('FAIL khi DTW-MJE, PCK, jerk vuot nguong', () => {
    const gate = new QualityGate4();
    const res = gate.evaluate(0.5, 0.5, 100, 5, 5, 80, 100, 0.5, 0.5);
    expect(res.passed).toBe(false);
    expect(res.warnings.length).toBeGreaterThanOrEqual(3);
  });
});

describe('QualityGateRunner', () => {
  const goodParams = {
    split: goodSplit,
    confusionMatrix: [[10, 0], [0, 10]],
    labels: ['a', 'b'],
    trainLossCurve: [1.0, 0.6],
    valLossCurve: [1.2, 0.7],
    perClassMetrics: [metric('a', 1.0), metric('b', 1.0)],
    valPerClassMetrics: [metric('a', 1.0), metric('b', 1.0)],
    currentEpoch: 2,
    mpFlags: [frameFlag(0), frameFlag(1)],
    dtwMje: 0.05,
    pck: 0.95,
    jerk: 10,
    ldlv: -5,
    backTranslationBleu: 40,
    backTranslationWer: 10,
    fid: 10,
    diversity: 0.95,
    multimodality: 0.5
  };

  it('constructor khong nem loi (truoc day dung await trong constructor)', () => {
    expect(() => new QualityGateRunner()).not.toThrow();
  });

  it('PASS toan bo 4 gate khi du lieu tot', async () => {
    const runner = new QualityGateRunner();
    const res = await runner.runAllGates(goodParams);
    expect(res.overallPassed).toBe(true);
    expect(res.stoppedAt).toBe(5);
    expect(res.gate1.passed).toBe(true);
    expect(res.gate4.passed).toBe(true);
  });

  it('DUNG o Gate 1 khi ma tran nhon nhau', async () => {
    const runner = new QualityGateRunner();
    const res = await runner.runAllGates({ ...goodParams, confusionMatrix: [[5, 5], [5, 5]] });
    expect(res.overallPassed).toBe(false);
    expect(res.stoppedAt).toBe(1);
  });

  it('GIU thresholds nguoi dung dat (khong bo qua khi chay)', async () => {
    const runner = new QualityGateRunner({ minBalancedAccuracy: 0.99 });
    const res = await runner.runAllGates({
      ...goodParams,
      confusionMatrix: [[9, 1], [0, 10]]
    });
    expect(res.overallPassed).toBe(false);
    expect(res.stoppedAt).toBe(1);
  });
});
