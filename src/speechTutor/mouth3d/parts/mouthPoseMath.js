/**
 * Pure pose math, articulatory kinematics, and lip centerline curve sampling
 * for the 3D Vietnamese pronunciation mouth model (zero Three.js dependency).
 */

export const POSE_KEYS = Object.freeze([
  'jawOpen',
  'lipRound',
  'lipStretch',
  'lipClose',
  'teethOnLip',
  'tongueTipUp',
  'tongueBackUp'
]);

export const DEFAULT_NEUTRAL_POSE = Object.freeze({
  jawOpen: 0.08,
  lipRound: 0.12,
  lipStretch: 0.25,
  lipClose: 0.65,
  teethOnLip: 0,
  tongueTipUp: 0,
  tongueBackUp: 0
});

export const VIEW_MODES = Object.freeze({
  front: Object.freeze({ yaw: 0, pitch: 0 }),
  side35: Object.freeze({
    yaw: (35 * Math.PI) / 180,
    pitch: (-4 * Math.PI) / 180
  })
});

export const STUDIO_BG_HEX = 0x181326;
export const BASE_CAMERA_RADIUS = 3.88;
export const BASE_CAMERA_FOV = 31;
export const CAMERA_TARGET_Y = -0.09;
export const CAMERA_TARGET_Z = 0.14;

export const LIP_SEG_U = 44;
export const LIP_SEG_V = 18;
export const FACE_SEG_ANG = 56;
export const FACE_SEG_RAD = 14;
export const TONGUE_SEG_W = 20;
export const TONGUE_SEG_L = 24;

export function clamp01(value, fallback = 0) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  if (num <= 0) return 0;
  if (num >= 1) return 1;
  return num;
}

export function normalizePoseLocal(pose) {
  const src = pose && typeof pose === 'object' ? pose : {};
  return {
    jawOpen: clamp01(src.jawOpen, DEFAULT_NEUTRAL_POSE.jawOpen),
    lipRound: clamp01(src.lipRound, DEFAULT_NEUTRAL_POSE.lipRound),
    lipStretch: clamp01(src.lipStretch, DEFAULT_NEUTRAL_POSE.lipStretch),
    lipClose: clamp01(src.lipClose, DEFAULT_NEUTRAL_POSE.lipClose),
    teethOnLip: clamp01(src.teethOnLip, DEFAULT_NEUTRAL_POSE.teethOnLip),
    tongueTipUp: clamp01(src.tongueTipUp, DEFAULT_NEUTRAL_POSE.tongueTipUp),
    tongueBackUp: clamp01(src.tongueBackUp, DEFAULT_NEUTRAL_POSE.tongueBackUp)
  };
}

/**
 * Shared articulatory kinematics derived from the 7 continuous pose parameters.
 * All anatomical parts (face aperture, lips, lower teeth, chin, tongue) derive
 * from these metrics so every surface moves in tight lockstep with zero gaps.
 */
export function computeLipApertureMetrics(rawPose) {
  const p = normalizePoseLocal(rawPose);

  // Effective vertical aperture collapses cleanly on bilabial closure (B/P/M)
  // and narrows appropriately on labiodental contact (V/Ph).
  const effectiveOpen =
    p.jawOpen * (1 - 0.88 * p.lipClose) * (1 - 0.62 * p.teethOnLip);

  const halfW =
    0.86 * (1 - 0.44 * p.lipRound + 0.28 * p.lipStretch - 0.06 * effectiveOpen);

  // Inner vermilion border center heights
  const upperInnerY =
    0.018 +
    0.16 * effectiveOpen +
    0.085 * p.teethOnLip +
    0.045 * p.lipRound * effectiveOpen -
    0.038 * p.lipClose;

  const lowerInnerY =
    -0.018 -
    0.70 * effectiveOpen +
    0.036 * p.lipClose +
    0.075 * p.teethOnLip;

  // Forward protrusion along +Z (strongly visible for O/Ô/U in front & 35° side view)
  const protrusion = 0.40 * p.lipRound - 0.08 * p.lipStretch;
  const upperZ = 0.54 + protrusion * 1.06 + 0.045 * p.teethOnLip;
  const lowerZ =
    0.50 +
    protrusion * 1.02 -
    0.25 * p.teethOnLip -
    0.05 * effectiveOpen;

  // Oral commissures (mouth corners at |u| = 1)
  const cornerX = halfW;
  const cornerY =
    -0.02 - 0.13 * effectiveOpen + 0.085 * p.lipStretch - 0.035 * p.lipRound;
  const cornerZ = 0.14 + 0.18 * p.lipRound - 0.10 * p.lipStretch;

  // Lip vermilion vertical heights & sagittal thickness (plump, sculpted coral-rose cushions)
  const upperThickness =
    (0.185 + 0.060 * p.lipRound - 0.028 * p.lipStretch) *
    (1 - 0.10 * p.lipClose);
  const lowerThickness =
    (0.232 + 0.072 * p.lipRound - 0.032 * p.lipStretch) *
    (1 - 0.08 * p.lipClose);

  const lipDepth = 0.175 + 0.078 * p.lipRound - 0.026 * p.lipStretch;

  // Mandible / jaw drop & hinge rotation
  const jawDropY = -0.64 * effectiveOpen - 0.05 * p.teethOnLip;
  const jawRotX = 0.28 * effectiveOpen;

  // Subtle upper lip curl/flare during rounding or teeth-on-lip
  const upperFlare = 0.22 * p.lipRound + 0.18 * p.teethOnLip;
  // Lower lip inward tuck underneath upper incisors during V/Ph
  const lowerCurlIn = 0.72 * p.teethOnLip;

  return {
    pose: p,
    effectiveOpen,
    halfW,
    upperInnerY,
    lowerInnerY,
    protrusion,
    upperZ,
    lowerZ,
    cornerX,
    cornerY,
    cornerZ,
    upperThickness,
    lowerThickness,
    lipDepth,
    jawDropY,
    jawRotX,
    upperFlare,
    lowerCurlIn
  };
}

