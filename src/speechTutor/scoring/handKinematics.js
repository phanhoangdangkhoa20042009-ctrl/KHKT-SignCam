/**
 * Hand Kinematics & Trajectory Feature Extraction (Động Học Bàn Tay 3D)
 *
 * Pure mathematical helpers for real-time VSL gesture evaluation:
 * - Aspect-ratio-corrected 3D coordinates (default 4:3 camera canvas; safe `z ?? 0`)
 * - Wrist-centric, palm-scale-normalized coordinates (distance/scale invariant)
 * - Left-hand & selfie-mirror canonicalization (XOR rule so palm normal never inverts)
 * - 5-finger continuous joint curl angles [0..1] (scale- & rotation-invariant)
 * - Palm normal, palm forward, thumb direction, finger spread, thumb-index pinch
 * - Trajectory statistics (energy, reversals, 2D perspective growth, Z approach, circularity, jitter)
 */

import { angle3DScalar } from '@/recognition/features/geometry.js';

export const DEFAULT_CAMERA_ASPECT_RATIO = 4 / 3;

export const FINGER_NAMES = Object.freeze(['thumb', 'index', 'middle', 'ring', 'pinky']);

export const FINGER_NAMES_VI = Object.freeze({
  thumb: 'ngón cái',
  index: 'ngón trỏ',
  middle: 'ngón giữa',
  ring: 'ngón áp út',
  pinky: 'ngón út'
});

const FINGER_CHAINS = Object.freeze([
  [1, 2, 3, 4],     // thumb: CMC, MCP, IP, TIP
  [5, 6, 7, 8],     // index: MCP, PIP, DIP, TIP
  [9, 10, 11, 12],  // middle
  [13, 14, 15, 16], // ring
  [17, 18, 19, 20]  // pinky
]);

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function safeNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function vecSub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vecLen(v) {
  return Math.hypot(v.x, v.y, v.z);
}

