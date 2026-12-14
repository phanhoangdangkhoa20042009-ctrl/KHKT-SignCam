import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { UserModes } from '@/config/modes.js';
import { CameraSourceType } from '@/camera/cameraManager.js';
import { ModeOrchestrator, initSignCamAppState } from '@/app/lifecycle/modeOrchestrator.js';
import { GlobalEventBinder } from '@/app/ui/globalEventBinder.js';
import { TextToSpeechEngine, setEsp32WsTextSender } from '@/audio/tts.js';
import { DeviceHub } from '@/hardware/devices/deviceHub.js';

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      const set = listeners.get(event.type);
      if (set) {
        for (const fn of Array.from(set)) {
          fn(event);
        }
      }
      return !event.defaultPrevented;
    }
  };
}

function createFakeElement(id = '', { classes = [], display = '', value = '' } = {}) {
  const classSet = new Set(classes);
  const clickHandlers = [];
  const el = {
    id,
    tagName: 'DIV',
    nodeType: 1,
    hidden: false,
    value,
    textContent: '',
    innerHTML: '',
    dataset: {},
    style: { display },
    classList: {
      add: (...cs) => cs.forEach((c) => classSet.add(c)),
      remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classSet.has(c)) classSet.delete(c);
          else classSet.add(c);
        } else if (force) {
          classSet.add(c);
        } else {
          classSet.delete(c);
        }
      },
      contains: (c) => classSet.has(c)
    },
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    getAttribute: vi.fn(() => null),
    addEventListener: vi.fn((ev, fn) => {
      if (ev === 'click') clickHandlers.push(fn);
    }),
    click: vi.fn(() => {
      clickHandlers.forEach((fn) => fn({ target: el }));
    }),
    closest: (selector) => {
      const parts = String(selector).split(',').map((s) => s.trim());
      if (id && parts.includes(`#${id}`)) return el;
      return null;
    }
  };
  return el;
}

function createMockCameraMgr({ espConnected = false } = {}) {
  const wsTextListeners = new Set();
  const sentTexts = [];
  const sentBinaries = [];

  const mgr = {
    sourceType: espConnected ? CameraSourceType.ESP32_IOT : CameraSourceType.WEBCAM_USER,
    stream: null,
    isStreaming: espConnected,
    isEspConnected: espConnected,
    ws: espConnected ? { readyState: 1 } : null,
    sentTexts,
    sentBinaries,
    isEsp32WsConnected: vi.fn(() => Boolean(mgr.isEspConnected && mgr.ws?.readyState === 1)),
    sendWsText: vi.fn((msg) => {
      if (!mgr.isEsp32WsConnected()) return false;
      sentTexts.push(String(msg));
      return true;
    }),
    sendWsBinary: vi.fn((u8) => {
      if (!mgr.isEsp32WsConnected()) return false;
      sentBinaries.push(u8);
      return true;
    }),
    addWsTextListener: vi.fn((fn) => {
      wsTextListeners.add(fn);
      return () => wsTextListeners.delete(fn);
    }),
    emitWsText(msg) {
      wsTextListeners.forEach((fn) => fn(msg));
    },
    setEspConnected(connected) {
      mgr.isEspConnected = connected;
      mgr.isStreaming = connected;
      mgr.ws = connected ? { readyState: 1 } : null;
    },
    start: vi.fn(async (src) => {
      mgr.sourceType = src || mgr.sourceType;
      if (mgr.sourceType === CameraSourceType.ESP32_IOT) {
        mgr.setEspConnected(true);
      } else {
        mgr.isStreaming = true;
      }
      return true;
    }),
    stop: vi.fn(() => {
      mgr.isStreaming = false;
      mgr.stream = null;
      mgr.isEspConnected = false;
      mgr.ws = null;
    }),
    setFlipped: vi.fn(),
    hasMultipleCameras: vi.fn(async () => false),
    getEsp32WsUrl: vi.fn(() => 'ws://192.168.4.1:81')
  };
  return mgr;
}

