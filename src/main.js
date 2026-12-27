/**
 * Chức năng duy nhất: Vỏ điều phối trung tâm (`SignCamApp`) khởi tạo trạng thái ứng dụng, đăng ký vòng đời 8 chế độ vào `TabLifecycleManager` và ủy quyền từng miền nghiệp vụ sang các mô-đun con trong `src/app/`.
 * Đầu vào: Tài liệu DOM của `app.html` / `spa.html`, cấu hình `MODE_CONFIGS` và sự kiện `DOMContentLoaded`.
 * Đầu ra: Thực thể toàn cục `window.app` (`SignCamApp`) giữ nguyên 100% API công khai/nội bộ và khởi chạy vòng lặp suy luận chính.
 * Phụ thuộc: `src/app/{lifecycle,media,render,loop,ui,blind}/*` cùng các lõi `vision`, `audio`, `camera`, `hardware`, `conversation`, `core` và `ui/controllers`.
 */

import { UserModes, MODE_CONFIGS } from './config/modes.js';
import { DatasetStore } from './data/datasetStore.js';
import { HandEngine } from './vision/handEngine.js';
import { PoseEngine } from './vision/poseEngine.js';
import { FaceEngine } from './vision/faceEngine.js';
import { FrameSource } from './vision/frameSource.js';
import { RESOLUTION } from './config/constants.js';
import { CameraManager } from './camera/cameraManager.js';
import { MediaPermissionManager } from './hardware/mediaPermissionManager.js';
import { PitchDetector } from './audio/pitch.js';
import { TextToSpeechEngine, setEsp32WsTextSender } from './audio/tts.js';
import { ToneGenerator } from './audio/tones.js';
import { DeviceHub } from './hardware/devices/deviceHub.js';
import { SentenceBuilder } from './conversation/sentenceBuilder.js';
import { IoTTester } from './hardware/iotTester.js';
import { GestureEvaluator } from './speechTutor/gestureEvaluator.js';
import { GestureSpamGuard } from './utils/gestureSpamGuard.js';
import { CircularRingBuffer } from './utils/circularRingBuffer.js';
import { AcousticGuardian } from './audio/acousticGuardian.js';
import { AffectiveProsodyEngine } from './audio/affectiveProsodyEngine.js';
import { LensUndistortionCalibrator } from './vision/lensUndistortionCalibrator.js';
import { audioContextManager } from './audio/audioContextManager.js';
import { AdaptiveBudgetController } from './utils/adaptiveBudgetController.js';
import { DomRegistry } from './core/state/DomRegistry.js';
import { resourceRegistry } from './core/lifecycle/ResourceRegistry.js';
import { TabLifecycleManager } from './core/lifecycle/TabLifecycleManager.js';
import { SettingsController } from './ui/controllers/SettingsController.js';
import { StudioRecordingController } from './ui/controllers/StudioRecordingController.js';

import { LazySubsystemLoader } from './app/lifecycle/lazySubsystemLoader.js';
import { ModeOrchestrator, initSignCamAppState } from './app/lifecycle/modeOrchestrator.js';
import { CameraPermissionFlow } from './app/media/cameraPermissionFlow.js';
import { WebglPoolManager } from './app/render/webglPoolManager.js';
import { InferenceLoopController, isFrameQualityBlocked } from './app/loop/inferenceLoopController.js';
import { GlobalEventBinder } from './app/ui/globalEventBinder.js';
import { ConversationHudService } from './app/ui/conversationHudService.js';
import { GeminiLiveBridge } from './app/blind/geminiLiveBridge.js';

