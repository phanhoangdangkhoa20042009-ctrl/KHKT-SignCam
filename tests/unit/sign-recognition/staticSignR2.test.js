import { describe, it, expect } from 'vitest';
import { PovPipeline } from '@/recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from '@/recognition/pipelines/observerPipeline.js';
import { MotionSegmenter, calculateMotionEnergy, SegmenterState } from '@/recognition/segmenter.js';
import { DtwGestureClassifier } from '@/recognition/dtwClassifier.js';
import { detectStaticSign } from '@/recognition/staticSigns.js';
import { extractObserverFrameVector } from '@/recognition/features/observerFeatures.js';
import { getBaselineDataset } from '@/data/defaultDataset.js';

function getDeterministicBaseline(mode) {
  const originalRandom = Math.random;
  let seed = 0x12345678;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return getBaselineDataset(mode);
  } finally {
    Math.random = originalRandom;
  }
}

/**
 * Xây dựng bàn tay 21 điểm chuẩn MediaPipe theo cấu hình 5 đầu ngón (khớp defaultDataset.js)
 */
function buildStaticHand(wx, wy, tips, palmScale = 0.09) {
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0 };
  const specs = [
    [-0.28, -0.22, -0.50, -0.86], // Thumb
    [-0.25, -0.92, -0.10, -0.99], // Index
    [0.00,  -1.00,  0.00, -1.00], // Middle
    [0.24,  -0.94,  0.08, -0.99], // Ring
    [0.46,  -0.84,  0.18, -0.98], // Pinky
  ];
  for (let f = 0; f < 5; f++) {
    const [bx, by, dx, dy] = specs[f];
    const tipRatio = tips[f] || 1.2;
    const mcpDist = Math.hypot(bx, by);
    const mcpX = wx + bx * palmScale;
    const mcpY = wy + by * palmScale;
    const isCurled = tipRatio < 1.05;
    for (let k = 0; k < 4; k++) {
      const idx = 1 + f * 4 + k;
      if (k === 0) {
        pts[idx] = { x: mcpX, y: mcpY, z: 0 };
      } else if (isCurled) {
        const frac = k / 3;
        const targetDist = (mcpDist * (1 - frac) + tipRatio * frac) * palmScale;
        const angle = Math.atan2(by, bx);
        pts[idx] = {
          x: wx + Math.cos(angle) * targetDist * (1 - 0.15 * frac),
          y: wy + Math.sin(angle) * targetDist * (1 - 0.15 * frac),
          z: -0.02 * frac
        };
      } else {
        const frac = k / 3;
        const reach = Math.max(0.15, tipRatio - mcpDist) * palmScale;
        pts[idx] = {
          x: mcpX + dx * reach * frac,
          y: mcpY + dy * reach * frac,
          z: 0
        };
      }
    }
  }
  return pts;
}

function makeObserverPose(rWristX = 0.38, rWristY = 0.45) {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.3, z: 0, visibility: 0.99 }));
  pts[11] = { x: 0.59, y: 0.48, z: 0.05, visibility: 0.99 }; // Left shoulder
  pts[12] = { x: 0.41, y: 0.48, z: 0.05, visibility: 0.99 }; // Right shoulder
  pts[13] = { x: 0.62, y: 0.62, z: 0.02, visibility: 0.99 }; // Left elbow
  pts[14] = { x: 0.36, y: 0.62, z: 0.02, visibility: 0.99 }; // Right elbow
  pts[15] = { x: 0.60, y: 0.55, z: -0.05, visibility: 0.99 }; // Left wrist
  pts[16] = { x: rWristX, y: rWristY, z: -0.05, visibility: 0.99 }; // Right wrist
  return pts;
}

function makeOpenHand(wx = 0.5, wy = 0.58, palmScale = 0.10) {
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0 };
  const s = palmScale / 0.10;
  pts[1] = { x: wx - 0.04 * s, y: wy - 0.03 * s, z: 0 };
  pts[2] = { x: wx - 0.07 * s, y: wy - 0.06 * s, z: 0 };
  pts[3] = { x: wx - 0.10 * s, y: wy - 0.09 * s, z: 0 };
  pts[4] = { x: wx - 0.13 * s, y: wy - 0.11 * s, z: 0 };
  const fingerX = [-0.04, 0.0, 0.035, 0.07];
  const tipH = [0.18, 0.20, 0.18, 0.15];
  [5, 9, 13, 17].forEach((mcp, idx) => {
    const fx = wx + fingerX[idx] * s;
    const h = tipH[idx] * s;
    pts[mcp] = { x: fx, y: wy - 0.10 * s, z: 0 };
    pts[mcp + 1] = { x: fx, y: wy - 0.10 * s - h * 0.35, z: 0 };
    pts[mcp + 2] = { x: fx, y: wy - 0.10 * s - h * 0.70, z: 0 };
    pts[mcp + 3] = { x: fx, y: wy - 0.10 * s - h, z: 0 };
  });
  return pts;
}

