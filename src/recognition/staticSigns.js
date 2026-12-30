/**
 * Static Sign Heuristic Detector: Nhận diện các ký hiệu tĩnh bằng hình học
 * Hoạt động tức thì không cần phân tích chuỗi chuyển động DTW:
 * - OK / Tuyệt vời (tuyet_voi)
 * - Đồng ý / Thumbs Up (dong_y)
 * - Không đồng ý / Thumbs Down (khong_dong_y)
 * - Tôi yêu bạn / I Love You (yeu_thuong)
 * - Chiến thắng / Victory (chien_thang)
 * - Hãy gọi cho tôi / Call Me (goi_cho_toi)
 * - Xin chú ý / Chỉ lên (chu_y)
 * Hỗ trợ nhận diện chính xác cho cả bàn tay TRÁI và bàn tay PHẢI.
 */

import { dist3D, angle3D } from './features/geometry.js';

/** 15 anatomical finger flexion triplets (A, B, C) aligned 1-to-1 with Python s02_geometry. */
export const FINGER_FLEXION_TRIPLETS = Object.freeze([
  [0, 1, 2], [1, 2, 3], [2, 3, 4],
  [0, 5, 6], [5, 6, 7], [6, 7, 8],
  [0, 9, 10], [9, 10, 11], [10, 11, 12],
  [0, 13, 14], [13, 14, 15], [14, 15, 16],
  [0, 17, 18], [17, 18, 19], [18, 19, 20]
]);

/** 4 adjacent inter-finger spread pairs aligned 1-to-1 with Python s02_geometry. */
export const FINGER_SPREAD_PAIRS = Object.freeze([
  [[2, 4], [5, 6]],
  [[5, 6], [9, 10]],
  [[9, 10], [13, 14]],
  [[13, 14], [17, 18]]
]);

/**
 * Extract scale-invariant, translation-invariant, left/right mirror-aligned 3D hand geometry
 * descriptor matching Python `s02_geometry` (15 flexion rad + 4 spread rad + unit palm normal).
 * @param {Array<{x: number, y: number, z?: number}>} handPoints
 * @param {{ handedness?: string, isLeftHanded?: boolean, mirrorX?: boolean }} [options]
 */
export function extractHandGeometryDescriptor(handPoints, options = {}) {
  if (!Array.isArray(handPoints) || handPoints.length < 21) return null;
  const wrist = handPoints[0];
  const palmScale = dist3D(wrist, handPoints[9]);
  if (!Number.isFinite(palmScale) || palmScale < 1e-6) return null;

  const isLeft = Boolean(
    options.isLeftHanded ||
    (typeof options.handedness === 'string' && options.handedness.toLowerCase().startsWith('l'))
  );
  const mirrorSign = options.mirrorX ? -1 : 1;

  const pts = handPoints.slice(0, 21).map((p) => ({
    x: ((p.x - wrist.x) * mirrorSign) / palmScale,
    y: (p.y - wrist.y) / palmScale,
    z: ((p.z || 0) - (wrist.z || 0)) / palmScale
  }));

  const flexion15 = new Float32Array(15);
  for (let i = 0; i < 15; i++) {
    const [a, b, c] = FINGER_FLEXION_TRIPLETS[i];
    const interior = angle3D(pts[a], pts[b], pts[c]);
    flexion15[i] = Math.max(0, Math.min(Math.PI, Math.PI - interior));
  }

  const spread4 = new Float32Array(4);
  for (let i = 0; i < 4; i++) {
    const [[a0, a1], [b0, b1]] = FINGER_SPREAD_PAIRS[i];
    const v1x = pts[a1].x - pts[a0].x;
    const v1y = pts[a1].y - pts[a0].y;
    const v1z = pts[a1].z - pts[a0].z;
    const v2x = pts[b1].x - pts[b0].x;
    const v2y = pts[b1].y - pts[b0].y;
    const v2z = pts[b1].z - pts[b0].z;
    const denom = Math.sqrt((v1x * v1x + v1y * v1y + v1z * v1z) * (v2x * v2x + v2y * v2y + v2z * v2z));
    if (denom > 1e-7) {
      const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y + v1z * v2z) / denom));
      spread4[i] = Math.acos(cos);
    }
  }

  // Unit palm normal (index MCP x pinky MCP, sign-aligned for left/right symmetry)
  const ix = pts[5].x, iy = pts[5].y, iz = pts[5].z;
  const px = pts[17].x, py = pts[17].y, pz = pts[17].z;
  let nx = iy * pz - iz * py;
  let ny = iz * px - ix * pz;
  let nz = ix * py - iy * px;
  const flipSign = (isLeft ? -1 : 1) * mirrorSign;
  nx *= flipSign;
  ny *= flipSign;
  nz *= flipSign;
  const nNorm = Math.sqrt(nx * nx + ny * ny + nz * nz);
  const palmNormal = nNorm > 1e-7 ? [nx / nNorm, ny / nNorm, nz / nNorm] : [0, 0, 1];

  const curls5 = [0, 1, 2, 3, 4].map((fi) => {
    const base = fi * 3;
    const sum = flexion15[base] + flexion15[base + 1] + flexion15[base + 2];
    return Math.max(0, Math.min(1, sum / (fi === 0 ? 2.1 : 3.2)));
  });

  return {
    flexion15,
    spread4,
    palmNormal,
    curls5,
    palmScale
  };
}

