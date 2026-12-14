/**
 * Track 2 video template trajectory scoring using Sakoe-Chiba banded DTW + Cosine similarity.
 */

import { resampleSequence } from '../../recognition/resampler.js';
import { buildTrajectoryFeatureVector } from '../scoring/handKinematics.js';
import {
  DTW_RESAMPLE_LEN,
  DTW_BAND_WIDTH,
  clamp,
  gaussianScore
} from './scoringMath.js';

export function frameVectorDistance(a, b) {
  // Feature layout: [dx, dy, dz, c0..c4, nx, ny, nz]
  let posSq = 0;
  for (let i = 0; i < 3; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    posSq += d * d;
  }
  let curlSq = 0;
  for (let i = 3; i < 8; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    curlSq += d * d;
  }
  let normSq = 0;
  for (let i = 8; i < 11; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    normSq += d * d;
  }
  return Math.sqrt(posSq) * 0.50 + Math.sqrt(curlSq / 5) * 0.35 + Math.sqrt(normSq) * 0.15;
}

/**
 * Sakoe-Chiba banded DTW distance normalized by sequence length.
 */
export function bandedDtwDistance(seqA, seqB, band = DTW_BAND_WIDTH) {
  const n = seqA.length;
  const m = seqB.length;
  if (n === 0 || m === 0) return Infinity;

  const w = Math.max(band, Math.abs(n - m));
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
  dp[0][0] = 0;

  for (let i = 1; i <= n; i++) {
    const jStart = Math.max(1, i - w);
    const jEnd = Math.min(m, i + w);
    for (let j = jStart; j <= jEnd; j++) {
      const cost = frameVectorDistance(seqA[i - 1], seqB[j - 1]);
      dp[i][j] = cost + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[n][m] / Math.max(n, m);
}

/**
 * Directional cosine similarity between two resampled trajectory sequences (position + curl channels).
 */
export function trajectoryCosineSimilarity(seqA, seqB) {
  const len = Math.min(seqA.length, seqB.length);
  if (len === 0) return 0;

  // Compare displacement deltas (motion direction) + curl profile
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let t = 1; t < len; t++) {
    for (let d = 0; d < 3; d++) {
      const va = (seqA[t][d] || 0) - (seqA[t - 1][d] || 0);
      const vb = (seqB[t][d] || 0) - (seqB[t - 1][d] || 0);
      dot += va * vb;
      magA += va * va;
      magB += vb * vb;
    }
  }

  const denom = Math.sqrt(magA * magB);
  if (denom > 1e-6) {
    return clamp(dot / denom, -1, 1);
  }

  // Fallback for low-displacement templates: compare full feature vectors directly
  let fDot = 0;
  let fMagA = 0;
  let fMagB = 0;
  for (let t = 0; t < len; t++) {
    for (let d = 0; d < 11; d++) {
      const va = seqA[t][d] || 0;
      const vb = seqB[t][d] || 0;
      fDot += va * vb;
      fMagA += va * va;
      fMagB += vb * vb;
    }
  }
  const fDenom = Math.sqrt(fMagA * fMagB);
  return fDenom > 1e-6 ? clamp(fDot / fDenom, -1, 1) : 0;
}

/**
 * Score trajectory against a Track 2 video template using Sakoe-Chiba DTW + Cosine similarity.
 */
export function scoreTemplateTrajectory(history, template) {
  if (!template || !Array.isArray(template.frames) || template.frames.length < 2) {
    return null;
  }
  if (!history || history.length < 2) {
    return {
      score: template.isDynamic ? 0 : 100,
      energyRatio: template.isDynamic ? 0 : 1,
      usedTemplate: true
    };
  }

  const anchor = history[0].wrist;
  const userVectors = history.map((h) => buildTrajectoryFeatureVector(h, anchor));
  const userTimestamps = history.map((h) => h.timestampMs);

  const userResampled = resampleSequence(userVectors, userTimestamps, DTW_RESAMPLE_LEN);
  const templateResampled = resampleSequence(template.frames, null, DTW_RESAMPLE_LEN);

  const dtwDist = bandedDtwDistance(userResampled, templateResampled, DTW_BAND_WIDTH);
  const cosSim = trajectoryCosineSimilarity(userResampled, templateResampled);

  const dtwScore = gaussianScore(dtwDist, 0.14, 0.45);
  const cosScore = 100 * clamp((cosSim - 0.15) / 0.80, 0, 1);
  let score = 0.60 * dtwScore + 0.40 * cosScore;

  // Dynamic Energy Gate for dynamic templates
  let userEnergy = 0;
  for (let i = 1; i < userVectors.length; i++) {
    const a = userVectors[i - 1];
    const b = userVectors[i];
    const posDiff = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let curlDiff = 0;
    for (let c = 3; c < 8; c++) curlDiff += Math.abs(b[c] - a[c]);
    userEnergy += posDiff + curlDiff * 0.25;
  }

  const targetEnergy = Math.max(0.15, template.energy || 0.40);
  const energyRatio = userEnergy / targetEnergy;

  if (template.isDynamic && energyRatio < 0.25) {
    const gate = (energyRatio / 0.25) ** 2;
    score *= gate;
  }

  return {
    score: clamp(score, 0, 100),
    energyRatio,
    usedTemplate: true
  };
}
