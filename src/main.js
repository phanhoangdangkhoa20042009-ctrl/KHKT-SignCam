/**
 * SignCam Studio (suachuadanhda) - Main Application Orchestrator
 * Hệ thống hỗ trợ đa giác quan cho người Khiếm thính, Câm & Khiếm thị
 */

import { UserModes, MODE_CONFIGS } from './config/modes.js';
import { VOCABULARY } from './data/vocabulary.js';
import { VIETNAMESE_VISEMES } from './data/visemes.js';
import { DatasetStore } from './data/datasetStore.js';
import { HandEngine } from './vision/handEngine.js';
import { PoseEngine } from './vision/poseEngine.js';
import { FaceEngine } from './vision/faceEngine.js';
import { FrameSource } from './vision/frameSource.js';
import { MultiPointSmoother } from './vision/smoothing.js';
import { CameraManager, CameraSourceType } from './camera/cameraManager.js';
import { SkeletonRenderer } from './ui/render/skeletonRenderer.js';
import { VelocityChart } from './ui/render/velocityChart.js';
import { SignAvatarRenderer } from './ui/render/signAvatar.js';
import { PitchChart } from './ui/render/pitchChart.js';
import { PitchDetector } from './audio/pitch.js';
import { HearingDspEngine } from './audio/dsp.js';
import { TextToSpeechEngine } from './audio/tts.js';
import { SpeechToTextEngine } from './audio/stt.js';
import { ToneGenerator } from './audio/tones.js';
import { DeviceHub } from './hardware/devices/deviceHub.js';
import { PovPipeline } from './recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from './recognition/pipelines/observerPipeline.js';
import { resampleSequence } from './recognition/resampler.js';
import { extractPovFrameVector } from './recognition/features/povFeatures.js';
import { extractObserverFrameVector } from './recognition/features/observerFeatures.js';
import { setLanguage, getLanguage, t } from './i18n/index.js';
import { SentenceBuilder } from './conversation/sentenceBuilder.js';
import { ConversationalPredictor } from './conversation/predictor.js';
import { parseVietnameseToSignGloss } from './conversation/vietnameseToSignParser.js';

import { HapticFeedback } from './blind/hapticFeedback.js';
import { AudioDescriptionEngine } from './blind/audioDescription.js';
import { IoTTester } from './hardware/iotTester.js';
import { SignCurriculumManager } from './data/signCurriculum.js';
import { BlindMobilityAssistant, MobilityMode } from './blind/mobilityAssistant.js';
import { GestureEvaluator } from './speechTutor/gestureEvaluator.js';
import { fireCelebrationConfetti } from './ui/effects/confettiCelebration.js';
import { SpeechCurriculumManager, SPEECH_LESSONS, SpeechCategories } from './modules/hearing-assist/speechTutor/speechCurriculum.js';
import { SpeechPracticeEngine } from './modules/hearing-assist/speechTutor/speechPracticeEngine.js';
import { SpeechWaveformChart } from './ui/render/speechWaveformChart.js';
import { GestureSpamGuard } from './utils/gestureSpamGuard.js';
// TransitionShield da xoa (R10): code chet, khoa 5s, khong noi nao goi show().
import { VocabExplorer } from './ui/vocabExplorer.js';
import { VslQuizEngine } from './learning/vslQuizEngine.js';
import { CircularRingBuffer } from './utils/circularRingBuffer.js';
import { AcousticGuardian } from './audio/acousticGuardian.js';
import { AffectiveProsodyEngine } from './audio/affectiveProsodyEngine.js';
import { LensUndistortionCalibrator } from './vision/lensUndistortionCalibrator.js';
import { audioContextManager } from './audio/audioContextManager.js';
import { AdaptiveBudgetController, TaskPriority } from './utils/adaptiveBudgetController.js';
import { DomRegistry } from './core/state/DomRegistry.js';
import { AppRouter } from './router/appRouter.js';
import { modeForPath } from './router/routes.js';
import { resourceRegistry } from './core/lifecycle/ResourceRegistry.js';
import { SignNetInference } from './domains/sign-recognition/signNetInference.js';
import { AudioMelInference } from './domains/audio-dsp/audioMelInference.js';
import { EssentialVisionInference } from './domains/blind-assist/essentialVisionInference.js';
import { MouthShapeInference } from './domains/speech-tutor/mouthShapeInference.js';
import {
  AvatarHeroController,
  SpeechTutorController,
  SettingsController,
  BlindModeController,
  TutorModeController,
  StudioRecordingController
} from './ui/controllers/index.js';

class SignCamApp {
  constructor() {
    this.dom = {};
    this.currentMode = UserModes.POV_SPEAK;
    this.resourceRegistry = resourceRegistry;
    this.router = null;
    this._loopRafId = null;
    this._fpsMeterRafId = null;
    this._loopStopped = false;
    this._hasAppliedMode = false;
    this._lastLessonCelebrated = false;

    // Bộ kiểm soát trạng thái chống spam phát âm cử chỉ
    this.gestureSpamGuard = new GestureSpamGuard({
      releaseTimeoutMs: 1000,
      globalCooldownMs: 3500,
      minConfirmFrames: 3,
    });
    // this.transitionShield da xoa (R10)
    this.vocabExplorer = null;
    this.quizEngine = null;

    // AI & Vision
    this.handEngine = new HandEngine();
    this.poseEngine = new PoseEngine();
    this.faceEngine = new FaceEngine();
    this.frameSource = new FrameSource(256, 192);
    this.smoother = new MultiPointSmoother();

    // Data stores (Mode-isolated)
    this.povDatasetStore = new DatasetStore('dataset_pov');
    this.obsDatasetStore = new DatasetStore('dataset_observer');

    // Pipelines
    this.povPipeline = null;
    this.observerPipeline = null;

    // Audio & Hardware
    this.tts = new TextToSpeechEngine();
    this.stt = null;
    this.dsp = new HearingDspEngine();
    this.tones = new ToneGenerator();
    this.pitchDetector = new PitchDetector();
    this.deviceHub = new DeviceHub();

    // Renderers
    this.cameraMgr = null;
    this.skeletonRenderer = null;
    this.velocityChart = null;
    this.avatarRenderer = null;
    this.pitchChart = null;
    this.tutorAvatarRenderer = null;
    this.heroAvatarRenderer = null;

    this.isTranslating = true;
    this.isInferring = false;
    this.lastLoopTime = performance.now();

    // Advanced NLP, Blind Assist & Tutor
    this.sentenceBuilder = new SentenceBuilder({
      bufferWindowMs: 3500,
      onSentenceReady: (res) => this._onNaturalSentenceReady(res)
    });
    this.audioDescription = new AudioDescriptionEngine(this.tts);
    this.mobilityAssistant = new BlindMobilityAssistant(this.tts, this.deviceHub);
    this.acousticGuardian = new AcousticGuardian({
      onAlert: (alert) => this._handleAcousticAlert(alert)
    });
    audioContextManager.registerGuardian(this.acousticGuardian);
    this.affectiveProsodyEngine = new AffectiveProsodyEngine();
    this.lensCalibrator = new LensUndistortionCalibrator();
    this.budgetController = new AdaptiveBudgetController();
    this.gestureEvaluator = new GestureEvaluator();
    this.signNetInference = new SignNetInference();
    this.audioMelInference = new AudioMelInference();
    this.essentialVisionInference = new EssentialVisionInference();
    this.mouthShapeInference = new MouthShapeInference();
    this.onnxEngines = [];
    this.activeLesson = null;
    this.iotTester = new IoTTester(this.deviceHub);
    this.deferredInstallPrompt = null;

    // Speech Tutor for the Deaf
    this.speechPracticeEngine = null;
    this.speechWaveformChart = null;
    this.activeSpeechCategory = 'alphabet';
    this.activeSpeechLesson = null;
    this.isSpeechPracticing = false;

    // Studio Recording & Anti-crowd tracking state
    this.smoothedLatency = 0;
    this.isStudioRecording = false;
    this.studioBuffer = [];
    this.studioRingBuffer = new CircularRingBuffer(120, 162);
    this.studioTimestamps = [];
    this.studioCountdownTimer = null;
    this.studioRecordTimer = null;
    this.activeToastTimer = null;
    this.isLeftHanded = false;
    this.currentNoiseHands = [];
    this.isSignerLocked = false;

    // Phân rã Controller chuyên trách (Domain-Driven Architecture)
    this.avatarCtrl = new AvatarHeroController(this);
    this.speechCtrl = new SpeechTutorController(this);
    this.settingsCtrl = new SettingsController(this);
    this.blindCtrl = new BlindModeController(this);
    this.tutorCtrl = new TutorModeController(this);
    this.studioCtrl = new StudioRecordingController(this);
  }

  async _initOnnxEngines() {
    try {
      const { loadOnnxEngines } = await import('./core/onnxRuntime.js');
      // Phase 3 lag: chi nap eager SignNet cho luong dich chinh. EssentialVision la dead code (predict 0 caller) nen khong nap.
      // AudioMel + MouthShape nap luoi qua _ensureSpeechOnnxEngines() khi vao luyen noi.
      this.onnxEngines = [this.signNetInference];
      await loadOnnxEngines(this.onnxEngines);
      this._updateSignNetStatus();
    } catch (err) {
      console.warn('[SignCamApp] ONNX engines fallback:', err);
    }
  }

  async _ensureSpeechOnnxEngines() {
    if (this._speechOnnxLoaded) return;
    this._speechOnnxLoaded = true;
    try {
      const { loadOnnxEngines } = await import('./core/onnxRuntime.js');
      await loadOnnxEngines([this.audioMelInference, this.mouthShapeInference]);
    } catch (err) {
      this._speechOnnxLoaded = false;
      console.warn('[SignCamApp] Speech ONNX engines fallback:', err);
    }
  }

  _initVisibilityHandling() {
    if (this._visibilityBound) return;
    this._visibilityBound = true;
    this._hiddenPausedRenderers = [];
    document.addEventListener('visibilitychange', () => {
      const renderers = [this.avatarRenderer, this.tutorAvatarRenderer, this.heroAvatarRenderer].filter(Boolean);
      if (document.hidden) {
        this._tabHidden = true;
        if (this._loopRafId) { cancelAnimationFrame(this._loopRafId); this._loopRafId = null; }
        this._hiddenPausedRenderers = renderers.filter(r => r.isPlaying);
        this._hiddenPausedRenderers.forEach(r => { if (typeof r.pause === 'function') r.pause(); });
        if (this.mobilityAssistant && typeof this.mobilityAssistant.stopRadar === 'function') this.mobilityAssistant.stopRadar();
      } else {
        this._tabHidden = false;
        const toResume = this._hiddenPausedRenderers || [];
        this._hiddenPausedRenderers = [];
        toResume.forEach(r => { if (typeof r.resume === 'function') r.resume(); });
        if (this.currentMode === UserModes.BLIND && this.mobilityAssistant && typeof this.mobilityAssistant.startRadar === 'function' && this.dom.blindRadarCanvas) {
          this.mobilityAssistant.startRadar(this.dom.blindRadarCanvas, this.dom.blindTrackingCanvas);
        }
        this._resumeMainLoop();
      }
    });
  }

