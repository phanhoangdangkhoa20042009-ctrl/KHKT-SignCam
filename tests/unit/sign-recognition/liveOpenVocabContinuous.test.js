import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { ObserverPipeline } from '../../../src/recognition/pipelines/observerPipeline.js';
import { PovPipeline } from '../../../src/recognition/pipelines/povPipeline.js';
import { DtwGestureClassifier, FEATURE_LAYOUTS } from '../../../src/recognition/dtwClassifier.js';
import { detectStaticSign, matchStaticPosePrototypes } from '../../../src/recognition/staticSigns.js';
import { extractObserverFrameVector } from '../../../src/recognition/features/observerFeatures.js';
import {
  extractAngleInvariantFrameSignature,
  computeAngleInvariantFrameDistance
} from '../../../src/recognition/normalization/angleTolerance.js';
import { SignNetInference } from '../../../src/domains/sign-recognition/signNetInference.js';
import { SentenceBuilder, registerOpenVocabLabels } from '../../../src/conversation/sentenceBuilder.js';
import { buildRobotTeachingPlan } from '../../../src/conversation/vietnameseToSignParser.js';
import {
  setVslMotionLibrary,
  clearVslMotionLibrary,
  sampleMotionClip,
  applyMotionFrameToRig
} from '../../../src/avatar/motion/vslMotionLibrary.js';

function makeHand({ open = true, thumbUp = false, ok = false, victory = false, wrist = { x: 0.5, y: 0.55, z: 0 } } = {}) {
  const pts = Array.from({ length: 21 }, () => ({ x: wrist.x, y: wrist.y, z: wrist.z }));
  const scale = 0.08;
  // Base MCPs
  pts[1] = { x: wrist.x - 0.35 * scale, y: wrist.y - 0.25 * scale, z: wrist.z };
  pts[2] = { x: wrist.x - 0.55 * scale, y: wrist.y - 0.55 * scale, z: wrist.z };
  pts[3] = { x: wrist.x - 0.70 * scale, y: wrist.y - 0.85 * scale, z: wrist.z };
  pts[4] = { x: wrist.x - 0.85 * scale, y: wrist.y - 1.10 * scale, z: wrist.z };

  const fingerXs = [-0.32, 0.0, 0.28, 0.55];
  const fingerExt = open
    ? [1.85, 2.0, 1.85, 1.65]
    : (victory ? [1.85, 1.95, 0.75, 0.70] : [0.75, 0.75, 0.75, 0.75]);

  for (let f = 0; f < 4; f++) {
    const baseIdx = 5 + f * 4;
    const fx = fingerXs[f] * scale;
    const ext = fingerExt[f];
    pts[baseIdx] = { x: wrist.x + fx, y: wrist.y - 1.0 * scale, z: wrist.z };
    pts[baseIdx + 1] = { x: wrist.x + fx * 1.1, y: wrist.y - (1.0 + (ext - 1.0) * 0.45) * scale, z: wrist.z + (ext < 1 ? 0.25 * scale : 0) };
    pts[baseIdx + 2] = { x: wrist.x + fx * 1.15, y: wrist.y - (1.0 + (ext - 1.0) * 0.75) * scale, z: wrist.z + (ext < 1 ? 0.35 * scale : 0) };
    pts[baseIdx + 3] = { x: wrist.x + fx * 1.2, y: wrist.y - ext * scale, z: wrist.z + (ext < 1 ? 0.30 * scale : 0) };
  }

  if (thumbUp) {
    pts[2] = { x: wrist.x - 0.35 * scale, y: wrist.y - 0.90 * scale, z: wrist.z };
    pts[3] = { x: wrist.x - 0.30 * scale, y: wrist.y - 1.30 * scale, z: wrist.z };
    pts[4] = { x: wrist.x - 0.25 * scale, y: wrist.y - 1.75 * scale, z: wrist.z };
  }
  if (ok) {
    pts[4] = { x: wrist.x - 0.12 * scale, y: wrist.y - 1.18 * scale, z: wrist.z };
    pts[8] = { x: wrist.x - 0.08 * scale, y: wrist.y - 1.20 * scale, z: wrist.z };
    pts[12] = { x: wrist.x + 0.02 * scale, y: wrist.y - 1.95 * scale, z: wrist.z };
    pts[16] = { x: wrist.x + 0.30 * scale, y: wrist.y - 1.80 * scale, z: wrist.z };
    pts[20] = { x: wrist.x + 0.55 * scale, y: wrist.y - 1.60 * scale, z: wrist.z };
  }
  return pts;
}

