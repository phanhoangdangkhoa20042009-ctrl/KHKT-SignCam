/**
 * Mouth3DRenderer — 3D WebGL Anatomical Pronunciation Mouth Model (Three.js)
 *
 * Sculptural 3D lower-face & articulatory organs designed for Vietnamese speech
 * therapy and deaf / hard-of-hearing pronunciation visualization:
 * - Sculpted 3D lower-face skin shell with real mouth aperture, philtrum, cheeks, and moving chin
 * - High-resolution lofted 3D upper lip (Cupid's bow + central tubercle) & fuller lower lip
 * - Deep recessed 3D oral cavity with inner palate/throat gradient
 * - Curved 3D upper & lower dental arches (gums + individually rounded teeth)
 * - Articulated 3D tongue with dorsal groove, tip elevation (Đ/T/Th/L/N/Tr), and dorsal arching (C/K/Ng)
 * - 3-point studio lighting + oral interior bounce light + ACESFilmic tone mapping
 * - Interactive Front (0°) and 35° Side-Angle view modes for lip protrusion & labiodental clarity
 * - Automatic Canvas 2.5D fallback (and headless fallback) when WebGL is unavailable
 */

import * as THREE from 'three';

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

const STUDIO_BG_HEX = 0x181326;
const BASE_CAMERA_RADIUS = 3.88;
const BASE_CAMERA_FOV = 31;
const CAMERA_TARGET_Y = -0.09;
const CAMERA_TARGET_Z = 0.14;

