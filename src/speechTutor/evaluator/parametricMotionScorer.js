/**
 * Continuous parametric motion primitive scorer (11 primitives + Dynamic Energy Gate).
 */

import { clamp, gaussianScore } from './scoringMath.js';

/**
 * Score continuous parametric motion primitive (11 primitives + Dynamic Energy Gate).
 */
export function scoreParametricMotion(stats, profile) {
  const spec = profile.motionSpec;
  const type = spec.type;

  if (!spec.isDynamic || type === 'STATIC_HOLD') {
    if (stats.frameCount <= 1) {
      return { score: 100, energyRatio: 1, phaseCompletion: 1 };
    }
    // Gentle drift tolerance for natural hand micro-movement during static hold
    const totalRange = Math.hypot(stats.xRange, stats.yRange);
    const score = gaussianScore(totalRange, 0.32, 0.75);
    return {
      score: clamp(score, 45, 100),
      energyRatio: 1,
      phaseCompletion: clamp(score / 90, 0, 1)
    };
  }

  // Dynamic motion requires at least 2 frames to observe velocity/displacement
  if (stats.frameCount < 2) {
    return { score: 0, energyRatio: 0, phaseCompletion: 0 };
  }

  let rawScore = 0;
  let userEnergy = stats.pathEnergy;
  const targetEnergy = Math.max(0.10, spec.targetEnergy || 0.35);

  switch (type) {
    case 'WAVE_LATERAL': {
      const targetRange = spec.targetRange || 0.75;
      const targetWaveEnergy = spec.targetEnergy || 1.10;
      const rangeRatio = clamp(stats.xRange / targetRange, 0, 1.15);
      const energyPart = clamp(stats.xEnergy / targetWaveEnergy, 0, 1.1);
      const revGate = stats.xReversals >= (spec.targetReversals || 1) ? 1.0 : 0.65;
      userEnergy = Math.max(stats.xEnergy, stats.xRange);
      // Amplitude-driven continuous score: weak wave (~0.32 range) -> ~48%, full wave -> 96-100%
      rawScore = 100 * clamp(0.70 * Math.min(1, rangeRatio) + 0.30 * Math.min(1, energyPart), 0, 1) * revGate;
      if (rangeRatio >= 0.92 && stats.xReversals >= 1) {
        rawScore = Math.max(rawScore, 96 + 4 * clamp((rangeRatio - 0.92) / 0.15, 0, 1));
      }
      break;
    }

    case 'FORWARD_PUSH': {
      const scaleProg = clamp(stats.scaleGrowth2D / (spec.targetScaleGrowth || 0.12), 0, 1.15);
      const zProg = clamp(stats.zApproach / (spec.targetZApproach || 0.35), 0, 1.15);
      const combinedProg = clamp(Math.max(scaleProg, zProg, 0.65 * scaleProg + 0.55 * zProg), 0, 1);
      userEnergy = Math.max(stats.scaleGrowth2D * 2.5, stats.zApproach, stats.zEnergy * 0.8);
      rawScore = 100 * combinedProg;
      break;
    }

    case 'FINGER_OSC': {
      const curlProg = clamp(stats.fingerCurlRange / (spec.targetCurlRange || 0.42), 0, 1.15);
      const tipProg = clamp(stats.fingerTipDistRange / (spec.targetTipRange || 0.30), 0, 1.15);
      const ampProg = Math.min(1, Math.max(curlProg, tipProg));
      const revProg = clamp(stats.fingerReversals / (spec.targetReversals || 1), 0, 1);
      userEnergy = Math.max(stats.fingerCurlRange, stats.fingerTipDistRange);
      rawScore = 100 * clamp(0.75 * ampProg + 0.25 * revProg, 0, 1);
      if (ampProg >= 0.90 && stats.fingerReversals >= 1) {
        rawScore = Math.max(rawScore, 97);
      }
      break;
    }

    case 'VERTICAL_LIFT': {
      const normProg = clamp(stats.yLift / (spec.targetLift || 0.45), 0, 1.15);
      const rawProg = clamp(stats.rawYLift / (spec.targetRawLift || 0.08), 0, 1.15);
      const liftProg = Math.min(1, Math.max(normProg, rawProg));
      userEnergy = Math.max(stats.yLift, stats.yEnergy * 0.8);
      rawScore = 100 * liftProg;
      break;
    }

    case 'CIRCLE_CHEST': {
      const xProg = clamp(stats.xRange / (spec.targetAxisRange || 0.24), 0, 1);
      const yProg = clamp(stats.yRange / (spec.targetAxisRange || 0.24), 0, 1);
      const energyProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.65), 0, 1);
      const areaProg = clamp(stats.circleArea / (spec.targetArea || 0.04), 0, 1);
      const twoAxis = Math.sqrt(xProg * yProg);
      userEnergy = stats.pathEnergy;
      rawScore = 100 * clamp(0.45 * twoAxis + 0.30 * energyProg + 0.25 * areaProg, 0, 1);
      if (twoAxis >= 0.90 && energyProg >= 0.90) {
        rawScore = Math.max(rawScore, 97);
      }
      break;
    }

    case 'PULL_IN': {
      const shrinkProg = clamp(stats.scaleShrink2D / (spec.targetShrink || 0.10), 0, 1);
      const zProg = clamp(stats.zRetreat / (spec.targetZRetreat || 0.30), 0, 1);
      const pathProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.25), 0, 1);
      userEnergy = Math.max(stats.scaleShrink2D * 2.5, stats.zRetreat, stats.pathEnergy);
      rawScore = 100 * clamp(Math.max(shrinkProg, zProg, 0.55 * pathProg + 0.45 * Math.max(shrinkProg, zProg)), 0, 1);
      break;
    }

    case 'SWEEP_ARC': {
      const range = Math.hypot(stats.xRange, stats.yRange);
      const rangeProg = clamp(range / (spec.targetRange || 0.42), 0, 1);
      const energyProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.50), 0, 1);
      userEnergy = stats.pathEnergy;
      rawScore = 100 * clamp(0.55 * rangeProg + 0.45 * energyProg, 0, 1);
      break;
    }

    case 'TAP_ANCHOR': {
      const range = Math.max(stats.yRange, stats.zRange, stats.xRange * 0.8);
      const rangeProg = clamp(range / (spec.targetRange || 0.24), 0, 1);
      const energyProg = clamp(stats.pathEnergy / (spec.targetEnergy || 0.32), 0, 1);
      const revProg = clamp((stats.yReversals + stats.xReversals) / 1, 0, 1);
      userEnergy = Math.max(stats.pathEnergy, range);
      rawScore = 100 * clamp(0.50 * rangeProg + 0.30 * energyProg + 0.20 * revProg, 0, 1);
      if (rangeProg >= 0.90 && energyProg >= 0.85) {
        rawScore = Math.max(rawScore, 96);
      }
      break;
    }

    case 'PINCH_RUB': {
      const pinchProg = clamp(stats.pinchRange / (spec.targetPinchRange || 0.08), 0, 1);
      const curlProg = clamp(stats.fingerCurlRange / 0.22, 0, 1);
      const revProg = clamp(Math.max(stats.pinchReversals, stats.fingerReversals) / 1, 0, 1);
      const ampProg = Math.max(pinchProg, curlProg);
      userEnergy = Math.max(stats.pinchRange * 2.5, stats.fingerCurlRange, stats.pathEnergy * 0.5);
      rawScore = 100 * clamp(0.75 * ampProg + 0.25 * revProg, 0, 1);
      if (ampProg >= 0.90 && revProg >= 1) {
        rawScore = Math.max(rawScore, 97);
      }
      break;
    }

    case 'PRESS_DOWN': {
      const dropProg = clamp(stats.yDrop / (spec.targetDrop || 0.40), 0, 1);
      userEnergy = Math.max(stats.yDrop, stats.yEnergy * 0.8);
      rawScore = 100 * dropProg;
      break;
    }

    default: {
      const range = Math.hypot(stats.xRange, stats.yRange);
      rawScore = 100 * clamp(range / 0.35, 0, 1);
      userEnergy = stats.pathEnergy;
      break;
    }
  }

  // Dynamic Energy Gate: static hand on dynamic sign -> motionMatch ~ 0
  const energyRatio = userEnergy / targetEnergy;
  if (energyRatio < 0.25) {
    const gate = (Math.max(0, energyRatio) / 0.25) ** 2;
    rawScore *= gate;
  }

  const score = clamp(rawScore, 0, 100);
  return {
    score,
    energyRatio,
    phaseCompletion: clamp(score / 85, 0, 1)
  };
}
