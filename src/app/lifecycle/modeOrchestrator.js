/**
 * Chức năng duy nhất: Điều phối vòng đời chuyển đổi chế độ (8 tab), dọn dẹp tài nguyên tab cũ, xử lý ẩn/hiện tab trình duyệt (visibilitychange), khởi tạo router, pipeline nhận diện, STT, VocabExplorer, hiệu chỉnh cảm biến và chế độ thuận tay trái.
 * Đầu vào: Instance `app` (SignCamApp), mã chế độ `modeId` và cấu hình chế độ `prevConfig`/`nextConfig`.
 * Đầu ra: Class `ModeOrchestrator` cung cấp `initRouter`, `navigateToMode`, `initVisibilityHandling`, `initPipelines`, `initSTT`, `initVocabExplorer`, `openMobileDrawer`, `closeMobileDrawer`, `disposeMode`, `disposePreviousMode`, `applyModeSwitch`, `recalibrateSensors`, `setLeftHanded` và `updateLeftHandedUi`.
 * Phụ thuộc: `src/config/modes.js`, `src/camera/cameraManager.js`, `src/audio/stt.js`, `src/recognition/pipelines/*`, `src/i18n/index.js`, `src/conversation/vietnameseToSignParser.js`, `src/ui/vocabExplorer.js`, `src/router/appRouter.js`.
 */

import { UserModes, MODE_CONFIGS } from '../../config/modes.js';
import { CameraSourceType } from '../../camera/cameraManager.js';
import { SpeechToTextEngine } from '../../audio/stt.js';
import { PovPipeline } from '../../recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from '../../recognition/pipelines/observerPipeline.js';
import { getLanguage } from '../../i18n/index.js';
import { parseVietnameseToSignGloss } from '../../conversation/vietnameseToSignParser.js';
import { VocabExplorer } from '../../ui/vocabExplorer.js';
import { AppRouter } from '../../router/appRouter.js';
import { createFocusTrap } from '../../ui/a11y/focusTrap.js';
import { TftAvatarStreamer } from '../../hardware/tftAvatarStreamer.js';

export function initSignCamAppState(app) {
  Object.assign(app, {
    dom: {},
    currentMode: UserModes.POV_SPEAK,
    router: null,
    _loopRafId: null,
    _fpsMeterRafId: null,
    _fpsFrames: 0,
    _fpsWindowStart: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    _measuredFps: 0,
    _manualAvatarActiveUntil: 0,
    _loopStopped: false,
    _hasAppliedMode: false,
    _lastLessonCelebrated: false,
    vocabExplorer: null,
    quizEngine: null,
    _lastVideoTime: -1,
    _lastObserverFaceDetectMs: 0,
    _stripAiStatusEl: null,
    _lastSignNetStatusText: '',
    _lastSignNetStatusColor: '',
    _handTrackingHudEl: null,
    _handTrackingHudTextEl: null,
    _handTrackingHudDotEl: null,
    _lastHudUpdateMs: 0,
    _lastHudStateKey: '',
    _lastHudDetectedWord: '',
    _lastHudDetectedAt: 0,
    povPipeline: null,
    observerPipeline: null,
    stt: null,
    dsp: null,
    _hearingDspPromise: null,
    _autoPromptAttempted: false,
    _cameraRequestInFlight: null,
    cameraMgr: null,
    skeletonRenderer: null,
    velocityChart: null,
    avatarRenderer: null,
    pitchChart: null,
    tutorAvatarRenderer: null,
    heroAvatarRenderer: null,
    _threeAvatarClassPromise: null,
    _avatarInitLocks: { main: null, tutor: null, hero: null },
    isTranslating: true,
    isInferring: false,
    lastLoopTime: performance.now(),
    blindSpeechQueue: null,
    mobilityAssistant: null,
    audioDescription: null,
    _geminiCaptureCanvas: null,
    geminiLiveFinder: null,
    _blindSubsystemsPromise: null,
    _blindSpeechPriority: null,
    _voiceFlowIdleState: 'IDLE',
    signNetInference: null,
    audioMelInference: null,
    mouthShapeInference: null,
    onnxEngines: [],
    activeLesson: null,
    deferredInstallPrompt: null,
    speechPracticeEngine: null,
    speechWaveformChart: null,
    activeSpeechCategory: 'alphabet',
    activeSpeechLesson: null,
    isSpeechPracticing: false,
    smoothedLatency: 0,
    isStudioRecording: false,
    studioBuffer: [],
    studioTimestamps: [],
    studioCountdownTimer: null,
    studioRecordTimer: null,
    activeToastTimer: null,
    isLeftHanded: false,
    currentNoiseHands: [],
    isSignerLocked: false,
    avatarCtrl: null,
    speechCtrl: null,
    blindCtrl: null,
    tutorCtrl: null,
    _avatarCtrlPromise: null,
    _speechCtrlPromise: null,
    _tutorCtrlPromise: null,
    tftStreamer: null,
    _tftWsUnsubscribe: null,
    _tftDeviceHubUnsubscribe: null,
    _tftBoundCameraMgr: null,
    _appLifecyclePaused: false,
    _resumeCameraAfterLifecycle: null,
    _lifecyclePausedRenderers: []
  });
}

export class ModeOrchestrator {
  constructor(app) {
    this.app = app;
  }

