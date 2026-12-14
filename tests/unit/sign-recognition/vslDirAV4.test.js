import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { extractObserverFrameVector } from '@/recognition/features/observerFeatures.js';
import { extractPovFrameVector } from '@/recognition/features/povFeatures.js';
import {
  POV_HAT_PITCH_RANGE_DEG,
  clampPovPitchDeg,
  observerToPovTransform,
  povToObserverFrameVector162
} from '@/recognition/features/viewpointTransform.js';
import { DtwGestureClassifier, FEATURE_LAYOUTS } from '@/recognition/dtwClassifier.js';
import { DecisionGate } from '@/recognition/decisionGate.js';
import { ObserverPipeline, fuseDtwAndSignNet } from '@/recognition/pipelines/observerPipeline.js';
import { PovPipeline } from '@/recognition/pipelines/povPipeline.js';
import {
  SignNetInference,
  DEFAULT_CLEAN_MODEL_PATH,
  DEFAULT_CLEAN_MANIFEST_PATH,
  VSL_36_LABELS,
  deriveManifestPath
} from '@/domains/sign-recognition/signNetInference.js';
import { DatasetStore, CLEAN_VSL_TEMPLATES_URL, parseCleanVslTemplatesPayload } from '@/data/datasetStore.js';
import { FrameQualityChecker } from '@/vision/filters/frameQualityChecker.ts';

function makeHand(wx = 0.5, wy = 0.55, wz = -0.04, scale = 0.09) {
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: wz, visibility: 0.99 };
  for (let f = 0; f < 5; f++) {
    const fx = wx + (f - 2) * 0.025 * (scale / 0.09);
    const baseY = wy - scale;
    pts[1 + f * 4] = { x: fx, y: baseY, z: wz, visibility: 0.99 };
    pts[2 + f * 4] = { x: fx, y: baseY - 0.03 * (scale / 0.09), z: wz, visibility: 0.99 };
    pts[3 + f * 4] = { x: fx, y: baseY - 0.06 * (scale / 0.09), z: wz, visibility: 0.99 };
    pts[4 + f * 4] = { x: fx, y: baseY - 0.09 * (scale / 0.09), z: wz, visibility: 0.99 };
  }
  return pts;
}

function makePose(lw, rw) {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.35, z: 0.05, visibility: 0.99 }));
  pose[11] = { x: 0.59, y: 0.48, z: 0.05, visibility: 0.99 };
  pose[12] = { x: 0.41, y: 0.48, z: 0.05, visibility: 0.99 };
  pose[13] = { x: 0.63, y: 0.62, z: 0.02, visibility: 0.99 };
  pose[14] = { x: 0.37, y: 0.62, z: 0.02, visibility: 0.99 };
  pose[15] = lw ? { ...lw, visibility: 0.99 } : { x: 0.60, y: 0.85, z: 0.0, visibility: 0.99 };
  pose[16] = rw ? { ...rw, visibility: 0.99 } : { x: 0.40, y: 0.85, z: 0.0, visibility: 0.99 };
  return pose;
}

