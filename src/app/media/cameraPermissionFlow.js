/**
 * Chức năng duy nhất: Điều phối luồng xin quyền Camera & Micro, tái sử dụng duy nhất 1 MediaStream giữa các tab dùng camera, đồng bộ luồng video tới thẻ `<video>` đang hoạt động và hiển thị lớp phủ hướng dẫn cấp quyền/lỗi camera.
 * Đầu vào: Instance `app` (SignCamApp), cấu hình chế độ `prevConfig`/`config` và mã chế độ `modeId`.
 * Đầu ra: Class `CameraPermissionFlow` cung cấp `isCameraMode`, `getActiveCameraViewportContainer`, `hideAllPermissionOverlays`, `syncStreamToActiveVideoElement`, `renderMediaPermissionBanner`, `requestCameraAndMicFromUserGesture`, `requestCameraAndMic`, `ensureCameraForMode` và `showCameraErrorOverlay`.
 * Phụ thuộc: `src/config/modes.js`, `src/camera/cameraManager.js`, `src/hardware/mediaPermissionManager.js`, `src/audio/audioContextManager.js`.
 */

import { UserModes, MODE_CONFIGS } from '../../config/modes.js';
import { CameraManager, CameraSourceType } from '../../camera/cameraManager.js';
import { MediaPermissionState } from '../../hardware/mediaPermissionManager.js';
import { audioContextManager } from '../../audio/audioContextManager.js';

export class CameraPermissionFlow {
  constructor(app) {
    this.app = app;
  }

  isCameraMode(modeId) {
    if (!modeId) return false;
    if (
      modeId === UserModes.POV_AVATAR ||
      modeId === UserModes.SETTINGS ||
      modeId === UserModes.HEARING
    ) {
      return false;
    }
    const cfg = MODE_CONFIGS[modeId];
    return Boolean(cfg && cfg.cameraFacing && cfg.cameraFacing !== 'none');
  }

  getActiveCameraViewportContainer(modeId = this.app.currentMode) {
    if (typeof document === 'undefined') return null;
    if (modeId === UserModes.POV_SPEAK || modeId === UserModes.OBSERVER) {
      return document.getElementById('videoContainer');
    }
    if (modeId === UserModes.LEARN) {
      return document.querySelector('#workspaceTutor .student-camera-wrapper');
    }
    if (modeId === UserModes.SPEECH_TUTOR) {
      return document.querySelector('#workspaceSpeechTutor .speech-mirror-video-box');
    }
    if (modeId === UserModes.BLIND) {
      return this.app.dom.blindCameraStageContainer || document.getElementById('blindCameraStageContainer');
    }
    return null;
  }