  initRouter() {
    const app = this.app;
    if (app.router) return app.router;
    app.router = new AppRouter({
      onNavigate: (mode) => { app._switchMode(mode, false); }
    });
    return app.router;
  }

  navigateToMode(modeId) {
    const app = this.app;
    if (!modeId || !MODE_CONFIGS[modeId]) return;
    if (app.router) { app.router.navigate(modeId); return; }
    app._switchMode(modeId, false);
  }

  initVisibilityHandling() {
    const app = this.app;
    if (app._visibilityBound) return;
    app._visibilityBound = true;
    app._hiddenPausedRenderers = [];
    document.addEventListener('visibilitychange', () => {
      const renderers = [app.avatarRenderer, app.tutorAvatarRenderer, app.heroAvatarRenderer].filter(Boolean);
      if (document.hidden) {
        app._tabHidden = true;
        if (app._loopRafId) { cancelAnimationFrame(app._loopRafId); app._loopRafId = null; }
        this.stopTftAvatarStreamer();
        app._hiddenPausedRenderers = renderers.filter(r => r.isPlaying);
        app._hiddenPausedRenderers.forEach(r => { if (typeof r.pause === 'function') r.pause(); });
        if (app.mobilityAssistant && typeof app.mobilityAssistant.stopRadar === 'function') app.mobilityAssistant.stopRadar();
      } else {
        app._tabHidden = false;
        app._lastVideoTime = -1;
        const toResume = app._hiddenPausedRenderers || [];
        app._hiddenPausedRenderers = [];
        toResume.forEach(r => { if (typeof r.resume === 'function') r.resume(); });
        if (app.currentMode === UserModes.BLIND && app.mobilityAssistant && typeof app.mobilityAssistant.startRadar === 'function' && app.dom.blindRadarCanvas) {
          app.mobilityAssistant.startRadar(app.dom.blindRadarCanvas, app.dom.blindTrackingCanvas);
        }
        this.syncTftAvatarStreamerForMode(app.currentMode);
        app._resumeMainLoop();
      }
    });
  }

  initPipelines() {
    const app = this.app;
    let lastChartTime = 0;
    let lastKineticState = null;

    const handleEnergy = (energy, state) => {
      const now = performance.now();
      if (now - lastChartTime > 45 || state !== lastKineticState) {
        lastChartTime = now;
        if (app.velocityChart) app.velocityChart.update(energy, state);
      }
      if (state !== lastKineticState) {
        lastKineticState = state;
        if (app.dom.kineticStatusBadge) {
          app.dom.kineticStatusBadge.textContent = state === 'GESTURING' ? 'ĐANG CỬ CHỈ...' : 'CHỜ CỬ CHỈ';
          app.dom.kineticStatusBadge.style.color = state === 'GESTURING' ? 'var(--primary-cyan)' : 'var(--text-muted)';
        }
      }
    };

    app.povPipeline = new PovPipeline(app.povDatasetStore, handleEnergy);
    app.povPipeline.setLeftHanded(app.isLeftHanded);

    app.observerPipeline = new ObserverPipeline(app.obsDatasetStore, handleEnergy);
    app.observerPipeline.setLeftHanded(app.isLeftHanded);

    this.preloadRealVslTemplates();
  }

  preloadRealVslTemplates() {
    const app = this.app;
    if (app.obsDatasetStore && typeof app.obsDatasetStore.loadRealVslTemplates === 'function') {
      void Promise.resolve(app.obsDatasetStore.loadRealVslTemplates('observer'))
        .then((res) => {
          if (res && res.loaded) app.observerPipeline?.refresh?.();
        })
        .catch(() => {});
    }
    if (app.povDatasetStore && typeof app.povDatasetStore.loadRealVslTemplates === 'function') {
      void Promise.resolve(app.povDatasetStore.loadRealVslTemplates('pov'))
        .then((res) => {
          if (res && res.loaded) app.povPipeline?.refresh?.();
        })
        .catch(() => {});
    }
  }

  isTftRobotMode(modeId = this.app.currentMode) {
    return modeId === UserModes.POV_AVATAR || modeId === UserModes.LEARN;
  }

  _resolveActiveRobotCanvas(modeId = this.app.currentMode) {
    const app = this.app;
    if (modeId === UserModes.POV_AVATAR) {
      return (
        app.heroAvatarRenderer?.renderer?.domElement ||
        app.dom?.heroAvatarCanvas ||
        (typeof document !== 'undefined' ? document.getElementById('heroAvatarCanvas') : null)
      );
    }
    if (modeId === UserModes.LEARN) {
      return (
        app.tutorAvatarRenderer?.renderer?.domElement ||
        app.dom?.tutorAvatarCanvas ||
        (typeof document !== 'undefined' ? document.getElementById('tutorAvatarCanvas') : null)
      );
    }
    return null;
  }

