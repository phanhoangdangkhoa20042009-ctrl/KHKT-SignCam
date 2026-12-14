/**
 * Quality Gate 1: Signer-Independent Evaluation
 */

import { 
  SignerIndependentSplit, 
  PerClassMetrics, 
  QualityGate1Result,
  QualityGateThresholds as QT,
  DEFAULT_QUALITY_THRESHOLDS
} from './qualityGates.js';

export interface SampleTop5Input {
  trueLabel: number | string;
  top5Correct?: boolean;
  scores?: number[] | Float32Array;
  topKLabels?: Array<number | string>;
}

export interface Gate1Top5Options {
  samples?: SampleTop5Input[];
  perClassTop5Correct?: number[];
  k?: number;
}

function isSampleInTopK(
  sample: SampleTop5Input,
  trueIdx: number,
  labels: string[],
  k: number
): boolean {
  if (typeof sample.top5Correct === 'boolean') {
    return sample.top5Correct;
  }

  const numClasses = labels.length;
  const effectiveK = Math.max(1, Math.min(k, numClasses));

  if (sample.scores && sample.scores.length === numClasses) {
    const ranked = Array.from({ length: numClasses }, (_, idx) => {
      const raw = sample.scores![idx];
      return { idx, score: Number.isFinite(raw) ? raw : -Infinity };
    });
    ranked.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));
    for (let r = 0; r < effectiveK; r++) {
      if (ranked[r].idx === trueIdx) {
        return true;
      }
    }
    return false;
  }

  if (Array.isArray(sample.topKLabels)) {
    const trueLabelStr = labels[trueIdx];
    const limit = Math.min(k, sample.topKLabels.length);
    for (let r = 0; r < limit; r++) {
      const candidate = sample.topKLabels[r];
      if (candidate === trueIdx || candidate === trueLabelStr) {
        return true;
      }
    }
    return false;
  }

  return false;
}

export class QualityGate1 {
  private thresholds: QT;
  
  constructor(thresholds: Partial<QT> = {}) {
    this.thresholds = { ...DEFAULT_QUALITY_THRESHOLDS, ...thresholds };
  }
  
