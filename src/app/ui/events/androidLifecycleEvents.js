/**
 * Chức năng duy nhất: Xử lý điều hướng nút Back phần cứng Android và vòng đời ứng dụng
 * (`pause` / `stop` / `resume`) qua các custom event `signcam:android-back` và `signcam:app-lifecycle`.
 * Đầu vào: Instance `app` (SignCamApp) hoặc `binder` (`GlobalEventBinder`).
 * Đầu ra: Các hàm kiểm tra modal, xử lý Back/Lifecycle và gắn listener tương ứng.
 * Phụ thuộc: `src/config/modes.js`, `src/camera/cameraManager.js` và API DOM/Window chuẩn.
 */

import { UserModes, MODE_CONFIGS } from '../../../config/modes.js';
import { CameraSourceType } from '../../../camera/cameraManager.js';

export function isModalOpen(modalEl) {
  if (!modalEl) return false;
  if (modalEl.hidden) return false;
  const inlineDisplay = modalEl.style?.display;
  if (inlineDisplay === 'none') return false;
  if (modalEl.classList?.contains('active') || modalEl.classList?.contains('open')) return true;
  if (inlineDisplay && inlineDisplay !== 'none') return true;
  return false;
}

export function handleAndroidBack(binder) {
  const app = binder.app;
  const doc = typeof document !== 'undefined' ? document : null;
  const modalPairs = [
    ['editLinkModal', 'btnCloseEditLink'],
    ['iotModal', 'btnCloseIotModal'],
    ['settingsModal', 'btnCloseSettings'],
    ['studioModal', 'btnCloseStudio'],
    ['customChipModal', 'btnCloseCustomChip']
  ];

  for (const [modalId, closeBtnId] of modalPairs) {
    const modalEl = app.dom?.[modalId] || doc?.getElementById(modalId);
    if (binder._isModalOpen(modalEl)) {
      const closeBtn = app.dom?.[closeBtnId] || doc?.getElementById(closeBtnId);
      if (closeBtn && typeof closeBtn.click === 'function') {
        closeBtn.click();
      } else {
        modalEl.classList?.remove?.('active', 'open');
        if (modalEl.style && modalEl.style.display && modalEl.style.display !== 'none') {
          modalEl.style.display = 'none';
        }
      }
      return true;
    }
  }

  const sidebar = app.dom?.appSidebar || doc?.getElementById('appSidebar');
  if (sidebar && sidebar.classList?.contains('mobile-open')) {
    if (typeof app._closeMobileDrawer === 'function') {
      app._closeMobileDrawer();
    } else {
      sidebar.classList.remove('mobile-open');
      app.dom?.mobileSidebarBackdrop?.classList?.remove?.('active');
    }
    return true;
  }

  if (app.currentMode && app.currentMode !== UserModes.POV_SPEAK) {
    if (typeof app._navigateToMode === 'function') {
      app._navigateToMode(UserModes.POV_SPEAK);
    } else if (typeof app._switchMode === 'function') {
      app._switchMode(UserModes.POV_SPEAK, false);
    }
    return true;
  }

  return false;
}

export function bindAndroidBackNavigation(binder) {
  if (typeof window === 'undefined') return;
  const handleBack = () => binder.handleAndroidBack();
  window.__signcamHandleBack = handleBack;

  if (binder._androidBackListener) {
    window.removeEventListener('signcam:android-back', binder._androidBackListener);
  }
  binder._androidBackListener = (ev) => {
    if (handleBack()) {
      ev?.preventDefault?.();
    }
  };
  window.addEventListener('signcam:android-back', binder._androidBackListener);
}

