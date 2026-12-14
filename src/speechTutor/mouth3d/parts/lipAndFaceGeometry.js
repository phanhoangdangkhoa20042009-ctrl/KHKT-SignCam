/**
 * Procedural 3D BufferGeometry builders and in-place pose deformers for
 * the sculpted upper/lower lips and seamless periodic lower-face skin shell.
 */

import * as THREE from 'three';
import {
  DEFAULT_NEUTRAL_POSE,
  LIP_SEG_U,
  LIP_SEG_V,
  FACE_SEG_ANG,
  FACE_SEG_RAD,
  computeLipApertureMetrics,
  sampleLipCurvePoint
} from './mouthPoseMath.js';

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