/**
 * Compute scale- and mirror-invariant geometric similarity in [0, 1] between two static hand pose descriptors.
 * @param {ReturnType<typeof extractHandGeometryDescriptor>} descA
 * @param {ReturnType<typeof extractHandGeometryDescriptor>} descB
 */
export function computeStaticPoseSimilarity(descA, descB) {
  if (!descA || !descB) return 0;
  let flexErr = 0;
  for (let i = 0; i < 15; i++) {
    flexErr += Math.abs(descA.flexion15[i] - descB.flexion15[i]);
  }
  const meanFlexErr = flexErr / 15;
  const flexSim = Math.exp(-(meanFlexErr * meanFlexErr) / (2 * 0.42 * 0.42));

  let spreadErr = 0;
  for (let i = 0; i < 4; i++) {
    spreadErr += Math.abs(descA.spread4[i] - descB.spread4[i]);
  }
  const meanSpreadErr = spreadErr / 4;
  const spreadSim = Math.exp(-(meanSpreadErr * meanSpreadErr) / (2 * 0.35 * 0.35));

  const dot = Math.max(
    -1,
    Math.min(
      1,
      descA.palmNormal[0] * descB.palmNormal[0] +
      descA.palmNormal[1] * descB.palmNormal[1] +
      descA.palmNormal[2] * descB.palmNormal[2]
    )
  );
  const palmSim = 0.5 * (1 + dot);

  const weighted = 0.68 * flexSim + 0.17 * spreadSim + 0.15 * palmSim;
  // Geometric handshape gate: matching palm orientation alone cannot pass when finger flexion differs strongly,
  // while ±20°–30° camera/palm angle shift stays well above threshold.
  const gated = weighted * (0.40 + 0.60 * flexSim);
  return Math.max(0, Math.min(1, gated));
}

/**
 * Match a live static hand pose against an open-vocab bank of static pose prototypes
 * using SO(3) rotation-tolerant & 5–20% pose-variance-tolerant 15-flexion + 4-spread geometry.
 *
 * @param {Array<{x: number, y: number, z?: number}>} handPoints
 * @param {Array<{ label: string, title?: string, spokenVi?: string, descriptor?: object, handPoints?: Array }>} prototypes
 * @param {{ minSimilarity?: number, minMargin?: number, handedness?: string, isLeftHanded?: boolean, mirrorX?: boolean }} [options]
 */
export function matchStaticPosePrototypes(handPoints, prototypes, options = {}) {
  if (!Array.isArray(handPoints) || handPoints.length < 21 || !Array.isArray(prototypes) || prototypes.length === 0) {
    return null;
  }
  const queryDesc = extractHandGeometryDescriptor(handPoints, options);
  if (!queryDesc) return null;

  const minSimilarity = options.minSimilarity ?? 0.72;
  const minMargin = options.minMargin ?? 0.03;
  const ranked = [];

  for (let i = 0; i < prototypes.length; i++) {
    const proto = prototypes[i];
    if (!proto || !proto.label) continue;
    const protoDesc = proto.descriptor || (proto.handPoints ? extractHandGeometryDescriptor(proto.handPoints, options) : null);
    if (!protoDesc) continue;
    const sim = computeStaticPoseSimilarity(queryDesc, protoDesc);
    ranked.push({
      label: proto.label,
      title: proto.title || proto.label,
      spokenVi: proto.spokenVi || proto.title || proto.label,
      confidence: Number(sim.toFixed(4)),
      score: Number(sim.toFixed(4))
    });
  }

  if (ranked.length === 0) return null;
  ranked.sort((a, b) => b.confidence - a.confidence);
  const best = ranked[0];
  const second = ranked.find(r => r.label !== best.label) || null;
  const margin = Number((best.confidence - (second ? second.confidence : 0)).toFixed(4));

  if (best.confidence < minSimilarity || (second && margin < minMargin)) {
    return null;
  }

  return {
    label: best.label,
    title: best.title,
    spokenVi: best.spokenVi,
    confidence: best.confidence,
    margin,
    isStatic: true,
    source: 'static-prototype',
    topCandidates: ranked.slice(0, 5)
  };
}