function vecNormalize(v, fallback = { x: 0, y: 0, z: 1 }) {
  const len = vecLen(v);
  if (len < 1e-6) return { ...fallback };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function vecCross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

export function vecDot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function angleBetweenVectors(a, b) {
  const la = vecLen(a);
  const lb = vecLen(b);
  if (la < 1e-6 || lb < 1e-6) return 0;
  const cos = clamp(vecDot(a, b) / (la * lb), -1, 1);
  return Math.acos(cos);
}

function dist3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Resolve handedness + mirror canonicalization flag.
 *
 * Canonical frame = Right hand in viewer-mirrored/front-facing layout where
 * thumb/index MCP sits at negative X relative to pinky MCP (`q[5].x < q[17].x`),
 * yielding palmNormal = (0, 0, +1) when palm faces the camera.
 *
 * XOR rule (`isLeft !== isMirrored`):
 * - Right hand, unmirrored synthetic (`false !== false` -> false): kept as canonical
 * - Left hand, unmirrored synthetic (`true !== false` -> true): mirror X -> identical to Right
 * - Right hand, CSS-mirrored webcam (`false !== true` -> true): mirror raw unflipped X -> canonical
 * - Left hand, CSS-mirrored webcam (`true !== true` -> false): raw unflipped X is already canonical
 */
export function resolveCanonicalMirrorX(options = {}) {
  const handednessStr = typeof options.handedness === 'string'
    ? options.handedness.trim().toLowerCase()
    : '';
  // Explicit detected hand (`handedness`) takes precedence over user preference (`isLeftHanded`),
  // so a left-handed user raising their Right hand in mirrored webcam mode does NOT invert palmNormal.
  const isLeft = handednessStr === 'left'
    ? true
    : (handednessStr === 'right' ? false : options.isLeftHanded === true);
  const isMirrored = Boolean(options.isMirrored);
  return isLeft !== isMirrored;
}

/**
 * Convert 21 raw MediaPipe landmarks into aspect-ratio-corrected 3D points,
 * wrist-centric palm-scale-normalized canonical points, and depth variance metadata.
 */
export function canonicalizeHandLandmarks(landmarks, options = {}) {
  if (!Array.isArray(landmarks) || landmarks.length < 21) {
    return null;
  }

  const aspectRatio =
    Number.isFinite(options.aspectRatio) && options.aspectRatio > 0
      ? options.aspectRatio
      : DEFAULT_CAMERA_ASPECT_RATIO;
  const mirrorX = resolveCanonicalMirrorX(options);

  const rawPoints = new Array(21);
  let zSum = 0;
  for (let i = 0; i < 21; i++) {
    const pt = landmarks[i] || {};
    const x = safeNum(pt.x, 0) * aspectRatio;
    const y = safeNum(pt.y, 0);
    // MediaPipe HandLandmarker z shares roughly the same scale as x
    const z = safeNum(pt.z, 0) * aspectRatio;
    rawPoints[i] = { x, y, z };
    zSum += z;
  }

  const zMean = zSum / 21;
  let zSqSum = 0;
  for (let i = 0; i < 21; i++) {
    const dz = rawPoints[i].z - zMean;
    zSqSum += dz * dz;
  }
  const zStdRaw = Math.sqrt(zSqSum / 21);

  const wrist = rawPoints[0];
  const middleMcp = rawPoints[9];
  const indexMcp = rawPoints[5];
  const pinkyMcp = rawPoints[17];

  const palmScale2D = Math.max(0.01, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));
  const palmWidth3D = dist3(indexMcp, pinkyMcp);
  const middleLen3D = dist3(wrist, middleMcp);
  // Blend wrist->middleMcp with fallback to palm width if foreshortened
  const palmScale3D = Math.max(0.01, Math.max(middleLen3D, palmWidth3D * 0.95));
  const zStdNormalized = zStdRaw / palmScale3D;
  const hasDepthInfo = zStdNormalized > 0.025;

  const points = new Array(21);
  for (let i = 0; i < 21; i++) {
    const dx = (rawPoints[i].x - wrist.x) / palmScale3D;
    const dy = (rawPoints[i].y - wrist.y) / palmScale3D;
    const dz = (rawPoints[i].z - wrist.z) / palmScale3D;
    points[i] = {
      x: mirrorX ? -dx : dx,
      y: dy,
      z: dz
    };
  }

  return {
    points,
    wrist: {
      x: mirrorX ? -wrist.x : wrist.x,
      y: wrist.y,
      z: wrist.z
    },
    rawWrist: wrist,
    palmScale2D,
    palmScale3D,
    aspectRatio,
    mirrorX,
    hasDepthInfo,
    zStdNormalized
  };
}

/**
 * Compute continuous curl [0..1] for each of the 5 fingers [thumb, index, middle, ring, pinky].
 * 0 = fully straight/extended, ~0.45-0.55 = curved (C-shape/pinch), 1 = fully curled into palm.
 * Uses interior joint bend angles + scale-invariant reach ratio so both 3D MediaPipe hands
 * and flat 2D synthetic landmarks evaluate smoothly and accurately.
 */