  _bindTftCameraWsListeners() {
    const app = this.app;
    const cameraMgr = app.cameraMgr;
    if (!cameraMgr || app._tftBoundCameraMgr === cameraMgr) return;

    if (typeof app._tftWsUnsubscribe === 'function') {
      try { app._tftWsUnsubscribe(); } catch {}
      app._tftWsUnsubscribe = null;
    }

    app._tftBoundCameraMgr = cameraMgr;

    if (typeof cameraMgr.addWsTextListener === 'function') {
      app._tftWsUnsubscribe = cameraMgr.addWsTextListener((msg) => {
        app.tftStreamer?.handleWsText?.(msg);
        if (
          this.isTftRobotMode(app.currentMode) &&
          cameraMgr.isEsp32WsConnected?.() &&
          !app.tftStreamer?.isRunning &&
          !app._tabHidden &&
          !app._appLifecyclePaused
        ) {
          this.syncTftAvatarStreamerForMode(app.currentMode);
        }
      });
    }

    if (typeof cameraMgr.start === 'function' && !cameraMgr._tftStartHooked) {
      const origStart = cameraMgr.start.bind(cameraMgr);
      cameraMgr._tftStartHooked = true;
      cameraMgr.start = async (...args) => {
        const res = await origStart(...args);
        if (cameraMgr.isEsp32WsConnected?.() && this.isTftRobotMode(app.currentMode)) {
          this.syncTftAvatarStreamerForMode(app.currentMode);
        }
        return res;
      };
    }
  }

  initTftAvatarStreamer() {
    const app = this.app;
    if (!app.tftStreamer) {
      const transport = {
        isConnected: () => Boolean(app.cameraMgr?.isEsp32WsConnected?.()),
        sendText: (msg) => Boolean(app.cameraMgr?.sendWsText?.(msg)),
        sendBinary: (u8) => Boolean(app.cameraMgr?.sendWsBinary?.(u8))
      };
      app.tftStreamer = new TftAvatarStreamer({
        transport,
        sourceCanvas: () => this._resolveActiveRobotCanvas(app.currentMode),
        maxFps: 5
      });
      app.resourceRegistry?.register?.('tft-avatar-streamer', () => {
        this.stopTftAvatarStreamer();
      }, 'global');
    }

    this._bindTftCameraWsListeners();

    if (!app._tftDeviceHubUnsubscribe && app.deviceHub && typeof app.deviceHub.subscribe === 'function') {
      app._tftDeviceHubUnsubscribe = app.deviceHub.subscribe((state) => {
        if (state && state.espConnected && this.isTftRobotMode(app.currentMode)) {
          this.syncTftAvatarStreamerForMode(app.currentMode);
        }
      });
    }

    return app.tftStreamer;
  }

  stopTftAvatarStreamer() {
    const app = this.app;
    if (app.tftStreamer && typeof app.tftStreamer.stop === 'function') {
      app.tftStreamer.stop();
    }
  }

  syncTftAvatarStreamerForMode(modeId = this.app.currentMode) {
    const app = this.app;
    this._bindTftCameraWsListeners();

    const isDocHidden = typeof document !== 'undefined' && Boolean(document.hidden);
    if (!this.isTftRobotMode(modeId) || app._tabHidden || app._appLifecyclePaused || isDocHidden) {
      this.stopTftAvatarStreamer();
      return false;
    }

    const streamer = this.initTftAvatarStreamer();
    streamer.setSourceCanvas(() => this._resolveActiveRobotCanvas(modeId));

    if (app.cameraMgr?.isEsp32WsConnected?.()) {
      streamer.start();
      return true;
    }
    return false;
  }

  initSTT() {
    const app = this.app;
    app.stt = new SpeechToTextEngine(
      ({ final, interim }) => {
        // P0 Anti-Hijack: KHÔNG BAO GIỜ cho STT nền ghi đè /app/robot-avatar (POV_AVATAR dùng nút Mic thủ công riêng)
        if (app.currentMode === UserModes.POV_AVATAR) return;
        // Chống vòng lặp phản hồi: bỏ qua khi loa TTS đang phát
        if (app.tts && app.tts.isSpeaking) return;
        // Tôn trọng quyền ưu tiên của chuỗi phát thủ công
        if (performance.now() < (app._manualAvatarActiveUntil || 0)) return;

        if (final) {
          app._addDialogueItem('Người đối diện (Nói)', final, false);
          const parsed = parseVietnameseToSignGloss(final);
          const tokens = (parsed && parsed.tokens && parsed.tokens.length > 0) ? parsed.tokens : [final];
          const nmmOpts = { nmmTag: (parsed && parsed.nmmTag) || 'neutral' };

          const onStep = (poseKey, idx, total) => {
            const stepLabel = `${final} [${idx + 1}/${total}]`;
            if (app.dom.avatarCurrentPose) app.dom.avatarCurrentPose.textContent = stepLabel;
          };

          if (app.avatarRenderer) {
            app.avatarRenderer.resume();
            app.avatarRenderer.playSequence(tokens, onStep, null, nmmOpts);
          }
        } else if (interim) {
          const listeningText = `🎙️ Đang nghe: ${interim}`;
          if (app.dom.avatarCurrentPose) app.dom.avatarCurrentPose.textContent = listeningText;
        }
      },
      (err) => {
        console.warn('STT Thông báo:', err);
        if (err === 'not-supported' || err === 'service-not-allowed' || err === 'not-allowed') {
          try { app.showToast('⚠️ Trình duyệt không hỗ trợ nhận diện giọng nói (SpeechRecognition) hoặc chưa cấp quyền micro. Phụ đề trực tiếp tạm không khả dụng — hãy dùng Chrome/Edge và cấp quyền micro.', 6000); } catch {}
        }
      }
    );
  }