class SignCamApp {
  constructor() {
    initSignCamAppState(this);
    this.resourceRegistry = resourceRegistry;

    // Bộ kiểm soát chống spam phát âm cử chỉ (DecisionGate đã xác nhận rising-edge -> minConfirmFrames = 1)
    this.gestureSpamGuard = new GestureSpamGuard({
      releaseTimeoutMs: 1000,
      globalCooldownMs: 700,
      transitionCooldownMs: 300,
      sameWordCooldownMs: 1800,
      minConfirmFrames: 1
    });

    // AI & Vision, Data stores, Audio & Hardware
    this.handEngine = new HandEngine();
    this.poseEngine = new PoseEngine();
    this.faceEngine = new FaceEngine();
    this.frameSource = new FrameSource(RESOLUTION.PROCESS_WIDTH, RESOLUTION.PROCESS_HEIGHT);
    this.povDatasetStore = new DatasetStore('dataset_pov');
    this.obsDatasetStore = new DatasetStore('dataset_observer');
    this.tts = new TextToSpeechEngine();
    this.tones = new ToneGenerator();
    this.pitchDetector = new PitchDetector();
    this.deviceHub = new DeviceHub();
    this.mediaPermissionMgr = new MediaPermissionManager();
    this.sentenceBuilder = new SentenceBuilder({
      bufferWindowMs: 6500,
      clauseSilenceMs: 6500,
      onSentenceReady: (res) => this._onNaturalSentenceReady(res),
      onClauseCommitted: (committed) => {
        if (committed && committed.text && this._hudService) {
          this._hudService.onNaturalSentenceReady(committed);
          if (this.currentMode === UserModes.POV_SPEAK || this.currentMode === UserModes.OBSERVER) {
            this._addDialogueItem('Người khiếm thính (Nguyên câu)', committed.text, true);
          }
        }
      }
    });
    this.acousticGuardian = new AcousticGuardian({ onAlert: (alert) => this._handleAcousticAlert(alert) });
    audioContextManager.registerGuardian(this.acousticGuardian);
    this.affectiveProsodyEngine = new AffectiveProsodyEngine();
    this.lensCalibrator = new LensUndistortionCalibrator();
    this.budgetController = new AdaptiveBudgetController();
    this.gestureEvaluator = new GestureEvaluator();
    this.iotTester = new IoTTester(this.deviceHub);
    this.studioRingBuffer = new CircularRingBuffer(120, 162);

    // Controllers & Phân hệ Cha -> Mẹ -> Con (src/app/)
    this.settingsCtrl = new SettingsController(this);
    this.studioCtrl = new StudioRecordingController(this);
    this._lazyLoader = new LazySubsystemLoader(this);
    this._modeOrchestrator = new ModeOrchestrator(this);
    this._cameraFlow = new CameraPermissionFlow(this);
    this._webglPool = new WebglPoolManager(this);
    this._loopCtrl = new InferenceLoopController(this);
    this._eventBinder = new GlobalEventBinder(this);
    this._hudService = new ConversationHudService(this);
    this._geminiBridge = new GeminiLiveBridge(this);

    // Tab Lifecycle Manager (Sleep/Wakeup Protocol)
    this.tabLifecycle = new TabLifecycleManager();
    this._registerModeLifecycles();
  }

  _registerModeLifecycles() {
    // Kích hoạt chế độ có camera bất đồng bộ để không bao giờ treo định tuyến trên hộp thoại quyền webcam
    const activateWithCamera = (id) => async () => {
      const prevConfig = MODE_CONFIGS[this.currentMode] || { cameraFacing: 'none' };
      await this._applyModeSwitch(id);
      const config = MODE_CONFIGS[id];
      void Promise.resolve(this._ensureCameraForMode(prevConfig, config)).then(() => {
        if (id === UserModes.SPEECH_TUTOR && this.dom.speechMirrorVideo && this.cameraMgr?.stream) {
          this._syncStreamToActiveVideoElement(config);
        }
      });
    };
    const activateWithoutAutoCamera = (id) => async () => {
      const prevConfig = MODE_CONFIGS[this.currentMode] || { cameraFacing: 'none' };
      await this._applyModeSwitch(id);
      await this._ensureCameraForMode(prevConfig, MODE_CONFIGS[id]);
    };
    const reg = (id, onActivate) => this.tabLifecycle.register(id, {
      onActivate,
      onDeactivate: () => this._disposeMode(id),
      onDispose: () => this._disposeMode(id)
    });

    reg(UserModes.POV_SPEAK, activateWithCamera(UserModes.POV_SPEAK));
    reg(UserModes.POV_AVATAR, activateWithoutAutoCamera(UserModes.POV_AVATAR));
    reg(UserModes.OBSERVER, activateWithCamera(UserModes.OBSERVER));
    reg(UserModes.LEARN, activateWithCamera(UserModes.LEARN));
    reg(UserModes.SPEECH_TUTOR, activateWithCamera(UserModes.SPEECH_TUTOR));
    reg(UserModes.BLIND, activateWithCamera(UserModes.BLIND));
    reg(UserModes.HEARING, activateWithoutAutoCamera(UserModes.HEARING));
    reg(UserModes.SETTINGS, activateWithoutAutoCamera(UserModes.SETTINGS));
  }

  _disposeMode(modeId) { return this._modeOrchestrator.disposeMode(modeId); }