describe('VSL v4 Phase 1 — Chiều A (M1/M2/M4/M5, Clean Templates, Ensemble, POV 30-70° & Gate 3)', () => {
  it('M1: observerFeatures does NOT silently mirror left_only when isLeftHanded=false (Python parity)', () => {
    const leftHand = makeHand(0.62, 0.50, -0.05);
    const pose = makePose(leftHand[0], null);

    const vec = extractObserverFrameVector(pose, leftHand, null, { isLeftHanded: false });
    expect(vec).toHaveLength(162);
    // Native Left hand & Left arm preserved; Right hand remains 0
    expect(vec[0]).toBe(1.0);
    expect(vec[88]).toBe(1.0);
    expect(vec[157]).toBe(0);
    // Explicit left-handed mode still mirrors Left -> Right
    const mirrored = extractObserverFrameVector(pose, leftHand, null, { isLeftHanded: true });
    expect(mirrored[88]).toBe(0);
    expect(mirrored[157]).toBe(1.0);
  });

  it('M4: SignNetInference defaults to clean 36-class signnet_vsl_int8.onnx + manifest & exposes topK (k=5)', async () => {
    const net = new SignNetInference();
    expect(net.modelPath).toBe(DEFAULT_CLEAN_MODEL_PATH);
    expect(net.manifestPath).toBe(DEFAULT_CLEAN_MANIFEST_PATH);
    expect(net.numClasses).toBe(36);
    expect(net.labels).toEqual(VSL_36_LABELS);
    expect(net.supportsPovView()).toBe(true);
    expect(deriveManifestPath('/models/signnet_vsl_int8.onnx')).toBe('/models/signnet_vsl_manifest.json');
    expect(deriveManifestPath('/models/signnet_vsl_fp32.onnx')).toBe('/models/signnet_vsl_manifest.json');

    const logits = new Float32Array(36).fill(-1.0);
    logits[5] = 4.2;  // chao_moi_nguoi
    logits[15] = 3.1; // giup_do
    logits[28] = 2.4; // tam_biet
    logits[35] = 1.9; // vui_mung
    logits[1] = 1.5;  // banh_mi

    net.session = {
      inputNames: ['landmarks'],
      run: vi.fn().mockResolvedValue({ logits: { data: logits } })
    };

    const seq = Array.from({ length: 35 }, () => new Float32Array(162));
    const res = await net.predict(seq);
    expect(res.label).toBe('chao_moi_nguoi');
    expect(res.topK).toHaveLength(5);
    expect(res.topCandidates).toHaveLength(5);
    expect(res.topK.map(c => c.label)).toEqual([
      'chao_moi_nguoi',
      'giup_do',
      'tam_biet',
      'vui_mung',
      'banh_mi'
    ]);
    expect(res.topK[0].confidence).toBeCloseTo(res.confidence, 4);
    expect(res.topK[0].score).toBeCloseTo(res.confidence, 4);
  });

  it('M5: ObserverPipeline sets featureLayout="observer" and DatasetStore loads clean train-only templates (never corrupted VOYA)', async () => {
    const cleanPayload = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public', 'models', 'vsl_clean_templates.json'), 'utf8')
    );

    const obsStore = new DatasetStore('test_v4_observer');
    const povStore = new DatasetStore('test_v4_pov');

    // Refuses corrupted legacy real_vsl_templates.json
    const rejectedUrl = await obsStore.loadRealVslTemplates('observer', { url: '/models/real_vsl_templates.json' });
    expect(rejectedUrl.loaded).toBe(false);
    const rejectedVoya = parseCleanVslTemplatesPayload({
      metadata: { total_classes: 161, algorithm: 'Sakoe-Chiba DTW Barycenter Averaging (DBA)' },
      templates: []
    }, 'observer');
    expect(rejectedVoya).toHaveLength(0);

    // Loads clean observer & pov sets cleanly separated
    const obsRes = await obsStore.loadRealVslTemplates('observer', { payload: cleanPayload });
    const povRes = await povStore.loadRealVslTemplates('pov', { payload: cleanPayload });
    expect(CLEAN_VSL_TEMPLATES_URL).toBe('/models/vsl_clean_templates.json');
    expect(obsRes.loaded).toBe(true);
    expect(obsRes.count).toBe(cleanPayload.observer.length);
    expect(povRes.loaded).toBe(true);
    expect(povRes.count).toBe(cleanPayload.pov.length);

    // Also supports flat `{ templates: [...] }` schema gracefully
    const flatParsed = parseCleanVslTemplatesPayload({ templates: cleanPayload.observer.slice(0, 2) }, 'observer');
    expect(flatParsed).toHaveLength(2);
    expect(flatParsed[0].isRealVsl).toBe(true);
    expect(flatParsed[0].isSynthetic).toBe(false);

    // ObserverPipeline wires featureLayout='observer' and prioritizes real templates over synthetic
    const obsPipe = new ObserverPipeline(obsStore);
    expect(obsPipe.classifier.featureLayout).toBe(FEATURE_LAYOUTS.OBSERVER);
    expect(obsPipe.classifier.hasRealTemplates).toBe(true);

    const realSample = cleanPayload.observer[0];
    const pred = obsPipe.classifier.predict(realSample.sequence);
    expect(pred.label).toBe(realSample.label);
    expect(pred.isRealMatch).toBe(true);
    expect(pred.confidence).toBeGreaterThan(0.8);
    expect(pred.topCandidates.length).toBe(5);
    expect(pred.topCandidates[0].label).toBe(realSample.label);

    // Blank / all-zero sequence is still rejected cleanly
    const blank = Array.from({ length: 35 }, () => new Float32Array(162));
    const blankPred = obsPipe.classifier.predict(blank);
    expect(blankPred.label).toBe('unknown');
    expect(blankPred.confidence).toBe(0);
  });

  it('Ensemble: fuseDtwAndSignNet & ObserverPipeline.predictEnsemble combine SignNet + DTW and emit topCandidates', async () => {
    const dtwRes = {
      label: 'giup_do',
      title: 'giúp đỡ',
      confidence: 0.62,
      distance: 1.35,
      margin: 0.18,
      isRealMatch: true,
      topCandidates: [
        { label: 'giup_do', title: 'giúp đỡ', confidence: 0.62, score: 0.48, distance: 1.35 },
        { label: 'banh_mi', title: 'bánh mì', confidence: 0.44, score: 0.25, distance: 1.65 },
        { label: 'hoi', title: 'hỏi', confidence: 0.31, score: 0.12, distance: 1.95 }
      ]
    };
    const snRes = {
      label: 'banh_mi',
      confidence: 0.41,
      margin: 0.03,
      topK: [
        { label: 'banh_mi', confidence: 0.41, score: 0.41, prob: 0.41 },
        { label: 'giup_do', confidence: 0.38, score: 0.38, prob: 0.38 },
        { label: 'tam_biet', confidence: 0.08, score: 0.08, prob: 0.08 }
      ]
    };

    const fused = fuseDtwAndSignNet(dtwRes, snRes);
    expect(fused.source).toBe('ensemble-signnet-dtw');
    expect(fused.topCandidates.length).toBeGreaterThanOrEqual(4);
    expect(['giup_do', 'banh_mi']).toContain(fused.label);
    expect(fused.confidence).toBeGreaterThan(0.35);

    // Calibrated DecisionGate accepts calibrated ensemble prediction while still rejecting weak noise
    const gate = new DecisionGate({
      minConfidence: 0.65,
      minMargin: 0.10,
      sourceThresholds: {
        'ensemble-signnet-dtw': { minConfidence: 0.26, minMargin: 0.02 }
      }
    });
    expect(gate.evaluate(fused, 2000).pass).toBe(true);
    expect(gate.evaluate({ label: 'hoi', confidence: 0.18, margin: 0.01, source: 'ensemble-signnet-dtw' }, 5000).pass).toBe(false);
    // Standard synthetic/default gate still enforces 0.65
    expect(gate.evaluate({ label: 'chao', confidence: 0.50, margin: 0.2 }, 8000).pass).toBe(false);
  });

  it('M2 + POV 30°-70°: PovPipeline bridges POV hands to Observer-162 via viewpointTransform for Observer-only SignNet', async () => {
    expect(POV_HAT_PITCH_RANGE_DEG).toEqual({ min: 30, max: 70, default: 45 });
    expect(clampPovPitchDeg(10)).toBe(30);
    expect(clampPovPitchDeg(55)).toBe(55);
    expect(clampPovPitchDeg(90)).toBe(70);

    const store = new DatasetStore('test_v4_pov_bridge');
    const povPipe = new PovPipeline(store, () => {}, { pitchDeg: 45 });

    const obsLeft = makeHand(0.62, 0.50, -0.06);
    const obsRight = makeHand(0.38, 0.48, -0.08);
    const povBundle = observerToPovTransform({ leftHand: obsLeft, rightHand: obsRight }, { pitchDeg: 45 });

    const bridgedVec = povPipe.toObserverFrameVector162(povBundle.leftHand, povBundle.rightHand);
    expect(bridgedVec).toHaveLength(162);
    expect(bridgedVec[0]).toBe(1.0);  // reconstructed left arm presence
    expect(bridgedVec[10]).toBe(1.0); // reconstructed right arm presence
    expect(bridgedVec[88]).toBe(1.0); // left hand presence
    expect(bridgedVec[157]).toBe(1.0); // right hand presence

    // Observer-only SignNet (supportsPovView() === false) automatically receives Observer-162 bridged sequence
    const seenInputs = [];
    const fakeObserverOnlySignNet = {
      isReady: () => true,
      supportsPovView: () => false,
      getLabelVi: (l) => l,
      predict: vi.fn(async (seq) => {
        seenInputs.push(seq);
        return {
          label: 'giup_do',
          confidence: 0.72,
          margin: 0.35,
          topK: [
            { label: 'giup_do', confidence: 0.72, score: 0.72, prob: 0.72 },
            { label: 'hoi', confidence: 0.12, score: 0.12, prob: 0.12 }
          ]
        };
      })
    };

    povPipe.setSignNetEngine(fakeObserverOnlySignNet);
    const povSeq = Array.from({ length: 35 }, () => extractPovFrameVector(povBundle.leftHand, povBundle.rightHand, { isWebcamMode: false }));
    const obsSeq = Array.from({ length: 35 }, () => povToObserverFrameVector162(povBundle.leftHand, povBundle.rightHand, { pitchDeg: 45, includeRestingArm: true }));
    const res = await povPipe.predictEnsemble(povSeq, { observerSequence: obsSeq, timestamp: 3000 });
    expect(res).not.toBeNull();
    expect(res.label).toBe('giup_do');
    expect(seenInputs[0]).toBe(obsSeq);
  });

  it('Gate 3: FrameQualityChecker dt-normalizes stability, preserves POV 45° foreshortened hands, and still blocks cloth/jitter', () => {
    // 1. Foreshortened 45° POV hand (2D palm ~0.042, 3D palm ~0.075, extended fingers) MUST NOT trigger clothConfusion
    const povChecker = new FrameQualityChecker({ mode: 'pov' });
    const foreshortenedPovHand = makeHand(0.5, 0.88, -0.04, 0.045);
    // Add realistic 3D foreshortening depth along Z
    for (let i = 1; i < 21; i++) {
      foreshortenedPovHand[i].z = -0.04 - 0.05 * (i % 4 === 0 ? 1.5 : 0.7);
    }
    const povFlags = povChecker.checkFrame(0, 1000, null, foreshortenedPovHand, null, 640, 480);
    expect(povFlags.rightHand.detected).toBe(true);
    expect(povFlags.rightHand.clothConfusion).toBe(false);
    expect(povFlags.rightHand.edgeProximity).toBeLessThan(0.5);

    // 2. dt normalization: 10 FPS (dt=100ms, step=0.06) has similar stability to 30 FPS (dt=33ms, step=0.02)
    const c10 = new FrameQualityChecker();
    c10.checkFrame(0, 1000, makeHand(0.40, 0.50), null, null, 640, 480);
    const f10 = c10.checkFrame(1, 1100, makeHand(0.46, 0.50), null, null, 640, 480);

    const c30 = new FrameQualityChecker();
    c30.checkFrame(0, 1000, makeHand(0.40, 0.50), null, null, 640, 480);
    const f30 = c30.checkFrame(1, 1033, makeHand(0.42, 0.50), null, null, 640, 480);

    expect(Math.abs(f10.leftHand.landmarkStability - f30.leftHand.landmarkStability)).toBeLessThan(0.05);

    // 3. Smooth VSL curve/turn (single direction change over 5 frames) stays >= 0.25 (NOT blocked)
    const smoothChecker = new FrameQualityChecker();
    const waveX = [0.48, 0.50, 0.515, 0.50, 0.48];
    let minSmoothStab = 1;
    for (let i = 0; i < waveX.length; i++) {
      const fl = smoothChecker.checkFrame(i, 1000 + i * 33, makeHand(waveX[i], 0.52), null, null, 640, 480);
      minSmoothStab = Math.min(minSmoothStab, fl.leftHand.landmarkStability);
    }
    expect(minSmoothStab).toBeGreaterThanOrEqual(0.25);

    // 4. High-frequency ping-pong jitter is STILL blocked (< 0.25)
    const jitterChecker = new FrameQualityChecker();
    const jitterX = [0.50, 0.53, 0.47, 0.53, 0.47];
    let lastJitter = 1;
    for (let i = 0; i < jitterX.length; i++) {
      const fl = jitterChecker.checkFrame(i, 1000 + i * 33, makeHand(jitterX[i], 0.50), null, null, 640, 480);
      lastJitter = fl.leftHand.landmarkStability;
    }
    expect(lastJitter).toBeLessThan(0.25);
  });
});