function makeOkHand(wx = 0.5, wy = 0.6) {
  const lm = Array.from({ length: 21 }, () => ({ x: wx, y: wy - 0.1, z: 0 }));
  lm[0] = { x: wx, y: wy, z: 0 };
  lm[9] = { x: wx, y: wy - 0.10, z: 0 };
  lm[4] = { x: wx - 0.02, y: wy - 0.15, z: 0 };
  lm[8] = { x: wx - 0.015, y: wy - 0.145, z: 0 };
  lm[12] = { x: wx - 0.02, y: wy - 0.28, z: 0 };
  lm[16] = { x: wx + 0.02, y: wy - 0.27, z: 0 };
  lm[20] = { x: wx + 0.05, y: wy - 0.24, z: 0 };
  return lm;
}

function makeThumbsUpHand(wx = 0.55, wy = 0.58) {
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0 };
  pts[1] = { x: wx - 0.02, y: wy - 0.04, z: 0 };
  pts[2] = { x: wx - 0.03, y: wy - 0.08, z: 0 };
  pts[3] = { x: wx - 0.03, y: wy - 0.13, z: 0 };
  pts[4] = { x: wx - 0.03, y: wy - 0.19, z: 0 };
  [5, 9, 13, 17].forEach((mcp, idx) => {
    const fx = wx + idx * 0.015;
    pts[mcp] = { x: fx, y: wy - 0.09, z: 0 };
    pts[mcp + 1] = { x: fx, y: wy - 0.10, z: -0.02 };
    pts[mcp + 2] = { x: fx, y: wy - 0.08, z: -0.03 };
    pts[mcp + 3] = { x: fx, y: wy - 0.05, z: -0.02 };
  });
  return pts;
}

const STATIC_R2_CASES = [
  { label: 'so_3', tips: [0.9, 1.6, 1.6, 1.6, 0.85] },
  { label: 'so_4', tips: [0.9, 1.6, 1.6, 1.6, 1.6] },
  { label: 'letter_a', tips: [1.3, 0.85, 0.85, 0.85, 0.85] },
  { label: 'letter_b', tips: [0.9, 1.6, 1.65, 1.6, 1.5] },
  { label: 'letter_l', tips: [1.4, 1.65, 0.85, 0.85, 0.85] },
  { label: 'letter_o', tips: [1.0, 1.05, 1.05, 1.05, 1.0] }
];

