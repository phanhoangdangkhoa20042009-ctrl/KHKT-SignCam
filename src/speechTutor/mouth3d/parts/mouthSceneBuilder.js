/**
 * Three.js scene assembly, studio lighting, camera orbit, rig pose application,
 * and GPU resource disposal for Mouth3DRenderer.
 */

import * as THREE from 'three';
import {
  STUDIO_BG_HEX,
  BASE_CAMERA_FOV,
  BASE_CAMERA_RADIUS,
  CAMERA_TARGET_Y,
  CAMERA_TARGET_Z,
  computeLipApertureMetrics
} from './mouthPoseMath.js';
import {
  createFaceShellGeometry,
  updateFaceShellGeometry,
  createLipGeometry,
  updateLipGeometry
} from './lipAndFaceGeometry.js';
import {
  createTongueGeometry,
  updateTongueGeometry,
  buildDentalArchGroup,
  buildOralCavityMesh,
  buildStudioBackground
} from './tongueAndDentalGeometry.js';

/**
 * Constructs the 3D studio scene, camera, lighting rig, and anatomical mouth meshes.
 */
export function buildThreeMouthScene({ width, height }) {
  const scene = new THREE.Scene();
  scene.background = buildStudioBackground();

  const aspect = width / Math.max(1, height);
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

  return {
    scene,
    camera,
    rig,
    oralCavity,
    faceGeo,
    upperLipGeo,
    lowerLipGeo,
    tongueGeo,
    lowerJawGroup
  };
}

/**
 * Applies a 7-parameter viseme pose to the live 3D rig geometries and jaw/cavity groups.
 */
export function applyPoseToMouthRig(rigState, pose) {
  if (!rigState.scene) return;
  const m = computeLipApertureMetrics(pose);

  updateFaceShellGeometry(rigState.faceGeo, pose);
  updateLipGeometry(rigState.upperLipGeo, true, pose);
  updateLipGeometry(rigState.lowerLipGeo, false, pose);
  updateTongueGeometry(rigState.tongueGeo, pose);

  if (rigState.lowerJawGroup) {
    rigState.lowerJawGroup.position.set(0, m.jawDropY, -0.05 * m.effectiveOpen);
    rigState.lowerJawGroup.rotation.x = m.jawRotX;
  }

  if (rigState.oralCavity) {
    rigState.oralCavity.scale.set(0.94, 0.84 + 0.22 * m.effectiveOpen, 1.05);
    rigState.oralCavity.position.y = -0.06 + m.jawDropY * 0.22;
  }
}

/**
 * Positions and aims the perspective camera for the current orbit angles and viewport aspect.
 */
export function updateCameraOrbitTransform(camera, width, height, orbit) {
  if (!camera) return;
  const aspect = width / Math.max(1, height);
  // Keep mouth framed richly (~70% viewport) without dark top/bottom bars or narrow-screen clipping
  const radius =
    aspect < 1.15
      ? BASE_CAMERA_RADIUS * (1.15 / Math.max(aspect, 0.72))
      : BASE_CAMERA_RADIUS;

  const { yaw, pitch } = orbit;
  const cosPitch = Math.cos(pitch);
  const camX = radius * Math.sin(yaw) * cosPitch;
  const camY = CAMERA_TARGET_Y + radius * Math.sin(pitch);
  const camZ = CAMERA_TARGET_Z + radius * Math.cos(yaw) * cosPitch;

  camera.position.set(camX, camY, camZ);
  camera.lookAt(0, CAMERA_TARGET_Y, CAMERA_TARGET_Z);
}

/**
 * Creates and mounts the styled mouth3d canvas element inside the host container.
 */
export function createMouthCanvasElement(container) {
  if (!container || typeof document === 'undefined' || typeof document.createElement !== 'function') {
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
  container.appendChild?.(canvas);
  return canvas;
}

/**
 * Attempts to acquire and configure a Three.js WebGLRenderer for the mouth canvas.
 */
export function createWebGLMouthRenderer(canvas, width, height) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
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
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(STUDIO_BG_HEX, 1);
  return renderer;
}

/**
 * Attaches a ResizeObserver to the container if available in the runtime.
 */
export function attachMouthResizeObserver(container, onResize) {
  if (!container || typeof ResizeObserver === 'undefined') return null;
  try {
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect || {};
      if (width > 0 && height > 0) {
        onResize(Math.round(width), Math.round(height));
      }
    });
    observer.observe(container);
    return observer;
  } catch (_err) {
    return null;
  }
}

/**
 * Disposes scene background texture, unique geometries, and unique materials safely.
 */
export function disposeThreeMouthScene(scene) {
  if (!scene) return;
  if (scene.background && typeof scene.background.dispose === 'function') {
    scene.background.dispose();
  }
  const disposedGeos = new Set();
  const disposedMats = new Set();
  scene.traverse((obj) => {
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
}

/**
 * Safely tears down ResizeObserver, WebGLRenderer, and mounted DOM canvas element.
 */
export function cleanupMouthDomAndRenderer({ resizeObserver, renderer, canvas }) {
  if (resizeObserver) {
    try {
      resizeObserver.disconnect();
    } catch (_err) {
      // ignore observer disconnect error
    }
  }
  if (renderer) {
    try {
      renderer.dispose?.();
    } catch (_err) {
      // ignore renderer dispose error
    }
  }
  if (canvas && canvas.parentNode) {
    try {
      canvas.parentNode.removeChild(canvas);
    } catch (_err) {
      // ignore DOM removal error
    }
  }
}