export function computeFingerCurls(canonicalPoints) {
  const wrist = canonicalPoints[0];
  const pinkyMcp = canonicalPoints[17];
  const curls = new Array(5);
  const tipDists = new Array(5);

  // Thumb (index 0): joints [1 (CMC), 2 (MCP), 3 (IP), 4 (TIP)]
  {
    const [cmcIdx, mcpIdx, ipIdx, tipIdx] = FINGER_CHAINS[0];
    const cmc = canonicalPoints[cmcIdx];
    const mcp = canonicalPoints[mcpIdx];
    const ip = canonicalPoints[ipIdx];
    const tip = canonicalPoints[tipIdx];

    const mcpAngle = angle3DScalar(cmc.x, cmc.y, cmc.z, mcp.x, mcp.y, mcp.z, ip.x, ip.y, ip.z);
    const ipAngle = angle3DScalar(mcp.x, mcp.y, mcp.z, ip.x, ip.y, ip.z, tip.x, tip.y, tip.z);
    const mcpBend = Math.max(0, Math.PI - mcpAngle);
    const ipBend = Math.max(0, Math.PI - ipAngle);
    const bendCurl = clamp((0.40 * mcpBend + 0.60 * ipBend) / 1.30, 0, 1);

    const tipToPinkyMcp = dist3(tip, pinkyMcp);
    const adductCurl = clamp((1.22 - tipToPinkyMcp) / 0.62, 0, 1);

    const boneLen = dist3(wrist, cmc) + dist3(cmc, mcp) + dist3(mcp, ip) + dist3(ip, tip);
    const tipDist = dist3(wrist, tip);
    tipDists[0] = tipDist;
    const reachRatio = boneLen > 1e-5 ? tipDist / boneLen : 1;
    const reachCurl = clamp((0.94 - reachRatio) / 0.42, 0, 1);

    curls[0] = clamp(0.45 * bendCurl + 0.35 * adductCurl + 0.20 * reachCurl, 0, 1);
  }

  // Index, Middle, Ring, Pinky (indices 1..4)
  for (let f = 1; f < 5; f++) {
    const [mcpIdx, pipIdx, dipIdx, tipIdx] = FINGER_CHAINS[f];
    const mcp = canonicalPoints[mcpIdx];
    const pip = canonicalPoints[pipIdx];
    const dip = canonicalPoints[dipIdx];
    const tip = canonicalPoints[tipIdx];

    const mcpAngle = angle3DScalar(wrist.x, wrist.y, wrist.z, mcp.x, mcp.y, mcp.z, pip.x, pip.y, pip.z);
    const pipAngle = angle3DScalar(mcp.x, mcp.y, mcp.z, pip.x, pip.y, pip.z, dip.x, dip.y, dip.z);
    const dipAngle = angle3DScalar(pip.x, pip.y, pip.z, dip.x, dip.y, dip.z, tip.x, tip.y, tip.z);

    const mcpBend = Math.max(0, Math.PI - mcpAngle);
    const pipBend = Math.max(0, Math.PI - pipAngle);
    const dipBend = Math.max(0, Math.PI - dipAngle);

    // Total interior bend across MCP + PIP + DIP (0 = straight, ~1.5 = C-curve, >= 2.8 = fist)
    const bendCurl = clamp((0.85 * mcpBend + 1.15 * pipBend + 1.00 * dipBend) / 2.85, 0, 1);

    const boneLen = dist3(wrist, mcp) + dist3(mcp, pip) + dist3(pip, dip) + dist3(dip, tip);
    const tipDist = dist3(wrist, tip);
    tipDists[f] = tipDist;
    const reachRatio = boneLen > 1e-5 ? tipDist / boneLen : 1;
    const reachCurl = clamp((0.96 - reachRatio) / 0.50, 0, 1);

    curls[f] = clamp(0.65 * bendCurl + 0.35 * reachCurl, 0, 1);
  }

  return { curls, tipDists };
}

/**
 * Compute canonical palm normal and palm forward unit vectors from already-canonicalized points.
 * Because `canonicalPoints` already had X-mirroring applied for left/mirrored hands,
 * `v1 × v2` yields consistent orientation without inverting normal!
 */
export function computePalmFrame(canonicalPoints) {
  const wrist = canonicalPoints[0];
  const indexMcp = canonicalPoints[5];
  const middleMcp = canonicalPoints[9];
  const pinkyMcp = canonicalPoints[17];

  const v1 = vecSub(indexMcp, wrist);
  const v2 = vecSub(pinkyMcp, wrist);
  const palmNormal = vecNormalize(vecCross(v1, v2), { x: 0, y: 0, z: 1 });

  const midBase = {
    x: (indexMcp.x + middleMcp.x + pinkyMcp.x) / 3,
    y: (indexMcp.y + middleMcp.y + pinkyMcp.y) / 3,
    z: (indexMcp.z + middleMcp.z + pinkyMcp.z) / 3
  };
  const palmForward = vecNormalize(vecSub(midBase, wrist), { x: 0, y: -1, z: 0 });
  const thumbDirection = vecNormalize(vecSub(canonicalPoints[4], canonicalPoints[2]), { x: -0.5, y: -0.86, z: 0 });

  return { palmNormal, palmForward, thumbDirection };
}

