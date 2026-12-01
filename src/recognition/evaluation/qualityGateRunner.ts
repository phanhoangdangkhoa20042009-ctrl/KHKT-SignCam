/**
 * Master Quality Gate Runner - Orchestrates all 4 gates
 */

import { 
  SignerIndependentSplit, 
  PerClassMetrics, 
  MediaPipeQualityFlags,
  QualityGateThresholds as QT,
  DEFAULT_QUALITY_THRESHOLDS
} from './qualityGates.js';
import { QualityGate1 } from './qualityGate1.js';
import { QualityGate2 } from './qualityGate2.js';
import { QualityGate3 } from './qualityGate3.js';
import { QualityGate4 } from './qualityGate4.js';

export interface AllGatesParams {
  // Gate 1
  split: SignerIndependentSplit;
  confusionMatrix: number[][];
  labels: string[];
  // Gate 2
  trainLossCurve: number[];
  valLossCurve: number[];
  perClassMetrics: PerClassMetrics[];
  valPerClassMetrics: PerClassMetrics[];
  currentEpoch: number;
  // Gate 3
  mpFlags: MediaPipeQualityFlags[];
  // Gate 4
  dtwMje: number;
  pck: number;
  jerk: number;
  ldlv: number;
  backTranslationBleu: number;
  backTranslationWer: number;
  fid: number;
  diversity: number;
  multimodality: number;
  humanEvaluation?: { naturalness: number; correctness: number; dialect: string; evaluatorId: string };
}

export interface GateResults {
  overallPassed: boolean;
  stoppedAt: number;
  gate1?: { passed: boolean; warnings: string[] };
  gate2?: { passed: boolean; warnings: string[] };
  gate3?: { passed: boolean; warnings: string[] };
  gate4?: { passed: boolean; warnings: string[] };
}

export class QualityGateRunner {
  private gate1: QualityGate1;
  private gate2: QualityGate2;
  private gate3: QualityGate3;
  private gate4: QualityGate4;
  
  constructor(thresholds: Partial<typeof DEFAULT_QUALITY_THRESHOLDS> = {}) {
    // Dung gate da import tinh (static import) - constructor khong the dung 'await'.
    // Gate duoc khoi tao 1 lan va giu nguyen thresholds nguoi dung truyen vao.
    this.gate1 = new QualityGate1(thresholds);
    this.gate2 = new QualityGate2(thresholds);
    this.gate3 = new QualityGate3(thresholds);
    this.gate4 = new QualityGate4(thresholds);
  }
  
  async runAllGates(params: AllGatesParams): Promise<GateResults> {
    const gate1 = this.gate1;
    const gate2 = this.gate2;
    const gate3 = this.gate3;
    const gate4 = this.gate4;
    
    // Gate 1
    const gate1Result = gate1.evaluate(params.split, params.confusionMatrix, params.labels);
    if (!gate1Result.passed) {
      console.warn('[QualityGate1] FAILED:', gate1Result.warnings);
      return { overallPassed: false, stoppedAt: 1, gate1: { passed: false, warnings: gate1Result.warnings } };
    }
    
    // Gate 2
    const gate2Result = gate2.evaluate(
      params.trainLossCurve, params.valLossCurve, params.perClassMetrics, params.currentEpoch,
      params.valPerClassMetrics || null
    );
    if (!gate2Result.passed) {
      console.warn('[QualityGate2] FAILED:', gate2Result.warnings);
      return { 
        overallPassed: false, stoppedAt: 2, 
        gate1: { passed: true, warnings: [] }, 
        gate2: { passed: false, warnings: gate2Result.warnings } 
      };
    }
    
    // Gate 3
    const gate3Result = gate3.evaluate(params.mpFlags);
    if (!gate3Result.passed) {
      console.warn('[QualityGate3] FAILED:', gate3Result.warnings);
      return { 
        overallPassed: false, stoppedAt: 3,
        gate1: { passed: true, warnings: [] },
        gate2: { passed: true, warnings: [] },
        gate3: { passed: false, warnings: gate3Result.warnings }
      };
    }
    
    // Gate 4
    const gate4Result = gate4.evaluate(
      params.dtwMje, params.pck, params.jerk, params.ldlv,
      params.backTranslationBleu, params.backTranslationWer,
      params.fid, params.diversity, params.multimodality,
      params.humanEvaluation
    );
    if (!gate4Result.passed) {
      console.warn('[QualityGate4] FAILED:', gate4Result.warnings);
      return { 
        overallPassed: false, stoppedAt: 4,
        gate1: { passed: true, warnings: [] },
        gate2: { passed: true, warnings: [] },
        gate3: { passed: true, warnings: [] },
        gate4: { passed: false, warnings: gate4Result.warnings }
      };
    }
    
    return { overallPassed: true, stoppedAt: 5, 
      gate1: { passed: true, warnings: [] },
      gate2: { passed: true, warnings: [] },
      gate3: { passed: true, warnings: [] },
      gate4: { passed: true, warnings: [] }
    };
  }
}