/**
 * SO(3) Angle-Invariant & Pose-Variance Tolerant Geometric Matcher
 *
 * Extracts torso/wrist-relative rotation-invariant descriptors directly from 162-dim
 * Observer/POV feature vectors so live gestures at ±20°–30° off-axis camera angles
 * (yaw/pitch/roll) and 5–20% user pose/timing variance remain tightly matched.
 *
 * Mathematical invariance:
 * - Pairwise 3D Euclidean distances between hand landmarks (wrist-centered, palm-scaled)
 *   are 100% invariant to any SO(3) 3D rotation (yaw, pitch, roll) and camera distance.
 * - Elbow & shoulder flexion angles ([8, 9] and [18, 19]) are 100% invariant to camera yaw/roll.
 * - Inter-hand 3D distance ([161]) is 100% invariant to 3D camera rotation.
 */

// Key hand landmark indices (within 21-point wrist-relative block [0..62]):
// 0: wrist, 4: thumb_tip, 5: index_mcp, 8: index_tip, 9: middle_mcp,
// 12: middle_tip, 13: ring_mcp, 16: ring_tip, 17: pinky_mcp, 20: pinky_tip
const HAND_PAIR_INDICES = [
  // Tip-to-MCP curl distances (5) — captures finger flexion independent of 3D orientation
  [4, 5], [8, 5], [12, 9], [16, 13], [20, 17],
  // Inter-fingertip spread & pinch distances (6) — distinguishes OK, V, ILY, Fist, Open Palm
  [4, 8], [4, 12], [4, 20], [8, 12], [12, 16], [16, 20],
  // Cross-palm structural distances (3) — thumb opposition & pinky curl
  [4, 17], [8, 17], [12, 5]
];

export const SINGLE_HAND_INV_DIM = 5 + HAND_PAIR_INDICES.length; // 5 tip-wrist + 14 pairs = 19
export const FRAME_ANGLE_INV_DIM = 4 + SINGLE_HAND_INV_DIM * 2 + 1; // 4 arm angles + 38 hands + 1 inter = 43

