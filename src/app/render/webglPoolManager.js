/**
 * Chức năng duy nhất: Quản lý vòng đời độc quyền tối đa 1 WebGL context trên toàn ứng dụng (Hero Avatar, Tutor Avatar, Main Avatar, Mouth 3D) và khởi tạo lười các bộ vẽ Canvas 2D theo từng chế độ.
 * Đầu vào: Instance `app` (SignCamApp), vai trò avatar (`'hero' | 'tutor' | 'main' | 'speech-mouth'`) và mã chế độ `modeId`.
 * Đầu ra: Class `WebglPoolManager` cung cấp `ensure2DRenderersForMode`, `getAvatarRoleMeta`, `releaseAvatarRenderer`, `releaseSpeechMouth3d`, `releaseAllAvatarRenderers` và `ensureAvatarRenderer`.
 * Phụ thuộc: `src/config/modes.js`, `src/ui/render/skeletonRenderer.js`, `src/ui/render/velocityChart.js`, `src/ui/render/pitchChart.js`.
 */

import { UserModes, MODE_CONFIGS } from '../../config/modes.js';
import { SkeletonRenderer } from '../../ui/render/skeletonRenderer.js';
import { VelocityChart } from '../../ui/render/velocityChart.js';
import { PitchChart } from '../../ui/render/pitchChart.js';

export class WebglPoolManager {
  constructor(app) {
    this.app = app;
  }

  ensure2DRenderersForMode(modeId) {
    const app = this.app;
    const needsTranslateRenderers = (modeId === UserModes.POV_SPEAK || modeId === UserModes.OBSERVER);
    if (needsTranslateRenderers) {
      if (!app.skeletonRenderer && app.dom.skeletonCanvas) {
        app.skeletonRenderer = new SkeletonRenderer(app.dom.skeletonCanvas);
      }
      if (!app.velocityChart && app.dom.velocityCanvas) {
        app.velocityChart = new VelocityChart(app.dom.velocityCanvas);
      }
    }
    const needsPitchChart = (modeId === UserModes.SPEECH_TUTOR || modeId === UserModes.HEARING);
    if (needsPitchChart && !app.pitchChart && app.dom.pitchCanvas) {
      app.pitchChart = new PitchChart(app.dom.pitchCanvas);
    }
    if (modeId === UserModes.SPEECH_TUTOR && app.speechCtrl && !app.speechWaveformChart && app.speechCtrl.speechWaveformChart) {
      app.speechWaveformChart = app.speechCtrl.speechWaveformChart;
    }
  }

  getAvatarRoleMeta(role) {
    const app = this.app;
    if (role === 'hero') {
      return {
        prop: 'heroAvatarRenderer',
        domKey: 'heroAvatarCanvas',
        ctrlProp: 'avatarCtrl',
        ctrlField: 'heroAvatarRenderer',
        isModeActive: () => app.currentMode === UserModes.POV_AVATAR
      };
    }
    if (role === 'tutor') {
      return {
        prop: 'tutorAvatarRenderer',
        domKey: 'tutorAvatarCanvas',
        ctrlProp: 'tutorCtrl',
        ctrlField: 'tutorAvatarRenderer',
        isModeActive: () => app.currentMode === UserModes.LEARN
      };
    }
    return {
      prop: 'avatarRenderer',
      domKey: 'signAvatarCanvas',
      ctrlProp: null,
      ctrlField: null,
      isModeActive: () => {
        const cfg = MODE_CONFIGS[app.currentMode];
        return Boolean(cfg && cfg.useAvatar && app.currentMode !== UserModes.POV_AVATAR && app.currentMode !== UserModes.LEARN);
      }
    };
  }

