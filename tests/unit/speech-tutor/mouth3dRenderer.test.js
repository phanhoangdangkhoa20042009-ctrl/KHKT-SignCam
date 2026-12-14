import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import {
  Mouth3DRenderer,
  POSE_KEYS,
  DEFAULT_NEUTRAL_POSE,
  normalizePoseLocal,
  computeLipApertureMetrics,
  createLipGeometry,
  updateLipGeometry,
  createFaceShellGeometry,
  updateFaceShellGeometry,
  createTongueGeometry,
  updateTongueGeometry
} from '../src/speechTutor/mouth3d/mouth3dRenderer.js';

const CANONICAL_POSES = {
  A: { jawOpen: 0.85, lipRound: 0.08, lipStretch: 0.2, lipClose: 0, teethOnLip: 0, tongueTipUp: 0, tongueBackUp: 0 },
  U: { jawOpen: 0.22, lipRound: 0.98, lipStretch: 0, lipClose: 0, teethOnLip: 0, tongueTipUp: 0, tongueBackUp: 0.25 },
  I: { jawOpen: 0.16, lipRound: 0, lipStretch: 0.95, lipClose: 0, teethOnLip: 0, tongueTipUp: 0, tongueBackUp: 0 },
  V: { jawOpen: 0.16, lipRound: 0, lipStretch: 0.22, lipClose: 0, teethOnLip: 0.95, tongueTipUp: 0, tongueBackUp: 0 },
  D: { jawOpen: 0.36, lipRound: 0.05, lipStretch: 0.32, lipClose: 0, teethOnLip: 0, tongueTipUp: 0.92, tongueBackUp: 0 },
  K: { jawOpen: 0.35, lipRound: 0.08, lipStretch: 0.22, lipClose: 0, teethOnLip: 0, tongueTipUp: 0, tongueBackUp: 0.9 },
  B: { jawOpen: 0.02, lipRound: 0.05, lipStretch: 0.18, lipClose: 0.98, teethOnLip: 0, tongueTipUp: 0, tongueBackUp: 0 }
};

function createMock2DContext() {
  const gradStub = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    createRadialGradient: vi.fn(() => gradStub),
    createLinearGradient: vi.fn(() => gradStub),
    fillStyle: ''
  };
}

function createMockDomEnv({ with2dContext = true } = {}) {
  const ctx2d = with2dContext ? createMock2DContext() : null;
  const children = [];
  const container = {
    clientWidth: 420,
    clientHeight: 245,
    children,
    getBoundingClientRect: () => ({ width: 420, height: 245 }),
    appendChild(el) {
      el.parentNode = container;
      children.push(el);
      return el;
    },
    removeChild(el) {
      const idx = children.indexOf(el);
      if (idx >= 0) children.splice(idx, 1);
      el.parentNode = null;
      return el;
    }
  };

  const mockDocument = {
    createElement(tag) {
      if (tag === 'canvas') {
        return {
          tagName: 'CANVAS',
          width: 0,
          height: 0,
          style: {},
          className: '',
          parentNode: null,
          setAttribute: vi.fn(),
          getContext(type) {
            if (type === '2d') return ctx2d;
            return null; // Simulate WebGL unavailable in jsdom/headless
          }
        };
      }
      return { tagName: tag.toUpperCase(), style: {} };
    }
  };

  return { container, mockDocument, ctx2d };
}

function getGeometryBounds(geo) {
  const pos = geo.getAttribute('position');
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let hasNaN = false;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      hasNaN = true;
    }
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  return { minX, maxX, minY, maxY, minZ, maxZ, width: maxX - minX, height: maxY - minY, hasNaN };
}

function getAverageYForZRange(geo, minZ, maxZ) {
  const pos = geo.getAttribute('position');
  let sumY = 0;
  let count = 0;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (z >= minZ && z <= maxZ) {
      sumY += pos.getY(i);
      count++;
    }
  }
  return count > 0 ? sumY / count : NaN;
}