  hideAllPermissionOverlays() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.signcam-media-perm-overlay').forEach((el) => {
      el.style.display = 'none';
    });
  }

  syncStreamToActiveVideoElement(config = MODE_CONFIGS[this.app.currentMode]) {
    const app = this.app;
    if (!app.cameraMgr || !app.cameraMgr.stream || !config) return;
    app._lastVideoTime = -1;
    const stream = app.cameraMgr.stream;

    app.cameraMgr.setFlipped(Boolean(config.mirrored));
    app.cameraMgr.attachToVideoElement(app.dom.cameraVideo, { mirrored: Boolean(config.mirrored) });

    if (app.currentMode === UserModes.SPEECH_TUTOR && app.dom.speechMirrorVideo) {
      app.cameraMgr.attachToVideoElement(app.dom.speechMirrorVideo, { mirrored: true });
    }
    if (app.currentMode === UserModes.BLIND && app.dom.blindTrackingVideo) {
      app.cameraMgr.attachToVideoElement(app.dom.blindTrackingVideo, { mirrored: Boolean(config.mirrored) });
      app.mobilityAssistant?.setTrackingVideo?.(app.dom.blindTrackingVideo);
    }
    if (app.currentMode === UserModes.LEARN && app.dom.tutorVideo) {
      app.cameraMgr.attachToVideoElement(app.dom.tutorVideo, { mirrored: true });
    }
    if (app.dom.cameraStandbyOverlay && !app.cameraMgr.isCameraPaused) {
      app.dom.cameraStandbyOverlay.style.display = 'none';
    }
    if (app.pitchDetector && !app.pitchDetector.analyser && typeof stream.getAudioTracks === 'function') {
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0) {
        try {
          app.pitchDetector.setup(stream);
        } catch {}
      }
    }
    this.hideAllPermissionOverlays();
  }

  renderMediaPermissionBanner(modeId = this.app.currentMode) {
    const app = this.app;
    if (typeof document === 'undefined') return;
    this.hideAllPermissionOverlays();

    if (!this.isCameraMode(modeId)) return;
    if (app.cameraMgr && app.cameraMgr.isCameraPaused) return;
    if (app.cameraMgr && (app.cameraMgr.hasLiveWebcamStream() || app.cameraMgr.isEspConnected)) return;

    const container = this.getActiveCameraViewportContainer(modeId);
    if (!container) return;

    const computedPos = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(container).position
      : '';
    if (computedPos === 'static' || !container.style.position) {
      if (!computedPos || computedPos === 'static') {
        container.style.position = 'relative';
      }
    }

    let overlay = container.querySelector('.signcam-media-perm-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'signcam-media-perm-overlay';
      overlay.setAttribute('role', 'region');
      overlay.setAttribute('aria-label', 'Quyền truy cập Camera và Micro');
      container.appendChild(overlay);
    }

    const status = app.mediaPermissionMgr.getStatus();
    const camState = status.camera;
    const isBusy = status.lastError && status.lastError.code === 'NotReadableError';

    let title = 'Bật Camera & Micro để bắt đầu';
    let desc = 'Nhấn nút bên dưới để cấp quyền Webcam, Micro và mở khóa loa Tiếng Việt (100% xử lý cục bộ trên máy).';
    let primaryLabel = '🎥 Bật Camera & Micro';
    let primaryAction = 'request';
    const showSettingsBtn = false;

    if (camState === MediaPermissionState.DENIED) {
      title = 'Quyền Camera & Micro đang bị chặn';
      desc = 'Hãy bấm biểu tượng ổ khóa 🔒 (Cài đặt trang web) trên thanh địa chỉ trình duyệt → chọn "Cho phép" cho Camera và Micro, sau đó bấm Thử lại.';
      primaryLabel = '🔄 Thử lại';
      primaryAction = 'request';
    } else if (camState === MediaPermissionState.NO_DEVICE) {
      title = 'Không tìm thấy Camera trên thiết bị';
      desc = 'Không phát hiện Webcam nào. Hãy cắm Webcam USB hoặc cấu hình Camera ESP32-S3 trong mục Cài đặt.';
      primaryLabel = '⚙️ Mở Cài đặt Camera';
      primaryAction = 'settings';
    } else if (isBusy) {
      title = 'Camera đang bận ở ứng dụng khác';
      desc = 'Webcam hiện đang được Zoom, Meet, Teams hoặc tab khác sử dụng. Hãy đóng ứng dụng đó rồi bấm Thử lại.';
      primaryLabel = '🔄 Thử lại';
      primaryAction = 'request';
    } else if (camState === MediaPermissionState.UNSUPPORTED) {
      title = 'Trình duyệt chưa hỗ trợ Camera';
      desc = 'Hãy mở SignCam bằng Chrome hoặc Microsoft Edge bản mới trên HTTPS/localhost để bật Camera & Micro.';
      primaryLabel = '⚙️ Mở Cài đặt';
      primaryAction = 'settings';
    }

    overlay.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'signcam-media-perm-card';

    const titleEl = document.createElement('div');
    titleEl.className = 'signcam-media-perm-title';
    titleEl.textContent = title;

    const descEl = document.createElement('p');
    descEl.className = 'signcam-media-perm-desc';
    descEl.textContent = desc;

    const actions = document.createElement('div');
    actions.className = 'signcam-media-perm-actions';

    const primaryBtn = document.createElement('button');
    primaryBtn.type = 'button';
    primaryBtn.className = 'signcam-media-perm-btn-primary';
    primaryBtn.dataset.permAction = primaryAction;
    primaryBtn.textContent = primaryLabel;
    primaryBtn.addEventListener('click', () => {
      // QUAN TRỌNG: Mở khóa TTS & AudioContext ĐỒNG BỘ ngay trong user click gesture
      if (app.tts) app.tts.unlock({ silentUtterance: true });
      if (audioContextManager && typeof audioContextManager.unlock === 'function') {
        void audioContextManager.unlock();
      }
      app.settingsCtrl?.updateVoiceStatusUi?.();

      if (primaryAction === 'settings') {
        app._navigateToMode(UserModes.SETTINGS);
      } else {
        void this.requestCameraAndMicFromUserGesture(modeId);
      }
    });
    actions.appendChild(primaryBtn);

    if (camState === MediaPermissionState.NO_DEVICE || showSettingsBtn) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'signcam-media-perm-btn-secondary';
      retryBtn.textContent = '🔄 Kiểm tra lại';
      retryBtn.addEventListener('click', () => {
        if (app.tts) app.tts.unlock({ silentUtterance: true });
        void this.requestCameraAndMicFromUserGesture(modeId);
      });
      actions.appendChild(retryBtn);
    }

    card.appendChild(titleEl);
    card.appendChild(descEl);
    card.appendChild(actions);
    overlay.appendChild(card);
    overlay.style.display = 'flex';
  }

  async requestCameraAndMicFromUserGesture(modeId = this.app.currentMode) {
    const app = this.app;
    const config = MODE_CONFIGS[modeId] || MODE_CONFIGS[app.currentMode];
    if (!config || !this.isCameraMode(config.id)) return false;

    // Mở khóa loa & AudioContext đồng bộ ngay trong click
    if (app.tts) app.tts.unlock({ silentUtterance: true });
    if (audioContextManager && typeof audioContextManager.unlock === 'function') {
      void audioContextManager.unlock();
    }
    app.settingsCtrl?.updateVoiceStatusUi?.();

    return this.requestCameraAndMic(config, { includeAudio: true, fromUserGesture: true });
  }

  async requestCameraAndMic(config, { includeAudio = true, fromUserGesture = false } = {}) {
    const app = this.app;
    if (!app.cameraMgr || !config) return false;
    if (app._cameraRequestInFlight) return app._cameraRequestInFlight;

    const desiredSource = (config.cameraFacing === 'user')
      ? CameraSourceType.WEBCAM_USER
      : CameraSourceType.WEBCAM_ENVIRONMENT;

    const videoConstraints = {
      width: { ideal: 1280, max: 1280 },
      height: { ideal: 720, max: 720 },
      frameRate: { ideal: 60, min: 24 },
      facingMode: desiredSource === CameraSourceType.WEBCAM_USER ? 'user' : { ideal: 'environment' }
    };

    const run = (async () => {
      const res = await app.mediaPermissionMgr.requestMediaAccess({
        video: true,
        audio: includeAudio,
        videoConstraints
      });

      if (res.stream && res.videoGranted) {
        await app.cameraMgr.attachExternalStream(res.stream, desiredSource, {
          mirrored: Boolean(config.mirrored)
        });
        const camCount = await app.cameraMgr.getCameraCount();
        if (app.dom.cameraSourceLabel) {
          app.dom.cameraSourceLabel.textContent = camCount <= 1
            ? 'LIVE · Webcam Máy Tính'
            : (desiredSource === CameraSourceType.WEBCAM_USER ? 'LIVE · Camera trước' : 'LIVE · Cam sau (POV)');
        }
        this.syncStreamToActiveVideoElement(config);
        app._resumeMainLoop();

        if (fromUserGesture) {
          if (res.audioGranted) {
            app.showToast('✅ Đã bật Camera, Micro và mở khóa loa Tiếng Việt!', 3000);
          } else if (res.partialFallback === 'video-only') {
            app.showToast('🎥 Đã bật Camera (Micro chưa có hoặc chưa cấp quyền — nhận diện thủ ngữ vẫn hoạt động bình thường).', 4500);
          }
        }
        return true;
      }

      // Nếu chỉ lấy được audio-only mà thiếu camera -> dừng audio track rò rỉ khi tab cần camera
      if (res.stream && !res.videoGranted) {
        try {
          res.stream.getTracks().forEach((t) => t.stop());
        } catch {}
      }

      this.renderMediaPermissionBanner(config.id);
      if (fromUserGesture) {
        if (res.cameraState === MediaPermissionState.DENIED) {
          app.showToast('⚠️ Trình duyệt đang chặn quyền Camera. Hãy bấm biểu tượng ổ khóa 🔒 trên thanh địa chỉ để cho phép.', 5000);
        } else if (res.cameraState === MediaPermissionState.NO_DEVICE) {
          app.showToast('⚠️ Không tìm thấy Webcam trên thiết bị. Hãy kiểm tra kết nối USB hoặc cấu hình ESP32 trong Cài đặt.', 5000);
        } else if (res.errorCode === 'NotReadableError') {
          app.showToast('⚠️ Webcam đang được ứng dụng khác sử dụng. Hãy đóng Zoom/Meet/tab khác rồi thử lại.', 5000);
        }
      }
      return false;
    })();

    app._cameraRequestInFlight = run;
    try {
      return await run;
    } finally {
      app._cameraRequestInFlight = null;
    }
  }

  async ensureCameraForMode(prevConfig, config) {
    const app = this.app;
    if (!app.cameraMgr || !config || !this.isCameraMode(config.id)) {
      this.hideAllPermissionOverlays();
      return;
    }

    if (app.cameraMgr.isCameraPaused) {
      return;
    }

    const desiredSource = (config.cameraFacing === 'user')
      ? CameraSourceType.WEBCAM_USER
      : CameraSourceType.WEBCAM_ENVIRONMENT;

    // 1. Giữ 1 MediaStream duy nhất khi chuyển tab trên máy 1 webcam (KHÔNG stop/restart!)
    if (await app.cameraMgr.canReuseStreamForFacing(desiredSource)) {
      await app.cameraMgr.start(desiredSource);
      const camCount = await app.cameraMgr.getCameraCount();
      if (app.dom.cameraSourceLabel && app.cameraMgr.sourceType !== CameraSourceType.ESP32_USB && app.cameraMgr.sourceType !== CameraSourceType.ESP32_IOT) {
        app.dom.cameraSourceLabel.textContent = camCount <= 1
          ? 'LIVE · Webcam Máy Tính'
          : (desiredSource === CameraSourceType.WEBCAM_USER ? 'LIVE · Camera trước' : 'LIVE · Cam sau (POV)');
      }
      this.syncStreamToActiveVideoElement(config);
      return;
    }

    // 2. Trên HTTP cục bộ VÀ chỉ khi người dùng đã opt-in cầu nối ESP32 -> kiểm tra ESP32 USB (ZERO Mixed Content trên HTTPS)
    const isHttps = typeof window !== 'undefined' && window.location && window.location.protocol === 'https:';
    if (!isHttps && CameraManager.isHardwareBridgeOptedIn()) {
      const espCheck = await CameraManager.checkEsp32Available({ requireOptIn: true });
      if (espCheck.available) {
        try {
          await app.cameraMgr.start(CameraSourceType.ESP32_USB);
          if (app.dom.cameraSourceLabel) app.dom.cameraSourceLabel.textContent = 'LIVE · ESP32-S3 SignCam (60 FPS)';
          if (app.dom.cameraStandbyOverlay) app.dom.cameraStandbyOverlay.style.display = 'none';
          this.hideAllPermissionOverlays();
          return;
        } catch {}
      }
    }

    // 3. Kiểm tra trạng thái quyền thực tế cho tất cả các tab camera (bao gồm cả /app/hoc-ky-hieu)
    const permStatus = await app.mediaPermissionMgr.checkPermissions();

    // QUAN TRỌNG: CHỈ RENDER BANNER, KHÔNG TỰ ĐỘNG GỌI requestCameraAndMic
    // HTTPS yêu cầu user gesture (click nút) trước khi gọi getUserMedia
    this.renderMediaPermissionBanner(config.id);

    // CHỈ LOG TRẠNG THÁI, KHÔNG AUTO-REQUEST
    if (permStatus.camera === MediaPermissionState.GRANTED) {
      // Đã có quyền - sẽ tự attach khi user click nút "Bật Camera & Micro" trên banner
      console.log('[CameraPermissionFlow] Camera permission GRANTED - waiting for user gesture');
    } else if (permStatus.camera === MediaPermissionState.PROMPT && !app._autoPromptAttempted) {
      app._autoPromptAttempted = true;
      console.log('[CameraPermissionFlow] Camera permission PROMPT - waiting for user gesture');
    } else if (permStatus.camera === MediaPermissionState.DENIED) {
      console.log('[CameraPermissionFlow] Camera permission DENIED - banner will show settings link');
    }
    // KHÔNG GỌI requestCameraAndMic TỰ ĐỘNG - CHỜ USER CLICK NÚT TRÊN BANNER
  }

  // Phase 3 E6: camera fail thì hiện overlay trong khung video thay vì chỉ toast, không để khung đen trơn.
  showCameraErrorOverlay(_err) {
    const overlay = this.app.dom.cameraStandbyOverlay;
    if (!overlay) return;
    if (this.app.dom.cameraStandbyTitle) this.app.dom.cameraStandbyTitle.textContent = 'Không truy cập được camera';
    if (this.app.dom.cameraStandbyDesc) this.app.dom.cameraStandbyDesc.textContent = 'Vui lòng cấp quyền camera trong cài đặt trình duyệt rồi tải lại trang, hoặc kiểm tra lại thiết bị camera.';
    overlay.style.display = 'flex';
  }
}