/**
 * Evaluates a point along the upper or lower lip centerline + outer vermilion border.
 * @param {number} u Normalized horizontal coordinate in [-1, 1] (-1 = viewer left, +1 = viewer right)
 * @param {boolean} isUpper
 * @param {ReturnType<typeof computeLipApertureMetrics>} m
 */
export function sampleLipCurvePoint(u, isUpper, m) {
  const absU = Math.abs(u);
  const halfPiU = u * Math.PI * 0.5;
  const cosU = Math.cos(halfPiU);
  const smoothBell = Math.pow(Math.max(0, cosU), 1.32);
  const cornerBlend = 1 - smoothBell;
  const taper = Math.pow(Math.max(0, cosU), 0.68);

  // Horizontal X gently rounds inward toward corners
  const x = m.cornerX * Math.sin(halfPiU) * (1 - 0.04 * m.pose.lipRound * (1 - cosU));

  if (isUpper) {
    // Classic Cupid's bow: twin peaks around |u| = 0.24, central philtrum dip at u = 0
    const bowPeak = Math.exp(-Math.pow((absU - 0.24) / 0.16, 2));
    const centerDip = Math.exp(-Math.pow(absU / 0.11, 2));
    const tubercle = Math.exp(-Math.pow(absU / 0.18, 2));

    const innerY =
      m.cornerY * cornerBlend +
      m.upperInnerY * smoothBell -
      0.024 * tubercle * (1 - 0.5 * m.effectiveOpen);

    const vermilionH =
      m.upperThickness *
      (0.06 + 0.94 * taper) *
      (1 + 0.17 * bowPeak - 0.12 * centerDip);

    const outerY = innerY + vermilionH;
    const centerZ = m.cornerZ * cornerBlend + m.upperZ * smoothBell + 0.028 * tubercle;

    return {
      x,
      innerY,
      outerY,
      centerY: (innerY + outerY) * 0.5,
      halfH: vermilionH * 0.5,
      centerZ,
      taper
    };
  }

  // Lower lip: fuller smooth pillow with subtle central contour
  const lowerArch = Math.pow(Math.max(0, cosU), 1.16);
  const lowerBlend = 1 - lowerArch;
  const centerDimple = Math.exp(-Math.pow(absU / 0.13, 2));

  const innerY =
    m.cornerY * lowerBlend +
    m.lowerInnerY * lowerArch +
    0.01 * centerDimple * m.pose.lipClose;

  const vermilionH =
    m.lowerThickness *
    (0.06 + 0.94 * taper) *
    (1 - 0.035 * centerDimple);

  const outerY = innerY - vermilionH;
  const centerZ =
    m.cornerZ * lowerBlend +
    m.lowerZ * lowerArch +
    0.022 * taper * (1 - m.pose.teethOnLip);

  return {
    x,
    innerY,
    outerY,
    centerY: (innerY + outerY) * 0.5,
    halfH: vermilionH * 0.5,
    centerZ,
    taper
  };
}

/**
 * Blends currentPose toward normalized targetPose when externally driven without RAF loop.
 */
export function blendExternalPose(currentPose, targetPose, dtMs) {
  // Rapid external stream (LipSyncPlayer) vs single static pose change
  const blend = dtMs > 0 && dtMs < 90 ? 0.55 : 1.0;
  for (const key of POSE_KEYS) {
    currentPose[key] += (targetPose[key] - currentPose[key]) * blend;
  }
}

/**
 * Applies smooth frame-rate-independent exponential damping to pose & camera orbit.
 */
export function stepPoseAndOrbitDamping(currentPose, targetPose, currentOrbit, targetOrbit, dtSec) {
  const poseAlpha = 1 - Math.exp(-16 * dtSec);
  const orbitAlpha = 1 - Math.exp(-10 * dtSec);

  for (const key of POSE_KEYS) {
    currentPose[key] += (targetPose[key] - currentPose[key]) * poseAlpha;
  }
  currentOrbit.yaw += (targetOrbit.yaw - currentOrbit.yaw) * orbitAlpha;
  currentOrbit.pitch += (targetOrbit.pitch - currentOrbit.pitch) * orbitAlpha;
}
