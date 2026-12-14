import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

import { BlindMobilityAssistant } from '@/blind/mobilityAssistant.js';
import { BlindSpeechQueue, SpeechPriority } from '@/blind/speechQueue.js';
import { AudioDescriptionEngine } from '@/blind/audioDescription.js';
import { MotionClassification } from '@/blind/motion/index.js';
import { VoiceFlowState } from '@/blind/gemini-live/index.js';
import { BlindModeController } from '@/ui/controllers/BlindModeController.js';

function createMockTts() {
  return {
    isSpeaking: false,
    speak: vi.fn(),
    stop: vi.fn(),
    getLockedVoiceName: vi.fn(() => 'Microsoft HoaiMy Online (Natural) - Vietnamese')
  };
}

function createFakeElement(tag = 'div') {
  const listeners = new Map();
  const children = [];
  const classes = new Set();
  const attrs = new Map();
  let text = '';
  const el = {
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    value: '',
    title: '',
    children,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) {
          classes.add(c);
        } else {
          classes.delete(c);
        }
      },
      contains: (c) => classes.has(c)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    addEventListener: (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    click: () => {
      for (const fn of listeners.get('click') || []) fn();
    },
    appendChild: (child) => {
      children.push(child);
      return child;
    },
    get textContent() {
      return text;
    },
    set textContent(val) {
      text = String(val);
      if (text === '') children.length = 0;
    },
    focus: vi.fn()
  };
  return el;
}