function writeSingleHandInvariant(frame162, handOffset, presenceIdx, out, outOffset) {
  const present = frame162[presenceIdx] > 0.5;
  if (!present) {
    for (let i = 0; i < SINGLE_HAND_INV_DIM; i++) out[outOffset + i] = 0;
    return false;
  }

  // 1. 5 fingertip-to-wrist distances already stored at [handOffset + 63 .. handOffset + 67]
  let ptr = outOffset;
  const tipBase = handOffset + 63;
  for (let i = 0; i < 5; i++) {
    out[ptr++] = frame162[tipBase + i] || 0;
  }

  // 2. 14 pairwise 3D distances inside the wrist-relative 21-landmark block
  for (let p = 0; p < HAND_PAIR_INDICES.length; p++) {
    const a = handOffset + HAND_PAIR_INDICES[p][0] * 3;
    const b = handOffset + HAND_PAIR_INDICES[p][1] * 3;
    const dx = (frame162[a] || 0) - (frame162[b] || 0);
    const dy = (frame162[a + 1] || 0) - (frame162[b + 1] || 0);
    const dz = (frame162[a + 2] || 0) - (frame162[b + 2] || 0);
    out[ptr++] = Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  return true;
}

/**
 * Extract a 43-dim SO(3) rotation-invariant descriptor from a 162-dim Observer/POV frame.
 * @param {Array<number>|Float32Array} frame162
 * @param {Float32Array} [out]
 * @returns {Float32Array}
 */
export function extractAngleInvariantFrameSignature(frame162, out = null) {
  const sig = out && out.length >= FRAME_ANGLE_INV_DIM ? out : new Float32Array(FRAME_ANGLE_INV_DIM);
  if (!frame162 || frame162.length < 162) {
    sig.fill(0);
    return sig;
  }

  // Arm flexion angles (rotation-invariant joint angles)
  sig[0] = frame162[0] > 0.5 ? (frame162[8] || 0) : 0;   // left elbow angle
  sig[1] = frame162[0] > 0.5 ? (frame162[9] || 0) : 0;   // left shoulder angle
  sig[2] = frame162[10] > 0.5 ? (frame162[18] || 0) : 0; // right elbow angle
  sig[3] = frame162[10] > 0.5 ? (frame162[19] || 0) : 0; // right shoulder angle

  // Left hand [20..88], presence at 88
  const hasLeft = writeSingleHandInvariant(frame162, 20, 88, sig, 4);
  // Right hand [89..157], presence at 157
  const hasRight = writeSingleHandInvariant(frame162, 89, 157, sig, 4 + SINGLE_HAND_INV_DIM);

  // Inter-hand 3D distance [161]
  sig[4 + SINGLE_HAND_INV_DIM * 2] = (hasLeft && hasRight) ? (frame162[161] || 0) : 0;
  return sig;
}

/**
 * Compute weighted Euclidean distance between two 43-dim angle-invariant frame signatures.
 * Normalized to the same numerical scale as 162-dim `frameDistance` for smooth blending.
 */
export function computeAngleInvariantFrameDistance(sigA, sigB, options = {}) {
  const armAngleWeight = options.armAngleWeight !== undefined ? options.armAngleWeight : 1.6;
  const handPairWeight = options.handPairWeight !== undefined ? options.handPairWeight : 0.72;
  const interWeight = options.interWeight !== undefined ? options.interWeight : 1.2;

  let sArm = 0;
  for (let i = 0; i < 4; i++) {
    const d = sigA[i] - sigB[i];
    sArm += d * d;
  }

  let sHand = 0;
  const handEnd = 4 + SINGLE_HAND_INV_DIM * 2;
  for (let i = 4; i < handEnd; i++) {
    const d = sigA[i] - sigB[i];
    sHand += d * d;
  }

  const dInter = sigA[handEnd] - sigB[handEnd];
  const sInter = dInter * dInter;

  return Math.sqrt(
    armAngleWeight * armAngleWeight * sArm +
    handPairWeight * handPairWeight * sHand +
    interWeight * interWeight * sInter
  );
}

const _invPrevRow = new Float64Array(64);
const _invCurrRow = new Float64Array(64);
const _scratchSig = new Float32Array(FRAME_ANGLE_INV_DIM);

/**
 * Pack up to `maxSteps` evenly spaced frames of a 162-dim sequence into a single contiguous
 * Float32Array(steps * 43) for zero-allocation caching on templates and once-per-query extraction.
 * @param {Array<Array<number>|Float32Array>} seq
 * @param {number} [maxSteps=15]
 * @param {Float32Array|null} [outFlat=null]
 * @returns {{ flat: Float32Array, steps: number }}
 */
export function extractAngleInvariantSequenceSignatures(seq, maxSteps = 15, outFlat = null) {
  if (!Array.isArray(seq) || seq.length === 0) {
    return { flat: new Float32Array(0), steps: 0 };
  }
  const steps = Math.min(maxSteps, seq.length);
  const need = steps * FRAME_ANGLE_INV_DIM;
  const flat = (outFlat && outFlat.length >= need) ? outFlat : new Float32Array(need);
  const maxIdx = seq.length - 1;
  for (let i = 0; i < steps; i++) {
    const idx = steps > 1 ? Math.round((i / (steps - 1)) * maxIdx) : 0;
    extractAngleInvariantFrameSignature(seq[idx], _scratchSig);
    flat.set(_scratchSig, i * FRAME_ANGLE_INV_DIM);
  }
  return { flat, steps };
}

/**
 * Zero-allocation Sakoe-Chiba DTW distance between two pre-packed flat angle-invariant sequences.
 */
export function computeAngleInvariantFlatDistance(flatA, stepsA, flatB, stepsB, options = {}) {
  if (!flatA || !flatB || stepsA <= 0 || stepsB <= 0) return Infinity;
  const armW2 = (options.armAngleWeight !== undefined ? options.armAngleWeight : 1.6) ** 2;
  const handW2 = (options.handPairWeight !== undefined ? options.handPairWeight : 0.72) ** 2;
  const interW2 = (options.interWeight !== undefined ? options.interWeight : 1.2) ** 2;

  const band = Math.max(2, Math.round(Math.max(stepsA, stepsB) * 0.28) + Math.abs(stepsA - stepsB));
  const prev = stepsB + 1 <= _invPrevRow.length ? _invPrevRow : new Float64Array(stepsB + 1);
  const curr = stepsB + 1 <= _invCurrRow.length ? _invCurrRow : new Float64Array(stepsB + 1);
  for (let j = 0; j <= stepsB; j++) prev[j] = Infinity;
  prev[0] = 0;

  const handEnd = 4 + SINGLE_HAND_INV_DIM * 2;
  for (let i = 1; i <= stepsA; i++) {
    for (let j = 0; j <= stepsB; j++) curr[j] = Infinity;
    const jStart = Math.max(1, i - band);
    const jEnd = Math.min(stepsB, i + band);
    const offA = (i - 1) * FRAME_ANGLE_INV_DIM;
    for (let j = jStart; j <= jEnd; j++) {
      const offB = (j - 1) * FRAME_ANGLE_INV_DIM;
      let sArm = 0;
      for (let k = 0; k < 4; k++) {
        const d = flatA[offA + k] - flatB[offB + k];
        sArm += d * d;
      }
      let sHand = 0;
      for (let k = 4; k < handEnd; k++) {
        const d = flatA[offA + k] - flatB[offB + k];
        sHand += d * d;
      }
      const dInter = flatA[offA + handEnd] - flatB[offB + handEnd];
      const cost = Math.sqrt(armW2 * sArm + handW2 * sHand + interW2 * dInter * dInter);

      let m = prev[j];
      if (curr[j - 1] < m) m = curr[j - 1];
      if (prev[j - 1] < m) m = prev[j - 1];
      curr[j] = cost + m;
    }
    for (let j = 0; j <= stepsB; j++) prev[j] = curr[j];
  }

  return prev[stepsB] / (stepsA + stepsB);
}

/**
 * Compute temporal Sakoe-Chiba DTW distance on angle-invariant signatures of two 162-dim sequences.
 */
export function computeAngleInvariantSequenceDistance(seqA, seqB, options = {}) {
  if (!Array.isArray(seqA) || !Array.isArray(seqB) || seqA.length === 0 || seqB.length === 0) {
    return Infinity;
  }
  const maxSteps = options.maxSteps || 15;
  const a = extractAngleInvariantSequenceSignatures(seqA, maxSteps);
  const b = extractAngleInvariantSequenceSignatures(seqB, maxSteps);
  return computeAngleInvariantFlatDistance(a.flat, a.steps, b.flat, b.steps, options);
}