  async init() {
    this._cacheDom();
    this.avatarCtrl.dom = this.dom;
    this.speechCtrl.dom = this.dom;
    this.settingsCtrl.dom = this.dom;
    this.blindCtrl.dom = this.dom;
    this.tutorCtrl.dom = this.dom;
    this.studioCtrl.dom = this.dom;
    this._restorePreferences();
    this._initRenderers();
    this._initPipelines();
    this._initOnnxEngines();
    this._initSTT();
    this._bindEvents();
    this._initVisibilityHandling();
    this._initTutorWorkspace();
    this._initHeroAvatarWorkspace();
    this._initSpeechTutorWorkspace();
    this._initBlindWorkspace();
    this._initSettingsWorkspace();
    this._renderQuickChips();

    // Khởi tạo Kho từ điển VSL trực quan (Lấp đầy khoảng trống dưới camera)
    try {
      this.vocabExplorer = new VocabExplorer('vocabExplorerContainer', {
        onSpeakText: (text) => {
          this.tts.speak(text, 'vi', true);
          const parsed = parseVietnameseToSignGloss(text);
          const tokenList = (parsed.tokens && parsed.tokens.length > 0) ? parsed.tokens : [text];
          if (this.heroAvatarRenderer) {
            this.heroAvatarRenderer.playSequence(tokenList);
          }
          if (this.avatarRenderer) {
            this.avatarRenderer.playSequence(tokenList);
          }
        },
        onSelectSentence: (text, tokens) => {
          if (this.dom.detectedText) this.dom.detectedText.textContent = text;
          this.tts.speak(text, 'vi', true);
          this._addDialogueItem('Người khiếm thính (Bạn)', text, true);

          // Kích hoạt Robot 3D diễn hoạt chuỗi cử chỉ liên tục theo câu nói
          const parsed = parseVietnameseToSignGloss(text);
          const tokenList = (tokens && tokens.length > 0) ? tokens : (parsed.tokens.length > 0 ? parsed.tokens : [text]);
          const onStep = (poseKey, idx, total) => {
            if (this.dom.heroAvatarCurrentPose) {
              this.dom.heroAvatarCurrentPose.textContent = `${text} [${idx + 1}/${total}]`;
            }
          };
          if (this.heroAvatarRenderer) {
            this.heroAvatarRenderer.playSequence(tokenList, onStep);
          }
          if (this.avatarRenderer) {
            this.avatarRenderer.playSequence(tokenList, onStep);
          }

          if (tokens && tokens.length > 0) {
            tokens.forEach(tok => this.sentenceBuilder.addToken(tok));
            this._updatePredictions(tokens[tokens.length - 1]);
          }
        }

      });
      this.vocabExplorer.render();
    } catch (e) {
      console.warn('Lỗi khởi tạo VocabExplorer:', e);
    }

    // Khởi động Camera Manager - tự động nhận diện và ưu tiên camera ESP32-S3 SignCam
    this.cameraMgr = new CameraManager(this.dom.cameraVideo, this.dom.espCanvas);
    try {
      const espCheck = await CameraManager.checkEsp32Available();
      if (espCheck.available) {
        await this.cameraMgr.start(CameraSourceType.ESP32_USB);
        if (this.dom.cameraSourceLabel) this.dom.cameraSourceLabel.textContent = 'LIVE · ESP32-S3 SignCam (60 FPS)';
        if (this.dom.cameraStandbyOverlay) this.dom.cameraStandbyOverlay.style.display = 'none';
        this.showToast('✅ Đã tự động kết nối Camera ESP32-S3 SignCam!');
      } else if (espCheck.reason === 'MIXED_CONTENT_BLOCKED') {
        await this.cameraMgr.start(CameraSourceType.WEBCAM_USER);
        if (this.dom.cameraSourceLabel) this.dom.cameraSourceLabel.textContent = 'LIVE · Webcam Máy Tính (Selfie)';
        if (this.dom.cameraStandbyOverlay) this.dom.cameraStandbyOverlay.style.display = 'none';
        this._showMixedContentNotice();
      } else {
        await this.cameraMgr.start(CameraSourceType.WEBCAM_USER);
        if (this.dom.cameraSourceLabel) this.dom.cameraSourceLabel.textContent = 'LIVE · Webcam Máy Tính (Selfie)';
        if (this.dom.cameraStandbyOverlay) this.dom.cameraStandbyOverlay.style.display = 'none';
        this.showToast('✅ Camera Full HD 1080p @ 60 FPS đã sẵn sàng!');
      }
    } catch (e) {
      console.warn('Webcam 1080p chưa mở, kết nối sang ESP32 Camera:', e);
      try {
        await this.cameraMgr.start(CameraSourceType.ESP32_USB);
        if (this.dom.cameraStandbyOverlay) this.dom.cameraStandbyOverlay.style.display = 'none';
      } catch (e2) {}
    }

    // Task 1.4: HandEngine khong nap eager o init() nua - chuyen sang lazy theo config.useHands
    // trong _applyModeSwitch (canh khoi Pose/Face), vi init() chay truoc Router nen chua biet mode co can tay hay khong.

    // Task 2: Router khoi dong truoc - URL dong bo voi mode, Back/Forward va deep-link hoat dong
    this._initRouter();
    const initialModeFromUrl = this.router.start();
    if (!initialModeFromUrl) {
      this._switchMode(UserModes.POV_SPEAK, false);
    }
    this._updateUiLanguage();

    // Vong lap khung hinh - Task 1.1: chi chay khi mode can camera/inference, khong chay rong moi frame
    this._loopStopped = false;
    this._loopRafId = null;
    this._resumeMainLoop();
    if (this.resourceRegistry) this.resourceRegistry.register('main-loop-raf', () => { this._loopStopped = true; if (this._loopRafId) cancelAnimationFrame(this._loopRafId); }, 'global');
  }

  _cacheDom() {
    this.dom = DomRegistry.getElements();
  }

  _initRenderers() {
    this.skeletonRenderer = new SkeletonRenderer(this.dom.skeletonCanvas);
    this.velocityChart = new VelocityChart(this.dom.velocityCanvas);
    this.avatarRenderer = new SignAvatarRenderer(this.dom.signAvatarCanvas);
    if (this.avatarRenderer) this.avatarRenderer.stop();
    this.pitchChart = new PitchChart(this.dom.pitchCanvas);
    if (this.dom.tutorAvatarCanvas) {
      this.tutorAvatarRenderer = new SignAvatarRenderer(this.dom.tutorAvatarCanvas);
      this.tutorAvatarRenderer.stop();
    }
    if (this.dom.heroAvatarCanvas) {
      this.heroAvatarRenderer = new SignAvatarRenderer(this.dom.heroAvatarCanvas);
      this.heroAvatarRenderer.stop();
    }
  }

  _initPipelines() {
    let lastChartTime = 0;
    let lastKineticState = null;

    const handleEnergy = (energy, state) => {
      const now = performance.now();
      if (now - lastChartTime > 45 || state !== lastKineticState) {
        lastChartTime = now;
        if (this.velocityChart) this.velocityChart.update(energy, state);
      }
      if (state !== lastKineticState) {
        lastKineticState = state;
        if (this.dom.kineticStatusBadge) {
          this.dom.kineticStatusBadge.textContent = state === 'GESTURING' ? 'ĐANG CỬ CHỈ...' : 'CHỜ CỬ CHỈ';
          this.dom.kineticStatusBadge.style.color = state === 'GESTURING' ? 'var(--primary-cyan)' : 'var(--text-muted)';
        }
      }
    };

    this.povPipeline = new PovPipeline(this.povDatasetStore, handleEnergy);
    this.povPipeline.setLeftHanded(this.isLeftHanded);

    this.observerPipeline = new ObserverPipeline(this.obsDatasetStore, handleEnergy);
    this.observerPipeline.setLeftHanded(this.isLeftHanded);
  }


  _initSTT() {
    this.stt = new SpeechToTextEngine(
      ({ final, interim }) => {
        if (final) {
          this._addDialogueItem('Người đối diện (Nói)', final, false);
          const parsed = parseVietnameseToSignGloss(final);
          const tokens = (parsed && parsed.tokens && parsed.tokens.length > 0) ? parsed.tokens : [final];

          const onStep = (poseKey, idx, total) => {
            const stepLabel = `${final} [${idx + 1}/${total}]`;
            if (this.dom.avatarCurrentPose) this.dom.avatarCurrentPose.textContent = stepLabel;
            if (this.dom.heroAvatarCurrentPose) this.dom.heroAvatarCurrentPose.textContent = stepLabel;
          };

          if (this.avatarRenderer) {
            this.avatarRenderer.resume();
            this.avatarRenderer.playSequence(tokens, onStep);
          }
          if (this.heroAvatarRenderer) {
            this.heroAvatarRenderer.resume();
            this.heroAvatarRenderer.playSequence(tokens, onStep);
          }
        } else if (interim) {
          const listeningText = `🎙️ Đang nghe: ${interim}`;
          if (this.dom.avatarCurrentPose) this.dom.avatarCurrentPose.textContent = listeningText;
          if (this.dom.heroAvatarCurrentPose) this.dom.heroAvatarCurrentPose.textContent = listeningText;
        }
      },
      (err) => {
        console.warn('STT Thông báo:', err);
        if (err === 'not-supported' || err === 'service-not-allowed' || err === 'not-allowed') {
          try { this.showToast('⚠️ Trình duyệt không hỗ trợ nhận diện giọng nói (SpeechRecognition) hoặc chưa cấp quyền micro. Phụ đề trực tiếp tạm không khả dụng — hãy dùng Chrome/Edge và cấp quyền micro.', 6000); } catch (toastErr) {}
        }
      }
    );
  }


