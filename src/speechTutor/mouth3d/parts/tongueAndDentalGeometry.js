/**
 * Procedural 3D builders for the articulated tongue, curved upper/lower dental arches,
 * recessed oral cavity dome, and warm studio radial background texture.
 */

import * as THREE from 'three';
import {
  DEFAULT_NEUTRAL_POSE,
  STUDIO_BG_HEX,
  TONGUE_SEG_W,
  TONGUE_SEG_L,
  clamp01,
  computeLipApertureMetrics
} from './mouthPoseMath.js';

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
export function buildDentalArchGroup(isUpper) {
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
export function buildOralCavityMesh() {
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
export function buildStudioBackground() {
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
