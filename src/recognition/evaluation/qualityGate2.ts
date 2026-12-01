/**
 * Quality Gate 2: Loss Curve & Per-Class Accuracy Monitoring
 */

import { 
  PerClassMetrics, 
  QualityGate2Result,
  QualityGateThresholds as QT,
  DEFAULT_QUALITY_THRESHOLDS
} from './qualityGates.js';

export class QualityGate2 {
  private thresholds: QT;
  private bestValLoss: number = Infinity;
  private epochsWithoutImprovement: number = 0;
  
  constructor(thresholds: Partial<QT> = {}) {
    this.thresholds = { ...DEFAULT_QUALITY_THRESHOLDS, ...thresholds };
  }
  
  evaluate(
    trainLossCurve: number[],
    valLossCurve: number[],
    perClassMetrics: PerClassMetrics[],
    currentEpoch: number,
    valPerClassMetrics: PerClassMetrics[] | null = null
  ): QualityGate2Result {
    const warnings: string[] = [];
    const currentValLoss = valLossCurve[valLossCurve.length - 1];
    const currentTrainLoss = trainLossCurve[trainLossCurve.length - 1];
    
    const trainAcc = perClassMetrics.length > 0
      ? perClassMetrics.reduce((sum, m) => sum + m.recall, 0) / perClassMetrics.length
      : 0;
    // Gate 2 phai so sanh accuracy TAP VA VAL thật. Neu khong co val metrics thi
    // KHONG duoc gia lap valAcc = trainAcc (truoc day lam cho overfitting luon = 0).
    let overfittingGap = 0;
    if (valPerClassMetrics && valPerClassMetrics.length > 0) {
      const valAcc = valPerClassMetrics.reduce((sum, m) => sum + m.recall, 0) / valPerClassMetrics.length;
      overfittingGap = trainAcc - valAcc;
      if (overfittingGap > this.thresholds.maxOverfittingGap) {
        warnings.push(`Overfitting gap ${overfittingGap.toFixed(3)} exceeds ${this.thresholds.maxOverfittingGap}`);
      }
    } else {
      warnings.push('Thieu val per-class metrics - khong the danh gia overfitting');
    }
    
    if (!Number.isFinite(currentValLoss)) {
      warnings.push('Val loss khong hop le (NaN/Infinity)');
    }
    if (!Number.isFinite(currentTrainLoss)) {
      warnings.push('Train loss khong hop le (NaN/Infinity)');
    }
    
    let valLossImproved = false;
    if (currentValLoss < this.bestValLoss - this.thresholds.minValLossImprovement) {
      this.bestValLoss = currentValLoss;
      this.epochsWithoutImprovement = 0;
      valLossImproved = true;
    } else {
      this.epochsWithoutImprovement++;
    }
    
    const earlyStoppingTriggered = this.epochsWithoutImprovement >= this.thresholds.patienceEpochs;
    if (earlyStoppingTriggered) {
      warnings.push(`Early stopping after ${this.epochsWithoutImprovement} epochs`);
    }
    
    const converged = this.epochsWithoutImprovement > this.thresholds.patienceEpochs * 0.5;
    if (!valLossImproved && this.epochsWithoutImprovement > 0) {
      warnings.push(`Val loss not improved for ${this.epochsWithoutImprovement} epochs`);
    }
    
    return {
      passed: warnings.length === 0,
      trainLossCurve, valLossCurve, perClassAcc: perClassMetrics,
      earlyStoppingTriggered, overfittingGap, converged, warnings
    };
  }
  
  reset() {
    this.bestValLoss = Infinity;
    this.epochsWithoutImprovement = 0;
  }
}