  createSignerIndependentSplit(
    allSigners: string[],
    signerMetadata: Map<string, {dialect: string, videos: number, glossCoverage: number}>,
    testRatio: number = 0.2,
    seed: number = 20260101
  ): SignerIndependentSplit {
    // Shuffle DETERMINISTIC (seeded PRNG) - Math.random() lam tach lap khong kiem chung duoc.
    const shuffled = [...allSigners];
    let state = seed >>> 0;
    const rand = () => {
      state += 0x6D2B79F5;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const total = shuffled.length;
    const testCount = total > 0 ? Math.max(1, Math.floor(total * testRatio)) : 0;
    const valCount = total > testCount ? Math.max(1, Math.floor(total * 0.1)) : 0;
    
    return {
      trainSigners: shuffled.slice(testCount + valCount),
      valSigners: shuffled.slice(testCount, testCount + valCount),
      testSigners: shuffled.slice(0, testCount),
      signerMetadata
    };
  }

  private _aggregateTop5(
    confusionMatrix: number[][],
    labels: string[],
    top5Options?: Gate1Top5Options
  ): { perClassTop5: number[]; overallTop5: number } {
    const numClasses = labels.length;
    const labelToIdx = new Map<string, number>();
    for (let i = 0; i < numClasses; i++) {
      labelToIdx.set(labels[i], i);
    }

    if (top5Options?.samples && top5Options.samples.length > 0) {
      const k = Math.max(1, top5Options.k ?? 5);
      const classCorrect = new Array<number>(numClasses).fill(0);
      const classTotal = new Array<number>(numClasses).fill(0);
      let totalCorrect = 0;
      let totalCount = 0;

      for (const sample of top5Options.samples) {
        const trueIdx = typeof sample.trueLabel === 'number'
          ? sample.trueLabel
          : (labelToIdx.get(sample.trueLabel) ?? -1);
        if (trueIdx < 0 || trueIdx >= numClasses) {
          continue;
        }
        const hit = isSampleInTopK(sample, trueIdx, labels, k);
        classTotal[trueIdx]++;
        totalCount++;
        if (hit) {
          classCorrect[trueIdx]++;
          totalCorrect++;
        }
      }

      const perClassTop5 = Array.from({ length: numClasses }, (_, i) => {
        if (classTotal[i] > 0) {
          return classCorrect[i] / classTotal[i];
        }
        const support = confusionMatrix[i].reduce((sum, val) => sum + val, 0);
        return support > 0 ? confusionMatrix[i][i] / support : 0;
      });
      const overallTop5 = totalCount > 0 ? totalCorrect / totalCount : 0;
      return { perClassTop5, overallTop5 };
    }

    if (top5Options?.perClassTop5Correct && top5Options.perClassTop5Correct.length === numClasses) {
      let totalCorrect = 0;
      let totalSamples = 0;
      const perClassTop5 = Array.from({ length: numClasses }, (_, i) => {
        const support = confusionMatrix[i].reduce((sum, val) => sum + val, 0);
        totalSamples += support;
        const clamped = Math.max(0, Math.min(support, top5Options.perClassTop5Correct![i] || 0));
        totalCorrect += clamped;
        return support > 0 ? clamped / support : 0;
      });
      const overallTop5 = totalSamples > 0 ? totalCorrect / totalSamples : 0;
      return { perClassTop5, overallTop5 };
    }

    // Without per-sample probability scores or explicit top-5 flags, a Top-1 confusion matrix
    // does not contain rank-2..5 information; use exact conservative lower bound (top1).
    let totalTop1Correct = 0;
    let totalSamples = 0;
    const perClassTop5 = Array.from({ length: numClasses }, (_, i) => {
      const tp = confusionMatrix[i][i];
      const support = confusionMatrix[i].reduce((sum, val) => sum + val, 0);
      totalTop1Correct += tp;
      totalSamples += support;
      return support > 0 ? tp / support : 0;
    });
    const overallTop5 = totalSamples > 0 ? totalTop1Correct / totalSamples : 0;
    return { perClassTop5, overallTop5 };
  }
  
  computePerClassMetrics(
    confusionMatrix: number[][],
    labels: string[],
    top5Options?: Gate1Top5Options
  ): PerClassMetrics[] {
    const numClasses = labels.length;
    const metrics: PerClassMetrics[] = [];
    const { perClassTop5 } = this._aggregateTop5(confusionMatrix, labels, top5Options);
    
    for (let i = 0; i < numClasses; i++) {
      const tp = confusionMatrix[i][i];
      const fp = confusionMatrix.reduce((sum, row) => sum + row[i], 0) - tp;
      const fn = confusionMatrix[i].reduce((sum, val) => sum + val, 0) - tp;
      const support = confusionMatrix[i].reduce((sum, val) => sum + val, 0);
      
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0;
      const top1 = support > 0 ? tp / support : 0;
      const top5 = perClassTop5[i];
      
      const confusionWith = new Map<string, number>();
      for (let j = 0; j < numClasses; j++) {
        if (i !== j && confusionMatrix[i][j] > 0) {
          confusionWith.set(labels[j], confusionMatrix[i][j]);
        }
      }
      
      metrics.push({ label: labels[i], top1, top5, precision, recall, f1, support, confusionWith });
    }
    return metrics;
  }
  
  evaluate(
    split: SignerIndependentSplit,
    confusionMatrix: number[][],
    labels: string[],
    top5Options?: Gate1Top5Options
  ): QualityGate1Result {
    const perClassMetrics = this.computePerClassMetrics(confusionMatrix, labels, top5Options);
    const balancedAccuracy = labels.length > 0
      ? perClassMetrics.reduce((sum, m) => sum + m.recall, 0) / labels.length
      : 0;
    const macroF1 = labels.length > 0
      ? perClassMetrics.reduce((sum, m) => sum + m.f1, 0) / labels.length
      : 0;
    
    const totalCorrect = confusionMatrix.reduce((sum, row, i) => sum + row[i], 0);
    const totalSamples = confusionMatrix.reduce((sum, row) => sum + row.reduce((s, v) => s + v, 0), 0);
    const top1Accuracy = totalSamples > 0 ? totalCorrect / totalSamples : 0;
    const { overallTop5: top5Accuracy } = this._aggregateTop5(confusionMatrix, labels, top5Options);
    
    const warnings: string[] = [];
    // Split phai thuc su "signer-independent": khong signer nao xuat hien o ca 2 tap
    const splitSets: Array<[string, string[]]> = [
      ['train', split.trainSigners || []],
      ['val', split.valSigners || []],
      ['test', split.testSigners || []]
    ];
    for (let i = 0; i < splitSets.length; i++) {
      for (let j = i + 1; j < splitSets.length; j++) {
        const overlap = splitSets[i][1].filter((s) => splitSets[j][1].includes(s));
        if (overlap.length > 0) {
          warnings.push(`Signer overlap giua ${splitSets[i][0]} va ${splitSets[j][0]}: ${overlap.join(', ')}`);
        }
      }
    }
    if (!split.trainSigners || split.trainSigners.length === 0) {
      warnings.push('Tap train rong - khong the danh gia cross-signer');
    }
    if (balancedAccuracy < this.thresholds.minBalancedAccuracy) {
      warnings.push(`Balanced accuracy ${balancedAccuracy.toFixed(3)} below ${this.thresholds.minBalancedAccuracy}`);
    }
    if (macroF1 < this.thresholds.minMacroF1) {
      warnings.push(`Macro F1 ${macroF1.toFixed(3)} below ${this.thresholds.minMacroF1}`);
    }
    if (top1Accuracy < this.thresholds.minTop1Accuracy) {
      warnings.push(`Top-1 accuracy ${top1Accuracy.toFixed(3)} below ${this.thresholds.minTop1Accuracy}`);
    }
    if (top5Accuracy < this.thresholds.minTop5Accuracy) {
      warnings.push(`Top-5 accuracy ${top5Accuracy.toFixed(3)} below ${this.thresholds.minTop5Accuracy}`);
    }
    
    for (const m of perClassMetrics) {
      if (m.support <= 0) continue;
      for (const [confusedLabel, count] of m.confusionWith) {
        const rate = count / m.support;
        if (rate > this.thresholds.maxConfusionPairRate) {
          warnings.push(`High confusion: ${m.label} -> ${confusedLabel} (${(rate*100).toFixed(1)}%)`);
        }
      }
    }
    
    return {
      passed: warnings.length === 0,
      signerIndependentSplit: split,
      perClassMetrics,
      balancedAccuracy,
      macroF1,
      confusionMatrix,
      top1Accuracy,
      top5Accuracy,
      warnings
    };
  }
}