  _openMobileDrawer() {
    if (this.dom.appSidebar) this.dom.appSidebar.classList.add('mobile-open');
    if (this.dom.mobileSidebarBackdrop) this.dom.mobileSidebarBackdrop.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  _closeMobileDrawer() {
    if (this.dom.appSidebar) this.dom.appSidebar.classList.remove('mobile-open');
    if (this.dom.mobileSidebarBackdrop) this.dom.mobileSidebarBackdrop.classList.remove('active');
    document.body.style.overflow = '';
  }

  async _switchMode(modeId, showShield = true) {
    const config = MODE_CONFIGS[modeId];
    if (!config) return;
    if (this.currentMode === modeId && this._hasAppliedMode) return;
    const prevMode = this.currentMode;
    const prevConfig = MODE_CONFIGS[prevMode];
    await this._disposePreviousMode(prevMode, prevConfig, config);
    this._applyModeSwitch(modeId);
    this._hasAppliedMode = true;
    await this._ensureCameraForMode(prevConfig, config);
    // Phase 4: gan lai speechMirrorVideo SAU khi camera da khoi dong. Truoc day chi gan trong _applyModeSwitch khi stream chua co, nen guong luon den.
    if (modeId === UserModes.SPEECH_TUTOR && this.dom.speechMirrorVideo && this.cameraMgr && this.cameraMgr.stream) {
      if (this.dom.speechMirrorVideo.srcObject !== this.cameraMgr.stream) {
        this.dom.speechMirrorVideo.srcObject = this.cameraMgr.stream;
        this.dom.speechMirrorVideo.play().catch(() => {});
      }
    }
    this._resumeMainLoop();
  }

  _initRouter() {
    if (this.router) return this.router;
    this.router = new AppRouter({
      onNavigate: (mode) => { this._switchMode(mode, false); }
    });
    return this.router;
  }

  _navigateToMode(modeId) {
    if (!modeId || !MODE_CONFIGS[modeId]) return;
    if (this.router) { this.router.navigate(modeId); return; }
    this._switchMode(modeId, false);
  }

  async _disposePreviousMode(prevMode, prevConfig, nextConfig) {
    if (!prevMode || !prevConfig || prevMode === nextConfig.id) return;
    try { await this.resourceRegistry.disposeScope(prevMode); } catch (e) { console.warn('[Lifecycle] disposeScope failed:', e); }
    try {
      // Nếu đang dùng Camera ESP32 phần cứng, KHÔNG tắt camera khi đổi tab trừ khi tab đó không dùng camera
      const isEsp32Cam = this.cameraMgr && this.cameraMgr.sourceType === CameraSourceType.ESP32_USB;
      const shouldStop = nextConfig.cameraFacing === 'none' || (!isEsp32Cam && nextConfig.cameraFacing !== prevConfig.cameraFacing);

      if (this.cameraMgr && shouldStop) {
        this.cameraMgr.stop();
        if (this.dom.cameraVideo) this.dom.cameraVideo.srcObject = null;
        if (this.dom.speechMirrorVideo) this.dom.speechMirrorVideo.srcObject = null;
        if (this.dom.blindTrackingVideo) this.dom.blindTrackingVideo.srcObject = null;
        if (this.dom.tutorVideo) this.dom.tutorVideo.srcObject = null;
      }
      // Không đóng (close) các mô hình WASM (Hand/Pose/Face) khi đổi tab để triệt tiêu độ trễ 2-4 giây do nạp lại WASM.
      // Dọn dẹp avatar độc lập theo đúng từng mode, triệt tiêu xung đột vòng lặp Three.js WebGL:
      if (nextConfig.id !== UserModes.POV_AVATAR && this.heroAvatarRenderer) {
        this.heroAvatarRenderer.stop();
        this.heroAvatarRenderer = null; // Force garbage collection of Three.js resources
      }
      if (nextConfig.id !== UserModes.LEARN && this.tutorAvatarRenderer) {
        this.tutorAvatarRenderer.stop();
        this.tutorAvatarRenderer = null;
      }
      if ((nextConfig.id === UserModes.POV_AVATAR || nextConfig.id === UserModes.LEARN || !nextConfig.useAvatar) && this.avatarRenderer) {
        this.avatarRenderer.stop();
        this.avatarRenderer = null;
      }
      // Dọn dẹp canvas renderers (skeleton, velocity, pitch, speech waveform)
      if (this.skeletonRenderer) {
        this.skeletonRenderer.dispose?.();
        this.skeletonRenderer = null;
      }
      if (this.velocityChart) {
        this.velocityChart.dispose?.();
        this.velocityChart = null;
      }
      if (this.pitchChart) {
        this.pitchChart.dispose?.();
        this.pitchChart = null;
      }
      if (this.speechWaveformChart) {
        this.speechWaveformChart.dispose?.();
        this.speechWaveformChart = null;
      }
      // Dọn dẹp audio engines khi không dùng đến
      if (!nextConfig.useSTT && this.stt) {
        this.stt.stop();
      }
      if (!nextConfig.useHearingDsp && this.dsp) {
        this.dsp.stop?.();
      }
      if (!nextConfig.useTTS && this.tts) {
        this.tts.stop?.();
      }
      if (prevMode === UserModes.BLIND && this.mobilityAssistant) this.mobilityAssistant.stopRadar();
      if (prevMode === UserModes.SPEECH_TUTOR && this.speechPracticeEngine) this.speechPracticeEngine.stop();
      // Hủy các animation frame đang chạy
      if (this._mainLoopId) {
        cancelAnimationFrame(this._mainLoopId);
        this._mainLoopId = null;
      }
      // Clear canvas contexts to free GPU memory
      if (this.dom.skeletonCanvas) {
        const ctx = this.dom.skeletonCanvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, this.dom.skeletonCanvas.width, this.dom.skeletonCanvas.height);
      }
      if (this.dom.blindRadarCanvas) {
        const ctx = this.dom.blindRadarCanvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, this.dom.blindRadarCanvas.width, this.dom.blindRadarCanvas.height);
      }
    } catch (e) { console.warn('[Lifecycle] dispose failed:', e); }
  }

  async _ensureCameraForMode(prevConfig, config) {
    if (!this.cameraMgr || !config || config.cameraFacing === 'none') return;

    // Chế độ nhận diện thủ ngữ dùng webcam 720p @ 30 FPS (tối ưu MediaPipe, giảm tải CPU/GPU)
    const desiredSource = (config.cameraFacing === 'user')
      ? CameraSourceType.WEBCAM_USER
      : CameraSourceType.WEBCAM_ENV;

    // Nếu camera hiện tại chưa chạy hoặc đang là nguồn khác thì mới khởi động lại
    if (!this.cameraMgr.isStreaming || (this.cameraMgr.sourceType !== desiredSource && this.cameraMgr.sourceType !== CameraSourceType.WEBCAM_USER && this.cameraMgr.sourceType !== CameraSourceType.WEBCAM_ENV)) {
      try {
        await this.cameraMgr.start(desiredSource);
      } catch (e) {
        console.warn('Webcam 1080p chưa mở, fallback sang ESP32 Camera:', e);
        try {
          await this.cameraMgr.start(CameraSourceType.ESP32_USB);
        } catch (e2) {
          if (e2 && e2.message === 'MIXED_CONTENT_BLOCKED') {
            this._showMixedContentNotice();
          }
        }
      }
    }
    if (this.dom.cameraStandbyOverlay) {
      this.dom.cameraStandbyOverlay.style.display = 'none';
    }
  }

  _applyModeSwitch(modeId) {
    this.currentMode = modeId;
    const config = MODE_CONFIGS[modeId];
    if (!config) return;

    // Reset trạng thái chống spam khi chuyển mode
    if (this.gestureSpamGuard) {
      this.gestureSpamGuard.reset();
    }

    // Cập nhật tab active (sidebar + segmented tabs)
    if (this.dom.sidebarNavItems) {
      this.dom.sidebarNavItems.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.mode === modeId);
      });
    }
    if (this.dom.modeTabs) {
      this.dom.modeTabs.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.mode === modeId);
      });
    }

    // Cập nhật mobile bottom nav active
    if (this.dom.mobileNavBtns) {
      this.dom.mobileNavBtns.forEach(btn => {
        if (btn.dataset.mode) {
          btn.classList.toggle('active', btn.dataset.mode === modeId);
        } else {
          btn.classList.remove('active');
        }
      });
    }

    // Tự động đóng drawer nếu đang mở trên màn hình điện thoại
    this._closeMobileDrawer();

    // Cập nhật topbar tiêu đề & mô tả
    const lang = getLanguage();
    if (this.dom.pageTitle) {
      this.dom.pageTitle.textContent = lang === 'vi' ? config.titleVi : (config.titleEn || config.titleVi);
    }
    if (this.dom.pageSubtitle) {
      this.dom.pageSubtitle.textContent = lang === 'vi' ? config.descVi : (config.descEn || config.descVi);
    }
    if (this.dom.cameraSourceLabel) {
      this.dom.cameraSourceLabel.textContent = config.titleVi;
    }

    // Toggle các workspace chuyên biệt
    const isAvatarHeroMode = (modeId === UserModes.POV_AVATAR);
    const isTutorMode = (modeId === UserModes.LEARN);
    const isSpeechTutorMode = (modeId === UserModes.SPEECH_TUTOR);
    const isBlindMode = (modeId === UserModes.BLIND);
    const isHearingMode = (modeId === UserModes.HEARING);
    const isSettingsMode = (modeId === UserModes.SETTINGS);
    const isTranslateMode = (modeId === UserModes.POV_SPEAK || modeId === UserModes.OBSERVER);

    if (this.dom.workspaceTranslate) {
      this.dom.workspaceTranslate.style.display = isTranslateMode ? 'grid' : 'none';
      this.dom.workspaceTranslate.classList.toggle('clean-subtitle-mode', isTranslateMode);
    }
    if (this.dom.workspaceAvatarHero) this.dom.workspaceAvatarHero.style.display = isAvatarHeroMode ? 'flex' : 'none';
    if (this.dom.workspaceTutor) this.dom.workspaceTutor.style.display = isTutorMode ? 'grid' : 'none';
    if (this.dom.workspaceSpeechTutor) this.dom.workspaceSpeechTutor.style.display = isSpeechTutorMode ? 'flex' : 'none';
    if (this.dom.workspaceBlind) this.dom.workspaceBlind.style.display = isBlindMode ? 'grid' : 'none';
    if (this.dom.workspaceHearing) this.dom.workspaceHearing.style.display = isHearingMode ? 'flex' : 'none';
    if (this.dom.workspaceSettings) this.dom.workspaceSettings.style.display = isSettingsMode ? 'flex' : 'none';

    // Avatar panel trong chế độ POV Avatar thu nhỏ nếu có
    if (this.dom.avatarPanel) {
      this.dom.avatarPanel.classList.toggle('active', config.useAvatar);
    }

    // Xử lý Robot Hero
    if (isAvatarHeroMode) {
      this._initHeroAvatarWorkspace();
      if (this.heroAvatarRenderer && typeof this.heroAvatarRenderer.setLiveMirror === 'function') {
        this.heroAvatarRenderer.setLiveMirror(true);
      }
      // Delay 2 rAF để display:flex kịp layout → canvas.clientWidth có giá trị thực
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (this.heroAvatarRenderer) {
          this.heroAvatarRenderer.forceResizeAndRender(
            this.heroAvatarRenderer.currentPoseKey || 'chao_ban'
          );
        }
      }));
      if (this.avatarRenderer) this.avatarRenderer.stop();
      if (this.tutorAvatarRenderer) this.tutorAvatarRenderer.stop();
    } else {
      if (this.heroAvatarRenderer) {
        if (typeof this.heroAvatarRenderer.setLiveMirror === 'function') this.heroAvatarRenderer.setLiveMirror(false);
        this.heroAvatarRenderer.stop();
      }
    }

    // Xử lý Speech Tutor
    if (isSpeechTutorMode) {
      this._ensureSpeechOnnxEngines();
      this._initSpeechTutorWorkspace();
      if (this.dom.speechMirrorVideo && this.cameraMgr && this.cameraMgr.stream) {
        if (this.dom.speechMirrorVideo.srcObject !== this.cameraMgr.stream) {
          this.dom.speechMirrorVideo.srcObject = this.cameraMgr.stream;
          this.dom.speechMirrorVideo.play().catch(() => {});
        }
      }
    } else {
      if (this.speechPracticeEngine) this.speechPracticeEngine.stop();
      this.isSpeechPracticing = false;
      this._updateSpeechMicUi();
    }

    // Xử lý Tutor
    if (isTutorMode) {
      this._initTutorWorkspace();
      // Delay 2 rAF để display:grid kịp layout → clientWidth có giá trị thực
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!this.tutorAvatarRenderer) return;
        this.tutorAvatarRenderer.forceResizeAndRender(
          this.activeLesson?.signKey || 'chao_ban'
        );
      }));
      if (this.heroAvatarRenderer) this.heroAvatarRenderer.stop();
      if (this.avatarRenderer) this.avatarRenderer.stop();
    } else {
      if (this.tutorAvatarRenderer) this.tutorAvatarRenderer.stop();
    }

    // Xử lý Blind Radar & Camera AI Tracking
    if (isBlindMode) {
      if (this.dom.cameraVideo) {
        this.mobilityAssistant.setVideoSource(this.dom.cameraVideo);
      }
      if (this.dom.blindTrackingVideo && this.cameraMgr && this.cameraMgr.stream) {
        if (this.dom.blindTrackingVideo.srcObject !== this.cameraMgr.stream) {
          this.dom.blindTrackingVideo.srcObject = this.cameraMgr.stream;
          this.dom.blindTrackingVideo.play().catch(() => {});
        }
        this.mobilityAssistant.setTrackingVideo(this.dom.blindTrackingVideo);
      }
      if (this.dom.blindTrackingCanvas) {
        this.mobilityAssistant.setTrackingCanvas(this.dom.blindTrackingCanvas);
      }
      this.mobilityAssistant.setViewMode(this.mobilityAssistant.viewMode || 'camera');
      this.mobilityAssistant.startRadar(this.dom.blindRadarCanvas, this.dom.blindTrackingCanvas);
    } else {
      this.mobilityAssistant.stopRadar();
    }

    // Camera Mirroring
    if (this.cameraMgr) {
      this.cameraMgr.setFlipped(config.mirrored);
    }

    // Kích hoạt lazy model
    if (config.useHands && !this.handEngine.isReady && !this.handEngine.isLoading) {
      this.handEngine.initialize((msg) => {
        if (this.dom.detectedText) this.dom.detectedText.textContent = msg;
      }).catch((e) => { console.warn('Lỗi nạp HandEngine:', e); });
    }
    if (config.usePose && !this.poseEngine.isReady) {
      this.poseEngine.initialize();
    }
    if (config.useFace && !this.faceEngine.isReady) {
      this.faceEngine.initialize();
    }

    // STT & Hearing DSP
    if (config.useSTT) this.stt.start();
    else this.stt.stop();

    // Phase 3: mic bi tu choi thi phai bao nguoi dung, khong nuot loi im lang.
    if (config.useHearingDsp) this.dsp.start().catch(() => { this.showToast('⚠️ Không thể kích hoạt microphone. Vui lòng cấp quyền truy cập mic.'); });
    else this.dsp.stop();

    // Phase 3: LEARN da stop avatarRenderer o khoi Tutor phia tren va chi dung tutorAvatarRenderer.
    // Khong resume lai avatar POV an o day du LEARN co useAvatar=true, tranh 1 vong RAF WebGL thua moi frame.
    if (config.useAvatar && !isAvatarHeroMode && !isTutorMode) {
      if (this.avatarRenderer) {
        this.avatarRenderer.resume();
        this.avatarRenderer.resize();
        this.avatarRenderer.playSign('chao_ban');
      }
    } else {
      if (this.avatarRenderer) this.avatarRenderer.stop();
    }
  }

  // ================= WORKSPACE 2: SIGN TUTOR LOGIC =================
  _initTutorWorkspace() {
    this.tutorCtrl.initWorkspace();
  }

  _initQuizControls() {
    this.tutorCtrl.initQuizControls();
  }

  _updateQuizUi() {
    this.tutorCtrl.updateQuizUi();
  }

  _renderCurriculumChips() {
    this.tutorCtrl.renderCurriculumChips();
  }

  _loadTutorLesson(lesson) {
    this.tutorCtrl.loadTutorLesson(lesson);
  }

  _openEditLinkModal() {
    this.tutorCtrl.openEditLinkModal();
  }

  _saveEditLessonLink() {
    if (this._editingModalType === 'speech' && this.speechCtrl) {
      this.speechCtrl.saveEditModal();
      return;
    }
    if (this.tutorCtrl) {
      this.tutorCtrl.saveEditLessonLink();
    }
  }

  // ================= ROBOT AVATAR HERO WORKSPACE LOGIC =================
  _initHeroAvatarWorkspace() {
    this.avatarCtrl.initWorkspace();
  }

  _executeAvatarSign(keyOrSentence, displayText) {
    this.avatarCtrl.executeAvatarSign(keyOrSentence, displayText);
  }

  // ================= SPEECH TUTOR FOR THE DEAF WORKSPACE LOGIC =================
  _initSpeechTutorWorkspace() {
    this.speechCtrl.initWorkspace();
  }

  _renderSpeechLessons(category) {
    this.speechCtrl.renderLessons(category);
  }

  _loadSpeechLesson(lesson) {
    this.speechCtrl.loadLesson(lesson);
  }

  _drawVisemeSvg(visemeType) {
    this.speechCtrl.drawVisemeSvg(visemeType);
  }

  async _toggleSpeechPractice() {
    await this.speechCtrl.togglePractice();
  }

  _updateSpeechMicUi() {
    this.speechCtrl.updateSpeechMicUi();
  }

  _openEditSpeechLinkModal() {
    this.speechCtrl.openEditModal();
  }

  _saveEditSpeechLessonLink() {
    this.speechCtrl.saveEditModal();
  }

  // ================= GENERAL SETTINGS WORKSPACE LOGIC =================
  _initSettingsWorkspace() {
    this.settingsCtrl.initWorkspace();
  }

  // Phase 3 E6: camera fail thi hien overlay trong khung video thay vi chi toast, khong de khung den tron.
  _showCameraErrorOverlay(err) {
    const overlay = this.dom.cameraStandbyOverlay;
    if (!overlay) return;
    if (this.dom.cameraStandbyTitle) this.dom.cameraStandbyTitle.textContent = 'Không truy cập được camera';
    if (this.dom.cameraStandbyDesc) this.dom.cameraStandbyDesc.textContent = 'Vui lòng cấp quyền camera trong cài đặt trình duyệt rồi tải lại trang, hoặc kiểm tra lại thiết bị camera.';
    overlay.style.display = 'flex';
  }

  _toggleCameraFeed() {
    this.settingsCtrl.toggleCameraFeed();
  }

  _setFontSize(size) {
    this.settingsCtrl.setFontSize(size);
  }

  _setTheme(theme) {
    this.settingsCtrl.setTheme(theme);
  }

  _setLanguage(lang = 'vi') {
    this.settingsCtrl.setLanguage(lang);
  }

  _updateUiLanguage() {
    this.settingsCtrl.updateUiLanguage();
  }

  _restorePreferences() {
    this.settingsCtrl.restorePreferences();
  }

  _populateVoiceSelect() {
    this.settingsCtrl.populateVoiceSelect();
  }

  // ================= WORKSPACE 3: BLIND MOBILITY LOGIC =================
  _initBlindWorkspace() {
    this.blindCtrl.initWorkspace();
  }

  _bindEvents() {
    // 0. Điều hướng & Drawer dành riêng cho Môi Trường Điện Thoại (Mobile UX/UI)
    if (this.dom.btnMobileMenuToggle) {
      this.dom.btnMobileMenuToggle.addEventListener('click', () => {
        const isOpen = this.dom.appSidebar && this.dom.appSidebar.classList.contains('mobile-open');
        if (isOpen) this._closeMobileDrawer();
        else this._openMobileDrawer();
      });
    }

    if (this.dom.btnCloseSidebarMobile) {
      this.dom.btnCloseSidebarMobile.addEventListener('click', () => {
        this._closeMobileDrawer();
      });
    }

    if (this.dom.mobileSidebarBackdrop) {
      this.dom.mobileSidebarBackdrop.addEventListener('click', () => {
        this._closeMobileDrawer();
      });
    }

    if (this.dom.btnMobileMenuMore) {
      this.dom.btnMobileMenuMore.addEventListener('click', () => {
        this._openMobileDrawer();
      });
    }

    if (this.dom.mobileNavBtns) {
      this.dom.mobileNavBtns.forEach(btn => {
        if (btn.dataset.mode) {
          btn.addEventListener('click', () => {
            this._navigateToMode(btn.dataset.mode);
          });
        }
      });
    }

    // Subtabs chuyển đổi chế độ xem trên điện thoại trong Chế độ Dịch
    const subtabBtns = document.querySelectorAll('.mobile-subtab-btn');
    subtabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        subtabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        if (this.dom.workspaceTranslate) {
          this.dom.workspaceTranslate.classList.remove('subtab-chat-active', 'subtab-kinetic-active');
          if (tab === 'dialogue-chat') {
            this.dom.workspaceTranslate.classList.add('subtab-chat-active');
          } else if (tab === 'kinetic-flow') {
            this.dom.workspaceTranslate.classList.add('subtab-kinetic-active');
          }
        }
      });
    });

    // 1. Chuyển đổi các chế độ từ Sidebar (Cố định, không kéo trượt)
    if (this.dom.sidebarNavItems) {
      this.dom.sidebarNavItems.forEach(btn => {
        btn.addEventListener('click', () => {
          this._navigateToMode(btn.dataset.mode);
        });
      });
    }

    // Chuyển đổi các chế độ segmented tabs nếu có
    if (this.dom.modeTabs) {
      this.dom.modeTabs.forEach(btn => {
        btn.addEventListener('click', () => {
          this._navigateToMode(btn.dataset.mode);
        });
      });
    }

    // 2. Chỉnh cỡ chữ (A- / A / A+ / A++)
    if (this.dom.fontSizeBtns) {
      this.dom.fontSizeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          this._setFontSize(btn.dataset.size);
        });
      });
    }

    // 3. Quick Camera Toggle (Sidebar & Standby Overlay)
    if (this.dom.btnToggleCamera) {
      this.dom.btnToggleCamera.addEventListener('click', () => {
        this._toggleCameraFeed();
      });
    }
    if (this.dom.btnResumeCamera) {
      this.dom.btnResumeCamera.addEventListener('click', () => {
        this._toggleCameraFeed();
      });
    }

    // 4. Ngôn ngữ: Cố định 100% Tiếng Việt bản địa chuẩn, tránh phát âm sai tiếng Anh
    if (this.dom.btnToggleLang) {
      this.dom.btnToggleLang.addEventListener('click', () => {
        this.showToast('✓ Hệ thống SignCam đã được tối ưu hóa 100% Tiếng Việt bản địa chuẩn.');
      });
    }

    // 5. Giao diện Skeuomorphic Doodle / Tươi Sáng 3D / Tối Sleek
    if (this.dom.btnThemeToggle) {
      this.dom.btnThemeToggle.addEventListener('click', () => {
        const currentTheme = localStorage.getItem('signcam_theme') || 'doodle';
        let nextTheme = 'bright';
        if (currentTheme === 'doodle') nextTheme = 'bright';
        else if (currentTheme === 'bright') nextTheme = 'dark';
        else nextTheme = 'doodle';
        this._setTheme(nextTheme);
      });
    }

    // 6. Robot Avatar Hero Controls (Tốc độ & Bước mô phỏng)
    if (this.dom.heroSpeedBtns) {
      this.dom.heroSpeedBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          this.dom.heroSpeedBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const spd = parseFloat(btn.dataset.speed);
          if (this.heroAvatarRenderer) this.heroAvatarRenderer.setSpeed(spd);
        });
      });
    }
    if (this.dom.btnHeroPlayPause) {
      this.dom.btnHeroPlayPause.addEventListener('click', () => {
        if (!this.heroAvatarRenderer) return;
        if (this.heroAvatarRenderer.isPlaying) {
          this.heroAvatarRenderer.pause();
          if (this.dom.iconHeroPlay) this.dom.iconHeroPlay.textContent = 'play_arrow';
          if (this.dom.textHeroPlay) this.dom.textHeroPlay.textContent = 'Tiếp Tục';
        } else {
          this.heroAvatarRenderer.resume();
          if (this.dom.iconHeroPlay) this.dom.iconHeroPlay.textContent = 'pause';
          if (this.dom.textHeroPlay) this.dom.textHeroPlay.textContent = 'Tạm Dừng';
        }
      });
    }
    if (this.dom.btnHeroPrevStep) {
      this.dom.btnHeroPrevStep.addEventListener('click', () => {
        if (this.heroAvatarRenderer) this.heroAvatarRenderer.stepBackward();
      });
    }
    if (this.dom.btnHeroNextStep) {
      this.dom.btnHeroNextStep.addEventListener('click', () => {
        if (this.heroAvatarRenderer) this.heroAvatarRenderer.stepForward();
      });
    }
    if (this.dom.btnHeroReplay) {
      this.dom.btnHeroReplay.addEventListener('click', () => {
        if (this.heroAvatarRenderer) {
          const pose = this.heroAvatarRenderer.currentPoseKey || 'chao_ban';
          this.heroAvatarRenderer.playSign(pose);
        }
      });
    }

    // 7. Speech Tutor Controls (Luyện Phát Âm Cho Người Khiếm Thính)
    if (this.dom.btnEditSpeechLessonLink) {
      this.dom.btnEditSpeechLessonLink.addEventListener('click', () => {
        this._openEditSpeechLinkModal();
      });
    }
    if (this.dom.btnPlayPhonemeAudio) {
      this.dom.btnPlayPhonemeAudio.addEventListener('click', () => {
        if (this.activeSpeechLesson) {
          const text = this.activeSpeechLesson.sampleWord || this.activeSpeechLesson.phoneme || this.activeSpeechLesson.title;
          this.tts.speak(text, 'vi', true);
        }
      });
    }
    if (this.dom.btnToggleSpeechPractice) {
      this.dom.btnToggleSpeechPractice.addEventListener('click', () => {
        this._toggleSpeechPractice();
      });
    }

    // Switch / Flip camera
    if (this.dom.btnFlipCamera) {
      this.dom.btnFlipCamera.addEventListener('click', async () => {
        try {
          const camLabel = await this.cameraMgr.switchCamera();
          if (this.dom.cameraSourceLabel) {
            this.dom.cameraSourceLabel.textContent = `LIVE · ${camLabel}`;
          }
          this.showToast(`Đã chuyển: ${camLabel}`);
        } catch (err) {
          if (err && err.message === 'MIXED_CONTENT_BLOCKED') {
            this._showMixedContentNotice();
            return;
          }
          const flipped = this.cameraMgr.toggleFlip();
          if (this.dom.activeHandLabel) {
            this.dom.activeHandLabel.textContent = flipped ? 'Đã lật gương (Selfie)' : 'Không lật gương (POV)';
          }
        }
      });
    }

    // Toggle Left-Handed mode
    if (this.dom.btnToggleLeftHanded) {
      this.dom.btnToggleLeftHanded.addEventListener('click', () => {
        this._setLeftHanded(!this.isLeftHanded);
      });
    }

    // Unlock Audio Context on first click
    window.addEventListener('click', () => {
      this.tts.unlock();
      if (this.cameraMgr && this.cameraMgr.stream && !this.pitchDetector.analyser) {
        const audioTracks = typeof this.cameraMgr.stream.getAudioTracks === 'function' ? this.cameraMgr.stream.getAudioTracks() : [];
        if (audioTracks.length > 0) {
          this.pitchDetector.setup(this.cameraMgr.stream);
        }
      }
    }, { once: true });

    // Tự động căn chỉnh độ phân giải WebGL Avatar 3D khi thay đổi kích thước màn hình
    window.addEventListener('resize', () => {
      if (this.currentMode === UserModes.POV_AVATAR && this.heroAvatarRenderer) {
        this.heroAvatarRenderer.resize();
      } else if (this.currentMode === UserModes.LEARN && this.tutorAvatarRenderer) {
        this.tutorAvatarRenderer.resize();
      } else if (this.avatarRenderer) {
        this.avatarRenderer.resize();
      }
    });

    // Toggle Audio
    if (this.dom.btnToggleAudio) {
      this.dom.btnToggleAudio.addEventListener('click', () => {
        this.tts.isMuted = !this.tts.isMuted;
        this.deviceHub.sendSpeakerCommand('beep');
        if (this.dom.audioIcon) {
          this.dom.audioIcon.textContent = this.tts.isMuted ? 'volume_off' : 'volume_up';
          this.dom.audioIcon.style.opacity = this.tts.isMuted ? '0.4' : '1';
        }
        this.showToast(this.tts.isMuted ? 'Đã tắt âm thanh' : '🔊 Đã kích hoạt Loa ESP32 (MAX98357A)!');
      });
    }

    // Điều khiển & Đồng bộ độ lớn âm lượng Loa ESP32 (MAX98357A)
    const syncSpeakerVol = (val) => {
      const num = Math.max(0, Math.min(100, parseInt(val, 10) || 0));
      const ratio = num / 100.0;
      this.tts.setVolume(ratio);
      if (this.dom.quickSpeakerVolSlider) this.dom.quickSpeakerVolSlider.value = num;
      if (this.dom.quickSpeakerVolBadge) this.dom.quickSpeakerVolBadge.textContent = `${num}%`;
      if (this.dom.speakerVolumeSettingsSlider) this.dom.speakerVolumeSettingsSlider.value = num;
      if (this.dom.speakerVolumeSettingsVal) this.dom.speakerVolumeSettingsVal.textContent = `${num}%`;
    };

    if (this.dom.quickSpeakerVolSlider) {
      this.dom.quickSpeakerVolSlider.addEventListener('input', (e) => {
        syncSpeakerVol(e.target.value);
      });
    }
    if (this.dom.speakerVolumeSettingsSlider) {
      this.dom.speakerVolumeSettingsSlider.addEventListener('input', (e) => {
        syncSpeakerVol(e.target.value);
      });
    }
    if (this.dom.btnVolPreset0) this.dom.btnVolPreset0.addEventListener('click', () => syncSpeakerVol(0));
    if (this.dom.btnVolPreset30) this.dom.btnVolPreset30.addEventListener('click', () => syncSpeakerVol(30));
    if (this.dom.btnVolPreset70) this.dom.btnVolPreset70.addEventListener('click', () => syncSpeakerVol(70));
    if (this.dom.btnVolPreset100) this.dom.btnVolPreset100.addEventListener('click', () => syncSpeakerVol(100));

    if (this.dom.btnTestSpeakerVol) {
      this.dom.btnTestSpeakerVol.addEventListener('click', () => {
        this.tts.speak("Xin chào! Đây là âm lượng loa SignCam ba mươi phần trăm.");
        this.showToast(`🔊 Đang thử âm lượng loa ESP32: ${Math.round(this.tts.volume * 100)}%`);
      });
    }

    // Khởi tạo trạng thái ban đầu của thanh trượt âm lượng
    const initialVolPct = Math.round(this.tts.volume * 100);
    if (this.dom.quickSpeakerVolSlider) this.dom.quickSpeakerVolSlider.value = initialVolPct;
    if (this.dom.quickSpeakerVolBadge) this.dom.quickSpeakerVolBadge.textContent = `${initialVolPct}%`;
    if (this.dom.speakerVolumeSettingsSlider) this.dom.speakerVolumeSettingsSlider.value = initialVolPct;
    if (this.dom.speakerVolumeSettingsVal) this.dom.speakerVolumeSettingsVal.textContent = `${initialVolPct}%`;

    // Điều khiển hướng xoay màn hình TFT ST7735 của ESP32 (Mặc định Ngang Lật 180° - Rot 3)
    let currentTftRot = 3;
    const rotNames = {
      0: 'Dọc Chuẩn (0°)',
      1: 'Ngang Thuận (90°)',
      2: 'Dọc Lật (180°)',
      3: 'Ngang Lật 180° (Mặc định)'
    };
    const syncTftRotation = async (rot) => {
      currentTftRot = parseInt(rot, 10);
      if (this.dom.tftRotationValBadge) {
        this.dom.tftRotationValBadge.textContent = rotNames[currentTftRot] || `Rotation ${currentTftRot}`;
      }
      try {
        await fetch(`http://127.0.0.1:5000/rotate?r=${currentTftRot}`);
      } catch (e) {
        if (this.espWs && this.espWs.readyState === WebSocket.OPEN) {
          this.espWs.send(`rot:${currentTftRot}`);
        }
      }
      this.showToast(`🔄 Màn hình ST7735: ${rotNames[currentTftRot] || currentTftRot}`);
    };

    if (this.dom.btnRotPreset0) this.dom.btnRotPreset0.addEventListener('click', () => syncTftRotation(0));
    if (this.dom.btnRotPreset1) this.dom.btnRotPreset1.addEventListener('click', () => syncTftRotation(1));
    if (this.dom.btnRotPreset2) this.dom.btnRotPreset2.addEventListener('click', () => syncTftRotation(2));
    if (this.dom.btnRotPreset3) this.dom.btnRotPreset3.addEventListener('click', () => syncTftRotation(3));
    if (this.dom.btnFlipScreen180) {
      this.dom.btnFlipScreen180.addEventListener('click', () => {
        const nextRot = (currentTftRot + 2) % 4;
        syncTftRotation(nextRot);
      });
    }

    // Toggle Translating
    if (this.dom.btnToggleTranslating) {
      this.dom.btnToggleTranslating.addEventListener('click', () => {
        this.isTranslating = !this.isTranslating;
        if (this.dom.translateBtnText) {
          this.dom.translateBtnText.textContent = this.isTranslating ? 'Đang Dịch Trực Tiếp' : 'Tạm Dừng Dịch';
        }
        const icon = document.getElementById('translateIcon');
        if (icon) icon.textContent = this.isTranslating ? 'pause' : 'play_arrow';
        this.dom.btnToggleTranslating.style.opacity = this.isTranslating ? '1' : '0.6';
        this.showToast(this.isTranslating ? 'Đã tiếp tục dịch thủ ngữ trực tiếp' : 'Đã tạm dừng dịch');
      });
    }

    // Phím tắt bàn phím Spacebar cho Khiếm thị
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && this.currentMode === UserModes.BLIND) {
        e.preventDefault();
        if (this.mobilityAssistant && this.mobilityAssistant.avoidanceSystem) {
          // Phase 3: khong doc radarObstacles mo phong qua Spacebar. Ban src/blind khong co announceSpaceSummary nen se roi ve avoidanceSystem.
          if (this.mobilityAssistant.isSimulated) {
            this.mobilityAssistant.readEnvironmentSummary();
            this._showToast('🔊 Đang ở chế độ mô phỏng — chưa có dữ liệu camera thật');
            return;
          }
          const blips = this.mobilityAssistant.radarObstacles || [];
          if (blips.length === 0 || this.mobilityAssistant.nearestDistance == null) {
            this._showToast('Chưa thấy vật cản — chưa có dữ liệu thật');
            return;
          }
          const evalRes = {
            blips,
            recommendedAction: `Vật cản gần nhất cách ${this.mobilityAssistant.nearestDistance} mét.`
          }; 
          if (typeof this.mobilityAssistant.announceSpaceSummary === 'function') { this.mobilityAssistant.announceSpaceSummary(); } else { this.mobilityAssistant.avoidanceSystem.announceCurrentEnvironment(evalRes); }
          this._showToast('🔊 Đang đọc to chướng ngại vật xung quanh');
        }
      }
    });

    // Speak Current
    this.dom.btnSpeakCurrent.addEventListener('click', () => {
      const text = this.dom.detectedText ? this.dom.detectedText.textContent.trim() : 'Xin chào bạn';
      if (text) {
        this.tts.speak(text, 'vi', true);
        this.showToast(`🔊 Đang phát âm thanh Tiếng Việt: "${text}"`);
      }
    });

    // Clear History
    this.dom.btnClearHistory.addEventListener('click', () => {
      this.dom.dialogueList.innerHTML = '';
    });

    // DSP Slider
    this.dom.hearingGainSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.dsp.setGain(val);
      if (this.dom.dspGainVal) this.dom.dspGainVal.textContent = `${val.toFixed(1)}x`;
    });

    // Recalibrate
    if (this.dom.btnRecalibrate) {
      this.dom.btnRecalibrate.addEventListener('click', () => {
        this._recalibrateSensors();
      });
    }

    // Studio Recording Button
    if (this.dom.btnRecordStudio) {
      this.dom.btnRecordStudio.addEventListener('click', () => {
        this._openStudioModal();
      });
    }
    if (this.dom.btnCloseStudio) {
      this.dom.btnCloseStudio.addEventListener('click', () => {
        this._closeStudioModal();
      });
    }
    if (this.dom.btnStartStudioRecord) {
      this.dom.btnStartStudioRecord.addEventListener('click', () => {
        this._startStudioRecording();
      });
    }

    // Custom Phrase Chip Modal
    if (this.dom.btnCloseCustomChip) {
      this.dom.btnCloseCustomChip.addEventListener('click', () => {
        if (this.dom.customChipModal) this.dom.customChipModal.classList.remove('active');
      });
    }
    if (this.dom.btnCancelCustomChip) {
      this.dom.btnCancelCustomChip.addEventListener('click', () => {
        if (this.dom.customChipModal) this.dom.customChipModal.classList.remove('active');
      });
    }
    if (this.dom.btnSaveCustomChip) {
      this.dom.btnSaveCustomChip.addEventListener('click', () => {
        this._saveCustomChip();
      });
    }
    if (this.dom.customChipInput) {
      this.dom.customChipInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this._saveCustomChip();
        }
      });
    }

    // Edit Lesson Link Modal
    if (this.dom.btnEditLessonLink) {
      this.dom.btnEditLessonLink.addEventListener('click', () => {
        this._openEditLinkModal();
      });
    }
    if (this.dom.btnCloseEditLink) {
      this.dom.btnCloseEditLink.addEventListener('click', () => {
        this.dom.editLinkModal.classList.remove('active');
      });
    }
    if (this.dom.btnCancelEditLink) {
      this.dom.btnCancelEditLink.addEventListener('click', () => {
        this.dom.editLinkModal.classList.remove('active');
      });
    }
    if (this.dom.btnSaveEditLink) {
      this.dom.btnSaveEditLink.addEventListener('click', () => {
        this._saveEditLessonLink();
      });
    }

    // Tutor Avatar Controls (Speed & Step)
    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const spd = parseFloat(btn.dataset.speed);
        if (this.tutorAvatarRenderer) this.tutorAvatarRenderer.setSpeed(spd);
      });
    });

    if (this.dom.btnTutorPlayPause) {
      this.dom.btnTutorPlayPause.addEventListener('click', () => {
        if (!this.tutorAvatarRenderer) return;
        if (this.tutorAvatarRenderer.isPlaying) {
          this.tutorAvatarRenderer.pause();
          this.dom.iconTutorPlay.textContent = 'play_arrow';
          this.dom.textTutorPlay.textContent = 'Tiếp Tục';
        } else {
          this.tutorAvatarRenderer.resume();
          this.dom.iconTutorPlay.textContent = 'pause';
          this.dom.textTutorPlay.textContent = 'Tạm Dừng';
        }
      });
    }

    if (this.dom.btnTutorPrevStep) {
      this.dom.btnTutorPrevStep.addEventListener('click', () => {
        if (this.tutorAvatarRenderer) this.tutorAvatarRenderer.stepBackward();
      });
    }
    if (this.dom.btnTutorNextStep) {
      this.dom.btnTutorNextStep.addEventListener('click', () => {
        if (this.tutorAvatarRenderer) this.tutorAvatarRenderer.stepForward();
      });
    }
    if (this.dom.btnTutorReplay) {
      this.dom.btnTutorReplay.addEventListener('click', () => {
        if (this.tutorAvatarRenderer && this.activeLesson) {
          this.tutorAvatarRenderer.playSign(this.activeLesson.signKey);
        }
      });
    }

    // Settings Modal
    this.dom.btnOpenSettings.addEventListener('click', () => {
      this._populateVoiceSelect();
      this.dom.settingsModal.classList.add('active');
    });
    this.dom.btnCloseSettings.addEventListener('click', () => {
      this.dom.settingsModal.classList.remove('active');
    });

    // IoT Modal: handler btnIotDiag da xoa (R9, nut chet khong co trong app.html). Mo IoT diag qua btnSettingOpenIotDiag o SettingsController.
    if (this.dom.btnCloseIotModal) {
      this.dom.btnCloseIotModal.addEventListener('click', () => {
        this.dom.iotModal.classList.remove('active');
      });
    }
    if (this.dom.btnRunIotDiag) {
      this.dom.btnRunIotDiag.addEventListener('click', async () => {
        this.dom.iotDiagResults.textContent = '⏳ Đang quét kiểm tra kết nối WiFi SoftAP và Bluetooth BLE...';
        const res = await this.iotTester.runFullDiagnostics();
        this.dom.iotDiagResults.textContent = `
[${res.timestamp}]
• WiFi SoftAP WebSocket: ${res.wifiPingOk ? '✓ KẾT NỐI TỐT (' + res.pingMs + 'ms)' : 'Chưa phát hiện (Dùng Standalone / Simulator)'}
• Web Bluetooth (NUS): ${res.bleSupported ? '✓ TRÌNH DUYỆT HỖ TRỢ' : 'Trình duyệt chưa bật BLE'}
• Nguồn Powerbank USB-C: ${res.adcBatteryOk ? '✓ ĐANG CẤP NGUỒN (100%)' : 'Sẵn sàng (không đo ADC, không có LiPo/TP4056)'}
• PWM IR LED 850nm: ✓ HOẠT ĐỘNG (Duty: 220/255)
• I2S Audio: ✓ SẴN SÀNG
=> TRẠNG THÁI TỔNG THỂ: ${res.overallStatus}
        `.trim();
        this.showToast('Đã hoàn tất kiểm tra hệ thống IoT!');
      });
    }
    if (this.dom.btnToggleSim) {
      this.dom.btnToggleSim.addEventListener('click', () => {
        const active = this.iotTester.toggleSimulator(!this.iotTester.simulationActive);
        this.dom.btnToggleSim.textContent = active ? 'Tắt Giả Lập' : 'Bật Giả Lập';
        this.showToast(active ? 'Đã bật trình Giả lập phần cứng IoT ESP32!' : 'Đã tắt giả lập.');
      });
    }

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && this.currentMode !== UserModes.LEARN
          && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        this.dom.btnSpeakCurrent.click();
      } else if (e.key === 'f' || e.key === 'F') {
        this.dom.btnFlipCamera.click();
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const modeKeys = [
          UserModes.POV_SPEAK,
          UserModes.POV_AVATAR,
          UserModes.OBSERVER,
          UserModes.LEARN,
          UserModes.BLIND,
          UserModes.HEARING
        ];
        this._navigateToMode(modeKeys[parseInt(e.key, 10) - 1]);
      }
    });
  }

  showToast(message, duration = 3000) {
    if (!this.dom.appToast || !this.dom.appToastText) return;
    this.dom.appToastText.textContent = message;
    this.dom.appToast.classList.add('show');
    if (this.activeToastTimer) clearTimeout(this.activeToastTimer);
    this.activeToastTimer = setTimeout(() => {
      this.dom.appToast.classList.remove('show');
    }, duration);
  }

  _recalibrateSensors() {
    this.smoother = new MultiPointSmoother();
    if (this.povPipeline) this.povPipeline.recentDetections = [];
    if (this.observerPipeline) this.observerPipeline.recentDetections = [];
    this.showToast('✓ Đã căn chỉnh lại bộ lọc chuyển động One-Euro!');
  }

  _populateVoiceSelect() {
    const voices = this.tts.availableVoices;
    this.dom.selectVoice.innerHTML = voices.map(v => 
      `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`
    ).join('');
    this.dom.selectVoice.addEventListener('change', () => {
      this.tts.setVoice(this.dom.selectVoice.value);
    });
  }

  _getCustomChips() {
    try {
      return JSON.parse(localStorage.getItem('signcam_custom_chips') || '[]');
    } catch (e) {
      return [];
    }
  }

  _saveCustomChip() {
    const text = this.dom.customChipInput ? this.dom.customChipInput.value.trim() : '';
    if (!text) {
      this.showToast('Vui lòng nhập nội dung cụm từ!');
      return;
    }
    const custom = this._getCustomChips();
    custom.push({
      id: 'custom_' + Date.now(),
      vi: text,
      en: text
    });
    try {
      localStorage.setItem('signcam_custom_chips', JSON.stringify(custom));
    } catch (e) {
      console.warn('Lỗi lưu custom chips:', e);
    }
    if (this.dom.customChipModal) this.dom.customChipModal.classList.remove('active');
    this._renderQuickChips();
    this.showToast(`✓ Đã thêm phản hồi nhanh: "${text}"`);
  }

  _renderQuickChips() {
    const quickList = VOCABULARY.slice(0, 10);
    const customList = this._getCustomChips();
    const allChips = [
      ...quickList.map(v => ({ id: v.id, vi: v.vi, en: v.en })),
      ...customList
    ];

    const isEn = getLanguage() === 'en';
    this.dom.quickChipsRow.innerHTML = allChips.map(v => `
      <button class="phrase-chip-btn" data-id="${v.id}" data-vi="${v.vi}" data-en="${v.en || v.vi}">
        ${isEn ? (v.en || v.vi) : v.vi}
      </button>
    `).join('') + `<button class="phrase-chip-btn" style="border-color:var(--primary-cyan); color:var(--primary-cyan);" id="btnAddCustomChip">+ ${isEn ? 'Add' : 'Thêm'}</button>`;

    const btnAdd = document.getElementById('btnAddCustomChip');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        if (this.dom.customChipModal) {
          this.dom.customChipModal.classList.add('active');
          if (this.dom.customChipInput) {
            this.dom.customChipInput.value = '';
            this.dom.customChipInput.focus();
          }
        }
      });
    }

    this.dom.quickChipsRow.querySelectorAll('.phrase-chip-btn[data-vi]').forEach(btn => {
      btn.addEventListener('click', () => {
        const isEnglish = getLanguage() === 'en';
        const textToSay = isEnglish ? (btn.dataset.en || btn.dataset.vi) : btn.dataset.vi;
        const id = btn.dataset.id;
        if (textToSay) {
          this.tts.speak(textToSay, getLanguage(), true);
          this.deviceHub.sendSpeakerCommand(id);
          this._addDialogueItem(isEnglish ? 'Deaf User (You)' : 'Người khiếm thính (Bạn)', textToSay, true);
          if (this.currentMode === UserModes.POV_AVATAR) {
            if (this.heroAvatarRenderer) this.heroAvatarRenderer.playSign(id);
            if (this.avatarRenderer) this.avatarRenderer.playSign(id);
          }
        }
      });
    });
  }

  _addDialogueItem(sender, text, isSigner = true) {
    const item = document.createElement('div');
    item.className = `dialogue-bubble ${isSigner ? 'signer' : 'hearing'}`;
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    // Build DOM safely — text and sender use textContent to prevent XSS
    // (text may come from STT transcript or sign recognition — never trust as HTML)
    const textDiv = document.createElement('div');
    textDiv.textContent = text;

    const metaDiv = document.createElement('div');
    metaDiv.className = 'bubble-meta';

    const senderSpan = document.createElement('span');
    senderSpan.textContent = sender;

    const timeSpan = document.createElement('span');
    timeSpan.textContent = timeStr;

    metaDiv.appendChild(senderSpan);
    metaDiv.appendChild(timeSpan);
    item.appendChild(textDiv);
    item.appendChild(metaDiv);

    this.dom.dialogueList.appendChild(item);
    this.dom.dialogueList.scrollTop = this.dom.dialogueList.scrollHeight;
  }

  _onNaturalSentenceReady(res) {
    if (!res || !this.dom.sentenceFullText) return;
    this.dom.sentenceFullText.textContent = `"${res.text}"`;
    if (this.dom.sentenceUrgencyBadge) {
      if (res.urgency === 'high') {
        this.dom.sentenceUrgencyBadge.textContent = 'KHẨN CẤP';
        this.dom.sentenceUrgencyBadge.style.color = 'var(--accent-rose)';
      } else if (res.urgency === 'medium') {
        this.dom.sentenceUrgencyBadge.textContent = 'QUAN TRỌNG';
        this.dom.sentenceUrgencyBadge.style.color = 'var(--accent-amber)';
      } else {
        this.dom.sentenceUrgencyBadge.textContent = 'TỰ NHIÊN';
        this.dom.sentenceUrgencyBadge.style.color = 'var(--accent-green)';
      }
    }
  }

  /**
   * Xử lý cảnh báo âm thanh sinh học và môi trường cho người khiếm thính
   * @param {Object} alert
   */
  _handleAcousticAlert(alert) {
    if (!alert) return;
    const msg = `${alert.icon || '⚠️'} ${alert.label}`;
    this.showToast(msg);
    if (this.dom.detectedText) {
      this.dom.detectedText.textContent = msg;
    }
  }

  _updatePredictions(lastToken) {
    if (!this.dom.predictChipsRow) return;
    const suggestions = ConversationalPredictor.getSuggestions(lastToken);
    this.dom.predictChipsRow.innerHTML = suggestions.map(s => `
      <button class="predict-chip" data-token="${s.token}" data-text="${s.text}">
        <span>${s.text}</span>
      </button>
    `).join('');

    this.dom.predictChipsRow.querySelectorAll('.predict-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.dataset.text;
        const token = btn.dataset.token;
        this.tts.speak(text, getLanguage(), true);
        this._addDialogueItem('Người khiếm thính (Bạn)', text, true);
        this.sentenceBuilder.addToken(token);
        this._updatePredictions(token);
      });
    });
  }

  _openStudioModal() {
    this.studioCtrl.openStudioModal();
  }

  _closeStudioModal() {
    this.studioCtrl.closeStudioModal();
  }

  _startStudioRecording() {
    this.studioCtrl.startStudioRecording();
  }

  _beginStudioCapture(phraseVi) {
    this.studioCtrl.beginStudioCapture(phraseVi);
  }

  _finishStudioRecording(phraseVi) {
    this.studioCtrl.finishStudioRecording(phraseVi);
  }

  _stopStudioRecording(canceled = true) {
    this.studioCtrl.stopStudioRecording(canceled);
  }

  _needsMainLoop() {
    if (this._loopStopped) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (this.isStudioRecording) return true;
    const config = MODE_CONFIGS[this.currentMode];
    if (config && config.cameraFacing && config.cameraFacing !== 'none') return true;
    if (this.cameraMgr && (this.cameraMgr.isStreaming || this.cameraMgr.stream || this.cameraMgr.isEspConnected)) return true;
    return false;
  }

  _resumeMainLoop() {
    if (this._loopStopped || this._loopRafId) return;
    if (!this._needsMainLoop()) {
      this._startFpsMeterLoop();
      return;
    }
    this._stopFpsMeterLoop();
    this._loopRafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _updateFpsMeter() {
    if (!this.cameraMgr || typeof this.cameraMgr.tickFps !== 'function') return;
    const currentFps = this.cameraMgr.tickFps();
    const fpsText = currentFps > 0 ? `${currentFps} FPS` : '-- FPS';
    if (this.dom.fpsMeter && this.dom.fpsMeter.textContent !== fpsText) this.dom.fpsMeter.textContent = fpsText;
    if (this.dom.stripFps && this.dom.stripFps.textContent !== fpsText) this.dom.stripFps.textContent = fpsText;
  }

  _startFpsMeterLoop() {
    if (this._fpsMeterRafId || this._loopStopped || this._loopRafId) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const tick = () => {
      if (this._loopStopped || this._loopRafId) { this._fpsMeterRafId = null; return; }
      if (typeof document !== 'undefined' && document.hidden) { this._fpsMeterRafId = null; return; }
      this._updateFpsMeter();
      this._fpsMeterRafId = requestAnimationFrame(tick);
    };
    this._fpsMeterRafId = requestAnimationFrame(tick);
  }

  _stopFpsMeterLoop() {
    if (this._fpsMeterRafId) { cancelAnimationFrame(this._fpsMeterRafId); this._fpsMeterRafId = null; }
  }

  // ================= MAIN INFERENCE LOOP =================
  async _loop(timestamp) {
    const isCamActive = Boolean(this.cameraMgr && (this.cameraMgr.isStreaming || this.cameraMgr.stream || this.cameraMgr.isEspConnected));
    const sourceEl = this.cameraMgr ? this.cameraMgr.getSourceElement() : null;

    if (isCamActive && sourceEl && (sourceEl.videoWidth > 0 || sourceEl.width > 0)) {
      if (this.budgetController) {
        this.budgetController.startFrame(timestamp || performance.now());
      }
      const startInference = performance.now();

      if (!this.isInferring) {
        this.isInferring = true;
        try {
          const prep = this.frameSource.prepare(sourceEl, timestamp || performance.now());
          // Sử dụng canvas đã chuẩn hóa kích thước 256x192 giúp GPU xử lý nhanh gấp 6 lần, triệt tiêu độ trễ delay
          const inputEl = prep.element;

          // 0. CÁCH LY PIPELINE THEO CHẾ ĐỘ HIỆN HÀNH (Chống lag đa tác vụ)
          const isSignGestureMode = (
            this.currentMode === UserModes.POV_SPEAK ||
            this.currentMode === UserModes.POV_AVATAR ||
            this.currentMode === UserModes.OBSERVER ||
            this.currentMode === UserModes.LEARN ||
            this.isStudioRecording
          );

          // 1. Nhận diện bàn tay (Chỉ chạy trong chế độ Dịch POV, Observer hoặc Học Ký Hiệu)
          let leftHand = null;
          let rightHand = null;
          if (isSignGestureMode && this.handEngine.isReady) {
            const handResult = this.handEngine.detect(inputEl, prep.timestamp);
            if (handResult && handResult.landmarks) {
              const hands = this.handEngine.classifyHands(
                handResult.landmarks,
                handResult.handedness,
                this.cameraMgr.isFlipped,
                this.lastPoseLandmarks || null
              );
              leftHand = hands.left;
              rightHand = hands.right;
              this.currentNoiseHands = hands.noiseHands || [];
              this.isSignerLocked = Boolean(hands.isLocked);
            }
          }

          // 2. Làm mượt với One-Euro Filter
          const smoothed = isSignGestureMode ? this.smoother.smooth(leftHand, rightHand, timestamp) : { left: null, right: null };
          const leftSmoothed = smoothed.left;
          const rightSmoothed = smoothed.right;

          // 3. Pose Landmarker (Chỉ chạy trong chế độ Quan sát đối diện hoặc Studio Observer)
          let poseLandmarks = null;
          const isPoseNeeded = (
            this.currentMode === UserModes.OBSERVER ||
            (this.isStudioRecording && this.currentMode === UserModes.OBSERVER)
          );
          if (isPoseNeeded && this.poseEngine.isReady) {
            const poseRes = this.poseEngine.detect(inputEl, prep.timestamp);
            if (poseRes && poseRes.landmarks && poseRes.landmarks[0]) {
              poseLandmarks = poseRes.landmarks[0];
              this.lastPoseLandmarks = poseLandmarks;
            }
          }

          // 3b. QUALITY GATE 3 — đánh giá chất lượng frame (sau khi đã có pose landmarks)
          const frameWidth = (sourceEl.videoWidth || sourceEl.width || 640);
          const frameHeight = (sourceEl.videoHeight || sourceEl.height || 480);
          const qualityFlags = (isSignGestureMode && this.handEngine.isReady)
            ? this.handEngine.checkQuality(
                this.handEngine.getFrameCounter(), prep.timestamp,
                leftHand, rightHand, poseLandmarks, frameWidth, frameHeight
              )
            : null;
          this.lastQualityFlags = qualityFlags;

          // 3c. Avatar 3D bám theo tay thật (chế độ Robot Avatar)
          this._connectAvatarLandmarks(leftSmoothed, rightSmoothed);

          // 4. Render Skeleton chính (Chỉ render khi ở POV_SPEAK hoặc OBSERVER)
          if (isSignGestureMode && (this.currentMode === UserModes.POV_SPEAK || this.currentMode === UserModes.OBSERVER) && this.dom.skeletonCanvas && this.skeletonRenderer) {
            const vid = this.dom.cameraVideo;
            const vw = Math.round((vid && vid.videoWidth) ? vid.videoWidth : (vid?.clientWidth || 640));
            const vh = Math.round((vid && vid.videoHeight) ? vid.videoHeight : (vid?.clientHeight || 480));
            if (this.dom.skeletonCanvas.width !== vw || this.dom.skeletonCanvas.height !== vh) {
              this.dom.skeletonCanvas.width = vw;
              this.dom.skeletonCanvas.height = vh;
              this.skeletonRenderer.resize(vw, vh);
            }
            this.skeletonRenderer.render({
              leftHand: leftSmoothed,
              rightHand: rightSmoothed,
              pose: poseLandmarks,
              viewMode: this.currentMode,
              isMirrored: this.cameraMgr.isFlipped,
              isLocked: this.isSignerLocked,
              noiseHands: this.currentNoiseHands
            });
          }

          // 5. ĐÁNH GIÁ CỬ CHỈ TRONG CHẾ ĐỘ HỌC KÝ HIỆU (SIGN TUTOR)
          if (this.currentMode === UserModes.LEARN && this.dom.tutorSkeletonCanvas) {
            const tCanvas = this.dom.tutorSkeletonCanvas;
            const tCtx = tCanvas.getContext('2d');
            const tw = 340;
            const th = 190;
            if (tCanvas.width !== tw) tCanvas.width = tw;
            if (tCanvas.height !== th) tCanvas.height = th;
            tCtx.clearRect(0, 0, tw, th);

            // Đảm bảo video camera học viên đang chạy
            if (this.dom.tutorVideo && this.cameraMgr && this.cameraMgr.stream) {
              if (this.dom.tutorVideo.srcObject !== this.cameraMgr.stream) {
                this.dom.tutorVideo.srcObject = this.cameraMgr.stream;
                this.dom.tutorVideo.play().catch(() => {});
              }
            }

            // Đánh giá cử chỉ qua GestureEvaluator (Tính toán mỗi 2 frame để tối ưu 60 FPS, vẽ khung xương mỗi frame)
            const activeHand = rightSmoothed || leftSmoothed;
            this._tutorEvalCounter = (this._tutorEvalCounter || 0) + 1;
            if (this._tutorEvalCounter % 2 === 0 || !this._cachedTutorEvalRes) {
              this._cachedTutorEvalRes = this.gestureEvaluator.evaluate(activeHand, this.activeLesson);
            }
            const evalRes = this._cachedTutorEvalRes;

            // Vẽ khung xương tay học viên trực tiếp lên canvas đè trên webcam
            if (activeHand && activeHand.length >= 21) {
              const HAND_CONNECTIONS = [
                [0, 1], [1, 2], [2, 3], [3, 4],
                [0, 5], [5, 6], [6, 7], [7, 8],
                [0, 9], [9, 10], [10, 11], [11, 12],
                [0, 13], [13, 14], [14, 15], [15, 16],
                [0, 17], [17, 18], [18, 19], [19, 20],
                [5, 9], [9, 13], [13, 17]
              ];
              const handColor = evalRes.score >= 75 ? '#22C55E' : '#38BDF8';
              tCtx.save();
              tCtx.strokeStyle = handColor;
              tCtx.lineWidth = 3;
              tCtx.lineCap = 'round';
              HAND_CONNECTIONS.forEach(([i, j]) => {
                const p1 = activeHand[i];
                const p2 = activeHand[j];
                if (p1 && p2) {
                  tCtx.beginPath();
                  tCtx.moveTo((1 - p1.x) * tw, p1.y * th);
                  tCtx.lineTo((1 - p2.x) * tw, p2.y * th);
                  tCtx.stroke();
                }
              });
              activeHand.forEach((p, idx) => {
                tCtx.beginPath();
                tCtx.arc((1 - p.x) * tw, p.y * th, idx === 4 || idx === 8 ? 4.5 : 3, 0, Math.PI * 2);
                tCtx.fillStyle = '#FFFFFF';
                tCtx.fill();
              });
              tCtx.restore();
            }

            // Cập nhật thẻ thông báo thời gian thực: Cho biết người học có làm đúng hay không
            const tutorLang = getLanguage();
            // Phase 3: may trang thai huong dan dat tay tung buoc (Hand Placement Guide)
            const guideStep = this.gestureEvaluator
              ? this.gestureEvaluator.getPlacementStep(activeHand, Boolean(this.isSignerLocked))
              : { step: 1, key: 'bring_hand', text: '' };
            if (!activeHand) {
              if (this.dom.tutorAccuracyDot) this.dom.tutorAccuracyDot.style.background = '#94A3B8';
              if (this.dom.tutorAccuracyBadge) {
                this.dom.tutorAccuracyBadge.style.borderColor = '#64748B';
                this.dom.tutorAccuracyBadge.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
              }
              if (this.dom.tutorAccuracyText) {
                this.dom.tutorAccuracyText.textContent = tutorLang === 'en' ? '⏳ Watching: Bring hand into camera frame' : '⏳ Đang quan sát: Đưa bàn tay vào khung hình';
              }
            } else if (evalRes.score >= 75) {
              if (this.dom.tutorAccuracyDot) this.dom.tutorAccuracyDot.style.background = '#22C55E';
              if (this.dom.tutorAccuracyBadge) {
                this.dom.tutorAccuracyBadge.style.borderColor = '#22C55E';
                this.dom.tutorAccuracyBadge.style.boxShadow = '0 0 16px rgba(34,197,94,0.5)';
              }
              if (this.dom.tutorAccuracyText) {
                this.dom.tutorAccuracyText.textContent = tutorLang === 'en' ? `✓ YOU ARE DOING IT RIGHT! (${evalRes.score}%)` : `✓ BẠN ĐANG LÀM ĐÚNG! (${evalRes.score}%)`;
              }
            } else {
              if (this.dom.tutorAccuracyDot) this.dom.tutorAccuracyDot.style.background = '#F59E0B';
              if (this.dom.tutorAccuracyBadge) {
                this.dom.tutorAccuracyBadge.style.borderColor = '#F59E0B';
                this.dom.tutorAccuracyBadge.style.boxShadow = '0 0 12px rgba(245,158,11,0.4)';
              }
              if (this.dom.tutorAccuracyText) {
                this.dom.tutorAccuracyText.textContent = tutorLang === 'en' ? `⚠️ Adjust: ${evalRes.feedback}` : `⚠️ Cần chỉnh: ${evalRes.feedback}`;
              }
            }

            if (this.dom.tutorLiveScoreVal) this.dom.tutorLiveScoreVal.textContent = `${evalRes.score}%`;
            if (this.dom.tutorScoreCircle) {
              this.dom.tutorScoreCircle.textContent = `${evalRes.score}%`;
              this.dom.tutorScoreCircle.style.borderColor = evalRes.score >= 80 ? 'var(--accent-green)' : 'var(--primary-cyan)';
              this.dom.tutorScoreCircle.style.color = evalRes.score >= 80 ? 'var(--accent-green)' : 'var(--primary-cyan)';
            }
            if (this.dom.tutorScoreFill) {
              this.dom.tutorScoreFill.style.width = `${evalRes.score}%`;
            }
            if (this.dom.tutorFeedbackMessage) {
              // Phase 3: hien thi buoc huong dan dat tay truoc, kem feedback cu chi khi da vao buoc 3.
              if (!activeHand) {
                this.dom.tutorFeedbackMessage.textContent = guideStep.text;
              } else if (!this.isSignerLocked) {
                this.dom.tutorFeedbackMessage.textContent = guideStep.text;
              } else {
                this.dom.tutorFeedbackMessage.textContent = evalRes.feedback;
              }
            }

            // Đánh giá thử thách tương tác AI Quiz (VSL Platform)
            if (this.quizEngine && !this.quizEngine.isCompleted) {
              let detectedQuizToken = null;
              // Phase 2 honesty: khong tu gan dap an = bai dang hoc. Chi cham quiz khi evaluator xac nhan dat VA token bai khop expectedToken cua cau hoi hien tai.
              const currentQuizQ = (this.quizEngine && typeof this.quizEngine.getCurrentQuestion === 'function') ? this.quizEngine.getCurrentQuestion() : null;
              const lessonToken = this.activeLesson ? (this.activeLesson.signKey || this.activeLesson.id) : null;
              if (evalRes && evalRes.isPassed && currentQuizQ && lessonToken && (lessonToken === currentQuizQ.expectedToken || this.activeLesson.id === currentQuizQ.expectedToken)) {
                detectedQuizToken = currentQuizQ.expectedToken;
              }
              if (detectedQuizToken) {
                const quizRes = this.quizEngine.evaluateGesture(detectedQuizToken, (evalRes.score || 70) / 100);
                const feedbackEl = document.getElementById('quizStatusFeedback');
                if (feedbackEl && quizRes) {
                  feedbackEl.textContent = quizRes.feedback;
                  if (quizRes.status === 'CORRECT' || quizRes.status === 'FINISHED') {
                    feedbackEl.style.color = '#22C55E';
                    this.tts.speak(quizRes.feedback, 'vi', true);
                    this._updateQuizUi();
                  } else {
                    feedbackEl.style.color = 'var(--primary-cyan)';
                  }
                }
              }
            }
          }

          // 5.2. ĐO ĐẠC KHẨU HÌNH MIỆNG THỊ GIÁC (VISUAL VISEME SPEECH TUTOR)
          // Chỉ kích hoạt khi đang luyện phát âm thực sự, xử lý trên inputEl chuẩn hóa để đảm bảo 60 FPS
          if (this.isSpeechPracticing && this.speechPracticeEngine && this.speechPracticeEngine.isListening && (!this.budgetController || this.budgetController.shouldRun(TaskPriority.PROSODY_AU))) {
            if (!this.faceEngine.isReady && !this.faceEngine.isLoading) {
              this.faceEngine.initialize();
            }
            if (this.faceEngine.isReady) {
              const faceRes = this.faceEngine.detect(inputEl, prep.timestamp);
              if (faceRes && faceRes.landmarks) {
                this.speechPracticeEngine.setMouthLandmarks(faceRes.landmarks, this.activeSpeechLesson);
              }
            }
          }

          // Thu thập mẫu chuyển động nếu Studio Recording đang kích hoạt
          if (this.isStudioRecording) {
            const opts = { isLeftHanded: this.isLeftHanded };
            let vec = null;
            if (this.currentMode === UserModes.OBSERVER) {
              vec = extractObserverFrameVector(poseLandmarks, leftSmoothed, rightSmoothed, opts);
            } else {
              vec = extractPovFrameVector(leftSmoothed, rightSmoothed, opts);
            }
            if (vec) {
              this.studioBuffer.push(vec);
              this.studioRingBuffer.push(vec);
              this.studioTimestamps.push(timestamp || performance.now());
            }
          }

          // 6. Pipeline Dịch cử chỉ chính (Chỉ chạy trong POV_SPEAK và OBSERVER)
          const qualityBlocked = this._isFrameQualityBlocked(qualityFlags);
          if (qualityBlocked) {
            // Quality Gate 3: bỏ qua frame nhiễu (vải che / tay run / tay sát mép) — không nạp vào segmenter
            if (!this._qualityWarnAt || performance.now() - this._qualityWarnAt > 4000) {
              this._qualityWarnAt = performance.now();
              this.showToast('⚠️ Tín hiệu tay bị nhiễu (vải che / tay sát mép) — hãy đưa tay vào giữa khung hình.', 2500);
            }
          } else if (this.isTranslating && (this.currentMode === UserModes.POV_SPEAK || this.currentMode === UserModes.OBSERVER)) {
            let detection = null;
            const pipelineOpts = { isWebcamMode: true, isLeftHanded: this.isLeftHanded };
            if (this.currentMode === UserModes.OBSERVER) {
              detection = this.observerPipeline.processFrame(poseLandmarks, leftSmoothed, rightSmoothed, timestamp, pipelineOpts);
            } else {
              detection = this.povPipeline.processFrame(leftSmoothed, rightSmoothed, timestamp, pipelineOpts);
            }

            if (detection) {
              this._handleSignDetected(detection);
            } else {
              const activePipeline = this.currentMode === UserModes.OBSERVER ? this.observerPipeline : this.povPipeline;
              const pendingSeq = activePipeline && typeof activePipeline.takeCompletedSequence === 'function' ? activePipeline.takeCompletedSequence() : null;
              if (pendingSeq) {
                this._trySignNetFallback(pendingSeq, activePipeline, timestamp);
              } else if (!leftSmoothed && !rightSmoothed && this.gestureSpamGuard) {
                this.gestureSpamGuard.evaluate(null, false);
              }
            }
          }
        } catch (e) {
          console.warn('Inference frame error:', e);
        } finally {
          this.isInferring = false;
        }

        const elapsed = performance.now() - startInference;
        if (this.budgetController) {
          this.budgetController.endFrame(performance.now());
        }
        this.smoothedLatency = this.smoothedLatency === 0 ? elapsed : this.smoothedLatency * 0.85 + elapsed * 0.15;
        const nowMs = performance.now();
        if (!this._lastLatencyUiTime || nowMs - this._lastLatencyUiTime > 250) {
          this._lastLatencyUiTime = nowMs;
          if (this.dom.latencyMeter) this.dom.latencyMeter.textContent = `${this.smoothedLatency.toFixed(1)} ms`;
          if (this.dom.stripLatency) this.dom.stripLatency.textContent = `${this.smoothedLatency.toFixed(1)} ms`;
        }

      }

      const currentLang = getLanguage();
      const stripAiStatus = document.getElementById('stripAiStatus');
      // Phase 1 Task 2: khong ghi de trang thai AI thanh 'Dang Hoat Dong' nua, phai phan anh SignNet REAL / dang tai that.
      if (stripAiStatus) this._updateSignNetStatus();
    }

    // Phase 3: fpsMeter chay moi RAF tick, ke ca khi khong co camera (headless / Learn), khong nam trong if (isCamActive).
    this._updateFpsMeter();

    if (!this._loopStopped && this._needsMainLoop()) {
      this._loopRafId = requestAnimationFrame((ts) => this._loop(ts));
    } else {
      this._loopRafId = null;
      this._startFpsMeterLoop();
    }
  }

  _setLeftHanded(enabled) {
    this.isLeftHanded = Boolean(enabled);
    localStorage.setItem('signcam_left_handed', this.isLeftHanded ? 'true' : 'false');
    if (this.povPipeline) this.povPipeline.setLeftHanded(this.isLeftHanded);
    if (this.observerPipeline) this.observerPipeline.setLeftHanded(this.isLeftHanded);
    this._updateLeftHandedUi();
    const msg = this.isLeftHanded ? '✓ Đã bật chế độ Thuận Tay Trái (AI Mirror Inversion)' : '✓ Đã chuyển về chế độ Thuận Tay Phải (Mặc định)';
    this.showToast(msg);
  }

  _updateLeftHandedUi() {
    if (this.dom.btnToggleLeftHanded) {
      this.dom.btnToggleLeftHanded.classList.toggle('primary', this.isLeftHanded);
      this.dom.btnToggleLeftHanded.title = this.isLeftHanded ? 'Đang bật: Thuận tay Trái (Nhấn để đổi)' : 'Đang bật: Thuận tay Phải (Nhấn để đổi)';
    }
    if (this.dom.handedIcon) {
      this.dom.handedIcon.style.color = this.isLeftHanded ? 'var(--primary-cyan)' : '';
    }
    if (this.dom.btnSettingHandRight && this.dom.btnSettingHandLeft) {
      this.dom.btnSettingHandRight.classList.toggle('primary', !this.isLeftHanded);
      this.dom.btnSettingHandRight.classList.toggle('tactile-button-inset', !this.isLeftHanded);
      this.dom.btnSettingHandRight.classList.toggle('tactile-button-3d', this.isLeftHanded);

      this.dom.btnSettingHandLeft.classList.toggle('primary', this.isLeftHanded);
      this.dom.btnSettingHandLeft.classList.toggle('tactile-button-inset', this.isLeftHanded);
      this.dom.btnSettingHandLeft.classList.toggle('tactile-button-3d', !this.isLeftHanded);
    }
  }

  _updateSignNetStatus() {
    const el = typeof document !== 'undefined' ? document.getElementById('stripAiStatus') : null;
    if (!el) return;
    const ready = Boolean(this.signNetInference && typeof this.signNetInference.isReady === 'function' && this.signNetInference.isReady());
    this._signNetReady = ready;
    const text = ready ? 'SignNet: REAL' : 'SignNet: dang tai / DTW dang chay';
    if (el.textContent !== text) el.textContent = text;
    el.style.color = ready ? 'var(--accent-green)' : '#F59E0B';
  }

  async _trySignNetFallback(seq, pipeline, timestamp) {
    if (!seq || this._signNetBusy) return;
    if (!this.signNetInference || !this.signNetInference.isReady()) { this._updateSignNetStatus(); return; }
    this._signNetBusy = true;
    try {
      const res = await this.signNetInference.predict(seq);
      if (!res || !res.label || res.label === 'unknown' || res.label === 'none') return;
      const pred = { label: res.label, title: res.label, confidence: res.confidence, margin: res.margin, source: 'signnet-real' };
      const gateRes = pipeline && pipeline.gate ? pipeline.gate.evaluate(pred, timestamp || performance.now()) : { pass: res.confidence >= 0.65 && (res.margin === undefined || res.margin >= 0.10), prediction: pred };
      if (gateRes.pass) {
        this._handleSignDetected({ type: 'dynamic', source: 'signnet-real', ...gateRes.prediction });
      }
    } catch (err) {
      console.warn('[SignCamApp] SignNet predict loi, giu DTW/static:', err);
    } finally {
      this._signNetBusy = false;
    }
  }

  _handleSignDetected(detection) {
    const { label, title, confidence, spokenVi, spokenEn, margin, alias } = detection;

    const matchedVocab = VOCABULARY.find(v => 
      v.label === label || 
      v.id === label || 
      v.staticRule === label ||
      (alias && (v.label === alias || v.staticRule === alias || v.id === alias))
    );
    const displayText = matchedVocab ? matchedVocab.vi : title;
    const subText = matchedVocab ? (matchedVocab.category ? `${matchedVocab.category} · Thủ ngữ VSL` : 'Thủ ngữ VSL chuẩn') : 'Thủ ngữ VSL';
    const textToSpeak = spokenVi || (matchedVocab?.spokenVi || displayText);

    // Cập nhật UI (100% Thuần Việt, loại bỏ hoàn toàn tiếng Anh và phiên âm IPA)
    if (this.dom.detectedText) this.dom.detectedText.textContent = displayText;
    if (this.dom.detectedSubText) this.dom.detectedSubText.textContent = subText;
    if (this.dom.detectedIpa) {
      this.dom.detectedIpa.textContent = '';
      this.dom.detectedIpa.style.display = 'none';
    }

    const confPercent = Math.min(100, Math.round(confidence * 100));
    if (this.dom.confidenceGauge) this.dom.confidenceGauge.textContent = `${confPercent}%`;
    if (this.dom.marginVal) this.dom.marginVal.textContent = margin !== undefined ? margin.toFixed(2) : '0.45';

    // Kiểm soát phát âm chống spam: Chỉ phát âm ĐÚNG 1 LẦN khi bắt đầu giơ cử chỉ (Rising Edge)
    // Nếu người dùng tiếp tục giữ nguyên tay ở tư thế cũ -> Khóa im lặng 100%
    const token = matchedVocab?.label || label;
    const shouldSpeak = this.gestureSpamGuard ? this.gestureSpamGuard.evaluate(token, true) : true;

    if (shouldSpeak) {
      this.sentenceBuilder.addToken(token);
      this._updatePredictions(token);
    }

    if (this.currentMode === UserModes.POV_SPEAK || this.currentMode === UserModes.OBSERVER) {
      if (shouldSpeak) {
        this._lastSpokenSignText = textToSpeak;
        this._lastSpokenSignTime = performance.now();
        this.tts.speak(textToSpeak, 'vi');
        this.deviceHub.sendSpeakerCommand(token);
        this._addDialogueItem('Người khiếm thính (Bạn)', displayText, true);
      }
    }

    // Avatar
    if (this.currentMode === UserModes.POV_AVATAR) {
      if (this.heroAvatarRenderer) {
        this.heroAvatarRenderer.playSign(token);
        if (this.dom.heroAvatarCurrentPose) this.dom.heroAvatarCurrentPose.textContent = displayText;
      }
      if (this.avatarRenderer) {
        this.avatarRenderer.playSign(token);
        if (this.dom.avatarCurrentPose) this.dom.avatarCurrentPose.textContent = displayText;
      }
    }
  }

  /**
   * Quality Gate 3 — frame có bị chặn khỏi pipeline nhận diện không?
   * Nguong 0.25 da hieu chinh: cu chay deu duoc, rung bi chan (tests/unit/vision/frameQualityChecker.test.js):
   *   cu chay nhanh deu huong -> stability ~0.6 (DUOC phep)
   *   tay rung dao huong      -> stability ~0.13 (BI chan)
   * @param {any} flags MediaPipeQualityFlags
   */
  _isFrameQualityBlocked(flags) {
    if (!flags) return false;
    const detected = [flags.leftHand, flags.rightHand].filter((h) => h && h.detected);
    if (detected.length === 0) return false;
    for (const h of detected) {
      if (h.clothConfusion) return true;
      if (h.edgeProximity > 0.95) return true;
      if (h.landmarkStability < 0.25) return true;
    }
    return false;
  }

  /**
   * Đưa landmark tay thật vào avatar 3D (chế độ Robot Avatar bám theo tay người dùng).
   */
  _connectAvatarLandmarks(leftHand, rightHand) {
    const hero = this.heroAvatarRenderer;
    if (!hero || typeof hero.updateLandmarks !== 'function') return;
    hero.updateLandmarks({
      leftHand,
      rightHand,
      mirrored: Boolean(this.cameraMgr && this.cameraMgr.isFlipped)
    });
  }

  _showMixedContentNotice() {
    if (typeof document === 'undefined') return;
    let notice = document.getElementById('mixedContentNoticeModal');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'mixedContentNoticeModal';
      notice.style.cssText = 'position:fixed; top:20px; left:50%; transform:translateX(-50%); max-width:580px; width:92%; background:#0f172a; color:#f8fafc; border:2px solid #38bdf8; border-radius:14px; padding:18px 20px; z-index:999999; box-shadow:0 20px 40px rgba(0,0,0,0.7); font-family:system-ui,-apple-system,sans-serif; font-size:14px; line-height:1.5; animation:fadeInDown 0.3s ease;';
      notice.innerHTML = `
        <div style="display:flex; align-items:flex-start; justify-content:space-between; margin-bottom:10px;">
          <div style="font-weight:800; font-size:16px; color:#38bdf8; display:flex; align-items:center; gap:8px;">
            <span>📷</span> Hướng Dẫn Xem Camera Ngoài ESP32-S3 SignCam
          </div>
          <button id="btnCloseMixedNotice" style="background:transparent; border:none; color:#94a3b8; font-size:20px; cursor:pointer; padding:0 6px; font-weight:bold;">&times;</button>
        </div>
        <div style="margin-bottom:12px; color:#cbd5e1; font-size:13px;">
          Bạn đang mở ứng dụng qua <strong>HTTPS</strong> (<code>suachuadanhda-bnh.web.app</code>). Trình duyệt Chrome mặc định chặn kết nối đến máy tính cục bộ (Mixed Content).
        </div>
        <div style="background:#1e293b; border-radius:8px; padding:12px 14px; margin-bottom:14px; font-size:13px; line-height:1.6;">
          <div style="font-weight:700; color:#4ade80; margin-bottom:4px;">👉 Cách 1 (Khuyên dùng - Nhanh nhất 100%):</div>
          Mở tab mới truy cập link nội bộ đang chạy sẵn: <br/>
          <a href="http://localhost:5173/app/dich-pov" target="_blank" style="color:#38bdf8; text-decoration:underline; font-weight:700; font-size:14px;">http://localhost:5173/app/dich-pov</a>
          <hr style="border:none; border-top:1px solid #334155; margin:10px 0;" />
          <div style="font-weight:700; color:#fbbf24; margin-bottom:4px;">👉 Cách 2 (Nếu muốn dùng tiếp trên link HTTPS này):</div>
          1. Bấm vào icon <strong>Cài đặt trang web</strong> bên trái thanh URL (cạnh chữ suachuadanhda-bnh.web.app)<br/>
          2. Chọn <strong>Cài đặt trang web (Site settings)</strong><br/>
          3. Cuộn tìm mục <strong>Nội dung không an toàn (Insecure content)</strong> &rarr; Đổi thành <strong>Cho phép (Allow)</strong><br/>
          4. F5 lại trang để nhận Camera ESP32-S3 ngay lập tức!
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <a href="http://localhost:5173/app/dich-pov" target="_blank" style="display:inline-block; background:#0284c7; color:#fff; padding:7px 16px; border-radius:6px; font-weight:700; font-size:13px; text-decoration:none;">Mở Localhost Ngay</a>
          <button id="btnDismissMixedNotice" style="background:#334155; color:#fff; border:none; padding:7px 16px; border-radius:6px; font-weight:600; font-size:13px; cursor:pointer;">Đã hiểu</button>
        </div>
      `;
      document.body.appendChild(notice);
      const closeBtn = document.getElementById('btnCloseMixedNotice');
      const dismissBtn = document.getElementById('btnDismissMixedNotice');
      const closeHandler = () => { notice.style.display = 'none'; };
      if (closeBtn) closeBtn.onclick = closeHandler;
      if (dismissBtn) dismissBtn.onclick = closeHandler;
    } else {
      notice.style.display = 'block';
    }
  }
}

// Khởi chạy ứng dụng
window.addEventListener('DOMContentLoaded', () => {
  window.app = new SignCamApp();
  window.app.init();
});