export function detectStaticSign(handPoints) {
  if (!handPoints || handPoints.length < 21) return null;

  const wrist = handPoints[0];
  const palmScale = dist3D(wrist, handPoints[9]) || 0.1;

  const thumbTipDist = dist3D(handPoints[4], wrist) / palmScale;
  const indexTipDist = dist3D(handPoints[8], wrist) / palmScale;
  const middleTipDist = dist3D(handPoints[12], wrist) / palmScale;
  const ringTipDist = dist3D(handPoints[16], wrist) / palmScale;
  const pinkyTipDist = dist3D(handPoints[20], wrist) / palmScale;

  // Khoảng cách giữa các đầu ngón
  const thumbIndexDist = dist3D(handPoints[4], handPoints[8]) / palmScale;
  const indexMiddleDist = dist3D(handPoints[8], handPoints[12]) / palmScale;

  // 0. Open Hand / Xin chào: Bàn tay giơ cao, các ngón tay hướng lên trên và xòe thẳng (tư thế vẫy chào)
  // Chuẩn hóa ngưỡng độ cao ngón tay theo palmScale + chịu nghiêng cổ tay ±25°–30° và 5–20% biến thiên độ duỗi ngón
  const isUpright = handPoints[12].y < wrist.y - 0.72 * palmScale && handPoints[8].y < wrist.y - 0.60 * palmScale;
  const isElevated = wrist.y < 0.85; // Cho phép tay thấp hơn nhẹ ở góc webcam rộng
  if (isUpright && isElevated && thumbTipDist > 0.95 && indexTipDist > 1.10 && middleTipDist > 1.12 && ringTipDist > 1.06 && pinkyTipDist > 0.90 && thumbIndexDist > 0.42) {
    return {
      label: 'chao_ban',
      rule: 'Open_Hand',
      alias: 'chao_ban',
      title: 'Xin chào',
      spokenVi: 'Xin chào bạn',
      spokenEn: 'Hello, nice to meet you',
      confidence: 0.93,
      icon: '👋'
    };
  }

  // 1. OK Sign / Tuyệt vời: Ngón cái và ngón trỏ chạm nhau tạo vòng tròn, 3 ngón còn lại xòe thẳng (chịu lệch 5-20%)
  if (thumbIndexDist < 0.50 && middleTipDist > 1.10 && ringTipDist > 1.06 && pinkyTipDist > 0.90) {
    return {
      label: 'tuyet_voi',
      rule: 'OK',
      alias: 'OK',
      title: 'Tuyệt vời / OK',
      spokenVi: 'Tuyệt vời, rất tốt',
      spokenEn: 'Great, very good',
      confidence: 0.94,
      icon: '👌'
    };
  }

  // 2. Thumbs Up / Đồng ý: Ngón cái giơ lên cao hẳn trên nắm tay (chịu nghiêng tay ±25°–30° nhưng vẫn tách bạch chữ A)
  const isThumbHigher = handPoints[4].y < handPoints[3].y
    && handPoints[4].y < handPoints[2].y
    && handPoints[4].y < handPoints[5].y - 0.30 * palmScale;
  const areFingersFolded = indexTipDist < 1.18 && middleTipDist < 1.18 && ringTipDist < 1.18 && pinkyTipDist < 1.18;
  if (isThumbHigher && thumbTipDist > 0.98 && areFingersFolded) {
    return {
      label: 'dong_y',
      rule: 'Thumb_Up',
      alias: 'Thumb_Up',
      title: 'Đồng ý',
      spokenVi: 'Tôi đồng ý',
      spokenEn: 'I agree',
      confidence: 0.92,
      icon: '👍'
    };
  }

  // 3. Thumbs Down / Không đồng ý: Ngón cái chúc xuống dưới, 4 ngón còn lại nắm chặt
  const isThumbLower = handPoints[4].y > handPoints[3].y && handPoints[4].y > handPoints[2].y;
  if (isThumbLower && thumbTipDist > 0.98 && areFingersFolded) {
    return {
      label: 'khong_dong_y',
      rule: 'Thumb_Down',
      alias: 'Thumb_Down',
      title: 'Không đồng ý',
      spokenVi: 'Tôi không đồng ý',
      spokenEn: 'I disagree',
      confidence: 0.91,
      icon: '👎'
    };
  }

  // 4. I Love You (ILY): Ngón cái, ngón trỏ, ngón út mở; ngón giữa và ngón áp út gập (chịu 5-20% variance)
  if (thumbTipDist > 0.95 && indexTipDist > 1.10 && pinkyTipDist > 1.02 && middleTipDist < 1.05 && ringTipDist < 1.05) {
    return {
      label: 'yeu_thuong',
      rule: 'ILoveYou',
      alias: 'ILoveYou',
      title: 'Tôi yêu bạn (I Love You)',
      spokenVi: 'Tôi yêu quý các bạn rất nhiều',
      spokenEn: 'I love you so much',
      confidence: 0.93,
      icon: '🤟'
    };
  }

  // 5. Call Me: Ngón cái và ngón út mở rộng, 3 ngón giữa gập sát lòng bàn tay
  if (thumbTipDist > 1.02 && pinkyTipDist > 1.02 && indexTipDist < 1.02 && middleTipDist < 1.02 && ringTipDist < 1.02) {
    return {
      label: 'goi_cho_toi',
      rule: 'Call_Me',
      alias: 'Call_Me',
      title: 'Hãy gọi cho tôi',
      spokenVi: 'Hãy gọi điện thoại cho tôi nhé',
      spokenEn: 'Please give me a call',
      confidence: 0.91,
      icon: '🤙'
    };
  }

  // 6. Victory / Peace (Chữ V): Ngón trỏ và ngón giữa giơ thẳng xòe chữ V, các ngón còn lại gập
  if (indexTipDist > 1.12 && middleTipDist > 1.12 && ringTipDist < 1.05 && pinkyTipDist < 1.05 && indexMiddleDist > 0.25) {
    return {
      label: 'chien_thang',
      rule: 'Victory',
      alias: 'Victory',
      title: 'Chiến thắng (Chữ V)',
      spokenVi: 'Chiến thắng và hòa bình',
      spokenEn: 'Peace and victory',
      confidence: 0.92,
      icon: '✌️'
    };
  }

  // 7. Pointing Up: Chỉ có ngón trỏ giơ cao, các ngón còn lại khép
  if (indexTipDist > 1.12 && middleTipDist < 1.05 && ringTipDist < 1.05 && pinkyTipDist < 1.05 && thumbTipDist < 1.05) {
    return {
      label: 'chu_y',
      rule: 'Pointing_Up',
      alias: 'Pointing_Up',
      title: 'Xin chú ý / Chỉ lên',
      spokenVi: 'Xin mọi người hãy chú ý',
      spokenEn: 'Attention please',
      confidence: 0.90,
      icon: '☝️'
    };
  }

  return null;
}