  async init() {
    this._cacheDom();
    [this.avatarCtrl, this.speechCtrl, this.settingsCtrl, this.blindCtrl, this.tutorCtrl, this.studioCtrl]
      .forEach((ctrl) => { if (ctrl) ctrl.dom = this.dom; });
    this._restorePreferences();
    this._initRenderers();
    this._initPipelines();
    this._initOnnxEngines();
    this._initSTT();
    this._bindEvents();
    this._initVisibilityHandling();
    this._initSettingsWorkspace();
    this._renderQuickChips();
    this._modeOrchestrator.initVocabExplorer();

    // Khởi tạo Camera Manager đồng bộ (KHÔNG await getUserMedia trước router.start)
    this.cameraMgr = new CameraManager(this.dom.cameraVideo, this.dom.espCanvas);
    const sendEsp32WsText = (text) => Boolean(this.cameraMgr?.sendWsText?.(text));
    this.tts?.setEsp32WsTextSender?.(sendEsp32WsText);
    setEsp32WsTextSender(sendEsp32WsText);
    if (typeof window !== 'undefined') {
      window.__signcamSendEsp32WsText = sendEsp32WsText;
    }
    this.deviceHub?.attachCameraManager?.(this.cameraMgr);
    this._modeOrchestrator.initTftAvatarStreamer();
    this.mediaPermissionMgr.onChange(() => this._renderMediaPermissionBanner());
    this.blindCtrl?.syncEsp32IpInput?.();

    this._initRouter();
    const routerStarted = this.router.start();

    // BUỘC QUAN TRỌNG: Luôn áp dụng mode từ URL ngay lập tức
    // Tránh trường hợp router.start() không trigger navigation khi truy cập trực tiếp /app/dich-pov
    const initialMode = this.currentMode || UserModes.POV_SPEAK;
    await this._switchMode(initialMode, false);

    // Sau khi đã áp dụng mode, ensure camera (chỉ render banner, KHÔNG auto-request)
    const config = MODE_CONFIGS[initialMode];
    if (config && this._cameraFlow && this._cameraFlow.isCameraMode(initialMode)) {
      void this._cameraFlow.ensureCameraForMode(null, config);
    }

    this._updateUiLanguage();

    this._loopStopped = false;
    this._loopRafId = null;
    this._fpsFrames = 0;
    this._fpsWindowStart = performance.now();
    this._resumeMainLoop();
    this.resourceRegistry?.register('main-loop-raf', () => {
      this._loopStopped = true;
      if (this._loopRafId) cancelAnimationFrame(this._loopRafId);
      this._stopFpsMeterLoop();
    }, 'global');
  }

  _cacheDom() {
    this.dom = DomRegistry.getElements();
    this._stripAiStatusEl = typeof document !== 'undefined' ? document.getElementById('stripAiStatus') : null;
  }

  async _switchMode(modeId, _showShield = true) {
    if (!MODE_CONFIGS[modeId]) return;
    if (this.currentMode === modeId && this._hasAppliedMode) return;
    this._pendingNextMode = modeId;
    try {
      await this.tabLifecycle.switchMode(modeId);
    } finally {
      this._pendingNextMode = null;
    }
    this._hasAppliedMode = true;
    this._resumeMainLoop();
  }

  _initRouter() { return this._modeOrchestrator.initRouter(); }
  _navigateToMode(modeId) { return this._modeOrchestrator.navigateToMode(modeId); }

  // Lazy loaders (src/app/lifecycle/lazySubsystemLoader.js)
  _initOnnxEngines() { return this._lazyLoader.initOnnxEngines(); }
  _ensureSpeechOnnxEngines() { return this._lazyLoader.ensureSpeechOnnxEngines(); }
  _loadThreeAvatarClass() { return this._lazyLoader.loadThreeAvatarClass(); }
  _ensureHearingDsp() { return this._lazyLoader.ensureHearingDsp(); }
  _ensureAvatarCtrl() { return this._lazyLoader.ensureAvatarCtrl(); }
  _ensureTutorCtrl() { return this._lazyLoader.ensureTutorCtrl(); }
  _ensureSpeechCtrl() { return this._lazyLoader.ensureSpeechCtrl(); }
  _ensureBlindSubsystems() { return this._lazyLoader.ensureBlindSubsystems(); }

