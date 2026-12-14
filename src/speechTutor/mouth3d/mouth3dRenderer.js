/**
 * Mouth3DRenderer — 3D WebGL Anatomical Pronunciation Mouth Model (Three.js)
 *
 * Façade preserving all public and tested exports and prototype methods while
 * delegating geometry, kinematics, scene assembly, and 2.5D fallback to `./parts/`.
 */

import {
  POSE_KEYS,
  DEFAULT_NEUTRAL_POSE,
  VIEW_MODES,
  clamp01,
  normalizePoseLocal,
  computeLipApertureMetrics,
  blendExternalPose,
  stepPoseAndOrbitDamping
} from './parts/mouthPoseMath.js';
import {
  createLipGeometry,
  updateLipGeometry,
  createFaceShellGeometry,
  updateFaceShellGeometry
} from './parts/lipAndFaceGeometry.js';
import {
  createTongueGeometry,
  updateTongueGeometry
} from './parts/tongueAndDentalGeometry.js';
import {
  createMouthCanvasElement,
  createWebGLMouthRenderer,
  attachMouthResizeObserver,
  buildThreeMouthScene,
  applyPoseToMouthRig,
  updateCameraOrbitTransform,
  disposeThreeMouthScene,
  cleanupMouthDomAndRenderer
} from './parts/mouthSceneBuilder.js';
import {
  syncCanvas2dSize,
  renderMouthCanvas2D
} from './parts/mouthCanvas2dFallback.js';

export {
  POSE_KEYS,
  DEFAULT_NEUTRAL_POSE,
  VIEW_MODES,
  clamp01,
  normalizePoseLocal,
  computeLipApertureMetrics,
  createLipGeometry,
  updateLipGeometry,
  createFaceShellGeometry,
  updateFaceShellGeometry,
  createTongueGeometry,
  updateTongueGeometry
};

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
    return createMouthCanvasElement(this.container);
  }

  _initRenderer() {
    this._canvas = this._createCanvasElement();

    const forceCanvas2d = Boolean(this.options.forceCanvas2d);
    if (!forceCanvas2d && this._canvas && typeof window !== 'undefined') {
      try {
        this._renderer = createWebGLMouthRenderer(this._canvas, this._width, this._height);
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
    const built = buildThreeMouthScene({ width: this._width, height: this._height });
    this._scene = built.scene;
    this._camera = built.camera;
    this._mouthRig = built.rig;
    this._oralCavity = built.oralCavity;
    this._faceGeo = built.faceGeo;
    this._upperLipGeo = built.upperLipGeo;
    this._lowerLipGeo = built.lowerLipGeo;
    this._tongueGeo = built.tongueGeo;
    this._lowerJawGroup = built.lowerJawGroup;

    this._applyPoseToScene(this._currentPose);
    this._updateCameraOrbit();
  }

  _applyPoseToScene(pose) {
    applyPoseToMouthRig(
      {
        scene: this._scene,
        faceGeo: this._faceGeo,
        upperLipGeo: this._upperLipGeo,
        lowerLipGeo: this._lowerLipGeo,
        tongueGeo: this._tongueGeo,
        lowerJawGroup: this._lowerJawGroup,
        oralCavity: this._oralCavity
      },
      pose
    );
  }

  _updateCameraOrbit() {
    updateCameraOrbitTransform(this._camera, this._width, this._height, this._currentOrbit);
  }

  _setupResizeObserver() {
    this._resizeObserver = attachMouthResizeObserver(this.container, (width, height) => {
      if (!this._disposed) {
        this.resize(width, height);
      }
    });
  }

  _syncCanvas2dSize() {
    syncCanvas2dSize(this._canvas, this._ctx2d, this._width, this._height);
  }

  /**
   * Canvas 2.5D shaded anatomical fallback when WebGL is unavailable.
   */
  _renderCanvas2D() {
    renderMouthCanvas2D(this._ctx2d, this._width, this._height, this._currentPose, this._currentOrbit);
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

      blendExternalPose(this._currentPose, normalized, dt);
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

      stepPoseAndOrbitDamping(this._currentPose, this._targetPose, this._currentOrbit, this._targetOrbit, dtSec);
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

    disposeThreeMouthScene(this._scene);
    cleanupMouthDomAndRenderer({
      resizeObserver: this._resizeObserver,
      renderer: this._renderer,
      canvas: this._canvas
    });

    this._resizeObserver = null;
    this._scene = null;
    this._renderer = null;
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