function createFakeDomEnv() {
  const winTarget = createEventTarget();
  const docTarget = createEventTarget();
  const elementsById = new Map();

  const registerEl = (el) => {
    if (el?.id) elementsById.set(el.id, el);
    return el;
  };

  const doc = {
    hidden: false,
    body: { style: {}, classList: { toggle: vi.fn(), remove: vi.fn() } },
    documentElement: { style: { setProperty: vi.fn() } },
    activeElement: null,
    addEventListener: docTarget.addEventListener,
    removeEventListener: docTarget.removeEventListener,
    dispatchEvent: docTarget.dispatchEvent,
    getElementById: (id) => elementsById.get(id) || null,
    querySelectorAll: () => [],
    createElement: (tag) => {
      if (tag === 'canvas') {
        return {
          width: 128,
          height: 98,
          getContext: () => ({
            fillStyle: '#000000',
            fillRect: vi.fn(),
            drawImage: vi.fn(),
            getImageData: () => ({ data: new Uint8ClampedArray(128 * 98 * 4) })
          })
        };
      }
      return createFakeElement();
    }
  };

  const win = {
    innerWidth: 390,
    innerHeight: 844,
    location: { protocol: 'https:', hostname: 'localhost' },
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatchEvent: winTarget.dispatchEvent,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    matchMedia: () => ({ matches: false })
  };

  return { win, doc, registerEl };
}