/**
 * Extract full single-frame kinematics from raw MediaPipe 21 landmarks.
 */
export function extractHandKinematics(landmarks, options = {}) {
  const canon = canonicalizeHandLandmarks(landmarks, options);
  if (!canon) return null;

  const { points, wrist, rawWrist, palmScale2D, palmScale3D, hasDepthInfo, mirrorX, aspectRatio } = canon;
  const { curls, tipDists } = computeFingerCurls(points);
  const { palmNormal, palmForward, thumbDirection } = computePalmFrame(points);

  const thumbIndexPinch = dist3(points[4], points[8]);
  const thumbMiddlePinch = dist3(points[4], points[12]);
  const fingerSpreads = [
    dist3(points[8], points[12]),
    dist3(points[12], points[16]),
    dist3(points[16], points[20])
  ];

  // Key tip positions in canonical frame for jitter estimation
  const tips = [points[4], points[8], points[12], points[16], points[20]];

  return {
    points,
    wrist,
    rawWrist,
    palmScale2D,
    palmScale3D,
    hasDepthInfo,
    mirrorX,
    aspectRatio,
    curls,
    tipDists,
    palmNormal,
    palmForward,
    thumbDirection,
    thumbIndexPinch,
    thumbMiddlePinch,
    fingerSpreads,
    tips
  };
}

/**
 * Build 11-dimensional frame trajectory vector:
 * [dx, dy, dz, curl0, curl1, curl2, curl3, curl4, normalX, normalY, normalZ]
 * where (dx, dy, dz) is wrist displacement from anchor normalized by palmScale3D.
 */
export function buildTrajectoryFeatureVector(kinematics, anchorWrist) {
  const ref = anchorWrist || kinematics.wrist;
  const scale = Math.max(0.01, kinematics.palmScale3D);
  const dx = (kinematics.wrist.x - ref.x) / scale;
  const dy = (kinematics.wrist.y - ref.y) / scale;
  const dz = (kinematics.wrist.z - ref.z) / scale;

  return [
    dx,
    dy,
    dz,
    kinematics.curls[0],
    kinematics.curls[1],
    kinematics.curls[2],
    kinematics.curls[3],
    kinematics.curls[4],
    kinematics.palmNormal.x,
    kinematics.palmNormal.y,
    kinematics.palmNormal.z
  ];
}

/**
 * Count direction reversals along a 1D series with a noise hysteresis threshold.
 */
function countReversals(values, minStep = 0.04) {
  if (!values || values.length < 3) return 0;
  let reversals = 0;
  let lastDir = 0;
  let anchor = values[0];

  for (let i = 1; i < values.length; i++) {
    const diff = values[i] - anchor;
    if (Math.abs(diff) >= minStep) {
      const dir = diff > 0 ? 1 : -1;
      if (lastDir !== 0 && dir !== lastDir) {
        reversals++;
      }
      lastDir = dir;
      anchor = values[i];
    }
  }
  return reversals;
}

/**
 * Compute comprehensive trajectory statistics over a sliding history buffer.
 * Each history item has:
 * `{ timestampMs, wrist, palmScale2D, palmScale3D, curls, tipDists, thumbIndexPinch, tips, palmNormal }`
 */