  initVocabExplorer() {
    const app = this.app;
    try {
      app.vocabExplorer = new VocabExplorer('vocabExplorerContainer', {
        onSpeakText: (text) => {
          app.tts.speak(text, 'vi', true);
          const parsed = parseVietnameseToSignGloss(text) || { tokens: [] };
          const tokenList = (parsed.tokens && parsed.tokens.length > 0) ? parsed.tokens : [text];
          const nmmOpts = { nmmTag: parsed.nmmTag || 'neutral' };
          if (app.heroAvatarRenderer) {
            app.heroAvatarRenderer.playSequence(tokenList, null, null, nmmOpts);
          }
          if (app.avatarRenderer) {
            app.avatarRenderer.playSequence(tokenList, null, null, nmmOpts);
          }
        },
        onSelectSentence: (text, tokens) => {
          if (app.dom.detectedText) app.dom.detectedText.textContent = text;
          app.tts.speak(text, 'vi', true);
          app._addDialogueItem('Người khiếm thính (Bạn)', text, true);

          // Kích hoạt Robot 3D diễn hoạt chuỗi cử chỉ liên tục theo câu nói
          const parsed = parseVietnameseToSignGloss(text) || { tokens: [] };
          const tokenList = (tokens && tokens.length > 0) ? tokens : (parsed.tokens.length > 0 ? parsed.tokens : [text]);
          app._manualAvatarActiveUntil = performance.now() + Math.max(5000, tokenList.length * 1800);
          if (app.stt) app.stt.stop();
          const onStep = (poseKey, idx, total) => {
            if (app.dom.heroAvatarCurrentPose) {
              app.dom.heroAvatarCurrentPose.textContent = `${text} [${idx + 1}/${total}]`;
            }
            if (app.dom.heroPhraseHintText) {
              app.dom.heroPhraseHintText.textContent = poseKey
                ? `Đang thực hiện cử chỉ: "${poseKey}" (${idx + 1}/${total})`
                : `Đang thực hiện: "${text}" (${idx + 1}/${total})`;
            }
          };
          const seqOpts = { nmmTag: (parsed && parsed.nmmTag) || 'neutral' };
          if (app.heroAvatarRenderer) {
            app.heroAvatarRenderer.playSequence(tokenList, onStep, null, seqOpts);
          }
          if (app.avatarRenderer) {
            app.avatarRenderer.playSequence(tokenList, onStep, null, seqOpts);
          }

          if (tokens && tokens.length > 0) {
            tokens.forEach(tok => app.sentenceBuilder.addToken(tok));
            app._updatePredictions(tokens[tokens.length - 1]);
          }
        }
      });
      app.vocabExplorer.render();
    } catch (e) {
      console.warn('Lỗi khởi tạo VocabExplorer:', e);
    }
  }

  _syncMobileDrawerStatus() {
    const app = this.app;
    const mobileFps = document.getElementById('sidebarMobileFps');
    if (mobileFps && app.dom.fpsMeter) {
      mobileFps.textContent = app.dom.fpsMeter.textContent;
    }
    const mobileBattery = document.getElementById('sidebarMobileBattery');
    if (mobileBattery && app.dom.batteryMeter) {
      mobileBattery.textContent = app.dom.batteryMeter.textContent;
    }
  }

  openMobileDrawer() {
    const app = this.app;
    const openerEl = (typeof document !== 'undefined' && document.activeElement && document.activeElement !== document.body)
      ? document.activeElement
      : app.dom.btnMobileMenuToggle;
    if (app.dom.appSidebar) app.dom.appSidebar.classList.add('mobile-open');
    if (app.dom.mobileSidebarBackdrop) app.dom.mobileSidebarBackdrop.classList.add('active');
    if (app.dom.btnMobileMenuToggle) app.dom.btnMobileMenuToggle.setAttribute('aria-expanded', 'true');
    if (app.dom.btnMobileMenuMore) app.dom.btnMobileMenuMore.setAttribute('aria-expanded', 'true');
    this._syncMobileDrawerStatus();
    document.body.style.overflow = 'hidden';

    const isMobileViewport = typeof window !== 'undefined'
      ? (typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 768px)').matches : window.innerWidth <= 768)
      : false;
    if (isMobileViewport && app.dom.appSidebar) {
      this._mobileDrawerReturnFocusEl = openerEl || app.dom.btnMobileMenuToggle || null;
      if (!this._mobileDrawerTrap) {
        this._mobileDrawerTrap = createFocusTrap(app.dom.appSidebar, {
          onEscape: () => this.closeMobileDrawer(),
          initialFocusSelector: '#btnCloseSidebarMobile',
          returnFocusTo: () => this._mobileDrawerReturnFocusEl || app.dom.btnMobileMenuToggle
        });
      }
      this._mobileDrawerTrap.activate();
    }
  }

  closeMobileDrawer() {
    const app = this.app;
    if (app.dom.appSidebar) app.dom.appSidebar.classList.remove('mobile-open');
    if (app.dom.mobileSidebarBackdrop) app.dom.mobileSidebarBackdrop.classList.remove('active');
    if (app.dom.btnMobileMenuToggle) app.dom.btnMobileMenuToggle.setAttribute('aria-expanded', 'false');
    if (app.dom.btnMobileMenuMore) app.dom.btnMobileMenuMore.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    if (this._mobileDrawerTrap && this._mobileDrawerTrap.isActive()) {
      this._mobileDrawerTrap.deactivate();
    }
  }

