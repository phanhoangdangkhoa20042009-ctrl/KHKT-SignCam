/**
 * Quality Gate 4: Robot 3D Validation (Back-Translation + Motion Quality)
 */

import { 
  QualityGate4Result,
  QualityGateThresholds as QT,
  DEFAULT_QUALITY_THRESHOLDS
} from './qualityGates.js';

export class QualityGate4 {
  private thresholds: QT;
  
  constructor(thresholds: Partial<QT> = {}) {
    this.thresholds = { ...DEFAULT_QUALITY_THRESHOLDS, ...thresholds };
  }
  
  evaluate(
    dtwMje: number, pck: number, jerk: number, ldlv: number,
    backTranslationBleu: number, backTranslationWer: number,
    fid: number, diversity: number, multimodality: number,
    humanEvaluation?: { naturalness: number; correctness: number; dialect: string; evaluatorId: string }
  ): QualityGate4Result {
    const warnings: string[] = [];
    
    if (dtwMje > this.thresholds.maxDtwMje) warnings.push(`DTW-MJE ${dtwMje.toFixed(4)} > ${this.thresholds.maxDtwMje}`);
    if (pck < this.thresholds.minPck) warnings.push(`PCK@${this.thresholds.pckThreshold} ${(pck*100).toFixed(1)}% < ${(this.thresholds.minPck*100).toFixed(1)}%`);
    if (jerk > this.thresholds.maxJerk) warnings.push(`Jerk ${jerk.toFixed(2)} > ${this.thresholds.maxJerk}`);
    if (ldlv > this.thresholds.maxLdlv) warnings.push(`LDLJV ${ldlv.toFixed(2)} > ${this.thresholds.maxLdlv}`);
    if (backTranslationBleu < this.thresholds.minBackTranslationBleu) warnings.push(`BT-BLEU ${backTranslationBleu.toFixed(2)} < ${this.thresholds.minBackTranslationBleu}`);
    if (backTranslationWer > this.thresholds.maxBackTranslationWer) warnings.push(`BT-WER ${backTranslationWer.toFixed(1)}% > ${this.thresholds.maxBackTranslationWer}%`);
    if (fid > this.thresholds.maxFid) warnings.push(`FID ${fid.toFixed(2)} > ${this.thresholds.maxFid}`);
    if (diversity < this.thresholds.minDiversityRatio) warnings.push(`Diversity ${diversity.toFixed(2)} < ${this.thresholds.minDiversityRatio}`);
    if (humanEvaluation && humanEvaluation.naturalness < this.thresholds.minHumanNaturalness) {
      warnings.push(`Naturalness ${humanEvaluation.naturalness}/5 < ${this.thresholds.minHumanNaturalness}`);
    }
    
    return {
      passed: warnings.length === 0,
      dtwMje, pck, pckThreshold: this.thresholds.pckThreshold,
      jerk, ldlv, backTranslationBleu, backTranslationWer,
      fid, diversity, multimodality, humanEvaluation, warnings
    };
  }
}