  // Lifecycle & pipelines (src/app/lifecycle/modeOrchestrator.js)
  _initVisibilityHandling() { return this._modeOrchestrator.initVisibilityHandling(); }
  _initPipelines() { return this._modeOrchestrator.initPipelines(); }
  _initSTT() { return this._modeOrchestrator.initSTT(); }
  _openMobileDrawer() { return this._modeOrchestrator.openMobileDrawer(); }
  _closeMobileDrawer() { return this._modeOrchestrator.closeMobileDrawer(); }
  _disposePreviousMode(prevMode, prevConfig, nextConfig) { return this._modeOrchestrator.disposePreviousMode(prevMode, prevConfig, nextConfig); }
  _applyModeSwitch(modeId) { return this._modeOrchestrator.applyModeSwitch(modeId); }
  _recalibrateSensors() { return this._modeOrchestrator.recalibrateSensors(); }
  _setLeftHanded(enabled) { return this._modeOrchestrator.setLeftHanded(enabled); }
  _updateLeftHandedUi() { return this._modeOrchestrator.updateLeftHandedUi(); }

  // WebGL & 2D Renderers (src/app/render/webglPoolManager.js)
  _initRenderers() { this._webglPool.ensure2DRenderersForMode(this.currentMode); }
  _ensure2DRenderersForMode(modeId) { return this._webglPool.ensure2DRenderersForMode(modeId); }
  _getAvatarRoleMeta(role) { return this._webglPool.getAvatarRoleMeta(role); }
  _releaseAvatarRenderer(role) { return this._webglPool.releaseAvatarRenderer(role); }
  _releaseSpeechMouth3d() { return this._webglPool.releaseSpeechMouth3d(); }
  _releaseAllAvatarRenderers(exceptRole = null) { return this._webglPool.releaseAllAvatarRenderers(exceptRole); }
  _ensureAvatarRenderer(role) { return this._webglPool.ensureAvatarRenderer(role); }

  // Camera & permissions (src/app/media/cameraPermissionFlow.js)
  _isCameraMode(modeId) { return this._cameraFlow.isCameraMode(modeId); }
  _getActiveCameraViewportContainer(modeId) { return this._cameraFlow.getActiveCameraViewportContainer(modeId); }
  _hideAllPermissionOverlays() { return this._cameraFlow.hideAllPermissionOverlays(); }
  _syncStreamToActiveVideoElement(config) { return this._cameraFlow.syncStreamToActiveVideoElement(config); }
  _renderMediaPermissionBanner(modeId) { return this._cameraFlow.renderMediaPermissionBanner(modeId); }
  _requestCameraAndMicFromUserGesture(modeId) { return this._cameraFlow.requestCameraAndMicFromUserGesture(modeId); }
  _requestCameraAndMic(config, opts) { return this._cameraFlow.requestCameraAndMic(config, opts); }
  _ensureCameraForMode(prevConfig, config) { return this._cameraFlow.ensureCameraForMode(prevConfig, config); }
  _showCameraErrorOverlay(err) { return this._cameraFlow.showCameraErrorOverlay(err); }

  // Workspace controller facades (Tutor, Avatar, Speech, Settings, Blind, Studio)
  async _initTutorWorkspace() { (await this._ensureTutorCtrl())?.initWorkspace(); }
  _initQuizControls() { this.tutorCtrl?.initQuizControls(); }
  _updateQuizUi() { this.tutorCtrl?.updateQuizUi(); }
  _renderCurriculumChips() { this.tutorCtrl?.renderCurriculumChips(); }
  _loadTutorLesson(lesson) { this.tutorCtrl?.loadTutorLesson(lesson); }
  _openEditLinkModal() { this.tutorCtrl?.openEditLinkModal(); }
  _saveEditLessonLink() { if (this._editingModalType === 'speech' && this.speechCtrl) this.speechCtrl.saveEditModal(); else this.tutorCtrl?.saveEditLessonLink(); }
  async _initHeroAvatarWorkspace() { (await this._ensureAvatarCtrl())?.initWorkspace(); }
  async _executeAvatarSign(keyOrSentence, displayText) {
    if (this.stt) this.stt.stop();
    this._manualAvatarActiveUntil = performance.now() + 8000;
    (await this._ensureAvatarCtrl())?.executeAvatarSign(keyOrSentence, displayText);
  }
  async _initSpeechTutorWorkspace() { (await this._ensureSpeechCtrl())?.initWorkspace(); }
  _renderSpeechLessons(category) { this.speechCtrl?.renderLessons(category); }
  _loadSpeechLesson(lesson) { this.speechCtrl?.loadLesson(lesson); }
  _drawVisemeSvg(visemeType) { this.speechCtrl?.drawVisemeSvg(visemeType); }
  async _toggleSpeechPractice() { const ctrl = await this._ensureSpeechCtrl(); if (ctrl) await ctrl.togglePractice(); }
  _updateSpeechMicUi() { this.speechCtrl?.updateSpeechMicUi(); }
  _openEditSpeechLinkModal() { this.speechCtrl?.openEditModal(); }
  _saveEditSpeechLessonLink() { this.speechCtrl?.saveEditModal(); }
  _initSettingsWorkspace() { this.settingsCtrl.initWorkspace(); }
  _toggleCameraFeed() { this.settingsCtrl.toggleCameraFeed(); }
  _setFontSize(size) { this.settingsCtrl.setFontSize(size); }
  _setTheme(theme) { this.settingsCtrl.setTheme(theme); }
  _setLanguage(lang = 'vi') { this.settingsCtrl.setLanguage(lang); }
  _updateUiLanguage() { this.settingsCtrl.updateUiLanguage(); }
  _restorePreferences() { this.settingsCtrl.restorePreferences(); }
  _populateVoiceSelect() { return this._hudService.populateVoiceSelect(); }
  async _initBlindWorkspace() { await this._ensureBlindSubsystems(); }
  _openStudioModal() { this.studioCtrl.openStudioModal(); }
  _closeStudioModal() { this.studioCtrl.closeStudioModal(); }
  _startStudioRecording() { this.studioCtrl.startStudioRecording(); }
  _beginStudioCapture(phraseVi) { this.studioCtrl.beginStudioCapture(phraseVi); }
  _finishStudioRecording(phraseVi) { this.studioCtrl.finishStudioRecording(phraseVi); }
  _stopStudioRecording(canceled = true) { this.studioCtrl.stopStudioRecording(canceled); }

