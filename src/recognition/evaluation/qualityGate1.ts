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
  
  computePerClassMetrics(
    confusionMatrix: number[][],
    labels: string[]
  ): PerClassMetrics[] {
    const numClasses = labels.length;
    const metrics: PerClassMetrics[] = [];
    
    for (let i = 0; i < numClasses; i++) {
      const tp = confusionMatrix[i][i];
      const fp = confusionMatrix.reduce((sum, row) => sum + row[i], 0) - tp;
      const fn = confusionMatrix[i].reduce((sum, val) => sum + val, 0) - tp;
      const support = confusionMatrix[i].reduce((sum, val) => sum + val, 0);
      
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0;
      const top1 = support > 0 ? tp / support : 0;
      
      const rowScores = confusionMatrix[i].map((val, idx) => ({label: labels[idx], score: val}));
      rowScores.sort((a, b) => b.score - a.score);
      const top5Correct = rowScores.slice(0, 5).reduce((sum, item) => sum + (item.label === labels[i] ? item.score : 0), 0);
      const top5 = support > 0 ? top5Correct / support : 0;
      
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
    labels: string[]
  ): QualityGate1Result {
    const perClassMetrics = this.computePerClassMetrics(confusionMatrix, labels);
    const balancedAccuracy = perClassMetrics.reduce((sum, m) => sum + m.recall, 0) / labels.length;
    const macroF1 = perClassMetrics.reduce((sum, m) => sum + m.f1, 0) / labels.length;
    
    const totalCorrect = confusionMatrix.reduce((sum, row, i) => sum + row[i], 0);
    const totalSamples = confusionMatrix.reduce((sum, row) => sum + row.reduce((s, v) => s + v, 0), 0);
    const top1Accuracy = totalSamples > 0 ? totalCorrect / totalSamples : 0;
    
    let top5Correct = 0;
    for (let i = 0; i < labels.length; i++) {
      const rowScores = confusionMatrix[i].map((val, idx) => ({label: labels[idx], score: val}));
      rowScores.sort((a, b) => b.score - a.score);
      top5Correct += rowScores.slice(0, 5).reduce((sum, item) => sum + (item.label === labels[i] ? item.score : 0), 0);
    }
    const top5Accuracy = totalSamples > 0 ? top5Correct / totalSamples : 0;
    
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