export function handleAndroidAppLifecycle(app, state) {
  if (state === 'pause' || state === 'stop') {
    app._appLifecyclePaused = true;

    if (app._modeOrchestrator && typeof app._modeOrchestrator.stopTftAvatarStreamer === 'function') {
      app._modeOrchestrator.stopTftAvatarStreamer();
    } else {
      app.tftStreamer?.stop?.();
    }

    if (app._loopRafId) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(app._loopRafId);
      app._loopRafId = null;
    }
    if (typeof app._stopFpsMeterLoop === 'function') {
      app._stopFpsMeterLoop();
    } else {
      app._loopCtrl?.stopFpsMeterLoop?.();
    }

    const renderers = [app.avatarRenderer, app.tutorAvatarRenderer, app.heroAvatarRenderer].filter(Boolean);
    if (!Array.isArray(app._lifecyclePausedRenderers) || app._lifecyclePausedRenderers.length === 0) {
      app._lifecyclePausedRenderers = renderers.filter((r) => r.isPlaying);
    }
    app._lifecyclePausedRenderers.forEach((r) => {
      if (typeof r.pause === 'function') r.pause();
    });

    app.mobilityAssistant?.stopRadar?.();
    app.stt?.stop?.();
    app.dsp?.stop?.();
    app.tts?.stop?.();

    if (app.cameraMgr) {
      const wasCamRunning = Boolean(
        app.cameraMgr.isStreaming || app.cameraMgr.stream || app.cameraMgr.isEspConnected
      );
      if (wasCamRunning && !app._resumeCameraAfterLifecycle) {
        app._resumeCameraAfterLifecycle = {
          sourceType: app.cameraMgr.sourceType || null,
          mode: app.currentMode
        };
      }
      app.cameraMgr.stop?.();
      app._lastVideoTime = -1;
      if (app.dom?.cameraVideo) app.dom.cameraVideo.srcObject = null;
      if (app.dom?.speechMirrorVideo) app.dom.speechMirrorVideo.srcObject = null;
      if (app.dom?.blindTrackingVideo) app.dom.blindTrackingVideo.srcObject = null;
      if (app.dom?.tutorVideo) app.dom.tutorVideo.srcObject = null;
    }
    return;
  }

  if (state === 'resume') {
    app._appLifecyclePaused = false;
    app._lastVideoTime = -1;

    const toResume = Array.isArray(app._lifecyclePausedRenderers) ? app._lifecyclePausedRenderers : [];
    app._lifecyclePausedRenderers = [];
    toResume.forEach((r) => {
      if (typeof r.resume === 'function') r.resume();
    });

    if (
      app.currentMode === UserModes.BLIND &&
      app.mobilityAssistant &&
      typeof app.mobilityAssistant.startRadar === 'function' &&
      app.dom?.blindRadarCanvas
    ) {
      app.mobilityAssistant.startRadar(app.dom.blindRadarCanvas, app.dom.blindTrackingCanvas);
    }

    const resumeInfo = app._resumeCameraAfterLifecycle;
    app._resumeCameraAfterLifecycle = null;
    if (resumeInfo && app.cameraMgr) {
      const isEspSource =
        resumeInfo.sourceType === CameraSourceType.ESP32_IOT ||
        resumeInfo.sourceType === CameraSourceType.ESP32_USB;
      if (isEspSource && typeof app.cameraMgr.start === 'function') {
        void Promise.resolve(app.cameraMgr.start(resumeInfo.sourceType))
          .then(() => {
            app._modeOrchestrator?.syncTftAvatarStreamerForMode?.(app.currentMode);
            app._resumeMainLoop?.();
          })
          .catch(() => {});
      } else if (
        typeof app._ensureCameraForMode === 'function' &&
        (typeof app._isCameraMode !== 'function' || app._isCameraMode(app.currentMode))
      ) {
        const cfg = MODE_CONFIGS[app.currentMode];
        void Promise.resolve(app._ensureCameraForMode(null, cfg))
          .then(() => {
            app._resumeMainLoop?.();
          })
          .catch(() => {});
      } else if (typeof app.cameraMgr.start === 'function' && resumeInfo.sourceType) {
        void Promise.resolve(app.cameraMgr.start(resumeInfo.sourceType))
          .then(() => {
            app._resumeMainLoop?.();
          })
          .catch(() => {});
      }
    }

    app._modeOrchestrator?.syncTftAvatarStreamerForMode?.(app.currentMode);
    app._resumeMainLoop?.();
  }
}

export function bindAndroidAppLifecycle(binder) {
  if (typeof window === 'undefined') return;
  if (binder._androidLifecycleListener) {
    window.removeEventListener('signcam:app-lifecycle', binder._androidLifecycleListener);
  }
  binder._androidLifecycleListener = (ev) => {
    const state = ev?.detail?.state;
    if (state) {
      binder.handleAndroidAppLifecycle(state);
    }
  };
  window.addEventListener('signcam:app-lifecycle', binder._androidLifecycleListener);
}