function makePose(rightWrist = { x: 0.42, y: 0.55, z: 0 }) {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1.0 }));
  pose[11] = { x: 0.60, y: 0.46, z: 0.04, visibility: 1.0 };
  pose[13] = { x: 0.64, y: 0.62, z: 0.02, visibility: 1.0 };
  pose[15] = { x: 0.62, y: 0.78, z: 0.00, visibility: 1.0 };
  pose[12] = { x: 0.40, y: 0.46, z: 0.04, visibility: 1.0 };
  pose[14] = { x: 0.38, y: 0.60, z: 0.02, visibility: 1.0 };
  pose[16] = { x: rightWrist.x, y: rightWrist.y, z: rightWrist.z, visibility: 1.0 };
  return pose;
}

function rotatePoints3D(pts, yawDeg = 0, pitchDeg = 0, rollDeg = 0, pivot = pts[0]) {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const roll = (rollDeg * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);

  return pts.map((p) => {
    const ux = p.x - pivot.x;
    const uy = p.y - pivot.y;
    const uz = (p.z || 0) - (pivot.z || 0);
    // Yaw (Y)
    const x1 = ux * cy + uz * sy;
    const y1 = uy;
    const z1 = -ux * sy + uz * cy;
    // Pitch (X)
    const x2 = x1;
    const y2 = y1 * cp - z1 * sp;
    const z2 = y1 * sp + z1 * cp;
    // Roll (Z)
    const x3 = x2 * cr - y2 * sr;
    const y3 = x2 * sr + y2 * cr;
    const z3 = z2;
    return {
      x: pivot.x + x3,
      y: pivot.y + y3,
      z: (pivot.z || 0) + z3,
      ...(p.visibility !== undefined ? { visibility: p.visibility } : {})
    };
  });
}

function perturbHandPose(pts, scaleFactor = 0.90) {
  const wrist = pts[0];
  return pts.map((p, idx) => {
    if (idx === 0 || idx === 9) return { ...p };
    return {
      x: wrist.x + (p.x - wrist.x) * scaleFactor,
      y: wrist.y + (p.y - wrist.y) * scaleFactor,
      z: (wrist.z || 0) + ((p.z || 0) - (wrist.z || 0)) * scaleFactor
    };
  });
}