  // Gemini Live Bridge (src/app/blind/geminiLiveBridge.js)
  _stopGeminiLiveIfActive() { return this._geminiBridge.stopIfActive(); }
  _speakForGeminiLive(text) { return this._geminiBridge.speak(text); }
  _captureGeminiLiveFrame() { return this._geminiBridge.captureFrame(); }

  // Events & Conversation HUD (src/app/ui/*)
  _bindEvents() { return this._eventBinder.bindAll(); }
  showToast(message, duration = 3000) { return this._hudService.showToast(message, duration); }
  _ensureHandTrackingHudBadge() { return this._hudService.ensureHandTrackingHudBadge(); }
  _updateHandTrackingHud(hasHand, latencyMs, detectedWord = null) { return this._hudService.updateHandTrackingHud(hasHand, latencyMs, detectedWord); }
  _getCustomChips() { return this._hudService.getCustomChips(); }
  _saveCustomChip() { return this._hudService.saveCustomChip(); }
  _renderQuickChips() { return this._hudService.renderQuickChips(); }
  _addDialogueItem(sender, text, isSigner = true) { return this._hudService.addDialogueItem(sender, text, isSigner); }
  _onNaturalSentenceReady(res) { return this._hudService.onNaturalSentenceReady(res); }
  _handleAcousticAlert(alert) { return this._hudService.handleAcousticAlert(alert); }
  _updatePredictions(lastToken) { return this._hudService.updatePredictions(lastToken); }

  // Main Inference Loop, Quality Gate 3 & SignNet (src/app/loop/inferenceLoopController.js)
  _needsMainLoop() { return this._loopCtrl.needsMainLoop(); }
  _resumeMainLoop() { return this._loopCtrl.resumeMainLoop(); }
  _updateFpsMeter(nowTs) { return this._loopCtrl.updateFpsMeter(nowTs); }
  _startFpsMeterLoop() { return this._loopCtrl.startFpsMeterLoop(); }
  _stopFpsMeterLoop() { return this._loopCtrl.stopFpsMeterLoop(); }
  _loop(timestamp) { return this._loopCtrl._loop(timestamp); }
  _updateSignNetStatus() { return this._loopCtrl.updateSignNetStatus(); }
  _trySignNetFallback(seq, pipeline, timestamp) { return this._loopCtrl.trySignNetFallback(seq, pipeline, timestamp, (s) => this.signNetInference.predict(s)); }
  _handleSignDetected(detection) { return this._loopCtrl.handleSignDetected(detection); }
  _isFrameQualityBlocked(flags) { return isFrameQualityBlocked(flags); }
  _connectAvatarLandmarks(leftHand, rightHand) { return this._loopCtrl.connectAvatarLandmarks(leftHand, rightHand); }
}

// Khởi chạy ứng dụng
window.addEventListener('DOMContentLoaded', () => {
  window.app = new SignCamApp();
  window.app.init();
});
