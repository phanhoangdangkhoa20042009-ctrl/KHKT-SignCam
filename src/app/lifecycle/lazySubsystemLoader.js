/**
 * Chức năng duy nhất: Nạp lười (dynamic import) các phân hệ nặng theo nhu cầu của từng chế độ gồm ONNX (SignNet, AudioMel, MouthShape), ThreeAvatarRenderer, HearingDspEngine và các Controller (Avatar, Tutor, Speech, Blind).
 * Đầu vào: Instance `app` (SignCamApp) để lưu bộ đệm promise và gắn thực thể phân hệ sau khi khởi tạo.
 * Đầu ra: Class `LazySubsystemLoader` cung cấp các phương thức `initOnnxEngines`, `ensureSpeechOnnxEngines`, `loadThreeAvatarClass`, `ensureHearingDsp`, `ensureAvatarCtrl`, `ensureTutorCtrl`, `ensureSpeechCtrl` và `ensureBlindSubsystems`.
 * Phụ thuộc: Dynamic ES imports tới `src/core/onnxRuntime.js`, `src/domains/**`, `src/avatar/threeAvatarRenderer.js`, `src/audio/dsp.js`, `src/ui/controllers/**` và `src/blind/**`.
 */

export class LazySubsystemLoader {
  constructor(app) {
    this.app = app;
  }

  async initOnnxEngines() {
    const app = this.app;
    try {
      const [{ loadOnnxEngines }, { SignNetInference, DEFAULT_CLEAN_MODEL_PATH, DEFAULT_CLEAN_MANIFEST_PATH }] = await Promise.all([
        import('../../core/onnxRuntime.js'),
        import('../../domains/sign-recognition/signNetInference.js')
      ]);
      if (!app.signNetInference) {
        app.signNetInference = new SignNetInference({
          modelPath: DEFAULT_CLEAN_MODEL_PATH,
          manifestPath: DEFAULT_CLEAN_MANIFEST_PATH
        });
      }
      // Chỉ nạp eager SignNet cho luồng dịch chính; AudioMel + MouthShape nạp lười khi vào luyện nói.
      app.onnxEngines = [app.signNetInference];
      await loadOnnxEngines(app.onnxEngines);

      // Gắn SignNet ONNX vào cả 2 pipeline để chạy song song ensemble SignNet + DTW
      const onEnsembleResult = typeof app._handleSignDetected === 'function'
        ? (det) => app._handleSignDetected(det)
        : null;
      if (app.observerPipeline && typeof app.observerPipeline.setSignNetEngine === 'function') {
        app.observerPipeline.setSignNetEngine(app.signNetInference, { onEnsembleResult });
      }
      if (app.povPipeline && typeof app.povPipeline.setSignNetEngine === 'function') {
        app.povPipeline.setSignNetEngine(app.signNetInference, { onEnsembleResult });
      }

      // Lazy-load mẫu VSL sạch (train-only MediaPipe) cho DTW Observer & POV tách biệt
      const templateLoads = [];
      if (app.obsDatasetStore && typeof app.obsDatasetStore.loadRealVslTemplates === 'function') {
        templateLoads.push(
          app.obsDatasetStore.loadRealVslTemplates('observer').then((res) => {
            if (res && res.loaded && app.observerPipeline) app.observerPipeline.refresh();
          })
        );
      }
      if (app.povDatasetStore && typeof app.povDatasetStore.loadRealVslTemplates === 'function') {
        templateLoads.push(
          app.povDatasetStore.loadRealVslTemplates('pov').then((res) => {
            if (res && res.loaded && app.povPipeline) app.povPipeline.refresh();
          })
        );
      }
      if (templateLoads.length > 0) {
        Promise.allSettled(templateLoads).catch(() => {});
      }

      app._updateSignNetStatus();
    } catch (err) {
      console.warn('[SignCamApp] ONNX engines fallback:', err);
    }
  }

  async ensureSpeechOnnxEngines() {
    const app = this.app;
    if (app._speechOnnxLoaded) return;
    app._speechOnnxLoaded = true;
    try {
      const [{ loadOnnxEngines }, { AudioMelInference }, { MouthShapeInference }] = await Promise.all([
        import('../../core/onnxRuntime.js'),
        import('../../domains/audio-dsp/audioMelInference.js'),
        import('../../domains/speech-tutor/mouthShapeInference.js')
      ]);
      if (!app.audioMelInference) app.audioMelInference = new AudioMelInference();
      if (!app.mouthShapeInference) app.mouthShapeInference = new MouthShapeInference();
      await loadOnnxEngines([app.audioMelInference, app.mouthShapeInference]);
    } catch (err) {
      app._speechOnnxLoaded = false;
      console.warn('[SignCamApp] Speech ONNX engines fallback:', err);
    }
  }

  async loadThreeAvatarClass() {
    const app = this.app;
    if (!app._threeAvatarClassPromise) {
      app._threeAvatarClassPromise = import('../../avatar/threeAvatarRenderer.js')
        .then((mod) => mod.ThreeAvatarRenderer)
        .catch((err) => {
          app._threeAvatarClassPromise = null;
          throw err;
        });
    }
    return app._threeAvatarClassPromise;
  }