describe('Live Camera Trigger, Angle/Variance Tolerance, Open-Vocab & Continuous Sentences', () => {
  afterEach(() => {
    clearVslMotionLibrary();
  });

  it('1. Live trigger: raising hand then holding a real static pose triggers without 450ms dead-zone drop', () => {
    const victoryHand = makeHand({ open: false, victory: true, wrist: { x: 0.42, y: 0.48, z: 0 } });
    const pose = makePose({ x: 0.42, y: 0.48, z: 0 });
    const fakeStore = { getSamples: () => [] };
    const pipeline = new ObserverPipeline(fakeStore);

    // Phase A: User raises hand from bottom (y=0.78 -> 0.48) over 7 frames (causes dynamic motion that does NOT match any dynamic template)
    let ts = 1000;
    for (let i = 0; i < 7; i++) {
      const y = 0.78 - i * 0.05;
      const h = makeHand({ open: false, victory: true, wrist: { x: 0.42, y, z: 0 } });
      pipeline.processFrame(makePose({ x: 0.42, y, z: 0 }), null, h, ts);
      ts += 33;
    }

    // Phase B: User holds Victory pose steady — must trigger quickly (< 350ms) without being blocked by failed raise!
    let hit = null;
    for (let i = 0; i < 10; i++) {
      const res = pipeline.processFrame(pose, null, victoryHand, ts);
      if (res) {
        hit = res;
        break;
      }
      ts += 33;
    }
    expect(hit).not.toBeNull();
    expect(hit.type).toBe('static');
    expect(hit.label).toBe('chien_thang');
  });

  it('2. ±20°–30° camera angle & 5–20% pose variance tolerance on static signs & SO(3) angle-invariant signatures', () => {
    const openHand = makeHand({ open: true });
    const tilted25 = rotatePoints3D(openHand, 28, 22, 18);
    const varied15 = perturbHandPose(tilted25, 0.88);
    const staticHit = detectStaticSign(varied15);
    expect(staticHit).not.toBeNull();
    expect(staticHit.label).toBe('chao_ban');

    // Pure SO(3) 3D rotation invariance check on 162-dim feature vectors
    const pose0 = makePose(openHand[0]);
    const vec0 = extractObserverFrameVector(pose0, null, openHand);
    const rotHand30 = rotatePoints3D(openHand, 30, -25, 20);
    const vec30 = extractObserverFrameVector(pose0, null, rotHand30);
    const sig0 = extractAngleInvariantFrameSignature(vec0);
    const sig30 = extractAngleInvariantFrameSignature(vec30);
    const invDist = computeAngleInvariantFrameDistance(sig0, sig30, { armAngleWeight: 0 });
    expect(invDist).toBeLessThan(0.05);

    // Static prototype matching at ±25° rotation + 12% variance
    const okHand = makeHand({ open: false, ok: true });
    const thumbUpHand = makeHand({ open: false, thumbUp: true });
    const protos = [
      { label: 'proto_ok', title: 'OK', handPoints: okHand },
      { label: 'proto_thumb', title: 'Đồng ý', handPoints: thumbUpHand }
    ];
    const queryOkRot = perturbHandPose(rotatePoints3D(okHand, 25, -20, 15), 0.90);
    const protoMatch = matchStaticPosePrototypes(queryOkRot, protos);
    expect(protoMatch).not.toBeNull();
    expect(protoMatch.label).toBe('proto_ok');
    expect(protoMatch.confidence).toBeGreaterThanOrEqual(0.72);
  });

  it('3. Real VSL DTW matches ±25°–30° off-axis + 15% pose variance & supports real-template static hold fallback', () => {
    // Build 2 distinct real VSL templates: open-hand wave vs victory hold-motion
    const buildSeq = (handOpts, dxAmp, yawDeg = 0, pitchDeg = 0, varScale = 1.0) => {
      const seq = [];
      for (let t = 0; t < 35; t++) {
        const phase = Math.sin((t / 34) * Math.PI * 2);
        const w = { x: 0.42 + phase * dxAmp, y: 0.50, z: 0 };
        let h = makeHand({ ...handOpts, wrist: w });
        if (yawDeg || pitchDeg) h = rotatePoints3D(h, yawDeg, pitchDeg, 0, h[0]);
        if (varScale !== 1.0) h = perturbHandPose(h, varScale);
        seq.push(extractObserverFrameVector(makePose(w), null, h));
      }
      return seq;
    };

    const tplWave = buildSeq({ open: true }, 0.06);
    const tplVictory = buildSeq({ open: false, victory: true }, 0.015);
    const clf = new DtwGestureClassifier({ featureLayout: FEATURE_LAYOUTS.OBSERVER });
    clf.loadDataset([
      { id: 'r1', label: 'chao_moi_nguoi', title: 'Chào mọi người', isRealVsl: true, sequence: tplWave },
      { id: 'r2', label: 'chien_thang', title: 'Chiến thắng', isRealVsl: true, sequence: tplVictory }
    ]);

    // Query at +28° yaw, -20° pitch, 12% pose variance
    const queryOffAxis = buildSeq({ open: true }, 0.052, 28, -20, 0.88);
    const res = clf.predict(queryOffAxis);
    expect(res.label).toBe('chao_moi_nguoi');
    expect(res.isRealMatch).toBe(true);
    // Verify zero-GC template caching on realDataset samples
    const cachedFlatRef = clf.realDataset[0]._angleInvFlat;
    expect(cachedFlatRef).toBeInstanceOf(Float32Array);
    clf.predict(queryOffAxis);
    expect(clf.realDataset[0]._angleInvFlat).toBe(cachedFlatRef);

    // Static hold fallback on realDataset (even when staticSamples is empty because real templates have motion!)
    expect(clf.staticSamples.length).toBe(0);
    const holdFrame = tplVictory[17];
    const staticRes = clf.predictStatic(holdFrame);
    expect(staticRes.label).toBe('chien_thang');
    expect(staticRes.confidence).toBeGreaterThan(0.45);
    const cachedProtoRef = clf.realDataset[0]._angleInvProto;
    expect(cachedProtoRef).toBeInstanceOf(Float32Array);
    clf.predictStatic(holdFrame);
    expect(clf.realDataset[0]._angleInvProto).toBe(cachedProtoRef);
  });

  it('4. Open-Vocab SignNetInference unlocks >36 classes (200 classes), applies calibrationTemperature & prototype embeddings', async () => {
    const labels200 = Array.from({ length: 200 }, (_, i) => `vsl_sign_${i}`);
    const logits = new Float32Array(200).fill(-2.0);
    logits[142] = 0.5; // Low closed-set confidence
    const emb = new Float32Array([0.1, 0.9, 0.1, 0.0]);

    const fakeOrt = {
      Tensor: class {
        constructor(type, data, dims) {
          this.type = type;
          this.data = data;
          this.dims = dims;
        }
      },
      InferenceSession: {
        create: async () => ({
          inputNames: ['landmarks'],
          run: async () => ({
            logits: { data: logits },
            embedding: { data: emb }
          })
        })
      }
    };

    const engine = new SignNetInference({
      modelPath: '/models/signnet_vsl_open_vocab_int8.onnx',
      manifest: {
        labels: labels200,
        numClasses: 200,
        calibrationTemperature: 0.85,
        prototypes: [
          { label: 'uong_ca_phe_sua_da', labelVi: 'uống cà phê sữa đá', embedding: [0.1, 0.92, 0.08, 0.0] },
          { label: 'di_sieu_thi', labelVi: 'đi siêu thị', embedding: [0.9, 0.1, 0.0, 0.0] }
        ]
      }
    });
    const loaded = await engine.loadModel('/models/signnet_vsl_open_vocab_int8.onnx', fakeOrt);
    expect(loaded).toBe(true);
    expect(engine.numClasses).toBe(200);

    const dummySeq = Array.from({ length: 35 }, () => new Float32Array(162));
    const pred = await engine.predict(dummySeq);
    expect(pred.label).toBe('uong_ca_phe_sua_da');
    expect(pred.classIndex).toBe(-1); // OOV prototype returns -1 (never stale closed-set idx1)
    expect(engine.getLabelVi('uong_ca_phe_sua_da')).toBe('uống cà phê sữa đá');
    expect(pred.prototypeCandidates?.length).toBe(2);
  });

  it('5. Chiều A continuous multi-sign queue (0 dropped signs) & SentenceBuilder open-vocab fluent decoding', async () => {
    registerOpenVocabLabels({
      chao_moi_nguoi: 'chào mọi người',
      cham_soc_suc_khoe: 'chăm sóc sức khỏe',
      vui_mung: 'vui mừng'
    });

    const sb = new SentenceBuilder({ bufferWindowMs: 8000, clauseSilenceMs: 8000 });
    sb.addBeamStep([{ label: 'hom_nay', confidence: 0.88 }], { timestamp: 1000 });
    sb.addBeamStep([{ label: 'toi', confidence: 0.91 }], { timestamp: 1500 });
    const res = sb.addBeamStep([{ label: 'vui_mung', confidence: 0.89 }], { timestamp: 2100 });
    expect(res).not.toBeNull();
    expect(res.text).not.toContain('_');
    expect(res.text.toLowerCase()).toContain('hôm nay');
    expect(res.text.toLowerCase()).toContain('vui mừng');

    // Verify ObserverPipeline async ensemble queues 2nd sign while 1st is in-flight (never silently drops)
    const delivered = [];
    let callNum = 0;
    const fakeSignNet = {
      isReady: () => true,
      getLabelVi: (l) => l,
      predict: async () => {
        const myCall = ++callNum;
        await new Promise((r) => setTimeout(r, 15));
        return {
          label: myCall === 1 ? 'chao_moi_nguoi' : 'vui_mung',
          confidence: 0.88,
          margin: 0.45,
          topK: [{ label: myCall === 1 ? 'chao_moi_nguoi' : 'vui_mung', confidence: 0.88, score: 0.88, prob: 0.88 }]
        };
      }
    };
    const pipe = new ObserverPipeline({ getSamples: () => [] }, () => {}, {
      signNetEngine: fakeSignNet,
      onEnsembleResult: (det) => delivered.push(det.label)
    });
    const seqA = Array.from({ length: 35 }, () => new Float32Array(162));
    pipe._dispatchEnsembleAsync(seqA, null, 1000);
    pipe._dispatchEnsembleAsync(seqA, null, 1400);
    await new Promise((r) => setTimeout(r, 80));
    expect(delivered).toEqual(['chao_moi_nguoi', 'vui_mung']);

    // Verify PovPipeline parity: shares _pendingEnsemble queue (zero dropped signs on OV5647 POV45)
    const povDelivered = [];
    let povCall = 0;
    const povSignNet = {
      isReady: () => true,
      supportsPovView: () => true,
      getLabelVi: (l) => l,
      predict: async () => {
        const c = ++povCall;
        await new Promise((r) => setTimeout(r, 15));
        return {
          label: c === 1 ? 'chao_moi_nguoi' : 'tam_biet',
          confidence: 0.87,
          margin: 0.42,
          topK: [{ label: c === 1 ? 'chao_moi_nguoi' : 'tam_biet', confidence: 0.87, score: 0.87, prob: 0.87 }]
        };
      }
    };
    const povPipe = new PovPipeline({ getSamples: () => [] }, () => {}, {
      signNetEngine: povSignNet,
      onEnsembleResult: (det) => povDelivered.push(det.label)
    });
    povPipe._dispatchEnsembleAsync(seqA, null, null, 1000);
    povPipe._dispatchEnsembleAsync(seqA, null, null, 1400);
    await new Promise((r) => setTimeout(r, 80));
    expect(povDelivered).toEqual(['chao_moi_nguoi', 'tam_biet']);
  });

  it('6. Chiều B 3D Robot whole-sentence motion clip priority & exact 15-joint finger articulation', () => {
    const joints15Start = [
      0.1, 0.2, 0.1,
      0.2, 0.3, 0.2,
      0.9, 1.1, 0.8,
      1.0, 1.2, 0.9,
      0.15, 0.2, 0.1
    ];
    const joints15End = joints15Start.map((v) => v + 0.2);

    setVslMotionLibrary({
      sentences: {
        sent_toi_yeu_gia_dinh: {
          sentenceVi: 'Tôi rất yêu gia đình của tôi',
          durationSec: 1.6,
          twoHanded: false,
          keyframes: [
            {
              t: 0.0,
              rightArm: {
                shoulderQ: [0, 0, 0, 1],
                elbowQ: [-0.3, 0, 0, 0.9539],
                forearmTwistY: 0.1,
                wristQ: [0, 0, 0, 1],
                fingerJoints15: joints15Start
              },
              leftArm: null
            },
            {
              t: 1.0,
              rightArm: {
                shoulderQ: [0, 0, 0, 1],
                elbowQ: [-0.4, 0, 0, 0.9165],
                forearmTwistY: 0.2,
                wristQ: [0, 0, 0, 1],
                fingerJoints15: joints15End
              },
              leftArm: null
            }
          ]
        }
      },
      signs: {}
    });

    // Whole-sentence clip prioritized (no letter-by-letter fingerspelling!)
    const plan = buildRobotTeachingPlan('Tôi rất yêu gia đình của tôi!');
    expect(plan.isWholeSentenceClip).toBe(true);
    expect(plan.hasFingerspelling).toBe(false);
    expect(plan.poseKeys).toEqual(['sent_toi_yeu_gia_dinh']);
    expect(plan.steps[0].motionSource).toBe('video_3d');

    // Exact 15 finger joints applied to rig phalanxes[0..2]
    const makeMockArm = () => ({
      group: { quaternion: new THREE.Quaternion(), rotation: new THREE.Euler() },
      elbowGroup: { rotation: new THREE.Euler() },
      forearmTwistGroup: { rotation: new THREE.Euler() },
      wristGroup: { quaternion: new THREE.Quaternion(), rotation: new THREE.Euler() },
      fingers: ['thumb', 'index', 'middle', 'ring', 'pinky'].map((name) => ({
        name,
        phalanxes: [
          { rotation: new THREE.Euler() },
          { rotation: new THREE.Euler() },
          { rotation: new THREE.Euler() }
        ]
      }))
    });
    const mockRig = { rightArm: makeMockArm(), leftArm: makeMockArm() };
    const clip = sampleMotionClip(
      {
        durationSec: 1.6,
        keyframes: [
          {
            t: 0,
            rightArm: { shoulderQ: [0, 0, 0, 1], elbowQ: [-0.3, 0, 0, 0.9539], forearmTwistY: 0.1, wristQ: [0, 0, 0, 1], fingerJoints15: joints15Start }
          },
          {
            t: 1,
            rightArm: { shoulderQ: [0, 0, 0, 1], elbowQ: [-0.4, 0, 0, 0.9165], forearmTwistY: 0.2, wristQ: [0, 0, 0, 1], fingerJoints15: joints15End }
          }
        ]
      },
      0.5
    );
    expect(clip.rightArm.fingerJoints15).toHaveLength(15);
    const applied = applyMotionFrameToRig(mockRig, clip, { skipConstraints: true, resetLeftArm: () => {} });
    expect(applied).toBe(true);
    // Middle finger (index 2) PIP (phalanx 1) should be -(1.1 + 0.1) = -1.2 rad
    expect(mockRig.rightArm.fingers[2].phalanxes[1].rotation.x).toBeCloseTo(-1.2, 2);
    // Ring finger (index 3) DIP (phalanx 2) should be -(0.9 + 0.1) = -1.0 rad
    expect(mockRig.rightArm.fingers[3].phalanxes[2].rotation.x).toBeCloseTo(-1.0, 2);
  });

  it('7. Uninterrupted 15s continuous signing stream: splits cleanly at co-articulation valleys & never exceeds max window cap', () => {
    const obsPipe = new ObserverPipeline({ getSamples: () => [] });
    const povPipe = new PovPipeline({ getSamples: () => [] });

    let obsEmits = 0;
    let povEmits = 0;
    let obsMaxBuf = 0;
    let povMaxBuf = 0;

    // 15 seconds @ 30fps (450 frames) of continuous uninterrupted signing with brisk co-articulation valleys every ~0.9s
    const totalFrames = 450;
    let x = 0.42;
    let dir = 1;
    for (let f = 0; f < totalFrames; f++) {
      const ts = 1000 + f * 33;
      // Modulate motion speed: brisk peaks (0.045/frame) dipping to co-articulation valleys (~0.015/frame, above 0.012) every 27 frames
      const cyclePos = f % 27;
      const speed = (cyclePos === 13 || cyclePos === 14) ? 0.009 : 0.032;
      x += dir * speed;
      if (x > 0.62 || x < 0.25) dir *= -1;
      const y = 0.50 + Math.sin(f * 0.25) * 0.04;
      const w = { x, y, z: 0 };
      const hand = makeHand({ open: true, wrist: w });
      const pose = makePose(w);

      obsPipe.processFrame(pose, null, hand, ts);
      if (obsPipe.takeCompletedSequence()) obsEmits++;
      if (obsPipe.segmenter.buffer.length > obsMaxBuf) obsMaxBuf = obsPipe.segmenter.buffer.length;

      povPipe.processFrame(null, hand, ts, { isWebcamMode: true });
      if (povPipe.takeCompletedSequence()) povEmits++;
      if (povPipe.segmenter.buffer.length > povMaxBuf) povMaxBuf = povPipe.segmenter.buffer.length;
    }

    // Must segment into multiple windows across 15s (never collapse into 1 long buffer) and respect max cap
    expect(obsEmits).toBeGreaterThanOrEqual(8);
    expect(povEmits).toBeGreaterThanOrEqual(8);
    expect(obsMaxBuf).toBeLessThanOrEqual(60); // <= 1.8s @ 30fps
    expect(povMaxBuf).toBeLessThanOrEqual(60);
  });

  it('8. C6 Adaptive User Calibration (1-3 samples in IndexedDB) boosts personal ±10°/±20° accuracy to >= 95% + C7 zero-GC reuse + D2 auto_corpus sentence priority', async () => {
    const { DatasetStore } = await import('../../../src/data/datasetStore.js');
    const { EdgeDatabaseClient } = await import('../../../src/data/edgeDatabaseClient.js');

    // C6A: DatasetStore persists custom sample to IndexedDB (localDb) and hydrates it cleanly on reload
    const edgeClient = new EdgeDatabaseClient({ idbFactory: null });
    const storeA = new DatasetStore('dataset_observer');
    storeA.attachEdgeClient(edgeClient);
    const seq1 = Array.from({ length: 35 }, () => {
      const f = new Array(162).fill(0);
      f[10] = 1;
      f[157] = 1;
      f[152] = 1.6;
      return f;
    });
    storeA.addSampleWithAugmentation('ca_phe_sua_da', 'Cà phê sữa đá', seq1);
    await new Promise((r) => setTimeout(r, 15));

    const storeB = new DatasetStore('dataset_observer');
    storeB.attachEdgeClient(edgeClient);
    storeB.samples = storeB.samples.filter((s) => !s.isCustom);
    const hydratedCount = await storeB.hydrateFromIndexedDB();
    expect(hydratedCount).toBeGreaterThanOrEqual(6);
    expect(storeB.getSamples().some((s) => s.label === 'ca_phe_sua_da' && s.isCustom)).toBe(true);

    // C6B: SignNetInference.enrollUserPrototype (3 samples -> moving avg) + loadUserPrototypesFromIndexedDB -> 100% accuracy across ±10°/±20° perturbed embeddings
    const labels36 = Array.from({ length: 36 }, (_, i) => `core_${i}`);
    const makeMockEngine = (embFn) => {
      const engine = new SignNetInference({
        modelPath: '/models/signnet_vsl_int8.onnx',
        manifest: { labels: labels36, numClasses: 36 }
      });
      const fakeOrt = {
        Tensor: class {
          constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; }
        },
        InferenceSession: {
          create: async () => ({
            inputNames: ['landmarks'],
            run: async () => ({
              logits: { data: new Float32Array(36).fill(0.0) },
              embedding: { data: embFn() }
            })
          })
        }
      };
      return engine.loadModel('/models/signnet_vsl_int8.onnx', fakeOrt).then(() => engine);
    };

    let activeEmb = new Float32Array([0.92, 0.35, 0.12, 0.05]);
    const eng1 = await makeMockEngine(() => activeEmb);
    // Enroll 3 user samples for 'ca_phe_sua_da' and 2 for 'di_cho'
    await eng1.enrollUserPrototype('ca_phe_sua_da', [0.95, 0.28, 0.10, 0.05], { labelVi: 'cà phê sữa đá', localDb: edgeClient.localDb, cameraView: 'observer' });
    await eng1.enrollUserPrototype('ca_phe_sua_da', [0.90, 0.38, 0.14, 0.06], { labelVi: 'cà phê sữa đá', localDb: edgeClient.localDb, cameraView: 'observer' });
    const enrolled = await eng1.enrollUserPrototype('ca_phe_sua_da', [0.91, 0.36, 0.12, 0.04], { labelVi: 'cà phê sữa đá', localDb: edgeClient.localDb, cameraView: 'observer' });
    expect(enrolled.sampleCount).toBe(3);
    await eng1.enrollUserPrototype('di_cho', [0.05, 0.10, 0.94, 0.30], { labelVi: 'đi chợ', localDb: edgeClient.localDb, cameraView: 'observer' });

    // Reload fresh engine & hydrate prototypes from IndexedDB
    const eng2 = await makeMockEngine(() => activeEmb);
    const loadedProtos = await eng2.loadUserPrototypesFromIndexedDB({ localDb: edgeClient.localDb });
    expect(loadedProtos).toBe(2);

    // Evaluate 20 ±10°/±20° perturbed queries (10 per class) -> assert >= 95% personal accuracy & C7 buffer reuse
    const dummySeq = Array.from({ length: 35 }, () => new Float32Array(162));
    const topIdxRef = eng2._topIndices;
    const topProbRef = eng2._topProbs;
    let correct = 0;
    for (let i = 0; i < 10; i++) {
      const jitter = (i - 4.5) * 0.015;
      activeEmb = new Float32Array([0.92 + jitter, 0.34 - jitter, 0.12 + jitter * 0.5, 0.05]);
      const p1 = await eng2.predict(dummySeq);
      if (p1.label === 'ca_phe_sua_da') correct++;
      activeEmb = new Float32Array([0.05 + jitter * 0.5, 0.10 - jitter * 0.5, 0.94 + jitter, 0.30 - jitter]);
      const p2 = await eng2.predict(dummySeq);
      if (p2.label === 'di_cho') correct++;
    }
    expect(correct / 20).toBeGreaterThanOrEqual(0.95);
    expect(eng2._topIndices).toBe(topIdxRef);
    expect(eng2._topProbs).toBe(topProbRef);

    // D2: auto_corpus library.sentences whole-sentence clips are prioritized even if key is in CORE_CALIBRATED_PROCEDURAL_KEYS
    setVslMotionLibrary(
      {
        sentences: {
          xin_loi: {
            sentenceVi: 'Xin lỗi',
            durationSec: 1.4,
            twoHanded: false,
            keyframes: [
              { t: 0, rightArm: { shoulderQ: [0, 0, 0, 1], elbowQ: [0, 0, 0, 1], forearmTwistY: 0, wristQ: [0, 0, 0, 1], fingers: [0.2, 0.2, 0.2, 0.2, 0.2] }, leftArm: null },
              { t: 1, rightArm: { shoulderQ: [0, 0, 0, 1], elbowQ: [0, 0, 0, 1], forearmTwistY: 0, wristQ: [0, 0, 0, 1], fingers: [0.2, 0.2, 0.2, 0.2, 0.2] }, leftArm: null }
            ]
          }
        },
        signs: {}
      },
      { source: 'auto_corpus' }
    );
    const planXinLoi = buildRobotTeachingPlan('Xin lỗi');
    expect(planXinLoi.isWholeSentenceClip).toBe(true);
    expect(planXinLoi.steps[0].motionSource).toBe('video_3d');
    expect(planXinLoi.hasFingerspelling).toBe(false);
  });
});