describe('Static Signs R2 (velocity=0) & Pipeline Cleanup', () => {
  it('PovPipeline đã gỡ bỏ hoàn toàn method chết _normalizeLandmarks', () => {
    const store = { getSamples: () => getDeterministicBaseline('pov') };
    const pov = new PovPipeline(store);
    expect(pov._normalizeLandmarks).toBeUndefined();
  });

  it('R2 PovPipeline: nhận diện chính xác 6 ký hiệu tĩnh velocity=0 ngoài 8 luật cứng (so_3, so_4, letter_a, letter_b, letter_l, letter_o)', () => {
    const baseline = getDeterministicBaseline('pov');

    for (const testCase of STATIC_R2_CASES) {
      const store = { getSamples: () => baseline };
      const pov = new PovPipeline(store);
      // Đặt vị trí lệch tâm nhẹ (0.62, 0.56) để kiểm tra bất biến vị trí cổ tay
      const hand = buildStaticHand(0.62, 0.56, testCase.tips);
      expect(detectStaticSign(hand)).toBeNull();

      let detected = null;
      for (let i = 0; i < 12; i++) {
        const res = pov.processFrame(null, hand, 1000 + i * 33, { isWebcamMode: true });
        if (res) {
          detected = res;
          break;
        }
      }

      expect(detected, `POV failed to recognize static ${testCase.label}`).not.toBeNull();
      expect(detected.type).toBe('static');
      expect(detected.source).toBe('static-dtw');
      expect(detected.label).toBe(testCase.label);
      expect(detected.confidence).toBeGreaterThanOrEqual(0.65);
    }
  });

  it('R2 ObserverPipeline: nhận diện chính xác 6 ký hiệu tĩnh velocity=0 khi đi kèm Pose 33 điểm', () => {
    const baseline = getDeterministicBaseline('observer');
    const pose = makeObserverPose(0.38, 0.45);

    for (const testCase of STATIC_R2_CASES) {
      const store = { getSamples: () => baseline };
      const observer = new ObserverPipeline(store);
      const hand = buildStaticHand(0.38, 0.45, testCase.tips);
      expect(detectStaticSign(hand)).toBeNull();

      let detected = null;
      for (let i = 0; i < 12; i++) {
        const res = observer.processFrame(pose, null, hand, 1000 + i * 33);
        if (res) {
          detected = res;
          break;
        }
      }

      expect(detected, `Observer failed to recognize static ${testCase.label}`).not.toBeNull();
      expect(detected.type).toBe('static');
      expect(detected.source).toBe('static-dtw');
      expect(detected.label).toBe(testCase.label);
      expect(detected.confidence).toBeGreaterThanOrEqual(0.65);
      expect(detected.nmmState).toBeDefined();
    }
  });

  it('Triệt tiêu vùng chết [0.012, 0.015]: vi rung lắc năng lượng ~0.0135 vẫn giữ isStationary=true và kích hoạt R2', () => {
    const seg = new MotionSegmenter({
      startMotionThreshold: 0.015,
      stopMotionThreshold: 0.008,
      minStaticHoldFrames: 6
    });

    // Tạo dao động cổ tay dx = 0.00675 -> wristEnergy = 0.00675 * 2 = 0.0135 (nằm đúng giữa vùng chết cũ 0.012..0.015)
    let holdReadyAt = -1;
    for (let i = 0; i < 10; i++) {
      const f = new Array(162).fill(0);
      f[10] = 1.0;
      f[11] = 0.5 + (i % 2 === 0 ? 0 : 0.00675);
      f[12] = 0.5;
      f[157] = 1.0;
      seg.processFrame(f, 1000 + i * 33, true);
      expect(seg.state).toBe(SegmenterState.IDLE);
      expect(seg.isStationary()).toBe(true);
      if (seg.isStationaryHoldReady() && holdReadyAt === -1) {
        holdReadyAt = i;
      }
    }
    expect(holdReadyAt).toBe(5); // 6 frames (0..5)

    // Xác minh end-to-end trên PovPipeline với micro-jitter trong [0.012, 0.015]
    const store = { getSamples: () => getDeterministicBaseline('pov') };
    const pov = new PovPipeline(store);
    let detected = null;
    for (let i = 0; i < 12; i++) {
      const jitterX = (i % 2 === 0 ? 0 : 0.0065);
      const hand = buildStaticHand(0.5 + jitterX, 0.45, [0.9, 1.6, 1.6, 1.6, 0.85]); // so_3
      const res = pov.processFrame(null, hand, 2000 + i * 33, { isWebcamMode: true });
      if (res) {
        detected = res;
        break;
      }
    }
    expect(detected).not.toBeNull();
    expect(detected.label).toBe('so_3');
  });

  it('Hardcoded static signs (chao_ban, tuyet_voi, dong_y) kích hoạt < 150ms, hỗ trợ tay xa/nhỏ và không false-fire 1 frame đơn lẻ', () => {
    // 1. Scale-normalized Open_Hand cho bàn tay nhỏ ở xa camera (palmScale = 0.04)
    const distantOpenHand = makeOpenHand(0.5, 0.55, 0.04);
    const distantSign = detectStaticSign(distantOpenHand);
    expect(distantSign).not.toBeNull();
    expect(distantSign.label).toBe('chao_ban');

    // 2. Không false-fire trên frame 1 đơn lẻ (chống nhiễu thoáng qua)
    const baseline = getDeterministicBaseline('pov');
    const povSingle = new PovPipeline({ getSamples: () => baseline });
    const frame1 = povSingle.processFrame(null, makeOpenHand(0.5, 0.58), 1000, { isWebcamMode: true });
    expect(frame1).toBeNull();

    // 3. Kích hoạt nhanh < 150ms cho cả chao_ban, tuyet_voi, dong_y
    const hardcodedCases = [
      { expected: 'chao_ban', hand: makeOpenHand(0.5, 0.58) },
      { expected: 'tuyet_voi', hand: makeOkHand(0.5, 0.60) },
      { expected: 'dong_y', hand: makeThumbsUpHand(0.55, 0.58) }
    ];

    for (const tc of hardcodedCases) {
      const pov = new PovPipeline({ getSamples: () => baseline });
      const startTs = 1000;
      let hitTs = null;
      let hitLabel = null;
      for (let i = 0; i < 10; i++) {
        const ts = startTs + i * 16.67;
        const det = pov.processFrame(null, tc.hand, ts, { isWebcamMode: true });
        if (det) {
          hitTs = ts;
          hitLabel = det.label;
          break;
        }
      }
      expect(hitLabel).toBe(tc.expected);
      expect(hitTs - startTs).toBeLessThan(150);
    }
  });

  it('Observer calculateMotionEnergy phát hiện đúng chuyển động cổ tay dù vai [1,2,11,12] đứng yên', () => {
    const handA = buildStaticHand(0.35, 0.45, [0.9, 1.6, 1.6, 1.6, 0.85]);
    const handB = buildStaticHand(0.45, 0.45, [0.9, 1.6, 1.6, 1.6, 0.85]);
    const poseA = makeObserverPose(0.35, 0.45);
    const poseB = makeObserverPose(0.45, 0.45); // Vai giữ nguyên (0.41, 0.48), cổ tay dịch 0.10

    const vecA = extractObserverFrameVector(poseA, null, handA);
    const vecB = extractObserverFrameVector(poseB, null, handB);

    const energyObs = calculateMotionEnergy(vecA, vecB, { isObserverMode: true });
    // Dịch chuyển cổ tay 0.10 -> boosted wristEnergy = 0.20 >> startMotionThreshold (0.015)
    expect(energyObs).toBeGreaterThanOrEqual(0.18);
  });

  it('DtwGestureClassifier.predictStatic từ chối vector 0 và không làm suy thoái cử chỉ động xin_loi', () => {
    const baseline = getDeterministicBaseline('pov');
    const clf = new DtwGestureClassifier({ k: 3, maxAllowedDistance: 2.3, useClustering: true });
    clf.loadDataset(baseline);

    const zeroRes = clf.predictStatic(new Array(162).fill(0));
    expect(zeroRes.label).toBe('unknown');
    expect(zeroRes.confidence).toBe(0);

    // Dynamic xin_loi không suy thoái trên PovPipeline
    const pov = new PovPipeline({ getSamples: () => baseline });
    const makeFist = (wx, wy) => {
      const pts = [{ x: wx, y: wy, z: 0 }];
      const angles = [-0.55, -0.22, 0, 0.22, 0.45];
      const tips = [1.1, 0.85, 0.85, 0.85, 0.85];
      const palm = 0.10;
      for (let f = 0; f < 5; f++) {
        const a = angles[f];
        const tipR = tips[f] * palm;
        const mcpR = f === 0 ? 0.035 : 0.095;
        for (let j = 1; j <= 4; j++) {
          const r = mcpR + (tipR - mcpR) * ((j - 1) / 3);
          pts.push({ x: wx + Math.sin(a) * r, y: wy - Math.cos(a) * r, z: -0.005 * j });
        }
      }
      return pts;
    };

    let ts = 1000;
    const dynamicHits = [];
    for (let i = 0; i < 25; i++) {
      const p = i / 24;
      const wx = 0.5 + Math.cos(p * Math.PI * 2) * 0.08;
      const wy = 0.55 + Math.sin(p * Math.PI * 2) * 0.08;
      const d = pov.processFrame(null, makeFist(wx, wy), ts, { isWebcamMode: true });
      if (d && d.type === 'dynamic') dynamicHits.push(d);
      ts += 33;
    }
    for (let i = 0; i < 8; i++) {
      const d = pov.processFrame(null, makeFist(0.58, 0.55), ts, { isWebcamMode: true });
      if (d && d.type === 'dynamic') dynamicHits.push(d);
      ts += 33;
    }

    expect(dynamicHits.length).toBeGreaterThanOrEqual(1);
    expect(dynamicHits[0].label).toBe('xin_loi');
    expect(dynamicHits[0].confidence).toBeGreaterThanOrEqual(0.65);
  });
});