  async ensureHearingDsp() {
    const app = this.app;
    if (app.dsp) return app.dsp;
    if (!app._hearingDspPromise) {
      app._hearingDspPromise = import('../../audio/dsp.js')
        .then(({ HearingDspEngine }) => {
          app.dsp = new HearingDspEngine();
          return app.dsp;
        })
        .catch((err) => {
          app._hearingDspPromise = null;
          console.warn('[SignCamApp] HearingDspEngine lazy load failed:', err);
          return null;
        });
    }
    return app._hearingDspPromise;
  }

  async ensureAvatarCtrl() {
    const app = this.app;
    if (app.avatarCtrl) {
      app.avatarCtrl.dom = app.dom;
      return app.avatarCtrl;
    }
    if (!app._avatarCtrlPromise) {
      app._avatarCtrlPromise = import('../../ui/controllers/AvatarHeroController.js')
        .then(({ AvatarHeroController }) => {
          const ctrl = new AvatarHeroController(app);
          ctrl.dom = app.dom;
          app.avatarCtrl = ctrl;
          return ctrl;
        })
        .catch((err) => {
          app._avatarCtrlPromise = null;
          console.warn('[SignCamApp] AvatarHeroController lazy load failed:', err);
          return null;
        });
    }
    return app._avatarCtrlPromise;
  }

  async ensureTutorCtrl() {
    const app = this.app;
    if (app.tutorCtrl) {
      app.tutorCtrl.dom = app.dom;
      return app.tutorCtrl;
    }
    if (!app._tutorCtrlPromise) {
      app._tutorCtrlPromise = import('../../ui/controllers/TutorModeController.js')
        .then(({ TutorModeController }) => {
          const ctrl = new TutorModeController(app);
          ctrl.dom = app.dom;
          app.tutorCtrl = ctrl;
          return ctrl;
        })
        .catch((err) => {
          app._tutorCtrlPromise = null;
          console.warn('[SignCamApp] TutorModeController lazy load failed:', err);
          return null;
        });
    }
    return app._tutorCtrlPromise;
  }

  async ensureSpeechCtrl() {
    const app = this.app;
    if (app.speechCtrl) {
      app.speechCtrl.dom = app.dom;
      return app.speechCtrl;
    }
    if (!app._speechCtrlPromise) {
      app._speechCtrlPromise = import('../../ui/controllers/SpeechTutorController.js')
        .then(({ SpeechTutorController }) => {
          const ctrl = new SpeechTutorController(app);
          ctrl.dom = app.dom;
          app.speechCtrl = ctrl;
          return ctrl;
        })
        .catch((err) => {
          app._speechCtrlPromise = null;
          console.warn('[SignCamApp] SpeechTutorController lazy load failed:', err);
          return null;
        });
    }
    return app._speechCtrlPromise;
  }

  async ensureBlindSubsystems() {
    const app = this.app;
    if (app.mobilityAssistant && app.blindCtrl) {
      app.blindCtrl.dom = app.dom;
      return app.blindCtrl;
    }
    if (!app._blindSubsystemsPromise) {
      app._blindSubsystemsPromise = Promise.all([
        import('../../blind/speechQueue.js'),
        import('../../blind/mobilityAssistant.js'),
        import('../../blind/audioDescription.js'),
        import('../../blind/gemini-live/index.js'),
        import('../../ui/controllers/BlindModeController.js')
      ]).then(([
        { BlindSpeechQueue, SpeechPriority },
        { BlindMobilityAssistant },
        { AudioDescriptionEngine },
        { GeminiLiveObjectFinder, VoiceFlowState },
        { BlindModeController }
      ]) => {
        app._blindSpeechPriority = SpeechPriority;
        app._voiceFlowIdleState = VoiceFlowState?.IDLE || 'IDLE';
        if (!app.blindSpeechQueue) {
          app.blindSpeechQueue = new BlindSpeechQueue(app.tts);
        }
        if (!app.mobilityAssistant) {
          app.mobilityAssistant = new BlindMobilityAssistant(app.blindSpeechQueue, app.deviceHub);
        }
        if (!app.audioDescription) {
          app.audioDescription = new AudioDescriptionEngine(app.blindSpeechQueue, {
            detectorScheduler: app.mobilityAssistant.detectorScheduler
          });
        }
        if (!app.geminiLiveFinder) {
          app.geminiLiveFinder = new GeminiLiveObjectFinder({
            speak: (text) => app._speakForGeminiLive(text),
            frameProvider: () => app._captureGeminiLiveFrame(),
            onStateChange: (nextState) => app.blindCtrl?.handleGeminiLiveStateChange?.(nextState),
            onStatusText: (text) => app.blindCtrl?.handleGeminiLiveStatusText?.(text),
            onTranscript: (text) => app.blindCtrl?.handleGeminiLiveTranscript?.(text),
            onError: (err) => app.blindCtrl?.handleGeminiLiveError?.(err)
          });
        }
        if (!app.blindCtrl) {
          const ctrl = new BlindModeController(app);
          ctrl.dom = app.dom;
          app.blindCtrl = ctrl;
          ctrl.initWorkspace();
        }
        return app.blindCtrl;
      }).catch((err) => {
        app._blindSubsystemsPromise = null;
        console.warn('[SignCamApp] Blind subsystems lazy load failed:', err);
        return null;
      });
    }
    return app._blindSubsystemsPromise;
  }
}