describe('VSL v4 Wave 3 Integration Wiring', () => {
  let prevWindow;
  let prevDocument;
  let prevRaf;
  let prevCancelRaf;
  let env;

  beforeEach(() => {
    prevWindow = globalThis.window;
    prevDocument = globalThis.document;
    prevRaf = globalThis.requestAnimationFrame;
    prevCancelRaf = globalThis.cancelAnimationFrame;

    env = createFakeDomEnv();
    globalThis.window = env.win;
    globalThis.document = env.doc;
    globalThis.requestAnimationFrame = vi.fn(() => 42);
    globalThis.cancelAnimationFrame = vi.fn();
    setEsp32WsTextSender(null);
  });

  afterEach(() => {
    setEsp32WsTextSender(null);
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
    vi.restoreAllMocks();
  });

  describe('1. Real Clean VSL Templates Auto-Load (Phase 1 Chiều A)', () => {
    it('initPipelines() triggers non-blocking obs & pov loadRealVslTemplates and refreshes pipelines', async () => {
      const app = {};
      initSignCamAppState(app);
      app.obsDatasetStore = {
        getSamples: () => [],
        loadRealVslTemplates: vi.fn(async () => ({ loaded: true, count: 16, mode: 'observer' })),
        hasRealTemplates: () => true
      };
      app.povDatasetStore = {
        getSamples: () => [],
        loadRealVslTemplates: vi.fn(async () => ({ loaded: true, count: 16, mode: 'pov' })),
        hasRealTemplates: () => true
      };

      const orchestrator = new ModeOrchestrator(app);
      orchestrator.initPipelines();

      const obsRefreshSpy = vi.spyOn(app.observerPipeline, 'refresh');
      const povRefreshSpy = vi.spyOn(app.povPipeline, 'refresh');

      expect(app.obsDatasetStore.loadRealVslTemplates).toHaveBeenCalledWith('observer');
      expect(app.povDatasetStore.loadRealVslTemplates).toHaveBeenCalledWith('pov');

      await Promise.resolve();
      await Promise.resolve();

      expect(obsRefreshSpy).toHaveBeenCalledTimes(1);
      expect(povRefreshSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('2. Single-WS Reuse for tts.js (disp:) & deviceHub.js', () => {
    it('routes TTS disp: UTF-8 Vietnamese and DeviceHub commands through the same cameraManager WS port 81', () => {
      const cameraMgr = createMockCameraMgr({ espConnected: true });
      const tts = new TextToSpeechEngine();
      const deviceHub = new DeviceHub();

      const sendEsp32WsText = (text) => Boolean(cameraMgr.sendWsText(text));
      tts.setEsp32WsTextSender(sendEsp32WsText);
      setEsp32WsTextSender(sendEsp32WsText);
      globalThis.window.__signcamSendEsp32WsText = sendEsp32WsText;
      deviceHub.attachCameraManager(cameraMgr);

      tts.updateEsp32Display('Xin chào bạn!');
      expect(cameraMgr.sentTexts).toContain('disp:Xin chào bạn!');

      deviceHub.setIrBrightness(200);
      expect(cameraMgr.sentTexts).toContain('ir:200');

      const hubStates = [];
      deviceHub.subscribe((s) => hubStates.push({ ...s }));
      cameraMgr.emitWsText('bat:92,1');
      expect(deviceHub.state.batteryPercent).toBe(92);
      expect(deviceHub.state.isCharging).toBe(true);
      expect(hubStates.length).toBeGreaterThan(0);
    });

    it('main.js wires setEsp32WsTextSender, __signcamSendEsp32WsText, attachCameraManager, and initTftAvatarStreamer', () => {
      const mainSrc = readFileSync('src/main.js', 'utf8');
      expect(mainSrc).toContain('setEsp32WsTextSender');
      expect(mainSrc).toContain('__signcamSendEsp32WsText');
      expect(mainSrc).toContain('deviceHub?.attachCameraManager?.(this.cameraMgr)');
      expect(mainSrc).toContain('_modeOrchestrator.initTftAvatarStreamer()');
    });
  });

  describe('3. TftAvatarStreamer Lifecycle Wiring in ModeOrchestrator', () => {
    function createOrchestratorHarness({ espConnected = true } = {}) {
      const heroCanvas = env.registerEl(createFakeElement('heroAvatarCanvas'));
      heroCanvas.width = 400;
      heroCanvas.height = 300;
      const tutorCanvas = env.registerEl(createFakeElement('tutorAvatarCanvas'));
      tutorCanvas.width = 400;
      tutorCanvas.height = 300;

      const cameraMgr = createMockCameraMgr({ espConnected });
      const deviceHub = new DeviceHub();
      deviceHub.attachCameraManager(cameraMgr);

      const app = {};
      initSignCamAppState(app);
      app.cameraMgr = cameraMgr;
      app.deviceHub = deviceHub;
      app.dom = {
        heroAvatarCanvas: heroCanvas,
        tutorAvatarCanvas: tutorCanvas
      };
      app.resourceRegistry = {
        register: vi.fn(),
        disposeScope: vi.fn(async () => {})
      };
      app.handEngine = { isReady: true, isLoading: false, initialize: vi.fn() };
      app.poseEngine = { isReady: true, initialize: vi.fn() };
      app.faceEngine = { isReady: true, initialize: vi.fn() };
      app.stt = { start: vi.fn(), stop: vi.fn() };
      app.tts = { stop: vi.fn() };
      app._isCameraMode = vi.fn(() => false);
      app._ensure2DRenderersForMode = vi.fn();
      app._ensureAvatarRenderer = vi.fn(async (role) => {
        if (role === 'hero') {
          app.heroAvatarRenderer = {
            renderer: { domElement: heroCanvas },
            setLiveMirror: vi.fn(),
            setSpeed: vi.fn(),
            resize: vi.fn(),
            playSign: vi.fn(),
            pause: vi.fn(),
            resume: vi.fn(),
            isPlaying: true
          };
          return app.heroAvatarRenderer;
        }
        if (role === 'tutor') {
          app.tutorAvatarRenderer = {
            renderer: { domElement: tutorCanvas },
            resize: vi.fn(),
            forceResizeAndRender: vi.fn(),
            pause: vi.fn(),
            resume: vi.fn(),
            isPlaying: true
          };
          return app.tutorAvatarRenderer;
        }
        return null;
      });
      app._initHeroAvatarWorkspace = vi.fn(async () => {});
      app._initTutorWorkspace = vi.fn(async () => {});
      app._releaseAvatarRenderer = vi.fn((role) => {
        if (role === 'hero') app.heroAvatarRenderer = null;
        if (role === 'tutor') app.tutorAvatarRenderer = null;
      });
      app._releaseSpeechMouth3d = vi.fn();
      app._updateSpeechMicUi = vi.fn();
      app._stopGeminiLiveIfActive = vi.fn();
      app._resumeMainLoop = vi.fn();

      const orchestrator = new ModeOrchestrator(app);
      app._modeOrchestrator = orchestrator;
      orchestrator.initTftAvatarStreamer();
      return { app, orchestrator, cameraMgr, heroCanvas, tutorCanvas };
    }

    it('starts on pov-avatar (#heroAvatarCanvas) & learn (#tutorAvatarCanvas), forwards bot:ack, and sends botmode:off on exit', async () => {
      const { app, orchestrator, cameraMgr, heroCanvas, tutorCanvas } = createOrchestratorHarness({ espConnected: true });

      await orchestrator.applyModeSwitch(UserModes.POV_AVATAR);
      expect(app.tftStreamer.isRunning).toBe(true);
      expect(app.tftStreamer._resolveSourceCanvas()).toBe(heroCanvas);
      expect(cameraMgr.sentTexts).toContain('botmode:on');

      const ackSpy = vi.spyOn(app.tftStreamer, 'handleWsText');
      cameraMgr.emitWsText('bot:ack:3');
      expect(ackSpy).toHaveBeenCalledWith('bot:ack:3');

      await orchestrator.applyModeSwitch(UserModes.LEARN);
      expect(app.tftStreamer.isRunning).toBe(true);
      expect(app.tftStreamer._resolveSourceCanvas()).toBe(tutorCanvas);

      await orchestrator.applyModeSwitch(UserModes.POV_SPEAK);
      expect(app.tftStreamer.isRunning).toBe(false);
      expect(cameraMgr.sentTexts).toContain('botmode:off');
    });

    it('auto-starts when ESP32 WS connects while already in pov-avatar', async () => {
      const { app, orchestrator, cameraMgr } = createOrchestratorHarness({ espConnected: false });

      await orchestrator.applyModeSwitch(UserModes.POV_AVATAR);
      expect(app.tftStreamer.isRunning).toBe(false);
      expect(cameraMgr.sentTexts).not.toContain('botmode:on');

      await cameraMgr.start(CameraSourceType.ESP32_IOT);
      expect(app.tftStreamer.isRunning).toBe(true);
      expect(cameraMgr.sentTexts).toContain('botmode:on');

      app.tftStreamer.stop();
    });

    it('stops with botmode:off when tab hides via visibilitychange and restarts on visible', async () => {
      const { app, orchestrator, cameraMgr } = createOrchestratorHarness({ espConnected: true });
      orchestrator.initVisibilityHandling();

      await orchestrator.applyModeSwitch(UserModes.POV_AVATAR);
      expect(app.tftStreamer.isRunning).toBe(true);

      env.doc.hidden = true;
      env.doc.dispatchEvent({ type: 'visibilitychange' });
      expect(app.tftStreamer.isRunning).toBe(false);
      expect(cameraMgr.sentTexts).toContain('botmode:off');

      env.doc.hidden = false;
      env.doc.dispatchEvent({ type: 'visibilitychange' });
      expect(app.tftStreamer.isRunning).toBe(true);

      app.tftStreamer.stop();
    });
  });

  describe('4. Android Native Back Button Priority & signcam:android-back', () => {
    function createBackHarness() {
      const editLinkModal = env.registerEl(createFakeElement('editLinkModal'));
      const btnCloseEditLink = env.registerEl(createFakeElement('btnCloseEditLink'));
      const iotModal = env.registerEl(createFakeElement('iotModal'));
      const btnCloseIotModal = env.registerEl(createFakeElement('btnCloseIotModal'));
      const settingsModal = env.registerEl(createFakeElement('settingsModal'));
      const btnCloseSettings = env.registerEl(createFakeElement('btnCloseSettings'));
      const studioModal = env.registerEl(createFakeElement('studioModal'));
      const btnCloseStudio = env.registerEl(createFakeElement('btnCloseStudio'));
      const customChipModal = env.registerEl(createFakeElement('customChipModal'));
      const btnCloseCustomChip = env.registerEl(createFakeElement('btnCloseCustomChip'));
      const appSidebar = env.registerEl(createFakeElement('appSidebar'));

      const app = {
        currentMode: UserModes.LEARN,
        dom: {
          editLinkModal,
          btnCloseEditLink,
          iotModal,
          btnCloseIotModal,
          settingsModal,
          btnCloseSettings,
          studioModal,
          btnCloseStudio,
          customChipModal,
          btnCloseCustomChip,
          appSidebar
        },
        tts: { unlock: vi.fn(), stop: vi.fn() },
        pitchDetector: {},
        deviceHub: { sendSpeakerCommand: vi.fn() },
        showToast: vi.fn(),
        _closeStudioModal: vi.fn(() => studioModal.classList.remove('active')),
        _closeMobileDrawer: vi.fn(() => appSidebar.classList.remove('mobile-open')),
        _navigateToMode: vi.fn((mode) => {
          app.currentMode = mode;
        })
      };

      const binder = new GlobalEventBinder(app);
      binder._bindModalsAndTutorControls();
      binder._bindIotDiagnostics();
      binder._bindAndroidBackNavigation();
      return { app, binder };
    }

    it('enforces exact modal -> drawer -> mode -> root priority order', () => {
      const { app } = createBackHarness();

      // Open modal + open drawer + non-root mode simultaneously
      app.dom.settingsModal.classList.add('active');
      app.dom.appSidebar.classList.add('mobile-open');
      app.currentMode = UserModes.LEARN;

      // Step 1: Modal closes first
      expect(globalThis.window.__signcamHandleBack()).toBe(true);
      expect(app.dom.btnCloseSettings.click).toHaveBeenCalledTimes(1);
      expect(app.dom.settingsModal.classList.contains('active')).toBe(false);
      expect(app.dom.appSidebar.classList.contains('mobile-open')).toBe(true);
      expect(app.currentMode).toBe(UserModes.LEARN);

      // Step 2: Mobile drawer closes second
      expect(globalThis.window.__signcamHandleBack()).toBe(true);
      expect(app._closeMobileDrawer).toHaveBeenCalledTimes(1);
      expect(app.dom.appSidebar.classList.contains('mobile-open')).toBe(false);
      expect(app.currentMode).toBe(UserModes.LEARN);

      // Step 3: Non-root mode switches to pov-speak third
      expect(globalThis.window.__signcamHandleBack()).toBe(true);
      expect(app._navigateToMode).toHaveBeenCalledWith(UserModes.POV_SPEAK);
      expect(app.currentMode).toBe(UserModes.POV_SPEAK);

      // Step 4: Root pov-speak returns false for Android double-back exit toast
      expect(globalThis.window.__signcamHandleBack()).toBe(false);
    });

    it('closes all 5 modals and honors signcam:android-back preventDefault contract', () => {
      const { app } = createBackHarness();
      const modalChecks = [
        ['editLinkModal', 'btnCloseEditLink'],
        ['iotModal', 'btnCloseIotModal'],
        ['settingsModal', 'btnCloseSettings'],
        ['studioModal', 'btnCloseStudio'],
        ['customChipModal', 'btnCloseCustomChip']
      ];

      for (const [modalId, closeBtnId] of modalChecks) {
        app.dom[modalId].classList.add('active');
        const ev = {
          type: 'signcam:android-back',
          defaultPrevented: false,
          preventDefault() {
            this.defaultPrevented = true;
          }
        };
        env.win.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(true);
        expect(app.dom[closeBtnId].click).toHaveBeenCalled();
        expect(app.dom[modalId].classList.contains('active')).toBe(false);
      }

      app.currentMode = UserModes.POV_SPEAK;
      const rootEv = {
        type: 'signcam:android-back',
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        }
      };
      env.win.dispatchEvent(rootEv);
      expect(rootEv.defaultPrevented).toBe(false);
    });
  });

  describe('5. Android signcam:app-lifecycle & SoftAP Cellular Network Hint', () => {
    it('pauses TFT streamer, RAF loop, and camera on pause/stop and resumes cleanly on resume', async () => {
      const cameraMgr = createMockCameraMgr({ espConnected: true });
      const startSpy = cameraMgr.start;
      const app = {};
      initSignCamAppState(app);
      app.currentMode = UserModes.POV_AVATAR;
      app.cameraMgr = cameraMgr;
      app._loopRafId = 99;
      app._stopFpsMeterLoop = vi.fn();
      app._resumeMainLoop = vi.fn();
      app.tts = { stop: vi.fn() };
      app.stt = { stop: vi.fn() };
      app.heroAvatarRenderer = { isPlaying: true, pause: vi.fn(), resume: vi.fn() };

      const orchestrator = new ModeOrchestrator(app);
      app._modeOrchestrator = orchestrator;
      orchestrator.initTftAvatarStreamer();
      app.tftStreamer.start();
      expect(app.tftStreamer.isRunning).toBe(true);

      const binder = new GlobalEventBinder(app);
      binder._bindAndroidAppLifecycle();

      // Android fires onPause followed quickly by onStop
      env.win.dispatchEvent({ type: 'signcam:app-lifecycle', detail: { state: 'pause' } });
      expect(app.tftStreamer.isRunning).toBe(false);
      expect(cameraMgr.sentTexts).toContain('botmode:off');
      expect(globalThis.cancelAnimationFrame).toHaveBeenCalledWith(99);
      expect(app._stopFpsMeterLoop).toHaveBeenCalledTimes(1);
      expect(cameraMgr.stop).toHaveBeenCalledTimes(1);
      expect(app.heroAvatarRenderer.pause).toHaveBeenCalledTimes(1);

      env.win.dispatchEvent({ type: 'signcam:app-lifecycle', detail: { state: 'stop' } });
      expect(app._resumeCameraAfterLifecycle).toEqual({
        sourceType: CameraSourceType.ESP32_IOT,
        mode: UserModes.POV_AVATAR
      });

      // Resume restores camera, renderer, TFT streamer, and loop
      env.win.dispatchEvent({ type: 'signcam:app-lifecycle', detail: { state: 'resume' } });
      await Promise.resolve();
      await Promise.resolve();

      expect(app.heroAvatarRenderer.resume).toHaveBeenCalledTimes(1);
      expect(startSpy).toHaveBeenCalledWith(CameraSourceType.ESP32_IOT);
      expect(app.tftStreamer.isRunning).toBe(true);
      expect(app._resumeMainLoop).toHaveBeenCalled();

      app.tftStreamer.stop();
    });

    it('shows helpful Vietnamese toast when Android is on cellular and user connects to 192.168.4.1', () => {
      const espWsInput = env.registerEl(createFakeElement('espWsInput', { value: 'ws://192.168.4.1:81' }));
      const btnConnectEspWs = env.registerEl(createFakeElement('btnConnectEspWs'));
      const app = {
        dom: { espWsInput, btnConnectEspWs },
        showToast: vi.fn()
      };

      const binder = new GlobalEventBinder(app);
      binder._bindSoftApNetworkHint();

      globalThis.window.SignCamAndroidBridge = {
        getNetworkHint: vi.fn(() => 'cellular')
      };

      env.doc.dispatchEvent({ type: 'click', target: btnConnectEspWs });
      expect(app.showToast).toHaveBeenCalledTimes(1);
      const toastMsg = app.showToast.mock.calls[0][0];
      expect(toastMsg).toContain('SignCam-AI');
      expect(toastMsg).toContain('192.168.4.1');

      // On Wi-Fi: no cellular warning
      app.showToast.mockClear();
      globalThis.window.SignCamAndroidBridge.getNetworkHint = vi.fn(() => 'wifi');
      env.doc.dispatchEvent({ type: 'click', target: btnConnectEspWs });
      expect(app.showToast).not.toHaveBeenCalled();

      // Non-SoftAP LAN IP on cellular: no SoftAP warning
      app.showToast.mockClear();
      globalThis.window.SignCamAndroidBridge.getNetworkHint = vi.fn(() => 'cellular');
      espWsInput.value = 'ws://192.168.1.50:81';
      env.doc.dispatchEvent({ type: 'click', target: btnConnectEspWs });
      expect(app.showToast).not.toHaveBeenCalled();
    });
  });
});