/**
 * Task 3.3 (Ý tưởng 13): Bộ đệm chống dội đánh vần ngón tay (Fingerspelling Debounce Engine)
 * - State Stability Trigger: Giữ nguyên hình thái bàn tay >= stabilityWindowMs (mặc định 120ms) mới ghi nhận.
 * - Transition Gap: Nhận diện khoảng dịch chuyển ngón tay hoặc cử động giữa 2 ký tự trùng nhau để cho phép gõ từ có chữ cái kép.
 */
export class FingerspellingDebouncer {
  constructor(options = {}) {
    this.stabilityWindowMs = options.stabilityWindowMs || 120;
    this.duplicateCooldownMs = options.duplicateCooldownMs || 400;
    this.transitionGapThreshold = options.transitionGapThreshold || 0.08;

    this.currentCandidate = null;
    this.candidateStartTime = 0;
    this.lastEmittedLetter = null;
    this.lastEmittedTime = 0;
    this.transitionDetected = false;
  }

  process(letter, timestamp = performance.now(), handMovement = 0) {
    if (!letter) {
      this.currentCandidate = null;
      this.candidateStartTime = 0;
      this.transitionDetected = true;
      return null;
    }

    if (handMovement > this.transitionGapThreshold) {
      this.transitionDetected = true;
      this.candidateStartTime = timestamp;
      return null;
    }

    if (letter !== this.currentCandidate) {
      this.currentCandidate = letter;
      this.candidateStartTime = timestamp;
      return null;
    }

    const stableDuration = timestamp - this.candidateStartTime;
    if (stableDuration >= this.stabilityWindowMs) {
      const elapsedSinceLast = timestamp - this.lastEmittedTime;

      if (letter === this.lastEmittedLetter) {
        if (!this.transitionDetected && elapsedSinceLast < this.duplicateCooldownMs) {
          return null;
        }
      }

      this.lastEmittedLetter = letter;
      this.lastEmittedTime = timestamp;
      this.transitionDetected = false;
      this.candidateStartTime = timestamp;

      return {
        letter,
        timestamp,
        duration: stableDuration
      };
    }

    return null;
  }

  reset() {
    this.currentCandidate = null;
    this.candidateStartTime = 0;
    this.lastEmittedLetter = null;
    this.lastEmittedTime = 0;
    this.transitionDetected = false;
  }
}