  disposeMode(modeId) {
    const app = this.app;
    const prevConfig = MODE_CONFIGS[modeId];
    const nextModeId = app._pendingNextMode && app._pendingNextMode !== modeId ? app._pendingNextMode : null;
    const nextConfig = (nextModeId && MODE_CONFIGS[nextModeId]) || { id: null, cameraFacing: 'none' };
    return this.disposePreviousMode(modeId, prevConfig, nextConfig);
  }

  async disposePreviousMode(prevMode, prevConfig, nextConfig) {
    const app = this.app;
    if (!prevMode || !prevConfig || prevMode === nextConfig.id) return;
    try { await app.resourceRegistry.disposeScope(prevMode); } catch (e) { console.warn('[Lifecycle] disposeScope failed:', e); }
    try {
      // Giữ nguyên 1 MediaStream ổn định trên máy tính 1 webcam khi chuyển qua lại giữa các tab dùng camera.
      // Chỉ dừng stream khi rời sang tab KHÔNG dùng camera, hoặc trên máy >= 2 camera khi thực sự đổi facingMode.
      const nextUsesCamera = app._isCameraMode(nextConfig?.id);
      const isEsp32Cam = Boolean(
        app.cameraMgr &&
        (app.cameraMgr.sourceType === CameraSourceType.ESP32_USB || app.cameraMgr.sourceType === CameraSourceType.ESP32_IOT) &&
        app.cameraMgr.isEspConnected
      );
      const hasMultiCam = app.cameraMgr ? await app.cameraMgr.hasMultipleCameras() : false;
      const shouldStop = !nextUsesCamera || (!isEsp32Cam && hasMultiCam && nextConfig.cameraFacing !== prevConfig.cameraFacing);

      if (app.cameraMgr && shouldStop) {
        app._lastVideoTime = -1;
        app.cameraMgr.stop();
        if (app.dom.cameraVideo) app.dom.cameraVideo.srcObject = null;
        if (app.dom.speechMirrorVideo) app.dom.speechMirrorVideo.srcObject = null;
        if (app.dom.blindTrackingVideo) app.dom.blindTrackingVideo.srcObject = null;
        if (app.dom.tutorVideo) app.dom.tutorVideo.srcObject = null;
      }
      // Không đóng (close) các mô hình WASM (Hand/Pose/Face) khi đổi tab để triệt tiêu độ trễ 2-4 giây do nạp lại WASM.
      // Giải phóng WebGL context của avatar khi rời tab (đảm bảo tối đa 1 WebGL context cùng lúc)
      if (nextConfig.id !== UserModes.POV_AVATAR && app.heroAvatarRenderer) {
        app._releaseAvatarRenderer('hero');
      }
      if (nextConfig.id !== UserModes.LEARN && app.tutorAvatarRenderer) {
        app._releaseAvatarRenderer('tutor');
      }
      if ((nextConfig.id === UserModes.POV_AVATAR || nextConfig.id === UserModes.LEARN || !nextConfig.useAvatar) && app.avatarRenderer) {
        app._releaseAvatarRenderer('main');
      }
      if (this.isTftRobotMode(prevMode) && nextConfig?.id !== prevMode) {
        this.stopTftAvatarStreamer();
      }
      // Dọn dẹp 2D canvas renderers khi không còn ở chế độ cần chúng; _ensure2DRenderersForMode() sẽ tạo lại khi quay về
      const nextNeedsTranslate = (nextConfig.id === UserModes.POV_SPEAK || nextConfig.id === UserModes.OBSERVER);
      if (app.skeletonRenderer) {
        app.skeletonRenderer.clear?.();
        if (!nextNeedsTranslate) {
          app.skeletonRenderer.dispose?.();
          app.skeletonRenderer = null;
        }
      }
      if (app.velocityChart && !nextNeedsTranslate) {
        app.velocityChart.dispose?.();
        app.velocityChart = null;
      }
      const nextNeedsPitch = (nextConfig.id === UserModes.SPEECH_TUTOR || nextConfig.id === UserModes.HEARING);
      if (app.pitchChart && !nextNeedsPitch) {
        app.pitchChart.dispose?.();
        app.pitchChart = null;
      }
      if (app.speechWaveformChart && nextConfig.id !== UserModes.SPEECH_TUTOR) {
        app.speechWaveformChart.dispose?.();
        app.speechWaveformChart = null;
        if (app.speechCtrl) app.speechCtrl.speechWaveformChart = null;
      }
      // Dọn dẹp audio engines khi không dùng đến
      if (!nextConfig.useSTT && app.stt) {
        app.stt.stop();
      }
      if (!nextConfig.useHearingDsp && app.dsp) {
        app.dsp.stop?.();
      }
      if (!nextConfig.useTTS && app.tts) {
        app.tts.stop?.();
      }
      if (prevMode === UserModes.BLIND) {
        app._stopGeminiLiveIfActive();
        if (app.mobilityAssistant) {
          app.mobilityAssistant.stopFinding?.();
          app.mobilityAssistant.setFocusMode?.('normal', '', { geminiLiveActive: false });
          app.mobilityAssistant.stopRadar();
        }
        if (app.blindSpeechQueue) app.blindSpeechQueue.stop();
      }
      if (prevMode === UserModes.SPEECH_TUTOR) {
        if (app.speechPracticeEngine) app.speechPracticeEngine.stop();
        app.speechCtrl?.onDeactivate?.();
        if (nextConfig.id !== UserModes.SPEECH_TUTOR) {
          app._releaseSpeechMouth3d();
        }
      }
      // Hủy các animation frame đang chạy
      if (app._mainLoopId) {
        cancelAnimationFrame(app._mainLoopId);
        app._mainLoopId = null;
      }
      // Xóa bộ đệm canvas 2D để giải phóng bộ nhớ GPU
      if (app.dom.skeletonCanvas) {
        const ctx = app.dom.skeletonCanvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, app.dom.skeletonCanvas.width, app.dom.skeletonCanvas.height);
      }
      if (app.dom.blindRadarCanvas) {
        const ctx = app.dom.blindRadarCanvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, app.dom.blindRadarCanvas.width, app.dom.blindRadarCanvas.height);
      }
    } catch (e) { console.warn('[Lifecycle] dispose failed:', e); }
  }

  async applyModeSwitch(modeId) {
    const app = this.app;
    app.currentMode = modeId;
    app._lastVideoTime = -1;
    app._lastObserverFaceDetectMs = 0;
    const config = MODE_CONFIGS[modeId];
    if (!config) return;

    if (app.gestureSpamGuard) {
      app.gestureSpamGuard.reset();
    }

    // Cập nhật tab active (sidebar + segmented tabs + mobile bottom nav)
    if (app.dom.sidebarNavItems) {
      app.dom.sidebarNavItems.forEach(tab => {
        const isActive = tab.dataset.mode === modeId;
        tab.classList.toggle('active', isActive);
        if (isActive) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
      });
    }
    if (app.dom.modeTabs) {
      app.dom.modeTabs.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.mode === modeId);
      });
    }
    if (app.dom.mobileNavBtns) {
      let hasDirectBottomNavMatch = false;
      app.dom.mobileNavBtns.forEach(btn => {
        if (btn.dataset.mode) {
          const isActive = btn.dataset.mode === modeId;
          if (isActive) hasDirectBottomNavMatch = true;
          btn.classList.toggle('active', isActive);
          if (isActive) btn.setAttribute('aria-current', 'page');
          else btn.removeAttribute('aria-current');
        }
      });
      if (app.dom.btnMobileMenuMore) {
        const isOverflowMode = !hasDirectBottomNavMatch;
        app.dom.btnMobileMenuMore.classList.toggle('active', isOverflowMode);
        if (isOverflowMode) app.dom.btnMobileMenuMore.setAttribute('aria-current', 'page');
        else app.dom.btnMobileMenuMore.removeAttribute('aria-current');
      } else {
        app.dom.mobileNavBtns.forEach(btn => {
          if (!btn.dataset.mode) {
            const isOverflowMode = !hasDirectBottomNavMatch;
            btn.classList.toggle('active', isOverflowMode);
            if (isOverflowMode) btn.setAttribute('aria-current', 'page');
            else btn.removeAttribute('aria-current');
          }
        });
      }
    }

    this.closeMobileDrawer();

    // Cập nhật topbar tiêu đề & mô tả
    const lang = getLanguage();
    if (app.dom.pageTitle) {
      app.dom.pageTitle.textContent = lang === 'vi' ? config.titleVi : (config.titleEn || config.titleVi);
    }
    if (app.dom.pageSubtitle) {
      app.dom.pageSubtitle.textContent = lang === 'vi' ? config.descVi : (config.descEn || config.descVi);
    }
    if (app.dom.cameraSourceLabel) {
      app.dom.cameraSourceLabel.textContent = config.titleVi;
    }

    // Toggle các workspace chuyên biệt
    const isAvatarHeroMode = (modeId === UserModes.POV_AVATAR);
    const isTutorMode = (modeId === UserModes.LEARN);
    const isSpeechTutorMode = (modeId === UserModes.SPEECH_TUTOR);
    const isBlindMode = (modeId === UserModes.BLIND);
    const isHearingMode = (modeId === UserModes.HEARING);
    const isSettingsMode = (modeId === UserModes.SETTINGS);
    const isTranslateMode = (modeId === UserModes.POV_SPEAK || modeId === UserModes.OBSERVER);

    if (app.dom.workspaceTranslate) {
      app.dom.workspaceTranslate.style.display = isTranslateMode ? 'grid' : 'none';
      app.dom.workspaceTranslate.classList.toggle('clean-subtitle-mode', isTranslateMode);
    }
    if (app.dom.workspaceAvatarHero) app.dom.workspaceAvatarHero.style.display = isAvatarHeroMode ? 'flex' : 'none';
    if (app.dom.workspaceTutor) app.dom.workspaceTutor.style.display = isTutorMode ? 'grid' : 'none';
    if (app.dom.workspaceSpeechTutor) app.dom.workspaceSpeechTutor.style.display = isSpeechTutorMode ? 'flex' : 'none';
    if (app.dom.workspaceBlind) app.dom.workspaceBlind.style.display = isBlindMode ? 'grid' : 'none';
    if (app.dom.workspaceHearing) app.dom.workspaceHearing.style.display = isHearingMode ? 'flex' : 'none';
    if (app.dom.workspaceSettings) app.dom.workspaceSettings.style.display = isSettingsMode ? 'flex' : 'none';

    app._ensure2DRenderersForMode(modeId);

    if (app.dom.avatarPanel) {
      app.dom.avatarPanel.classList.toggle('active', config.useAvatar);
    }

    if (isTranslateMode) {
      if (modeId === UserModes.OBSERVER && !app.obsDatasetStore?.hasRealTemplates?.()) {
        this.preloadRealVslTemplates();
      } else if (modeId === UserModes.POV_SPEAK && !app.povDatasetStore?.hasRealTemplates?.()) {
        this.preloadRealVslTemplates();
      }
    }

    if (!this.isTftRobotMode(modeId)) {
      this.stopTftAvatarStreamer();
    }

    // Xử lý Robot Hero (POV_AVATAR mode) — lazy-init tối đa 1 WebGL context
    if (isAvatarHeroMode) {
      const heroRenderer = await app._ensureAvatarRenderer('hero');
      await app._initHeroAvatarWorkspace();
      if (app.currentMode !== UserModes.POV_AVATAR) return;
      if (heroRenderer) {
        if (app.avatarCtrl) app.avatarCtrl.heroAvatarRenderer = heroRenderer;
        heroRenderer.setLiveMirror(true);
        heroRenderer.setSpeed(1.0);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (app.heroAvatarRenderer && app.currentMode === UserModes.POV_AVATAR) {
            const w = app.dom.heroAvatarCanvas?.clientWidth || app.dom.heroAvatarCanvas?.parentElement?.clientWidth || 840;
            const h = app.dom.heroAvatarCanvas?.clientHeight || app.dom.heroAvatarCanvas?.parentElement?.clientHeight || 500;
            app.heroAvatarRenderer.resize(w, h);
            if (performance.now() >= (app._manualAvatarActiveUntil || 0)) {
              app.heroAvatarRenderer.playSign('chao_ban');
            }
          }
        }));
      }
      this.syncTftAvatarStreamerForMode(UserModes.POV_AVATAR);
    } else if (app.heroAvatarRenderer) {
      app.heroAvatarRenderer.setLiveMirror(false);
      app._releaseAvatarRenderer('hero');
    }

    // Xử lý Speech Tutor (giải phóng WebGL avatar trước khi Mouth3DRenderer tạo WebGL context -> tối đa 1 WebGL context)
    if (isSpeechTutorMode) {
      app._releaseAllAvatarRenderers('speech-mouth');
      app._ensureSpeechOnnxEngines();
      await app._initSpeechTutorWorkspace();
      if (app.currentMode !== UserModes.SPEECH_TUTOR) return;
      app.speechCtrl?.onActivate?.();
      app._ensure2DRenderersForMode(modeId);
      if (app.dom.speechMirrorVideo && app.cameraMgr && app.cameraMgr.stream) {
        if (app.dom.speechMirrorVideo.srcObject !== app.cameraMgr.stream) {
          app.dom.speechMirrorVideo.srcObject = app.cameraMgr.stream;
          app.dom.speechMirrorVideo.play().catch(() => {});
        }
      }
    } else {
      if (app.speechPracticeEngine) app.speechPracticeEngine.stop();
      app.speechCtrl?.onDeactivate?.();
      app._releaseSpeechMouth3d();
      app.isSpeechPracticing = false;
      app._updateSpeechMicUi();
    }

    // Xử lý Tutor — lazy-init tối đa 1 WebGL context
    if (isTutorMode) {
      const tutorRenderer = await app._ensureAvatarRenderer('tutor');
      await app._initTutorWorkspace();
      if (app.currentMode !== UserModes.LEARN) return;
      if (tutorRenderer && app.tutorCtrl) {
        app.tutorCtrl.tutorAvatarRenderer = tutorRenderer;
      }
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!app.tutorAvatarRenderer || app.currentMode !== UserModes.LEARN) return;
        app.tutorAvatarRenderer.resize();
        if (app.activeLesson && app.tutorCtrl && typeof app.tutorCtrl._playLessonOnAvatar === 'function') {
          app.tutorCtrl._playLessonOnAvatar(app.activeLesson);
        } else {
          app.tutorAvatarRenderer.forceResizeAndRender(
            app.activeLesson?.poseKey || app.activeLesson?.signKey || 'chao_ban'
          );
        }
      }));
      this.syncTftAvatarStreamerForMode(UserModes.LEARN);
    } else if (app.tutorAvatarRenderer) {
      app._releaseAvatarRenderer('tutor');
    }

    // Xử lý Blind Radar & Camera AI Tracking (lazy-load module khi vào chế độ Khiếm thị)
    if (isBlindMode) {
      await app._ensureBlindSubsystems();
      if (app.currentMode !== UserModes.BLIND || !app.mobilityAssistant) return;
      if (app.dom.cameraVideo) {
        app.mobilityAssistant.setVideoSource(app.dom.cameraVideo);
      }
      if (app.dom.blindTrackingVideo && app.cameraMgr && app.cameraMgr.stream) {
        if (app.dom.blindTrackingVideo.srcObject !== app.cameraMgr.stream) {
          app.dom.blindTrackingVideo.srcObject = app.cameraMgr.stream;
          app.dom.blindTrackingVideo.play().catch(() => {});
        }
        app.mobilityAssistant.setTrackingVideo(app.dom.blindTrackingVideo);
      }
      if (app.dom.blindTrackingCanvas) {
        app.mobilityAssistant.setTrackingCanvas(app.dom.blindTrackingCanvas);
      }
      app.mobilityAssistant.setViewMode(app.mobilityAssistant.viewMode || 'camera');
      app.mobilityAssistant.startRadar(app.dom.blindRadarCanvas, app.dom.blindTrackingCanvas);
      if (app.blindCtrl && typeof app.blindCtrl.syncEsp32IpInput === 'function') {
        app.blindCtrl.syncEsp32IpInput();
      }
      if (app.blindCtrl && typeof app.blindCtrl.updateActiveModulesBar === 'function') {
        app.blindCtrl.updateActiveModulesBar();
      }
    } else {
      app._stopGeminiLiveIfActive();
      if (app.mobilityAssistant) {
        app.mobilityAssistant.stopFinding?.();
        app.mobilityAssistant.setFocusMode?.('normal', '', { geminiLiveActive: false });
        app.mobilityAssistant.stopRadar();
      }
    }

    // Camera Mirroring
    if (app.cameraMgr) {
      app.cameraMgr.setFlipped(config.mirrored);
    }

    // Kích hoạt lazy model
    if (config.useHands && !app.handEngine.isReady && !app.handEngine.isLoading) {
      app.handEngine.initialize((msg) => {
        if (app.dom.detectedText) app.dom.detectedText.textContent = msg;
      }).catch((e) => { console.warn('Lỗi nạp HandEngine:', e); });
    }
    if (config.usePose && !app.poseEngine.isReady) {
      app.poseEngine.initialize();
    }
    if (config.useFace && !app.faceEngine.isReady) {
      app.faceEngine.initialize();
    }

    // STT & Hearing DSP: TUYỆT ĐỐI không tự bật STT nền ở POV_AVATAR (chỉ chạy khi người dùng chủ động bấm nút Mic/Nói)
    if (config.useSTT && modeId !== UserModes.POV_AVATAR) app.stt.start();
    else app.stt.stop();

    if (config.useHearingDsp) {
      const dsp = await app._ensureHearingDsp();
      if (dsp && app.currentMode === modeId) {
        dsp.start().catch(() => { app.showToast('⚠️ Không thể kích hoạt microphone. Vui lòng cấp quyền truy cập mic.'); });
      }
    } else if (app.dsp) {
      app.dsp.stop();
    }

    // Phase 3: LEARN và POV_AVATAR dùng renderer riêng (tối đa 1 WebGL context); chỉ lazy-init main avatar khi mode khác có useAvatar=true
    if (config.useAvatar && !isAvatarHeroMode && !isTutorMode) {
      const mainAvatar = await app._ensureAvatarRenderer('main');
      if (mainAvatar && app.currentMode === modeId) {
        mainAvatar.resume();
        mainAvatar.resize();
        mainAvatar.playSign('chao_ban');
      }
    } else if (app.avatarRenderer) {
      app._releaseAvatarRenderer('main');
    }
  }

  recalibrateSensors() {
    const app = this.app;
    if (app.handEngine && typeof app.handEngine.resetFilters === 'function') {
      app.handEngine.resetFilters();
    }
    if (app.povPipeline) {
      app.povPipeline.recentDetections = [];
      if (app.povPipeline.segmenter) app.povPipeline.segmenter.reset();
      if (app.povPipeline.gate) app.povPipeline.gate.reset();
    }
    if (app.observerPipeline) {
      app.observerPipeline.recentDetections = [];
      if (app.observerPipeline.segmenter) app.observerPipeline.segmenter.reset();
      if (app.observerPipeline.gate) app.observerPipeline.gate.reset();
    }
    if (app.gestureSpamGuard) app.gestureSpamGuard.reset();
    app.showToast('✓ Đã căn chỉnh lại bộ lọc chuyển động One-Euro!');
  }

  setLeftHanded(enabled) {
    const app = this.app;
    app.isLeftHanded = Boolean(enabled);
    localStorage.setItem('signcam_left_handed', app.isLeftHanded ? 'true' : 'false');
    if (app.povPipeline) app.povPipeline.setLeftHanded(app.isLeftHanded);
    if (app.observerPipeline) app.observerPipeline.setLeftHanded(app.isLeftHanded);
    this.updateLeftHandedUi();
    const msg = app.isLeftHanded ? '✓ Đã bật chế độ Thuận Tay Trái (AI Mirror Inversion)' : '✓ Đã chuyển về chế độ Thuận Tay Phải (Mặc định)';
    app.showToast(msg);
  }

  updateLeftHandedUi() {
    const app = this.app;
    if (app.dom.btnToggleLeftHanded) {
      app.dom.btnToggleLeftHanded.classList.toggle('primary', app.isLeftHanded);
      app.dom.btnToggleLeftHanded.title = app.isLeftHanded ? 'Đang bật: Thuận tay Trái (Nhấn để đổi)' : 'Đang bật: Thuận tay Phải (Nhấn để đổi)';
    }
    if (app.dom.handedIcon) {
      app.dom.handedIcon.style.color = app.isLeftHanded ? 'var(--primary-cyan)' : '';
    }
    if (app.dom.btnSettingHandRight && app.dom.btnSettingHandLeft) {
      app.dom.btnSettingHandRight.classList.toggle('primary', !app.isLeftHanded);
      app.dom.btnSettingHandRight.classList.toggle('tactile-button-inset', !app.isLeftHanded);
      app.dom.btnSettingHandRight.classList.toggle('tactile-button-3d', app.isLeftHanded);

      app.dom.btnSettingHandLeft.classList.toggle('primary', app.isLeftHanded);
      app.dom.btnSettingHandLeft.classList.toggle('tactile-button-inset', app.isLeftHanded);
      app.dom.btnSettingHandLeft.classList.toggle('tactile-button-3d', !app.isLeftHanded);
    }
  }
}