  releaseAvatarRenderer(role) {
    const app = this.app;
    const meta = this.getAvatarRoleMeta(role);
    const renderer = app[meta.prop];
    app[meta.prop] = null;
    if (meta.ctrlProp && app[meta.ctrlProp]) {
      app[meta.ctrlProp][meta.ctrlField] = null;
    }
    if (!renderer) return;

    try {
      renderer.stop?.();
      const gl = renderer.renderer && typeof renderer.renderer.getContext === 'function'
        ? renderer.renderer.getContext()
        : null;
      const loseExt = gl && typeof gl.getExtension === 'function'
        ? gl.getExtension('WEBGL_lose_context')
        : null;
      renderer.destroy?.();
      if (loseExt && typeof loseExt.loseContext === 'function') {
        loseExt.loseContext();
      }
    } catch (e) {
      console.warn(`[Avatar:${role}] Release failed:`, e);
    }

    // Thay thế canvas bằng bản sao sạch để trình duyệt giải phóng ngay WebGL context và tránh context-lost khi quay lại tab
    const oldCanvas = app.dom?.[meta.domKey];
    if (oldCanvas && oldCanvas.parentNode && typeof oldCanvas.cloneNode === 'function') {
      try {
        const freshCanvas = oldCanvas.cloneNode(false);
        oldCanvas.parentNode.replaceChild(freshCanvas, oldCanvas);
        app.dom[meta.domKey] = freshCanvas;
        if (meta.ctrlProp && app[meta.ctrlProp]) {
          app[meta.ctrlProp].dom = app.dom;
        }
      } catch (e) {
        console.warn(`[Avatar:${role}] Canvas reset skipped:`, e);
      }
    }
  }

  releaseSpeechMouth3d() {
    const ctrl = this.app.speechCtrl;
    const mouth3d = ctrl?.mouth3dRenderer;
    if (!mouth3d) return;
    ctrl.mouth3dRenderer = null;
    if (ctrl.lipSyncPlayer) {
      ctrl.lipSyncPlayer.stop?.({ resetToRest: false });
      ctrl.lipSyncPlayer.renderer = null;
    }
    try {
      const gl = mouth3d._renderer && typeof mouth3d._renderer.getContext === 'function'
        ? mouth3d._renderer.getContext()
        : null;
      const loseExt = gl && typeof gl.getExtension === 'function'
        ? gl.getExtension('WEBGL_lose_context')
        : null;
      mouth3d.dispose?.();
      if (loseExt && typeof loseExt.loseContext === 'function') {
        loseExt.loseContext();
      }
    } catch (e) {
      console.warn('[SpeechMouth3D] Release failed:', e);
    }
  }

  releaseAllAvatarRenderers(exceptRole = null) {
    for (const role of ['hero', 'tutor', 'main']) {
      if (role !== exceptRole) {
        this.releaseAvatarRenderer(role);
      }
    }
    // Giải phóng cả Mouth3DRenderer (WebGL) khi chuyển sang bất kỳ avatar 3D nào -> đảm bảo <= 1 WebGL context toàn app
    if (exceptRole !== 'speech-mouth') {
      this.releaseSpeechMouth3d();
    }
  }

  async ensureAvatarRenderer(role) {
    const app = this.app;
    const meta = this.getAvatarRoleMeta(role);
    // Luôn giải phóng các WebGL avatar khác trước -> đảm bảo tối đa 1 WebGL context hoạt động
    this.releaseAllAvatarRenderers(role);

    if (app[meta.prop]) {
      return app[meta.prop];
    }
    if (app._avatarInitLocks[role]) {
      return app._avatarInitLocks[role];
    }

    const canvas = app.dom?.[meta.domKey];
    if (!canvas) return null;

    const promise = (async () => {
      try {
        const ThreeAvatarRenderer = await app._loadThreeAvatarClass();
        if (!meta.isModeActive()) return null;
        const activeCanvas = app.dom?.[meta.domKey];
        if (!activeCanvas) return null;

        // Kiểm tra giải phóng lại phòng trường hợp avatar khác khởi chạy trong lúc đang import
        this.releaseAllAvatarRenderers(role);

        const renderer = new ThreeAvatarRenderer(activeCanvas);
        await renderer.initialize();

        if (!meta.isModeActive()) {
          renderer.destroy?.();
          return null;
        }

        app[meta.prop] = renderer;
        if (meta.ctrlProp && app[meta.ctrlProp]) {
          app[meta.ctrlProp][meta.ctrlField] = renderer;
        }
        return renderer;
      } catch (e) {
        console.warn(`[Avatar:${role}] Lazy init failed:`, e);
        return null;
      } finally {
        app._avatarInitLocks[role] = null;
      }
    })();

    app._avatarInitLocks[role] = promise;
    return promise;
  }
}