const LIP_SEG_U = 44;
const LIP_SEG_V = 18;
const FACE_SEG_ANG = 56;
const FACE_SEG_RAD = 14;
const TONGUE_SEG_W = 20;
const TONGUE_SEG_L = 24;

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
function sampleLipCurvePoint(u, isUpper, m) {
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
 * Creates a reusable lofted 3D lip BufferGeometry with anatomical vertex colors.
 */
export function createLipGeometry(isUpper) {
  const segU = LIP_SEG_U;
  const segV = LIP_SEG_V;
  const vertCount = (segU + 1) * (segV + 1);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  const innerColor = new THREE.Color(0x9d2f46); // moist inner oral mucosa
  const midColor = new THREE.Color(0xd96878);   // rich coral-rose vermilion
  const outerColor = new THREE.Color(0xe8a49b); // soft blush transition to skin
  const tmpColor = new THREE.Color();

  let ptr = 0;
  for (let iu = 0; iu <= segU; iu++) {
    const uFrac = iu / segU;
    const u = uFrac * 2 - 1;
    const cornerDark = 1 - 0.14 * Math.pow(Math.abs(u), 2.2);

    for (let iv = 0; iv <= segV; iv++) {
      const vFrac = iv / segV; // 0 = inner mucosa, ~0.5 = front pillow peak, 1 = outer skin border
      if (vFrac < 0.35) {
        tmpColor.copy(innerColor).lerp(midColor, vFrac / 0.35);
      } else if (vFrac < 0.78) {
        tmpColor.copy(midColor);
      } else {
        tmpColor.copy(midColor).lerp(outerColor, (vFrac - 0.78) / 0.22);
      }
      tmpColor.multiplyScalar(cornerDark);

      colors[ptr * 3] = tmpColor.r;
      colors[ptr * 3 + 1] = tmpColor.g;
      colors[ptr * 3 + 2] = tmpColor.b;

      uvs[ptr * 2] = uFrac;
      uvs[ptr * 2 + 1] = vFrac;
      ptr++;
    }
  }

  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * (segV + 1) + iv;
      const b = (iu + 1) * (segV + 1) + iv;
      const c = (iu + 1) * (segV + 1) + (iv + 1);
      const d = iu * (segV + 1) + (iv + 1);
      if (isUpper) {
        indices.push(a, b, d, b, c, d);
      } else {
        indices.push(a, d, b, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  updateLipGeometry(geo, isUpper, DEFAULT_NEUTRAL_POSE);
  return geo;
}

/**
 * Deforms a 3D lip BufferGeometry in place from the 7-param pose.
 */
export function updateLipGeometry(geometry, isUpper, pose) {
  const m = computeLipApertureMetrics(pose);
  const posAttr = geometry.getAttribute('position');
  const arr = posAttr.array;

  const segU = LIP_SEG_U;
  const segV = LIP_SEG_V;
  const sign = isUpper ? 1 : -1;

  let idx = 0;
  for (let iu = 0; iu <= segU; iu++) {
    const u = (iu / segU) * 2 - 1;
    const pt = sampleLipCurvePoint(u, isUpper, m);

    // Local sagittal cross-section radius with soft corner taper into cheek commissures
    const depthR = m.lipDepth * (0.10 + 0.90 * pt.taper);
    const heightR = Math.max(0.008, pt.halfH);

    // Subtle pitch rotation of cross-section (pout flare on upper, inward tuck on V/Ph lower)
    const sectionPitch = isUpper
      ? -m.upperFlare * pt.taper
      : m.lowerCurlIn * pt.taper - 0.16 * m.pose.lipRound * pt.taper;
    const cosP = Math.cos(sectionPitch);
    const sinP = Math.sin(sectionPitch);

    for (let iv = 0; iv <= segV; iv++) {
      const vFrac = iv / segV;
      // theta goes from inner oral mucosa (-0.65*PI) around front lip (+0) to outer skin seam (+0.78*PI)
      const theta = -0.68 * Math.PI + vFrac * 1.46 * Math.PI;

      // Cross-section local coordinates (localY points away from mouth opening; localZ points anterior +Z)
      let localY = Math.sin(theta) * heightR;
      let localZ = Math.cos(theta) * depthR;

      // Flatten the contacting edge slightly on firm bilabial seal (lipClose)
      if (m.pose.lipClose > 0.3 && vFrac < 0.38) {
        const flatten = 1 - 0.42 * m.pose.lipClose * (1 - vFrac / 0.38);
        localY *= flatten;
      }

      // Gently taper the posterior outer seam into the facial skin plane
      if (vFrac > 0.72) {
        const seamT = (vFrac - 0.72) / 0.28;
        localZ -= 0.055 * seamT * pt.taper;
      }

      // Apply sagittal pitch rotation
      const rotY = localY * cosP - localZ * sinP;
      const rotZ = localY * sinP + localZ * cosP;

      arr[idx++] = pt.x;
      arr[idx++] = pt.centerY + sign * rotY;
      arr[idx++] = pt.centerZ + rotZ;
    }
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Creates a sculpted 3D lower-face skin shell with a real open mouth aperture
 * that wraps radially from the outer lip border across philtrum, cheeks, and chin.
 * Uses a truly closed periodic ring (no duplicate seam column at phi = 0 / 2PI)
 * so vertex positions and computed normals are 100% seamless around both corners.
 */
export function createFaceShellGeometry() {
  const segA = FACE_SEG_ANG;
  const segR = FACE_SEG_RAD;
  const vertCount = segA * (segR + 1);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  const lipBorderTint = new THREE.Color(0xebb5a2);
  const baseSkin = new THREE.Color(0xf4cbb4);
  const cheekBlush = new THREE.Color(0xf1b6a4);
  const noseShadow = new THREE.Color(0xd9a791);
  const edgeShade = new THREE.Color(0xc48f78);
  const tmpColor = new THREE.Color();

  let ptr = 0;
  for (let ir = 0; ir <= segR; ir++) {
    const r = ir / segR;
    for (let ia = 0; ia < segA; ia++) {
      const aFrac = ia / segA;
      const phi = aFrac * Math.PI * 2;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);
      const upperMask = Math.max(0, sinPhi);

      tmpColor.copy(baseSkin);
      if (r < 0.16) {
        tmpColor.copy(lipBorderTint).lerp(baseSkin, r / 0.16);
      }
      // Subtle cheek blush on left/right sides
      const cheekWeight =
        Math.pow(Math.abs(cosPhi), 2) *
        Math.exp(-Math.pow((r - 0.52) / 0.25, 2)) *
        (0.45 + 0.55 * (sinPhi * 0.5 + 0.5));
      tmpColor.lerp(cheekBlush, 0.26 * cheekWeight);

      // Subtle warm subnasale / nose-base shadow above philtrum
      const noseShadowW =
        upperMask *
        Math.exp(-Math.pow(cosPhi / 0.26, 2)) *
        Math.exp(-Math.pow((r - 0.56) / 0.14, 2));
      tmpColor.lerp(noseShadow, 0.34 * noseShadowW);

      // Gentle vignette shading at outer face silhouette perimeter
      if (r > 0.65) {
        const edgeT = (r - 0.65) / 0.35;
        tmpColor.lerp(edgeShade, 0.58 * edgeT * edgeT);
      }

      colors[ptr * 3] = tmpColor.r;
      colors[ptr * 3 + 1] = tmpColor.g;
      colors[ptr * 3 + 2] = tmpColor.b;
      uvs[ptr * 2] = aFrac;
      uvs[ptr * 2 + 1] = r;
      ptr++;
    }
  }

  for (let ir = 0; ir < segR; ir++) {
    for (let ia = 0; ia < segA; ia++) {
      const iaNext = (ia + 1) % segA;
      const a = ir * segA + ia;
      const b = ir * segA + iaNext;
      const c = (ir + 1) * segA + iaNext;
      const d = (ir + 1) * segA + ia;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  updateFaceShellGeometry(geo, DEFAULT_NEUTRAL_POSE);
  return geo;
}

/**
 * Updates the 3D lower-face skin shell vertices to track mouth aperture, lip protrusion,
 * cheek tension, and chin drop seamlessly with C1 continuity across both oral commissures.
 */
export function updateFaceShellGeometry(geometry, pose) {
  const m = computeLipApertureMetrics(pose);
  const posAttr = geometry.getAttribute('position');
  const arr = posAttr.array;

  const segA = FACE_SEG_ANG;
  const segR = FACE_SEG_RAD;

  let idx = 0;
  for (let ir = 0; ir <= segR; ir++) {
    const r = ir / segR;
    // Ease radial progression so rings are denser near the lips for smooth folds
    const radialT = Math.pow(r, 1.15);

    for (let ia = 0; ia < segA; ia++) {
      const phi = (ia / segA) * Math.PI * 2;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);
      const upperMask = Math.max(0, sinPhi);
      const lowerMask = Math.max(0, -sinPhi);

      // Smooth C-infinity blend across sinPhi = 0 so left & right commissures never tear
      const wUp = 0.5 + 0.5 * Math.tanh(sinPhi * 12);
      const wLow = 1 - wUp;

      // Map angular parameter phi onto lip curve parameter u in [-1, 1]
      const u = cosPhi;
      const upPt = sampleLipCurvePoint(u, true, m);
      const lowPt = sampleLipCurvePoint(u, false, m);

      // Inner ring (r = 0) sits tucked right inside the outer lip border — zero gap & zero seam
      const innerX = (upPt.x * wUp + lowPt.x * wLow) * 0.985;
      const innerY =
        (upPt.outerY - 0.034 * upPt.taper) * wUp +
        (lowPt.outerY + 0.034 * lowPt.taper) * wLow;
      const innerZ =
        (upPt.centerZ - 0.056 * (0.35 + 0.65 * upPt.taper)) * wUp +
        (lowPt.centerZ - 0.056 * (0.35 + 0.65 * lowPt.taper)) * wLow;

      // Broad, gracefully sculpted lower-face boundary (cheeks, upper maxilla, rounded chin)
      const outerX = 2.88 * cosPhi;
      const chinDropFollow = Math.pow(lowerMask, 1.35) * m.jawDropY * 0.72;
      const outerY = 1.88 * upperMask - 2.12 * lowerMask - 0.08 + chinDropFollow;
      // Curves smoothly back into 3D head volume so 35° side view shows authentic jawline/cheek depth
      const outerZ = -1.30 - 0.28 * cosPhi * cosPhi;

      // Blend from inner lip seam to outer face silhouette
      let x = innerX + (outerX - innerX) * radialT;
      let y = innerY + (outerY - innerY) * radialT;

      // Sculpted mid-face convex Z curvature (cheek fullness + upper lip mound + chin boss)
      const domeArc = Math.sin(radialT * Math.PI * 0.72);
      let z =
        innerZ * (1 - radialT) +
        outerZ * radialT +
        0.44 * domeArc;

      // Anatomical landmarks on the mid-shell (all smoothly masked by upperMask / lowerMask):
      // 1) Philtrum dimple + twin philtral ridges descending to Cupid's bow
      if (upperMask > 0) {
        const philtrumCenter = Math.exp(-Math.pow(cosPhi / 0.14, 2));
        const philtrumRidge = Math.exp(-Math.pow((Math.abs(cosPhi) - 0.19) / 0.09, 2));
        const philtrumBand = Math.exp(-Math.pow((r - 0.26) / 0.15, 2));
        z += upperMask * (-0.068 * philtrumCenter + 0.044 * philtrumRidge) * philtrumBand;

        // Subtle sculpted nose-base / columella contour near upper center
        const noseHint =
          Math.exp(-Math.pow(cosPhi / 0.22, 2)) *
          Math.exp(-Math.pow((r - 0.66) / 0.15, 2));
        z += upperMask * 0.20 * noseHint;
      }

      if (lowerMask > 0) {
        // 2) Labiomental sulcus (gentle hollow right beneath lower lip)
        const sulcus =
          Math.exp(-Math.pow(cosPhi / 0.38, 2)) *
          Math.exp(-Math.pow((r - 0.23) / 0.11, 2));
        z -= lowerMask * 0.085 * sulcus;

        // 3) Mental protuberance (rounded 3D chin prominence moving with jaw)
        const chinBoss =
          Math.exp(-Math.pow(cosPhi / 0.44, 2)) *
          Math.exp(-Math.pow((r - 0.54) / 0.21, 2));
        z += lowerMask * 0.22 * chinBoss;
      }

      // 4) Soft nasolabial cheek contours (prominent when stretching or rounding)
      const cheekSide =
        Math.exp(-Math.pow((Math.abs(cosPhi) - 0.66) / 0.25, 2)) *
        Math.exp(-Math.pow((r - 0.46) / 0.25, 2));
      z += (0.11 + 0.06 * m.pose.lipStretch - 0.04 * m.pose.lipRound) * cheekSide;

      // Tuck cheeks slightly inward when lips are strongly pursed (O/U)
      x *= 1 - 0.05 * m.pose.lipRound * Math.sin(r * Math.PI);

      arr[idx++] = x;
      arr[idx++] = y;
      arr[idx++] = z;
    }
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Creates a sculpted 3D articulated tongue BufferGeometry with top & underside surfaces
 * and a subtle median dorsal groove.
 */
export function createTongueGeometry() {
  const segW = TONGUE_SEG_W;
  const segL = TONGUE_SEG_L;
  // Build closed double-sided pillow (top + bottom merged smoothly at edges via theta around cross-section)
  const vertCount = (segL + 1) * (segW + 1);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  const rootColor = new THREE.Color(0xaa3c4f);
  const bodyColor = new THREE.Color(0xd96b78);
  const tipColor = new THREE.Color(0xe98793);
  const grooveTint = new THREE.Color(0xb84c5e);
  const tmpColor = new THREE.Color();

  let ptr = 0;
  for (let il = 0; il <= segL; il++) {
    const t = il / segL; // 0 = posterior root, 1 = anterior apex/tip
    for (let iw = 0; iw <= segW; iw++) {
      const wFrac = iw / segW; // wraps around cross-section angle [0, 2*PI]
      const angle = wFrac * Math.PI * 2;
      const lateral = Math.cos(angle);
      const isTop = Math.sin(angle) >= 0;

      tmpColor.copy(rootColor).lerp(bodyColor, Math.min(1, t * 1.4));
      if (t > 0.55) {
        tmpColor.lerp(tipColor, (t - 0.55) / 0.45);
      }
      if (isTop) {
        const centerGroove = Math.exp(-Math.pow(lateral / 0.22, 2));
        tmpColor.lerp(grooveTint, 0.24 * centerGroove * (1 - 0.4 * t));
      } else {
        tmpColor.multiplyScalar(0.76);
      }

      colors[ptr * 3] = tmpColor.r;
      colors[ptr * 3 + 1] = tmpColor.g;
      colors[ptr * 3 + 2] = tmpColor.b;
      ptr++;
    }
  }

  for (let il = 0; il < segL; il++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = il * (segW + 1) + iw;
      const b = (il + 1) * (segW + 1) + iw;
      const c = (il + 1) * (segW + 1) + (iw + 1);
      const d = il * (segW + 1) + (iw + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  updateTongueGeometry(geo, DEFAULT_NEUTRAL_POSE);
  return geo;
}

/**
 * Deforms the 3D tongue vertices in real time based on tongueTipUp, tongueBackUp, and jawOpen.
 * - tongueTipUp lifts and curls the anterior tip UP toward the upper alveolar ridge (Đ/T/Th/L/N/Tr)
 * - tongueBackUp arches the posterior dorsum UP toward the soft palate (C/K/Kh/G/Ng)
 */
export function updateTongueGeometry(geometry, pose) {
  const m = computeLipApertureMetrics(pose);
  const p = m.pose;
  const posAttr = geometry.getAttribute('position');
  const arr = posAttr.array;

  const segW = TONGUE_SEG_W;
  const segL = TONGUE_SEG_L;

  // Keep tongue safely tucked inside when lips are firmly closed or teeth biting lip
  const clearance = Math.max(0.18, 1 - 0.72 * p.lipClose);
  const tipLift = p.tongueTipUp * clearance;
  const backLift = p.tongueBackUp * clearance;

  // Tongue base sits on the mandible floor
  const floorY = -0.25 + m.jawDropY * 0.56;
  const zRoot = -0.68;
  // Anterior tip reaches closer to alveolar ridge when tongueTipUp is active
  const zTip = 0.24 + 0.10 * tipLift - 0.08 * p.lipRound - 0.06 * p.teethOnLip;

  let idx = 0;
  for (let il = 0; il <= segL; il++) {
    const t = il / segL; // 0 = root, 1 = tip

    // Organic width profile: broad body tapering to rounded apex at t = 1
    const tipTaper = Math.sin(Math.pow(1 - t, 0.75) * Math.PI * 0.5);
    const rootTaper = Math.min(1, 0.72 + t * 0.85);
    const halfWidth = 0.44 * tipTaper * rootTaper * (1 - 0.14 * tipLift * t);
    const halfThick =
      (0.135 * (1 - 0.58 * t) + 0.032) *
      Math.max(0.06, Math.sin(Math.pow(1 - t, 0.65) * Math.PI * 0.5));

    // Spine centerline Y along tongue length
    // 1) Posterior dorsal arch for C/K/Kh/G/Ng (peaks around t = 0.38)
    const dorsalBell = Math.exp(-Math.pow((t - 0.38) / 0.24, 2));
    // 2) Anterior tip elevation & upward alveolar curl for Đ/T/Th/L/N/Tr (ramps strongly for t > 0.45)
    const tipRamp = t > 0.35 ? Math.pow((t - 0.35) / 0.65, 1.55) : 0;

    // Maximum roof ceiling so tongue never clips above upper maxilla/palate
    const rawCenterY =
      floorY +
      0.08 * Math.sin(t * Math.PI) +
      0.38 * backLift * dorsalBell +
      (0.46 + 0.22 * m.effectiveOpen) * tipLift * tipRamp;
    const centerY = Math.min(0.13, rawCenterY);

    // Spine Z curves gently backward when curling up to alveolar ridge
    let centerZ = zRoot + (zTip - zRoot) * t;
    if (tipLift > 0.01 && t > 0.65) {
      const curlBack = Math.pow((t - 0.65) / 0.35, 2);
      centerZ -= 0.045 * tipLift * curlBack;
    }

    for (let iw = 0; iw <= segW; iw++) {
      const angle = (iw / segW) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const x = cosA * halfWidth;
      let localY = sinA * halfThick;

      // Central dorsal sulcus (anatomical midline groove on top surface)
      if (sinA > 0) {
        const groove = Math.exp(-Math.pow(cosA / 0.26, 2));
        localY -= 0.032 * groove * (1 - 0.55 * t) * sinA;
      }

      arr[idx++] = x;
      arr[idx++] = centerY + localY;
      arr[idx++] = centerZ;
    }
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Creates a curved 3D dental arch group (gums + 8 individually sculpted rounded teeth).
 */
function buildDentalArchGroup(isUpper) {
  const group = new THREE.Group();
  const sign = isUpper ? 1 : -1;

  const gumMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xc86d7a,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.32,
    clearcoatRoughness: 0.28
  });

  const toothMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xfaf6ee,
    roughness: 0.22,
    metalness: 0.0,
    clearcoat: 0.52,
    clearcoatRoughness: 0.18
  });

  // Parabolic curve for gums & teeth (gums recessed deeper along -Z than tooth crowns
  // so upper gum ridge never clips through philtrum skin even at tight bilabial lipClose = 1.0)
  const archWidth = isUpper ? 0.65 : 0.59;
  const frontZ = isUpper ? 0.375 : 0.325;
  const gumFrontZ = isUpper ? frontZ - 0.07 : frontZ - 0.045;
  const backDropZ = 0.58;
  const gumY = isUpper ? 0.205 : -0.215;

  const curvePts = [];
  for (let i = 0; i <= 16; i++) {
    const s = (i / 16) * 2 - 1;
    const x = s * archWidth;
    const z = gumFrontZ - backDropZ * x * x;
    curvePts.push(new THREE.Vector3(x, gumY, z));
  }
  const gumCurve = new THREE.CatmullRomCurve3(curvePts);
  const gumGeo = new THREE.TubeGeometry(gumCurve, 28, isUpper ? 0.072 : 0.072, 12, false);
  const gumMesh = new THREE.Mesh(gumGeo, gumMaterial);
  gumMesh.scale.set(1, 0.92, 1.0);
  group.add(gumMesh);

  // 8 visible front teeth (central incisors, lateral incisors, canines, 1st premolars)
  const toothSpecs = isUpper
    ? [
        { s: -0.78, w: 0.115, h: 0.18, d: 0.095 },
        { s: -0.57, w: 0.125, h: 0.21, d: 0.098 },
        { s: -0.36, w: 0.125, h: 0.195, d: 0.095 },
        { s: -0.125, w: 0.148, h: 0.225, d: 0.098 },
        { s: 0.125, w: 0.148, h: 0.225, d: 0.098 },
        { s: 0.36, w: 0.125, h: 0.195, d: 0.095 },
        { s: 0.57, w: 0.125, h: 0.21, d: 0.098 },
        { s: 0.78, w: 0.115, h: 0.18, d: 0.095 }
      ]
    : [
        { s: -0.76, w: 0.108, h: 0.165, d: 0.088 },
        { s: -0.55, w: 0.115, h: 0.185, d: 0.090 },
        { s: -0.34, w: 0.112, h: 0.175, d: 0.088 },
        { s: -0.115, w: 0.118, h: 0.182, d: 0.088 },
        { s: 0.115, w: 0.118, h: 0.182, d: 0.088 },
        { s: 0.34, w: 0.112, h: 0.175, d: 0.088 },
        { s: 0.55, w: 0.115, h: 0.185, d: 0.090 },
        { s: 0.76, w: 0.108, h: 0.165, d: 0.088 }
      ];

  // Shared rounded tooth unit geometry (subdivided sphere sculpted into rounded rectangular crown)
  const unitToothGeo = new THREE.SphereGeometry(0.5, 12, 10);
  const tPos = unitToothGeo.getAttribute('position');
  for (let i = 0; i < tPos.count; i++) {
    let x = tPos.getX(i);
    let y = tPos.getY(i);
    let z = tPos.getZ(i);
    // Super-ellipsoid squaring for natural rounded tooth crown (soft corners, flat biting edge)
    const sx = Math.sign(x) * Math.pow(Math.abs(x * 2), 0.65) * 0.5;
    const sy = Math.sign(y) * Math.pow(Math.abs(y * 2), 0.68) * 0.5;
    const sz = Math.sign(z) * Math.pow(Math.abs(z * 2), 0.75) * 0.5;
    tPos.setXYZ(i, sx, sy, sz);
  }
  unitToothGeo.computeVertexNormals();

  for (const spec of toothSpecs) {
    const x = spec.s * archWidth;
    const z = frontZ - backDropZ * x * x;
    const tangentAngle = Math.atan(-2 * backDropZ * x);

    const mesh = new THREE.Mesh(unitToothGeo, toothMaterial);
    mesh.scale.set(spec.w, spec.h, spec.d);
    // Upper incisors extend downward from upper gum; lower teeth extend upward from lower gum
    const yOffset = isUpper ? gumY - spec.h * 0.58 : gumY + spec.h * 0.58;
    mesh.position.set(x, yOffset, z + 0.015);
    mesh.rotation.y = tangentAngle;
    mesh.rotation.x = sign * -0.06; // subtle natural labial inclination
    group.add(mesh);
  }

  return group;
}

/**
 * Builds the recessed 3D oral cavity dome behind the dental arches.
 */
function buildOralCavityMesh() {
  const geo = new THREE.SphereGeometry(1.05, 28, 22);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);

  const deepThroat = new THREE.Color(0x280710);
  const palateWall = new THREE.Color(0x63192c);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    // Front walls brighter warm burgundy, back throat deep dark maroon
    const frontFactor = clamp01((z + 0.9) / 1.8, 0);
    const roofFactor = y > 0 ? 0.15 : 0;
    tmp.copy(deepThroat).lerp(palateWall, clamp01(frontFactor + roofFactor, 0));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.BackSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(0.94, 0.86, 1.05);
  mesh.position.set(0, -0.06, -0.45);
  return mesh;
}

/**
 * Builds a smooth full-viewport warm studio radial gradient background texture
 * (#221A33 center -> #141022 edge) that stays centered in both Front & 35° Side views.
 */
function buildStudioBackground() {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const texCanvas = document.createElement('canvas');
    texCanvas.width = 256;
    texCanvas.height = 256;
    const ctx = texCanvas.getContext?.('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(128, 120, 14, 128, 128, 152);
      grad.addColorStop(0, '#221a33');
      grad.addColorStop(0.55, '#1b152a');
      grad.addColorStop(1, '#141022');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      const texture = new THREE.CanvasTexture(texCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }
  }
  return new THREE.Color(STUDIO_BG_HEX);
}

export class Mouth3DRenderer {
  constructor(container, options = {}) {
    this.container = container || null;
    this.options = options;

    this._currentPose = normalizePoseLocal(options.initialPose || DEFAULT_NEUTRAL_POSE);
    this._targetPose = { ...this._currentPose };
    this._viewMode = options.viewMode === 'side35' ? 'side35' : 'front';
    this._currentOrbit = { ...VIEW_MODES[this._viewMode] };
    this._targetOrbit = { ...VIEW_MODES[this._viewMode] };

    this._renderMode = 'headless'; // 'webgl' | 'canvas2d' | 'headless'
    this._loopRunning = false;
    this._rafId = null;
    this._lastTickMs = 0;
    this._lastExternalSetMs = 0;
    this._disposed = false;

    this._width = Math.max(1, Number(options.width) || this._measureWidth() || 400);
    this._height = Math.max(1, Number(options.height) || this._measureHeight() || 245);

    this._canvas = null;
    this._ctx2d = null;
    this._renderer = null;
    this._scene = null;
    this._camera = null;
    this._resizeObserver = null;

    // 3D rig references
    this._mouthRig = null;
    this._faceGeo = null;
    this._upperLipGeo = null;
    this._lowerLipGeo = null;
    this._tongueGeo = null;
    this._lowerJawGroup = null;
    this._oralCavity = null;

    this._initRenderer();
    this._setupResizeObserver();
    this.renderOnce();
  }

  _measureWidth() {
    if (!this.container) return 0;
    const rect = this.container.getBoundingClientRect?.();
    return Math.round(rect?.width || this.container.clientWidth || 0);
  }

  _measureHeight() {
    if (!this.container) return 0;
    const rect = this.container.getBoundingClientRect?.();
    return Math.round(rect?.height || this.container.clientHeight || 0);
  }

  _createCanvasElement() {
    if (!this.container || typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.className = 'mouth3d-canvas';
    canvas.setAttribute?.('aria-label', 'Mô hình miệng phát âm 3D');
    if (canvas.style) {
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
    }
    this.container.appendChild?.(canvas);
    return canvas;
  }

  _initRenderer() {
    this._canvas = this._createCanvasElement();

    const forceCanvas2d = Boolean(this.options.forceCanvas2d);
    if (!forceCanvas2d && this._canvas && typeof window !== 'undefined') {
      try {
        const renderer = new THREE.WebGLRenderer({
          canvas: this._canvas,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance'
        });

        // Verify valid WebGL context was actually acquired
        const gl = renderer.getContext?.();
        if (!gl) {
          renderer.dispose?.();
          throw new Error('WebGL context unavailable');
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(this._width, this._height, false);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setClearColor(STUDIO_BG_HEX, 1);

        this._renderer = renderer;
        this._buildThreeScene();
        this._renderMode = 'webgl';
        return;
      } catch (_err) {
        // Gracefully fall back to Canvas 2.5D below
        this._renderer = null;
      }
    }

    // Canvas 2.5D fallback
    if (this._canvas) {
      try {
        const ctx = this._canvas.getContext?.('2d');
        if (ctx) {
          this._ctx2d = ctx;
          this._syncCanvas2dSize();
          this._renderMode = 'canvas2d';
          return;
        }
      } catch (_err) {
        this._ctx2d = null;
      }
    }

    this._renderMode = 'headless';
  }

  _buildThreeScene() {
    const scene = new THREE.Scene();
    scene.background = buildStudioBackground();

    const aspect = this._width / Math.max(1, this._height);
    const camera = new THREE.PerspectiveCamera(BASE_CAMERA_FOV, aspect, 0.1, 40);

    // 3-Point Studio Lighting + Hemisphere + Oral Interior Bounce
    const hemiLight = new THREE.HemisphereLight(0xfff2ea, 0x2c1a36, 0.74);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e8, 2.25);
    keyLight.position.set(2.4, 3.0, 4.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdfeaff, 1.02);
    fillLight.position.set(-3.2, -0.6, 3.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffb8d0, 1.18);
    rimLight.position.set(-2.0, 2.2, -2.5);
    scene.add(rimLight);

    const oralBounceLight = new THREE.PointLight(0xff8ca2, 1.08, 3.4, 2);
    oralBounceLight.position.set(0, -0.02, 0.62);
    scene.add(oralBounceLight);

    // Root anatomical mouth rig
    const rig = new THREE.Group();
    scene.add(rig);

    // 1. Deep recessed oral cavity
    const oralCavity = buildOralCavityMesh();
    rig.add(oralCavity);

    // 2. Sculpted 3D lower-face skin shell with real open mouth aperture
    const faceGeo = createFaceShellGeometry();
    const faceMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.64,
      metalness: 0.0,
      sheen: 0.28,
      sheenColor: new THREE.Color(0xffd9c9),
      sheenRoughness: 0.72,
      side: THREE.DoubleSide
    });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    rig.add(faceMesh);

    // 3. Upper dental arch (anchored to upper maxilla)
    const upperDental = buildDentalArchGroup(true);
    rig.add(upperDental);

    // 4. Lower jaw group (lower dental arch drops & rotates with jawOpen)
    const lowerJawGroup = new THREE.Group();
    const lowerDental = buildDentalArchGroup(false);
    lowerJawGroup.add(lowerDental);
    rig.add(lowerJawGroup);

    // 5. Articulated 3D tongue
    const tongueGeo = createTongueGeometry();
    const tongueMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.28
    });
    const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
    rig.add(tongueMesh);

    // 6. Sculpted 3D Upper & Lower Lips
    const lipMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.30,
      metalness: 0.0,
      clearcoat: 0.56,
      clearcoatRoughness: 0.22,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xffd2dc)
    });

    const upperLipGeo = createLipGeometry(true);
    const upperLipMesh = new THREE.Mesh(upperLipGeo, lipMat);
    rig.add(upperLipMesh);

    const lowerLipGeo = createLipGeometry(false);
    const lowerLipMesh = new THREE.Mesh(lowerLipGeo, lipMat);
    rig.add(lowerLipMesh);

    this._scene = scene;
    this._camera = camera;
    this._mouthRig = rig;
    this._oralCavity = oralCavity;
    this._faceGeo = faceGeo;
    this._upperLipGeo = upperLipGeo;
    this._lowerLipGeo = lowerLipGeo;
    this._tongueGeo = tongueGeo;
    this._lowerJawGroup = lowerJawGroup;

    this._applyPoseToScene(this._currentPose);
    this._updateCameraOrbit();
  }

  _applyPoseToScene(pose) {
    if (!this._scene) return;
    const m = computeLipApertureMetrics(pose);

    updateFaceShellGeometry(this._faceGeo, pose);
    updateLipGeometry(this._upperLipGeo, true, pose);
    updateLipGeometry(this._lowerLipGeo, false, pose);
    updateTongueGeometry(this._tongueGeo, pose);

    if (this._lowerJawGroup) {
      this._lowerJawGroup.position.set(0, m.jawDropY, -0.05 * m.effectiveOpen);
      this._lowerJawGroup.rotation.x = m.jawRotX;
    }

    if (this._oralCavity) {
      this._oralCavity.scale.set(0.94, 0.84 + 0.22 * m.effectiveOpen, 1.05);
      this._oralCavity.position.y = -0.06 + m.jawDropY * 0.22;
    }
  }

  _updateCameraOrbit() {
    if (!this._camera) return;
    const aspect = this._width / Math.max(1, this._height);
    // Keep mouth framed richly (~70% viewport) without dark top/bottom bars or narrow-screen clipping
    const radius =
      aspect < 1.15
        ? BASE_CAMERA_RADIUS * (1.15 / Math.max(aspect, 0.72))
        : BASE_CAMERA_RADIUS;

    const { yaw, pitch } = this._currentOrbit;
    const cosPitch = Math.cos(pitch);
    const camX = radius * Math.sin(yaw) * cosPitch;
    const camY = CAMERA_TARGET_Y + radius * Math.sin(pitch);
    const camZ = CAMERA_TARGET_Z + radius * Math.cos(yaw) * cosPitch;

    this._camera.position.set(camX, camY, camZ);
    this._camera.lookAt(0, CAMERA_TARGET_Y, CAMERA_TARGET_Z);
  }

  _setupResizeObserver() {
    if (!this.container || typeof ResizeObserver === 'undefined') return;
    try {
      this._resizeObserver = new ResizeObserver((entries) => {
        if (this._disposed) return;
        const entry = entries[0];
        if (!entry) return;
        const { width, height } = entry.contentRect || {};
        if (width > 0 && height > 0) {
          this.resize(Math.round(width), Math.round(height));
        }
      });
      this._resizeObserver.observe(this.container);
    } catch (_err) {
      this._resizeObserver = null;
    }
  }

  _syncCanvas2dSize() {
    if (!this._canvas) return;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this._canvas.width = Math.max(1, Math.round(this._width * dpr));
    this._canvas.height = Math.max(1, Math.round(this._height * dpr));
    if (this._ctx2d && typeof this._ctx2d.setTransform === 'function') {
      this._ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  /**
   * Canvas 2.5D shaded anatomical fallback when WebGL is unavailable.
   */
  _renderCanvas2D() {
    const ctx = this._ctx2d;
    if (!ctx) return;

    const w = this._width;
    const h = this._height;
    const m = computeLipApertureMetrics(this._currentPose);
    const p = m.pose;

    // Perspective offset for side35 view
    const yawFactor = Math.sin(this._currentOrbit.yaw); // 0 in front, ~0.57 in side35
    const scale = Math.min(w / 3.4, h / 2.25);
    const cx = w * 0.5 - yawFactor * scale * 0.12;
    const cy = h * 0.48;

    const toX = (x3, z3 = 0) => cx + (x3 * Math.cos(this._currentOrbit.yaw) + z3 * yawFactor * 0.55) * scale;
    const toY = (y3) => cy - y3 * scale;

    ctx.clearRect(0, 0, w, h);

    // 1. Warm studio radial backdrop (#221A33 center -> #141022 edge)
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, scale * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
    bg.addColorStop(0, '#221a33');
    bg.addColorStop(0.55, '#1b152a');
    bg.addColorStop(1, '#141022');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2. Sculpted lower-face skin silhouette
    const skinGrad = ctx.createRadialGradient(
      toX(0.18, 0.3),
      toY(0.25),
      scale * 0.25,
      toX(0, 0),
      toY(-0.1),
      scale * 1.65
    );
    skinGrad.addColorStop(0, '#f7d2bc');
    skinGrad.addColorStop(0.55, '#edbda3');
    skinGrad.addColorStop(1, '#b68069');
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.ellipse(
      toX(0, 0),
      toY(-0.08 + m.jawDropY * 0.25),
      scale * 1.48,
      scale * (1.16 + 0.16 * m.effectiveOpen),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Subtle philtrum dimple
    ctx.fillStyle = 'rgba(176, 118, 96, 0.24)';
    ctx.beginPath();
    ctx.ellipse(toX(0, m.upperZ * 0.4), toY(m.upperInnerY + m.upperThickness + 0.16), scale * 0.11, scale * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Oral cavity interior
    const leftCornerX = toX(-m.cornerX, m.cornerZ);
    const rightCornerX = toX(m.cornerX, m.cornerZ);
    const cornerY = toY(m.cornerY);
    const upInY = toY(m.upperInnerY);
    const lowInY = toY(m.lowerInnerY);
    const midMouthX = toX(0, (m.upperZ + m.lowerZ) * 0.5);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftCornerX, cornerY);
    ctx.quadraticCurveTo(midMouthX, upInY - scale * 0.04, rightCornerX, cornerY);
    ctx.quadraticCurveTo(midMouthX, lowInY + scale * 0.04, leftCornerX, cornerY);
    ctx.closePath();

    const cavityGrad = ctx.createRadialGradient(midMouthX, (upInY + lowInY) * 0.5, scale * 0.05, midMouthX, (upInY + lowInY) * 0.5, scale * 0.72);
    cavityGrad.addColorStop(0, '#2a0711');
    cavityGrad.addColorStop(1, '#5d182a');
    ctx.fillStyle = cavityGrad;
    ctx.fill();
    ctx.clip();

    // 4. Upper teeth arch inside clipped mouth
    const teethW = (rightCornerX - leftCornerX) * 0.74;
    const teethTopY = toY(0.20);
    const teethH = scale * 0.21;
    ctx.fillStyle = '#faf6ee';
    ctx.beginPath();
    ctx.roundRect?.(midMouthX - teethW * 0.5, teethTopY, teethW, teethH, 6);
    if (!ctx.roundRect) {
      ctx.rect(midMouthX - teethW * 0.5, teethTopY, teethW, teethH);
    }
    ctx.fill();

    // Lower teeth
    const lowerTeethY = toY(-0.08 + m.jawDropY);
    ctx.fillStyle = '#f2ece0';
    ctx.fillRect(midMouthX - teethW * 0.44, lowerTeethY, teethW * 0.88, scale * 0.16);

    // 5. Articulated tongue (rises visibly for tongueTipUp / tongueBackUp)
    const tongueApexY = toY(
      Math.min(0.11, -0.24 + m.jawDropY * 0.45 + 0.44 * p.tongueTipUp + 0.28 * p.tongueBackUp)
    );
    const tongueGrad = ctx.createLinearGradient(midMouthX, tongueApexY, midMouthX, lowInY + scale * 0.2);
    tongueGrad.addColorStop(0, '#ea8692');
    tongueGrad.addColorStop(1, '#b84b5d');
    ctx.fillStyle = tongueGrad;
    ctx.beginPath();
    ctx.ellipse(
      midMouthX,
      tongueApexY + scale * 0.26,
      scale * (0.42 - 0.08 * p.tongueTipUp),
      scale * (0.28 + 0.10 * p.tongueTipUp + 0.08 * p.tongueBackUp),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.restore();

    // 6. Sculpted Upper Lip (with Cupid's bow)
    const upOutY = toY(m.upperInnerY + m.upperThickness);
    const bowY = toY(m.upperInnerY + m.upperThickness * 1.15);
    const upCenterX = toX(0, m.upperZ);

    const upperLipGrad = ctx.createLinearGradient(upCenterX, bowY, upCenterX, upInY);
    upperLipGrad.addColorStop(0, '#e07b89');
    upperLipGrad.addColorStop(0.65, '#d26272');
    upperLipGrad.addColorStop(1, '#9f3349');
    ctx.fillStyle = upperLipGrad;
    ctx.beginPath();
    ctx.moveTo(leftCornerX, cornerY);
    ctx.bezierCurveTo(
      leftCornerX + (upCenterX - leftCornerX) * 0.48,
      bowY,
      upCenterX - scale * 0.16,
      bowY,
      upCenterX,
      upOutY + scale * 0.03
    );
    ctx.bezierCurveTo(
      upCenterX + scale * 0.16,
      bowY,
      rightCornerX - (rightCornerX - upCenterX) * 0.48,
      bowY,
      rightCornerX,
      cornerY
    );
    ctx.quadraticCurveTo(upCenterX, upInY, leftCornerX, cornerY);
    ctx.closePath();
    ctx.fill();

    // 7. Sculpted Lower Lip (fuller pillow, curls inward under upper incisors on teethOnLip)
    const lowOutY = toY(m.lowerInnerY - m.lowerThickness);
    const lowCenterX = toX(0, m.lowerZ);
    const lowerLipGrad = ctx.createLinearGradient(lowCenterX, lowInY, lowCenterX, lowOutY);
    lowerLipGrad.addColorStop(0, '#a73a50');
    lowerLipGrad.addColorStop(0.42, '#dd7382');
    lowerLipGrad.addColorStop(1, '#c7596a');
    ctx.fillStyle = lowerLipGrad;
    ctx.beginPath();
    ctx.moveTo(leftCornerX, cornerY);
    ctx.quadraticCurveTo(lowCenterX, lowInY, rightCornerX, cornerY);
    ctx.bezierCurveTo(
      rightCornerX - (rightCornerX - lowCenterX) * 0.34,
      lowOutY,
      leftCornerX + (lowCenterX - leftCornerX) * 0.34,
      lowOutY,
      leftCornerX,
      cornerY
    );
    ctx.closePath();
    ctx.fill();

    // Soft glossy specular highlight on lower lip
    ctx.fillStyle = 'rgba(255, 232, 236, 0.34)';
    ctx.beginPath();
    ctx.ellipse(
      lowCenterX + scale * 0.04,
      (lowInY + lowOutY) * 0.52,
      scale * 0.24 * (1 - 0.35 * p.lipRound),
      scale * 0.045,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // =========================================================================
  // PUBLIC API
  // =========================================================================

  setTargetPose(pose) {
    this.setPose(pose, { immediate: false });
  }

  setPose(pose, { immediate = false } = {}) {
    if (this._disposed) return;
    const normalized = normalizePoseLocal(pose);
    this._targetPose = normalized;

    if (immediate) {
      this._currentPose = { ...normalized };
      this._applyPoseToScene(this._currentPose);
      this.renderOnce();
      return;
    }

    // If internal loop is NOT running (e.g. driven frame-by-frame by LipSyncPlayer or static lesson switch),
    // update & render synchronously without starting a background RAF loop.
    if (!this._loopRunning) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = now - this._lastExternalSetMs;
      this._lastExternalSetMs = now;

      // Rapid external stream (LipSyncPlayer) vs single static pose change
      const blend = dt > 0 && dt < 90 ? 0.55 : 1.0;
      for (const key of POSE_KEYS) {
        this._currentPose[key] += (normalized[key] - this._currentPose[key]) * blend;
      }
      this._applyPoseToScene(this._currentPose);
      this.renderOnce();
    }
  }

  setViewMode(mode, { immediate = false } = {}) {
    if (this._disposed) return;
    const nextMode = mode === 'side35' ? 'side35' : 'front';
    this._viewMode = nextMode;
    this._targetOrbit = { ...VIEW_MODES[nextMode] };

    if (immediate || !this._loopRunning) {
      this._currentOrbit = { ...this._targetOrbit };
      this._updateCameraOrbit();
      this.renderOnce();
    }
  }

  getViewMode() {
    return this._viewMode;
  }

  getRenderMode() {
    return this._renderMode;
  }

  getCurrentPose() {
    return { ...this._currentPose };
  }

  isLoopRunning() {
    return this._loopRunning;
  }

  startLoop() {
    if (this._disposed || this._loopRunning) return;
    this._loopRunning = true;
    this._lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    const raf =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (cb) => setTimeout(() => cb(Date.now()), 16);

    const tick = (now) => {
      if (!this._loopRunning || this._disposed) return;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - this._lastTickMs) / 1000));
      this._lastTickMs = now;

      // Smooth exponential damping for pose & camera orbit
      const poseAlpha = 1 - Math.exp(-16 * dtSec);
      const orbitAlpha = 1 - Math.exp(-10 * dtSec);

      for (const key of POSE_KEYS) {
        this._currentPose[key] += (this._targetPose[key] - this._currentPose[key]) * poseAlpha;
      }
      this._currentOrbit.yaw += (this._targetOrbit.yaw - this._currentOrbit.yaw) * orbitAlpha;
      this._currentOrbit.pitch += (this._targetOrbit.pitch - this._currentOrbit.pitch) * orbitAlpha;

      this._applyPoseToScene(this._currentPose);
      this._updateCameraOrbit();
      this.renderOnce();

      if (this._loopRunning && !this._disposed) {
        this._rafId = raf(tick);
      }
    };

    this._rafId = raf(tick);
  }

  stopLoop() {
    this._loopRunning = false;
    if (this._rafId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this._rafId);
      } else {
        clearTimeout(this._rafId);
      }
      this._rafId = null;
    }
  }

  resize(width, height) {
    if (this._disposed) return;
    const nextW = Math.max(1, Math.round(Number(width) || this._measureWidth() || this._width));
    const nextH = Math.max(1, Math.round(Number(height) || this._measureHeight() || this._height));
    this._width = nextW;
    this._height = nextH;

    if (this._renderMode === 'webgl' && this._renderer && this._camera) {
      this._camera.aspect = nextW / nextH;
      this._camera.updateProjectionMatrix();
      this._renderer.setSize(nextW, nextH, false);
      this._updateCameraOrbit();
    } else if (this._renderMode === 'canvas2d') {
      this._syncCanvas2dSize();
    }

    this.renderOnce();
  }

  renderOnce() {
    if (this._disposed) return;
    if (this._renderMode === 'webgl' && this._renderer && this._scene && this._camera) {
      this._renderer.render(this._scene, this._camera);
      return;
    }
    if (this._renderMode === 'canvas2d') {
      this._renderCanvas2D();
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.stopLoop();

    if (this._resizeObserver) {
      try {
        this._resizeObserver.disconnect();
      } catch (_err) {
        // ignore observer disconnect error
      }
      this._resizeObserver = null;
    }

    if (this._scene) {
      if (this._scene.background && typeof this._scene.background.dispose === 'function') {
        this._scene.background.dispose();
      }
      const disposedGeos = new Set();
      const disposedMats = new Set();
      this._scene.traverse((obj) => {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose?.();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat && !disposedMats.has(mat)) {
              disposedMats.add(mat);
              mat.map?.dispose?.();
              mat.dispose?.();
            }
          }
        }
      });
      this._scene = null;
    }

    if (this._renderer) {
      try {
        this._renderer.dispose?.();
      } catch (_err) {
        // ignore renderer dispose error
      }
      this._renderer = null;
    }

    if (this._canvas && this._canvas.parentNode) {
      try {
        this._canvas.parentNode.removeChild(this._canvas);
      } catch (_err) {
        // ignore DOM removal error
      }
    }

    this._canvas = null;
    this._ctx2d = null;
    this._camera = null;
    this._mouthRig = null;
    this._faceGeo = null;
    this._upperLipGeo = null;
    this._lowerLipGeo = null;
    this._tongueGeo = null;
    this._lowerJawGroup = null;
    this._oralCavity = null;
  }
}

export default Mouth3DRenderer;