describe('Blind Mode Integration: EnvironmentScheduler + EgoMotionGuard + Focus Mode + Single Voice', () => {
  let mockTts;
  let speechQueue;
  let assistant;

  beforeEach(() => {
    mockTts = createMockTts();
    speechQueue = new BlindSpeechQueue(mockTts, {
      minIntervalMs: 0,
      duplicateCooldownMs: 3500
    });
    assistant = new BlindMobilityAssistant(speechQueue, { setIrBrightness: vi.fn() });
  });

  describe('1. Chuyển môi trường (street -> home -> public -> quiet) bật/tắt detector & lọc sớm objectDetector', () => {
    it('đồng bộ đúng ma trận module và cấu hình lọc sớm InfraredObjectDetector trên cả 4 môi trường', () => {
      // Street (mặc định)
      let active = assistant.getActiveModules();
      expect(active.profileId).toBe('street');
      expect(active.modules.crosswalk).toBe(true);
      expect(active.modules.signage).toBe(true);
      expect(active.modules.opticalExpansion).toBe(true);
      expect(active.modules.objectFinder).toBe(false);
      expect(assistant.objectDetector.getFilterConfig().maxResults).toBe(6);
      expect(assistant.objectDetector.getFilterConfig().allowedLabels.has('car')).toBe(true);

      // Home
      assistant.setEnvironmentProfile('home');
      active = assistant.getActiveModules();
      expect(active.profileId).toBe('home');
      expect(active.modules.crosswalk).toBe(false);
      expect(active.modules.signage).toBe(false);
      expect(active.modules.opticalExpansion).toBe(false);
      expect(active.modules.objectFinder).toBe(true);
      expect(assistant.objectDetector.getFilterConfig().maxResults).toBe(5);
      expect(assistant.objectDetector.getFilterConfig().allowedLabels.has('bottle')).toBe(true);
      expect(assistant.objectDetector.getFilterConfig().allowedLabels.has('car')).toBe(false);

      // Public
      assistant.setEnvironmentProfile('public');
      active = assistant.getActiveModules();
      expect(active.profileId).toBe('public');
      expect(active.modules.crosswalk).toBe(false);
      expect(active.modules.signage).toBe(true);
      expect(active.modules.opticalExpansion).toBe(true);
      expect(active.modules.objectFinder).toBe(false);
      expect(assistant.objectDetector.getFilterConfig().maxResults).toBe(5);

      // Quiet (chỉ nguy hiểm)
      assistant.setEnvironmentProfile('quiet');
      active = assistant.getActiveModules();
      expect(active.profileId).toBe('quiet');
      expect(active.modules.crosswalk).toBe(false);
      expect(active.modules.signage).toBe(false);
      expect(active.modules.sonar).toBe(false);
      expect(active.modules.audioDescription).toBe(false);
      expect(active.modules.opticalExpansion).toBe(true);
      expect(assistant.objectDetector.getFilterConfig().maxResults).toBe(3);
    });

    it('thực sự bỏ qua crosswalk, signage và audioDescription khi môi trường tắt chúng để chống lag', () => {
      const audioDesc = new AudioDescriptionEngine(speechQueue, {
        detectorScheduler: assistant.detectorScheduler
      });

      // Chuyển sang HOME: crosswalk & signage phải bị skip
      assistant.setEnvironmentProfile('home');
      const crosswalkHome = assistant.navigateCrosswalk({ width: 4, height: 4, data: new Uint8ClampedArray(64) }, 1000);
      expect(crosswalkHome.skipped).toBe(true);
      expect(crosswalkHome.reason).toBe('disabled_by_profile');

      const signageHome = assistant.readSignage('P.204', 1.5, 1000);
      expect(signageHome.skipped).toBe(true);
      expect(signageHome.reason).toBe('disabled_by_profile');

      // Chuyển sang QUIET: audioDescription bị tắt hoàn toàn
      assistant.setEnvironmentProfile('quiet');
      const descQuiet = audioDesc.describeOppositeGesture('xin_chao', 'Xin chào', 2000);
      expect(descQuiet).toBe(false);
      expect(mockTts.speak).not.toHaveBeenCalled();

      // Chuyển sang STREET: signage và crosswalk chạy thật
      assistant.setEnvironmentProfile('street');
      const signageStreet = assistant.readSignage('P.101', 1.5, 3000);
      expect(signageStreet.skipped).toBeUndefined();
    });
  });

  describe('2. Focus Mode Tìm Đồ (Offline & Gemini Live): tắt spam nền, giữ cảnh báo < 0.85m, duck TTS cục bộ', () => {
    it('bật tìm đồ offline tắt crosswalk/signage/audioDescription, chặn spam người & đồ vật xa nhưng giữ cảnh báo < 0.85m', () => {
      assistant.setEnvironmentProfile('street');
      const startRes = assistant.startFinding('chai nước');
      expect(startRes.supported).toBe(true);

      const focusState = assistant.getFocusState();
      expect(focusState.mode).toBe('object_finding');
      expect(focusState.isObjectFinding).toBe(true);
      expect(focusState.modules.crosswalk).toBe(false);
      expect(focusState.modules.signage).toBe(false);
      expect(focusState.modules.audioDescription).toBe(false);
      expect(focusState.modules.objectFinder).toBe(true);

      // Crosswalk & signage bị tắt trong Focus Mode
      expect(assistant.navigateCrosswalk({ width: 2, height: 2, data: new Uint8ClampedArray(16) }, 1000).skipped).toBe(true);
      expect(assistant.readSignage('EXIT', 1.5, 1000).skipped).toBe(true);

      mockTts.speak.mockClear();

      // Frame có: 2 người đứng xa (1.8m, 2.5m), 1 ghế (1.6m), 1 chai nước mục tiêu (1.2m), và 1 cột điện cực gần (0.7m)
      const detections = [
        {
          id: 'p1',
          label: 'person',
          vietnameseName: 'Người đi bộ',
          icon: '🚶',
          categoryType: 'human',
          score: 92,
          distanceMeters: 1.8,
          box: { x: 0.2, y: 0.2, w: 0.15, h: 0.4, centerX: 0.275, centerY: 0.4 }
        },
        {
          id: 'p2',
          label: 'person',
          vietnameseName: 'Người đi bộ',
          icon: '🚶',
          categoryType: 'human',
          score: 90,
          distanceMeters: 2.5,
          box: { x: 0.7, y: 0.2, w: 0.12, h: 0.3, centerX: 0.76, centerY: 0.35 }
        },
        {
          id: 'c1',
          label: 'chair',
          vietnameseName: 'Ghế ngồi',
          icon: '🪑',
          categoryType: 'obstacle',
          score: 88,
          distanceMeters: 1.6,
          box: { x: 0.1, y: 0.5, w: 0.18, h: 0.28, centerX: 0.19, centerY: 0.64 }
        },
        {
          id: 'b1',
          label: 'bottle',
          vietnameseName: 'Chai nước',
          icon: '🍾',
          categoryType: 'item',
          score: 95,
          distanceMeters: 1.2,
          box: { x: 0.48, y: 0.52, w: 0.08, h: 0.24, centerX: 0.52, centerY: 0.64 }
        },
        {
          id: 'pole1',
          label: 'pole',
          vietnameseName: 'Cột sắt',
          icon: '💈',
          categoryType: 'obstacle',
          score: 96,
          distanceMeters: 0.7,
          riskLevel: 'DANGER',
          box: { x: 0.45, y: 0.1, w: 0.1, h: 0.8, centerX: 0.5, centerY: 0.5 }
        }
      ];

      const frameRes = assistant.processDetectionsFrame(detections, 2000);

      // Lọc bỏ hoàn toàn 2 người đi xa và ghế nền, chỉ giữ mục tiêu bottle và cột cực gần <= 0.85m
      const keptLabels = frameRes.detections.map((d) => d.label);
      expect(keptLabels).toContain('bottle');
      expect(keptLabels).toContain('pole');
      expect(keptLabels).not.toContain('person');
      expect(keptLabels).not.toContain('chair');
      expect(frameRes.filtered.suppressedCount).toBeGreaterThanOrEqual(3);

      // Cảnh báo khẩn cấp <= 0.85m vẫn được phát qua TTS
      const spokenTexts = mockTts.speak.mock.calls.map((c) => c[0]);
      expect(spokenTexts.some((t) => t.includes('Cột sắt'))).toBe(true);
      expect(spokenTexts.some((t) => t.includes('Người đi bộ'))).toBe(false);
      expect(spokenTexts.some((t) => t.includes('Ghế ngồi'))).toBe(false);

      // Dừng tìm đồ -> quay về chế độ bình thường
      assistant.stopFinding();
      expect(assistant.getFocusState().mode).toBe('normal');
      expect(assistant.getFocusState().isObjectFinding).toBe(false);
    });

    it('khi Gemini Live đang SEARCHING tự duck toàn bộ TTS cục bộ (< EMERGENCY), tăng visionIntervalMs lên 220ms, vẫn giữ cảnh báo < 0.85m', () => {
      assistant.setFocusMode('object_finding', 'chìa khóa', { geminiLiveActive: true });

      const state = assistant.getFocusState();
      expect(state.mode).toBe('object_finding');
      expect(state.geminiLiveActive).toBe(true);
      expect(state.visionIntervalMs).toBeGreaterThanOrEqual(220);

      mockTts.speak.mockClear();

      // Thông báo cảnh nền / vật cản thường / hệ thống / tìm đồ cục bộ đều bị duck khi Gemini Live đang nói
      expect(speechQueue.speak('Có người bên trái cách 2 mét', { priority: SpeechPriority.SCENE_INFO })).toBe(false);
      expect(speechQueue.speak('Chú ý có ghế phía trước', { priority: SpeechPriority.OBSTACLE_WARNING })).toBe(false);
      expect(speechQueue.speak('Đã chuyển chế độ', { priority: SpeechPriority.SYSTEM_FEEDBACK })).toBe(false);
      expect(speechQueue.speak('Đang tìm chìa khóa', { priority: SpeechPriority.FIND_OBJECT })).toBe(false);
      expect(mockTts.speak).not.toHaveBeenCalled();

      // Nhưng va chạm khẩn cấp < 0.85m (EMERGENCY) VẪN PHẢI xuyên qua để bảo vệ người dùng
      const emergencyDet = [
        {
          id: 'em_stairs',
          label: 'stairs',
          vietnameseName: 'Bậc cầu thang',
          icon: '🪜',
          categoryType: 'obstacle',
          score: 96,
          distanceMeters: 0.65,
          riskLevel: 'DANGER',
          box: { x: 0.3, y: 0.5, w: 0.4, h: 0.4, centerX: 0.5, centerY: 0.7 }
        }
      ];
      assistant.processDetectionsFrame(emergencyDet, 3000);
      expect(mockTts.speak).toHaveBeenCalledTimes(1);
      expect(mockTts.speak.mock.calls[0][0]).toContain('Bậc cầu thang');

      // Tắt Gemini Live -> trở lại normal & mở khóa TTS cục bộ
      assistant.setFocusMode('normal', '', { geminiLiveActive: false });
      expect(assistant.getFocusState().geminiLiveActive).toBe(false);
      expect(speechQueue.speak('Đã trở lại dẫn đường bình thường', { priority: SpeechPriority.SYSTEM_FEEDBACK })).toBe(true);
    });
  });

  describe('3. EgoMotionGuard: người đi bộ tiến về vật tĩnh không spam "lao tới", vật thật lao tới mới báo khẩn cấp', () => {
    it('người dùng tự bước đi về phía 3 vật tĩnh KHÔNG gây spam cảnh báo "lao tới"', () => {
      assistant.setEnvironmentProfile('street');
      mockTts.speak.mockClear();

      // Mô phỏng 6 frame (mỗi 200ms) người dùng bước đi tới -> cả 3 vật tĩnh đều nở đều cùng tốc độ
      let lastRes = null;
      for (let i = 0; i < 6; i++) {
        const scale = 1 + i * 0.08;
        const t = 1000 + i * 200;
        const detections = [
          {
            trackId: 'chair_left',
            label: 'chair',
            vietnameseName: 'Ghế ngồi',
            icon: '🪑',
            categoryType: 'obstacle',
            score: 90,
            distanceMeters: Number((2.6 - i * 0.15).toFixed(2)),
            box: { x: 0.1, y: 0.4, w: 0.15 * scale, h: 0.25 * scale, centerX: 0.2, centerY: 0.55 }
          },
          {
            trackId: 'pole_center',
            label: 'pole',
            vietnameseName: 'Cột điện',
            icon: '💈',
            categoryType: 'obstacle',
            score: 92,
            distanceMeters: Number((2.5 - i * 0.15).toFixed(2)),
            box: { x: 0.44, y: 0.25, w: 0.12 * scale, h: 0.35 * scale, centerX: 0.5, centerY: 0.45 }
          },
          {
            trackId: 'bench_right',
            label: 'bench',
            vietnameseName: 'Ghế đá',
            icon: '🪑',
            categoryType: 'obstacle',
            score: 89,
            distanceMeters: Number((2.7 - i * 0.15).toFixed(2)),
            box: { x: 0.72, y: 0.42, w: 0.16 * scale, h: 0.24 * scale, centerX: 0.8, centerY: 0.54 }
          }
        ];
        lastRes = assistant.processDetectionsFrame(detections, t);
      }

      expect(lastRes.motionAnalysis).not.toBeNull();
      expect(lastRes.motionAnalysis.egoExpansionRate).toBeGreaterThan(0);
      expect(lastRes.loomingAlerts).toHaveLength(0);
      for (const item of lastRes.motionAnalysis.results) {
        expect(item.shouldAlertLooming).toBe(false);
        expect(item.motionType).toBe(MotionClassification.USER_APPROACHING);
      }

      const spokenTexts = mockTts.speak.mock.calls.map((c) => c[0]);
      expect(spokenTexts.some((t) => t.toLowerCase().includes('lao tới'))).toBe(false);
    });

    it('xe máy thật sự lao nhanh về phía người dùng giữa khung hình kích hoạt cảnh báo EMERGENCY "lao tới"', () => {
      assistant.setEnvironmentProfile('street');
      mockTts.speak.mockClear();

      // 2 vật nền đứng yên + 1 xe máy nở cực nhanh trong 7 frame liên tiếp
      let triggeredLooming = false;
      for (let i = 0; i < 7; i++) {
        const t = 1000 + i * 200;
        const motoScale = 1 + i * 0.28;
        const detections = [
          {
            trackId: 'static_left',
            label: 'bench',
            vietnameseName: 'Ghế đá',
            icon: '🪑',
            categoryType: 'obstacle',
            score: 88,
            distanceMeters: 3.5,
            box: { x: 0.08, y: 0.45, w: 0.12, h: 0.18, centerX: 0.14, centerY: 0.54 }
          },
          {
            trackId: 'static_right',
            label: 'pole',
            vietnameseName: 'Cột điện',
            icon: '💈',
            categoryType: 'obstacle',
            score: 90,
            distanceMeters: 3.5,
            box: { x: 0.82, y: 0.3, w: 0.08, h: 0.32, centerX: 0.86, centerY: 0.46 }
          },
          {
            trackId: 'moto_fast',
            label: 'motorcycle',
            vietnameseName: 'Xe máy',
            icon: '🏍️',
            categoryType: 'vehicle',
            score: 96,
            distanceMeters: Number(Math.max(1.2, 3.8 - i * 0.4).toFixed(2)),
            box: {
              x: 0.42 - i * 0.02,
              y: 0.32 - i * 0.02,
              w: 0.12 * motoScale,
              h: 0.16 * motoScale,
              centerX: 0.5,
              centerY: 0.45
            }
          }
        ];
        const res = assistant.processDetectionsFrame(detections, t);
        if (res.loomingAlerts && res.loomingAlerts.length > 0) {
          triggeredLooming = true;
        }
      }

      expect(triggeredLooming).toBe(true);
      const spokenTexts = mockTts.speak.mock.calls.map((c) => c[0]);
      expect(spokenTexts.some((t) => t.toLowerCase().includes('lao tới') && t.includes('Xe máy'))).toBe(true);
    });
  });

  describe('4. BlindModeController: đồng bộ 1 giọng qua blindSpeechQueue, Gemini Live Focus Mode & UX status bar', () => {
    it('không gọi trực tiếp app.tts.speak mà đi 100% qua blindSpeechQueue và cập nhật đúng thanh trạng thái A11y', () => {
      const prevDoc = globalThis.document;
      globalThis.document = {
        createElement: (tag) => createFakeElement(tag),
        querySelectorAll: () => [],
        getElementById: () => null,
        body: { classList: createFakeElement('body').classList }
      };

      try {
        const dom = {
          btnBlindEnvStreet: createFakeElement('button'),
          btnBlindEnvHome: createFakeElement('button'),
          btnBlindEnvPublic: createFakeElement('button'),
          btnBlindEnvQuiet: createFakeElement('button'),
          btnBlindViewCamera: createFakeElement('button'),
          btnBlindViewRadar: createFakeElement('button'),
          btnBlindViewSplit: createFakeElement('button'),
          btnStartFindObject: createFakeElement('button'),
          btnStopFindObject: createFakeElement('button'),
          inputTargetObject: createFakeElement('input'),
          btnBlindGeminiLive: createFakeElement('button'),
          blindGeminiLiveStatus: createFakeElement('div'),
          blindActiveModulesBar: createFakeElement('div'),
          blindFocusModeBadge: createFakeElement('span'),
          blindActiveDetectorsList: createFakeElement('div'),
          blindVoiceSyncBadge: createFakeElement('span')
        };

        const directTtsSpy = createMockTts();
        const queuedSpeechSpy = vi.spyOn(speechQueue, 'speak');
        let mockGeminiState = { state: VoiceFlowState.IDLE, targetObject: '', isConnected: false };

        const app = {
          dom,
          tts: directTtsSpy,
          blindSpeechQueue: speechQueue,
          mobilityAssistant: assistant,
          audioDescription: new AudioDescriptionEngine(speechQueue, {
            detectorScheduler: assistant.detectorScheduler
          }),
          geminiLiveFinder: {
            getState: () => mockGeminiState,
            stop: vi.fn()
          },
          showToast: vi.fn()
        };

        const ctrl = new BlindModeController(app);
        ctrl.initWorkspace();

        // Chuyển sang môi trường Trong nhà bằng nút UI
        dom.btnBlindEnvHome.click();
        expect(directTtsSpy.speak).not.toHaveBeenCalled();
        expect(queuedSpeechSpy).toHaveBeenCalled();
        expect(dom.blindFocusModeBadge.textContent).toBe('🧭 Dẫn đường bình thường');
        expect(dom.blindVoiceSyncBadge.textContent).toBe('🔊 1 giọng Tiếng Việt đồng nhất');
        expect(dom.blindActiveDetectorsList.children).toHaveLength(5);

        const homeChips = Object.fromEntries(
          dom.blindActiveDetectorsList.children.map((c) => [c.dataset.detector, c.dataset.enabled])
        );
        expect(homeChips.objectDetector).toBe('true');
        expect(homeChips.crosswalk).toBe('false');
        expect(homeChips.signage).toBe('false');
        expect(homeChips.opticalExpansion).toBe('false');
        expect(homeChips.objectFinder).toBe('true');

        // Gemini Live chuyển sang SEARCHING -> bật Focus Mode + geminiLiveActive: true + cập nhật badge
        mockGeminiState = { state: VoiceFlowState.SEARCHING, targetObject: 'chai nước', isConnected: true };
        ctrl.handleGeminiLiveStateChange(VoiceFlowState.SEARCHING);
        expect(assistant.getFocusState().mode).toBe('object_finding');
        expect(assistant.getFocusState().geminiLiveActive).toBe(true);
        expect(dom.blindFocusModeBadge.textContent).toBe('🎯 Tập trung Tìm Đồ · Đã tắt spam nền');

        // Gemini Live dừng -> quay về bình thường
        mockGeminiState = { state: VoiceFlowState.IDLE, targetObject: '', isConnected: false };
        ctrl.handleGeminiLiveStateChange(VoiceFlowState.IDLE);
        expect(assistant.getFocusState().mode).toBe('normal');
        expect(assistant.getFocusState().geminiLiveActive).toBe(false);
        expect(dom.blindFocusModeBadge.textContent).toBe('🧭 Dẫn đường bình thường');
      } finally {
        globalThis.document = prevDoc;
      }
    });

    it('app.html và DomRegistry.js khai báo đầy đủ thanh trạng thái A11y mới', () => {
      const html = readFileSync('app.html', 'utf8');
      const registry = readFileSync('src/core/state/DomRegistry.js', 'utf8');
      const blindSubmoduleDir = 'src/ui/controllers/blind';
      const blindSubmoduleSrc = readdirSync(blindSubmoduleDir)
        .filter((f) => f.endsWith('.js'))
        .sort()
        .map((f) => readFileSync(`${blindSubmoduleDir}/${f}`, 'utf8'))
        .join('\n');
      const ctrlSrc =
        readFileSync('src/ui/controllers/BlindModeController.js', 'utf8') +
        '\n' +
        blindSubmoduleSrc;

      expect(html).toContain('id="blindActiveModulesBar"');
      expect(html).toContain('aria-live="polite"');
      expect(html).toContain('id="blindFocusModeBadge"');
      expect(html).toContain('id="blindActiveDetectorsList"');
      expect(html).toContain('id="blindVoiceSyncBadge"');

      expect(registry).toContain('blindActiveModulesBar');
      expect(registry).toContain('blindFocusModeBadge');
      expect(registry).toContain('blindActiveDetectorsList');
      expect(registry).toContain('blindVoiceSyncBadge');

      expect(ctrlSrc).not.toContain('this.app.tts.speak(');
      expect(ctrlSrc).not.toContain('.app.tts.speak(');
    });
  });
});