describe('Mouth3DRenderer — 3D Pronunciation Mouth Model', () => {
  let origDocument;
  let origWindow;
  let origRAF;
  let origCancelRAF;
  let origResizeObserver;

  beforeEach(() => {
    origDocument = globalThis.document;
    origWindow = globalThis.window;
    origRAF = globalThis.requestAnimationFrame;
    origCancelRAF = globalThis.cancelAnimationFrame;
    origResizeObserver = globalThis.ResizeObserver;
  });

  afterEach(() => {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
    globalThis.requestAnimationFrame = origRAF;
    globalThis.cancelAnimationFrame = origCancelRAF;
    globalThis.ResizeObserver = origResizeObserver;
    vi.restoreAllMocks();
  });

  describe('1. Lifecycle, Fallback Modes & Pose Clamping', () => {
    it('instantiates cleanly in headless Node (no DOM / no WebGL) without throwing', () => {
      globalThis.document = undefined;
      globalThis.window = undefined;

      const renderer = new Mouth3DRenderer(null);
      expect(renderer.getRenderMode()).toBe('headless');
      expect(renderer.getViewMode()).toBe('front');
      expect(renderer.isLoopRunning()).toBe(false);
      expect(renderer.getCurrentPose()).toEqual(DEFAULT_NEUTRAL_POSE);

      expect(() => renderer.renderOnce()).not.toThrow();
      expect(() => renderer.resize(500, 260)).not.toThrow();
      expect(() => renderer.dispose()).not.toThrow();
      expect(() => renderer.dispose()).not.toThrow(); // idempotent
    });

    it('falls back gracefully to Canvas 2.5D when WebGL is unavailable in DOM/jsdom', () => {
      const { container, mockDocument, ctx2d } = createMockDomEnv({ with2dContext: true });
      globalThis.document = mockDocument;
      globalThis.window = { devicePixelRatio: 2 };

      const disconnectSpy = vi.fn();
      const observeSpy = vi.fn();
      globalThis.ResizeObserver = class {
        observe(el) {
          observeSpy(el);
        }
        disconnect() {
          disconnectSpy();
        }
      };

      const renderer = new Mouth3DRenderer(container);
      expect(renderer.getRenderMode()).toBe('canvas2d');
      expect(container.children.length).toBe(1);
      expect(observeSpy).toHaveBeenCalledWith(container);
      expect(ctx2d.fill).toHaveBeenCalled();

      // Switch to side35 and trigger redraw
      const fillCountBefore = ctx2d.fill.mock.calls.length;
      renderer.setViewMode('side35');
      expect(renderer.getViewMode()).toBe('side35');
      expect(ctx2d.fill.mock.calls.length).toBeGreaterThan(fillCountBefore);

      renderer.dispose();
      expect(disconnectSpy).toHaveBeenCalledTimes(1);
      expect(container.children.length).toBe(0);
    });

    it('setPose({ immediate: true }) updates getCurrentPose() accurately and clamps out-of-range values', () => {
      globalThis.document = undefined;
      const renderer = new Mouth3DRenderer(null);

      renderer.setPose(
        {
          jawOpen: 1.8,
          lipRound: -0.4,
          lipStretch: 0.72,
          lipClose: NaN,
          teethOnLip: 0.95,
          tongueTipUp: 5,
          tongueBackUp: -10
        },
        { immediate: true }
      );

      const current = renderer.getCurrentPose();
      expect(current.jawOpen).toBe(1);
      expect(current.lipRound).toBe(0);
      expect(current.lipStretch).toBeCloseTo(0.72, 5);
      expect(current.lipClose).toBe(DEFAULT_NEUTRAL_POSE.lipClose);
      expect(current.teethOnLip).toBeCloseTo(0.95, 5);
      expect(current.tongueTipUp).toBe(1);
      expect(current.tongueBackUp).toBe(0);

      for (const key of POSE_KEYS) {
        expect(current[key]).toBeGreaterThanOrEqual(0);
        expect(current[key]).toBeLessThanOrEqual(1);
      }

      renderer.dispose();
    });

    it('setViewMode toggles cleanly between front and side35 and normalizes invalid inputs', () => {
      globalThis.document = undefined;
      const renderer = new Mouth3DRenderer(null);

      expect(renderer.getViewMode()).toBe('front');
      renderer.setViewMode('side35');
      expect(renderer.getViewMode()).toBe('side35');
      renderer.setViewMode('front');
      expect(renderer.getViewMode()).toBe('front');
      renderer.setViewMode('invalid_mode');
      expect(renderer.getViewMode()).toBe('front');

      renderer.dispose();
    });

    it('startLoop() and stopLoop() manage RAF cleanly and halt all background frames on stop', () => {
      globalThis.document = undefined;
      let nextId = 1;
      const callbacks = new Map();
      const rafSpy = vi.fn((cb) => {
        const id = nextId++;
        callbacks.set(id, cb);
        return id;
      });
      const cancelSpy = vi.fn((id) => {
        callbacks.delete(id);
      });

      globalThis.requestAnimationFrame = rafSpy;
      globalThis.cancelAnimationFrame = cancelSpy;

      const renderer = new Mouth3DRenderer(null);
      expect(renderer.isLoopRunning()).toBe(false);
      expect(rafSpy).not.toHaveBeenCalled();

      renderer.startLoop();
      expect(renderer.isLoopRunning()).toBe(true);
      expect(rafSpy).toHaveBeenCalledTimes(1);

      // Calling startLoop again while running should be a no-op
      renderer.startLoop();
      expect(rafSpy).toHaveBeenCalledTimes(1);

      // Set target pose while loop is running -> should damp smoothly on tick
      renderer.setTargetPose(CANONICAL_POSES.A);
      const beforeJaw = renderer.getCurrentPose().jawOpen;
      const [firstId, firstCb] = [...callbacks.entries()][0];
      callbacks.delete(firstId);
      firstCb(performance.now() + 32);

      const afterJaw = renderer.getCurrentPose().jawOpen;
      expect(afterJaw).toBeGreaterThan(beforeJaw);
      expect(afterJaw).toBeLessThanOrEqual(CANONICAL_POSES.A.jawOpen);
      expect(rafSpy).toHaveBeenCalledTimes(2);

      // Stop loop -> cancels pending RAF and sets isLoopRunning() false
      renderer.stopLoop();
      expect(renderer.isLoopRunning()).toBe(false);
      expect(cancelSpy).toHaveBeenCalledTimes(1);
      expect(callbacks.size).toBe(0);

      renderer.dispose();
    });
  });

  describe('2. Procedural 3D Geometry Deformation Math (A, U, I, V, Đ, K, B)', () => {
    it('separates lips widely on vowel A and seals them firmly on bilabial B', () => {
      const upperGeo = createLipGeometry(true);
      const lowerGeo = createLipGeometry(false);

      updateLipGeometry(upperGeo, true, CANONICAL_POSES.A);
      updateLipGeometry(lowerGeo, false, CANONICAL_POSES.A);
      const boundsUpperA = getGeometryBounds(upperGeo);
      const boundsLowerA = getGeometryBounds(lowerGeo);

      updateLipGeometry(upperGeo, true, CANONICAL_POSES.B);
      updateLipGeometry(lowerGeo, false, CANONICAL_POSES.B);
      const boundsUpperB = getGeometryBounds(upperGeo);
      const boundsLowerB = getGeometryBounds(lowerGeo);

      expect(boundsUpperA.hasNaN).toBe(false);
      expect(boundsLowerA.hasNaN).toBe(false);
      expect(boundsUpperB.hasNaN).toBe(false);
      expect(boundsLowerB.hasNaN).toBe(false);

      // Vowel A drops the lower lip much further downward than bilabial B
      expect(boundsLowerA.minY).toBeLessThan(boundsLowerB.minY - 0.45);
      // Vowel A creates a clear vertical aperture between upper & lower lip centroids
      const mA = computeLipApertureMetrics(CANONICAL_POSES.A);
      const mB = computeLipApertureMetrics(CANONICAL_POSES.B);
      expect(mA.upperInnerY - mA.lowerInnerY).toBeGreaterThan(0.65);
      expect(mB.upperInnerY - mB.lowerInnerY).toBeLessThan(0.05);

      upperGeo.dispose();
      lowerGeo.dispose();
    });

    it('narrows width and protrudes lips strongly forward along +Z on vowel U vs wide stretched I', () => {
      const upperGeo = createLipGeometry(true);
      const lowerGeo = createLipGeometry(false);

      updateLipGeometry(upperGeo, true, CANONICAL_POSES.U);
      updateLipGeometry(lowerGeo, false, CANONICAL_POSES.U);
      const upperU = getGeometryBounds(upperGeo);
      const lowerU = getGeometryBounds(lowerGeo);

      updateLipGeometry(upperGeo, true, CANONICAL_POSES.I);
      updateLipGeometry(lowerGeo, false, CANONICAL_POSES.I);
      const upperI = getGeometryBounds(upperGeo);
      const lowerI = getGeometryBounds(lowerGeo);

      // U is dramatically narrower horizontally than I
      expect(upperU.width).toBeLessThan(upperI.width - 0.85);
      // U protrudes strongly forward (+Z) relative to I (visible in front & 35° side view)
      expect(upperU.maxZ).toBeGreaterThan(upperI.maxZ + 0.35);
      expect(lowerU.maxZ).toBeGreaterThan(lowerI.maxZ + 0.32);

      upperGeo.dispose();
      lowerGeo.dispose();
    });

    it('retracts lower lip backward underneath upper lip for labiodental V/Ph', () => {
      const upperGeo = createLipGeometry(true);
      const lowerGeo = createLipGeometry(false);

      updateLipGeometry(upperGeo, true, CANONICAL_POSES.V);
      updateLipGeometry(lowerGeo, false, CANONICAL_POSES.V);
      const upperV = getGeometryBounds(upperGeo);
      const lowerV = getGeometryBounds(lowerGeo);

      // Upper lip sits well forward of retracted lower lip in V/Ph
      expect(upperV.maxZ - lowerV.maxZ).toBeGreaterThan(0.2);

      const mV = computeLipApertureMetrics(CANONICAL_POSES.V);
      expect(mV.upperZ - mV.lowerZ).toBeGreaterThan(0.25);

      upperGeo.dispose();
      lowerGeo.dispose();
    });

    it('lifts 3D tongue tip unmistakably upward for Đ/T/L/N and arches tongue back for C/K/Ng', () => {
      const tongueGeo = createTongueGeometry();

      // Neutral / open A (flat floor tongue)
      updateTongueGeometry(tongueGeo, CANONICAL_POSES.A);
      const tipY_A = getAverageYForZRange(tongueGeo, 0.05, 0.45);
      const backY_A = getAverageYForZRange(tongueGeo, -0.55, -0.15);

      // Alveolar Đ (tongueTipUp = 0.92)
      updateTongueGeometry(tongueGeo, CANONICAL_POSES.D);
      const boundsD = getGeometryBounds(tongueGeo);
      const tipY_D = getAverageYForZRange(tongueGeo, 0.05, 0.45);

      // Velar K (tongueBackUp = 0.90)
      updateTongueGeometry(tongueGeo, CANONICAL_POSES.K);
      const boundsK = getGeometryBounds(tongueGeo);
      const backY_K = getAverageYForZRange(tongueGeo, -0.55, -0.15);

      expect(boundsD.hasNaN).toBe(false);
      expect(boundsK.hasNaN).toBe(false);

      // Tongue tip rises dramatically toward upper alveolar ridge on Đ
      expect(tipY_D).toBeGreaterThan(tipY_A + 0.25);
      // Tongue dorsum arches significantly upward toward soft palate on K
      expect(backY_K).toBeGreaterThan(backY_A + 0.22);

      tongueGeo.dispose();
    });

    it('deforms sculpted lower-face skin shell cleanly with zero NaN across all canonical poses', () => {
      const faceGeo = createFaceShellGeometry();

      const lowerYByPose = {};
      for (const [label, pose] of Object.entries(CANONICAL_POSES)) {
        updateFaceShellGeometry(faceGeo, pose);
        const bounds = getGeometryBounds(faceGeo);
        expect(bounds.hasNaN).toBe(false);
        expect(bounds.width).toBeGreaterThan(3.5);
        expect(faceGeo.getAttribute('normal')).toBeTruthy();
        lowerYByPose[label] = bounds.minY;
      }

      // Chin drops noticeably downward when jaw opens wide (A vs B)
      expect(lowerYByPose.A).toBeLessThan(lowerYByPose.B - 0.2);

      faceGeo.dispose();
    });

    it('keeps face shell completely seamless across the right mouth corner (phi = 0 / 2PI)', () => {
      const faceGeo = createFaceShellGeometry();
      const segA = 56;
      const segR = 14;

      for (const pose of Object.values(CANONICAL_POSES)) {
        updateFaceShellGeometry(faceGeo, pose);
        const pos = faceGeo.getAttribute('position');
        const norm = faceGeo.getAttribute('normal');

        // Truly periodic topology: exactly segA * (segR + 1) vertices (no unshared seam column)
        expect(pos.count).toBe(segA * (segR + 1));

        // Verify adjacent vertices across the right corner seam (ia = segA - 1 -> ia = 0 -> ia = 1)
        // have no abrupt vertical slit step and keep smooth outward-facing normals
        for (let ir = 0; ir <= segR; ir++) {
          const iPrev = ir * segA + (segA - 1);
          const iZero = ir * segA + 0;
          const iNext = ir * segA + 1;

          const dyBefore = Math.abs(pos.getY(iZero) - pos.getY(iPrev));
          const dyAfter = Math.abs(pos.getY(iNext) - pos.getY(iZero));
          // Smooth symmetry across phi = 0 (no vertical tear between upper & lower halves)
          expect(Math.abs(dyBefore - dyAfter)).toBeLessThan(0.05);

          // Normal continuity across the shared seam vertex (dot product > 0.92)
          const dot =
            norm.getX(iPrev) * norm.getX(iZero) +
            norm.getY(iPrev) * norm.getY(iZero) +
            norm.getZ(iPrev) * norm.getZ(iZero);
          expect(dot).toBeGreaterThan(0.92);
        }
      }

      faceGeo.dispose();
    });

    it('re-measures container dimensions when resize() is called with no arguments', () => {
      const { container, mockDocument } = createMockDomEnv({ with2dContext: true });
      globalThis.document = mockDocument;
      globalThis.window = { devicePixelRatio: 1 };

      const renderer = new Mouth3DRenderer(container);
      expect(container.children[0].width).toBe(420);

      // Simulate container expanding to full 100% width after SVG hidden
      container.getBoundingClientRect = () => ({ width: 306, height: 260 });
      container.clientWidth = 306;
      container.clientHeight = 260;
      renderer.resize();

      expect(container.children[0].width).toBe(306);
      expect(container.children[0].height).toBe(260);
      renderer.dispose();
    });

    it('produces outward-facing vertex normals on lips, face shell, and tongue (never inside-out)', () => {
      const upperLip = createLipGeometry(true);
      const lowerLip = createLipGeometry(false);
      const faceShell = createFaceShellGeometry();
      const tongue = createTongueGeometry();

      updateLipGeometry(upperLip, true, CANONICAL_POSES.A);
      updateLipGeometry(lowerLip, false, CANONICAL_POSES.A);
      updateFaceShellGeometry(faceShell, CANONICAL_POSES.A);
      updateTongueGeometry(tongue, CANONICAL_POSES.A);

      // Front-most vertices of upper lip, lower lip, and face shell should face +Z (toward camera)
      const avgFrontNormalZ = (geo) => {
        const pos = geo.getAttribute('position');
        const norm = geo.getAttribute('normal');
        let maxZ = -Infinity;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getZ(i) > maxZ) maxZ = pos.getZ(i);
        }
        let sumNz = 0;
        let count = 0;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getZ(i) >= maxZ - 0.08) {
            sumNz += norm.getZ(i);
            count++;
          }
        }
        return sumNz / count;
      };

      expect(avgFrontNormalZ(upperLip)).toBeGreaterThan(0.5);
      expect(avgFrontNormalZ(lowerLip)).toBeGreaterThan(0.5);
      expect(avgFrontNormalZ(faceShell)).toBeGreaterThan(0.5);

      // Top-most vertices of tongue should have positive +Y normal (facing upward)
      const tPos = tongue.getAttribute('position');
      const tNorm = tongue.getAttribute('normal');
      let maxY = -Infinity;
      for (let i = 0; i < tPos.count; i++) {
        if (tPos.getY(i) > maxY) maxY = tPos.getY(i);
      }
      let sumNy = 0;
      let topCount = 0;
      for (let i = 0; i < tPos.count; i++) {
        if (tPos.getY(i) >= maxY - 0.05) {
          sumNy += tNorm.getY(i);
          topCount++;
        }
      }
      expect(sumNy / topCount).toBeGreaterThan(0.5);

      upperLip.dispose();
      lowerLip.dispose();
      faceShell.dispose();
      tongue.dispose();
    });

    it('normalizePoseLocal handles null, undefined, and non-numeric inputs safely', () => {
      expect(normalizePoseLocal(null)).toEqual(DEFAULT_NEUTRAL_POSE);
      expect(normalizePoseLocal(undefined)).toEqual(DEFAULT_NEUTRAL_POSE);
      expect(normalizePoseLocal({ jawOpen: 'abc', lipRound: Infinity, lipClose: true })).toEqual({
        ...DEFAULT_NEUTRAL_POSE
      });
    });
  });
});