export function extractTrajectoryStats(history) {
  const n = Array.isArray(history) ? history.length : 0;
  if (n === 0) {
    return {
      frameCount: 0,
      durationMs: 0,
      pathEnergy: 0,
      xEnergy: 0,
      yEnergy: 0,
      zEnergy: 0,
      xRange: 0,
      yRange: 0,
      zRange: 0,
      xReversals: 0,
      yReversals: 0,
      yLift: 0,
      yDrop: 0,
      rawYLift: 0,
      scaleGrowth2D: 0,
      scaleShrink2D: 0,
      zApproach: 0,
      zRetreat: 0,
      circleArea: 0,
      fingerCurlRange: 0,
      fingerTipDistRange: 0,
      fingerReversals: 0,
      pinchRange: 0,
      pinchReversals: 0,
      tipJitterRMS: 0
    };
  }

  const first = history[0];
  const last = history[n - 1];
  const durationMs = Math.max(0, safeNum(last.timestampMs, 0) - safeNum(first.timestampMs, 0));

  let meanScale = 0;
  let minScale2D = Infinity;
  let maxScale2D = -Infinity;
  for (let i = 0; i < n; i++) {
    meanScale += history[i].palmScale3D;
    if (history[i].palmScale2D < minScale2D) minScale2D = history[i].palmScale2D;
    if (history[i].palmScale2D > maxScale2D) maxScale2D = history[i].palmScale2D;
  }
  meanScale = Math.max(0.01, meanScale / n);

  const normX = new Array(n);
  const normY = new Array(n);
  const normZ = new Array(n);
  const avgFingerCurl = new Array(n);
  const pinchSeries = new Array(n);

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let minIdxCurl = Infinity, maxIdxCurl = -Infinity;
  let minMidCurl = Infinity, maxMidCurl = -Infinity;
  let minRingCurl = Infinity, maxRingCurl = -Infinity;
  let minIdxTip = Infinity, maxIdxTip = -Infinity;
  let minMidTip = Infinity, maxMidTip = -Infinity;
  let minPinch = Infinity, maxPinch = -Infinity;

  let pathEnergy = 0;
  let xEnergy = 0;
  let yEnergy = 0;
  let zEnergy = 0;

  for (let i = 0; i < n; i++) {
    const h = history[i];
    const nx = (h.wrist.x - first.wrist.x) / meanScale;
    const ny = (h.wrist.y - first.wrist.y) / meanScale;
    const nz = (h.wrist.z - first.wrist.z) / meanScale;
    normX[i] = nx;
    normY[i] = ny;
    normZ[i] = nz;

    if (nx < minX) minX = nx;
    if (nx > maxX) maxX = nx;
    if (ny < minY) minY = ny;
    if (ny > maxY) maxY = ny;
    if (nz < minZ) minZ = nz;
    if (nz > maxZ) maxZ = nz;

    const ic = h.curls[1];
    const mc = h.curls[2];
    const rc = h.curls[3];
    avgFingerCurl[i] = (ic + mc + rc) / 3;

    if (ic < minIdxCurl) minIdxCurl = ic;
    if (ic > maxIdxCurl) maxIdxCurl = ic;
    if (mc < minMidCurl) minMidCurl = mc;
    if (mc > maxMidCurl) maxMidCurl = mc;
    if (rc < minRingCurl) minRingCurl = rc;
    if (rc > maxRingCurl) maxRingCurl = rc;

    const it = h.tipDists[1];
    const mt = h.tipDists[2];
    if (it < minIdxTip) minIdxTip = it;
    if (it > maxIdxTip) maxIdxTip = it;
    if (mt < minMidTip) minMidTip = mt;
    if (mt > maxMidTip) maxMidTip = mt;

    const p = h.thumbIndexPinch;
    pinchSeries[i] = p;
    if (p < minPinch) minPinch = p;
    if (p > maxPinch) maxPinch = p;

    if (i > 0) {
      const ddx = nx - normX[i - 1];
      const ddy = ny - normY[i - 1];
      const ddz = nz - normZ[i - 1];
      xEnergy += Math.abs(ddx);
      yEnergy += Math.abs(ddy);
      zEnergy += Math.abs(ddz);
      pathEnergy += Math.hypot(ddx, ddy, ddz);
    }
  }

  // Perspective 2D scale growth (from earliest baseline or minimum within window)
  const baseScale2D = Math.max(0.01, first.palmScale2D);
  const scaleGrowthFromStart = (last.palmScale2D / baseScale2D) - 1;
  const scaleGrowthPeak = minScale2D > 0.01 ? (last.palmScale2D / minScale2D) - 1 : 0;
  const scaleGrowth2D = Math.max(0, scaleGrowthFromStart, scaleGrowthPeak * 0.9);
  const scaleShrink2D = Math.max(0, 1 - (last.palmScale2D / Math.max(0.01, maxScale2D)));

  // Wrist Z approach (in MediaPipe, closer to camera => more negative z)
  const zApproach = Math.max(0, (maxZ - normZ[n - 1]), -normZ[n - 1]);
  const zRetreat = Math.max(0, (normZ[n - 1] - minZ), normZ[n - 1]);

  // Normalized upward lift (image Y decreases upward) and downward press
  const yLift = Math.max(0, maxY - normY[n - 1], -normY[n - 1]);
  const yDrop = Math.max(0, normY[n - 1] - minY, normY[n - 1]);
  const rawYLift = Math.max(0, first.wrist.y - last.wrist.y);

  // Shoelace signed area in XY for circular gestures
  let signedArea2 = 0;
  if (n >= 4) {
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) {
      cx += normX[i];
      cy += normY[i];
    }
    cx /= n;
    cy /= n;
    for (let i = 0; i < n - 1; i++) {
      const ax = normX[i] - cx;
      const ay = normY[i] - cy;
      const bx = normX[i + 1] - cx;
      const by = normY[i + 1] - cy;
      signedArea2 += ax * by - ay * bx;
    }
  }
  const circleArea = Math.abs(signedArea2) * 0.5;

  // Tip jitter RMS (second-order finite difference over last 8 frames)
  let tipJitterRMS = 0;
  const jitterStart = Math.max(2, n - 8);
  let jitterSumSq = 0;
  let jitterCount = 0;
  for (let i = jitterStart; i < n; i++) {
    const t0 = history[i - 2].tips;
    const t1 = history[i - 1].tips;
    const t2 = history[i].tips;
    if (!t0 || !t1 || !t2) continue;
    for (let f = 0; f < 5; f++) {
      const ax = t2[f].x - 2 * t1[f].x + t0[f].x;
      const ay = t2[f].y - 2 * t1[f].y + t0[f].y;
      const az = t2[f].z - 2 * t1[f].z + t0[f].z;
      jitterSumSq += ax * ax + ay * ay + az * az;
      jitterCount++;
    }
  }
  if (jitterCount > 0) {
    tipJitterRMS = Math.sqrt(jitterSumSq / jitterCount);
  }

  return {
    frameCount: n,
    durationMs,
    pathEnergy,
    xEnergy,
    yEnergy,
    zEnergy,
    xRange: maxX - minX,
    yRange: maxY - minY,
    zRange: maxZ - minZ,
    xReversals: countReversals(normX, 0.06),
    yReversals: countReversals(normY, 0.06),
    yLift,
    yDrop,
    rawYLift,
    scaleGrowth2D,
    scaleShrink2D,
    zApproach,
    zRetreat,
    circleArea,
    fingerCurlRange: (maxIdxCurl - minIdxCurl) + (maxMidCurl - minMidCurl) + 0.5 * (maxRingCurl - minRingCurl),
    fingerTipDistRange: (maxIdxTip - minIdxTip) + (maxMidTip - minMidTip),
    fingerReversals: countReversals(avgFingerCurl, 0.08),
    pinchRange: maxPinch - minPinch,
    pinchReversals: countReversals(pinchSeries, 0.03),
    tipJitterRMS
  };
}
