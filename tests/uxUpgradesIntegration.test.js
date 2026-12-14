import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

import { BlindMobilityAssistant, MobilityMode } from '@/blind/mobilityAssistant.js';
import { BlindSpeechQueue, SpeechPriority } from '@/blind/speechQueue.js';
import {
  CLEAR_PATH_REASSURANCE_TEXT,
  HAPTIC_PATTERNS,
  NIGHT_VISION_HINT_TEXT
} from '@/blind/ux/index.js';
import { BlindModeController } from '@/ui/controllers/BlindModeController.js';
import { SpeechTutorController } from '@/ui/controllers/SpeechTutorController.js';
import { SpeechCurriculumManager } from '@/speechTutor/speechCurriculum.js';
import {
  BREAK_HINT_MESSAGE,
  SCAFFOLD_PASS_SCORE
} from '@/speechTutor/pedagogy/index.js';
import { SPEECH_PROGRESS_STORAGE_KEY } from '@/speechTutor/gamification/index.js';

vi.mock('@/ui/effects/confettiCelebration.js', () => ({
  fireCelebrationConfetti: vi.fn()
}));

import { fireCelebrationConfetti } from '@/ui/effects/confettiCelebration.js';

function createMockTts() {
  return {
    isSpeaking: false,
    speak: vi.fn(),
    stop: vi.fn(),
    getLockedVoiceName: vi.fn(() => 'Microsoft HoaiMy Online (Natural) - Vietnamese')
  };
}

function createFakeElement(tag = 'div', extra = {}) {
  const listeners = new Map();
  const children = [];
  const classes = new Set();
  const attrs = new Map();
  let text = '';
  const el = {
    tagName: tag.toUpperCase(),
    style: {},
    dataset: { ...(extra.dataset || {}) },
    value: '',
    title: '',
    href: '',
    src: '',
    type: '',
    children,
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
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
    get className() {
      return [...classes].join(' ');
    },
    set className(val) {
      classes.clear();
      String(val || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((c) => classes.add(c));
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
    innerHTML: '',
    focus: vi.fn()
  };
  return el;
}

describe('UX Upgrades Integration — Wave 2 (Blind UX Pro + Speech Tutor Pedagogy/Rewards/Breakdown)', () => {
  let prevDocument;
  let prevNavigatorDescriptor;
  let vibrateMock;

  beforeEach(() => {
    prevDocument = globalThis.document;
    prevNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    vibrateMock = vi.fn(() => true);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: { vibrate: vibrateMock }
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.document = prevDocument;
    if (prevNavigatorDescriptor) {
      Object.defineProperty(globalThis, 'navigator', prevNavigatorDescriptor);
    }
  });

  describe('A. Blind Mode Integration (AdaptiveFrameGuard + OrientationCompanion + BlindModeController)', () => {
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

    it('kích hoạt stillness power-saving sau >= 5 frame tĩnh, thức dậy tức thì khi có vật cản gần và cập nhật #blindPowerSaveBadge', () => {
      globalThis.document = {
        createElement: (tag) => createFakeElement(tag),
        querySelectorAll: () => [],
        getElementById: () => null,
        body: { classList: createFakeElement('body').classList }
      };

      const dom = {
        btnBlindEnvStreet: createFakeElement('button'),
        btnBlindEnvHome: createFakeElement('button'),
        btnBlindEnvPublic: createFakeElement('button'),
        btnBlindEnvQuiet: createFakeElement('button'),
        btnBlindThreeZoneScan: createFakeElement('button'),
        blindFocusModeBadge: createFakeElement('span'),
        blindActiveDetectorsList: createFakeElement('div'),
        blindVoiceSyncBadge: createFakeElement('span'),
        blindPowerSaveBadge: createFakeElement('span')
      };

      const ctrl = new BlindModeController({
        dom,
        tts: createMockTts(),
        blindSpeechQueue: speechQueue,
        mobilityAssistant: assistant,
        showToast: vi.fn()
      });
      ctrl.initWorkspace();

      expect(assistant.isPowerSaving).toBe(false);
      expect(dom.blindPowerSaveBadge.textContent).toBe('⚡ Quét chủ động');

      const farStaticDet = [
        {
          id: 'chair_far',
          label: 'chair',
          vietnameseName: 'Ghế ngồi',
          score: 90,
          distanceMeters: 3.6,
          box: { x: 0.12, y: 0.48, w: 0.14, h: 0.2, centerX: 0.19, centerY: 0.58 }
        }
      ];

      let lastRes = null;
      for (let i = 0; i < 5; i += 1) {
        lastRes = assistant.processDetectionsFrame(farStaticDet, 1000 + i * 200);
      }

      expect(lastRes.adaptiveFrame.isPowerSaving).toBe(true);
      expect(assistant.isPowerSaving).toBe(true);
      expect(assistant.recommendedIntervalMs).toBeGreaterThan(assistant.getFocusState().visionIntervalMs);
      expect(dom.blindPowerSaveBadge.textContent).toBe('⚡ Tiết kiệm pin (Đứng yên)');
      expect(dom.blindPowerSaveBadge.dataset.powerSaving).toBe('true');

      // Vật cản gần <= 1.5m lập tức đánh thức
      const nearDet = [
        {
          id: 'pole_near',
          label: 'pole',
          vietnameseName: 'Cột sắt',
          score: 95,
          distanceMeters: 0.9,
          riskLevel: 'DANGER',
          box: { x: 0.45, y: 0.15, w: 0.12, h: 0.7, centerX: 0.51, centerY: 0.5 }
        }
      ];
      const wakeRes = assistant.processDetectionsFrame(nearDet, 2400);
      expect(wakeRes.adaptiveFrame.isPowerSaving).toBe(false);
      expect(assistant.isPowerSaving).toBe(false);
      expect(dom.blindPowerSaveBadge.textContent).toBe('⚡ Quét chủ động');
      expect(dom.blindPowerSaveBadge.dataset.powerSaving).toBe('false');
    });

    it('phát gợi ý bật Ban đêm hồng ngoại qua speechQueue khi thiếu sáng liên tiếp ở DAY_VISION', () => {
      const speakSpy = vi.spyOn(speechQueue, 'speak');
      expect(assistant.currentMode).toBe(MobilityMode.DAY_VISION);

      for (let i = 0; i < 4; i += 1) {
        assistant.processDetectionsFrame([], 1000 + i * 500, 640, 480, { avgBrightness: 24 });
      }

      const lowLightCall = speakSpy.mock.calls.find(
        ([text, opts]) =>
          text === NIGHT_VISION_HINT_TEXT &&
          opts?.priority === SpeechPriority.SYSTEM_FEEDBACK &&
          opts?.categoryKey === 'env:low_light'
      );
      expect(lowLightCall).toBeDefined();

      // Ở NIGHT_VISION không phát lặp lại gợi ý
      speakSpy.mockClear();
      assistant.setMode(MobilityMode.NIGHT_VISION);
      speakSpy.mockClear();
      for (let i = 0; i < 5; i += 1) {
        assistant.processDetectionsFrame([], 30000 + i * 500, 640, 480, { avgBrightness: 15 });
      }
      const nightLowLightCall = speakSpy.mock.calls.find(
        ([, opts]) => opts?.categoryKey === 'env:low_light'
      );
      expect(nightLowLightCall).toBeUndefined();
    });

    it('phát nhịp an tâm Clear-Path Reassurance khi thoát nguy hiểm và hỗ trợ nút #btnBlindThreeZoneScan', () => {
      globalThis.document = {
        createElement: (tag) => createFakeElement(tag),
        querySelectorAll: () => [],
        getElementById: () => null,
        body: { classList: createFakeElement('body').classList }
      };

      const speakSpy = vi.spyOn(speechQueue, 'speak');
      const dom = {
        btnBlindEnvStreet: createFakeElement('button'),
        btnBlindThreeZoneScan: createFakeElement('button'),
        blindFocusModeBadge: createFakeElement('span'),
        blindActiveDetectorsList: createFakeElement('div'),
        blindVoiceSyncBadge: createFakeElement('span'),
        blindPowerSaveBadge: createFakeElement('span')
      };
      const showToast = vi.fn();
      const ctrl = new BlindModeController({
        dom,
        tts: createMockTts(),
        blindSpeechQueue: speechQueue,
        mobilityAssistant: assistant,
        showToast
      });
      ctrl.initWorkspace();

      // 1. Frame nguy hiểm (DANGER)
      const dangerDet = [
        {
          id: 'pole_danger',
          label: 'pole',
          vietnameseName: 'Cột điện',
          score: 96,
          distanceMeters: 0.7,
          riskLevel: 'DANGER',
          box: { x: 0.44, y: 0.1, w: 0.12, h: 0.8, centerX: 0.5, centerY: 0.5 }
        }
      ];
      assistant.processDetectionsFrame(dangerDet, 1000);
      expect(assistant.safetyStatus).toBe('DANGER');

      // 2. 3 frame an toàn liên tiếp (vật thể ở rất xa > 2.6m => CLEAR -> SAFE)
      speakSpy.mockClear();
      vibrateMock.mockClear();
      const safeDet = [
        {
          id: 'bench_far',
          label: 'bench',
          vietnameseName: 'Ghế đá',
          score: 91,
          distanceMeters: 4.5,
          box: { x: 0.75, y: 0.5, w: 0.08, h: 0.12, centerX: 0.79, centerY: 0.56 }
        }
      ];
      let lastRes = null;
      for (let i = 0; i < 3; i += 1) {
        lastRes = assistant.processDetectionsFrame(safeDet, 2000 + i * 300);
      }

      expect(lastRes.clearPathReassurance.shouldAnnounce).toBe(true);
      expect(vibrateMock).toHaveBeenCalledWith(HAPTIC_PATTERNS.CLEAR_PATH);
      const clearPathCall = speakSpy.mock.calls.find(
        ([text, opts]) =>
          text === CLEAR_PATH_REASSURANCE_TEXT &&
          opts?.priority === SpeechPriority.SYSTEM_FEEDBACK &&
          opts?.categoryKey === 'env:clear_path'
      );
      expect(clearPathCall).toBeDefined();

      // 3. Bấm nút Quét 3 hướng -> đọc 1 câu qua speechQueue + rung CONFIRM
      speakSpy.mockClear();
      vibrateMock.mockClear();
      dom.btnBlindThreeZoneScan.click();

      expect(vibrateMock).toHaveBeenCalledWith(HAPTIC_PATTERNS.CONFIRM);
      const threeZoneCall = speakSpy.mock.calls.find(
        ([, opts]) =>
          opts?.priority === SpeechPriority.SYSTEM_FEEDBACK &&
          opts?.categoryKey === 'scan:three_zone'
      );
      expect(threeZoneCall).toBeDefined();
      expect(threeZoneCall[0]).toContain('ghế đá');
      expect(showToast).toHaveBeenCalled();
    });
  });

  describe('B. Speech Tutor Integration (8 Danh mục / 68 Bài + Coach + Breakdown + Gamification)', () => {
    let storageMap;
    let fakeStorage;
    let prevLocalStorage;

    beforeEach(() => {
      storageMap = new Map();
      fakeStorage = {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: (k) => storageMap.delete(k)
      };
      prevLocalStorage = globalThis.localStorage;
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        writable: true,
        value: fakeStorage
      });

      globalThis.document = {
        createElement: (tag) => createFakeElement(tag),
        querySelectorAll: () => [],
        getElementById: () => null,
        body: { classList: createFakeElement('body').classList }
      };
    });

    afterEach(() => {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        writable: true,
        value: prevLocalStorage
      });
    });

    function createSpeechWorkspace() {
      const catIds = ['alphabet', 'words', 'sentences', 'tones', 'kids', 'breath', 'pairs', 'daily_survival'];
      const speechCatCards = catIds.map((cat) => {
        const el = createFakeElement('div', { dataset: { cat } });
        if (cat === 'alphabet') el.classList.add('active');
        return el;
      });

      const dom = {
        speechCatCards,
        speechLessonChipsList: createFakeElement('div'),
        speechGamificationBar: createFakeElement('div'),
        speechLevelBadge: createFakeElement('span'),
        speechStreakBadge: createFakeElement('span'),
        speechBadgesCount: createFakeElement('span'),
        speechBadgesTray: createFakeElement('div'),
        btnSpeechNextRecommended: createFakeElement('button'),
        speechCoachCard: createFakeElement('div'),
        speechMicroStepsList: createFakeElement('div'),
        speechPedagogyCues: createFakeElement('div'),
        speechCoachHeadline: createFakeElement('div'),
        speechCoachTip: createFakeElement('div'),
        speechBreakdownPanel: createFakeElement('div'),
        speechPillarMouthVal: createFakeElement('strong'),
        speechPillarMouthBar: createFakeElement('div'),
        speechPillarBreathVal: createFakeElement('strong'),
        speechPillarBreathBar: createFakeElement('div'),
        speechPillarPitchVal: createFakeElement('strong'),
        speechPillarPitchBar: createFakeElement('div'),
        speechHoldProgressBar: createFakeElement('div'),
        speechHoldProgressVal: createFakeElement('strong'),
        speechActiveLessonTitle: createFakeElement('h3'),
        speechActiveSampleWord: createFakeElement('div'),
        speechTargetPitchHz: createFakeElement('span'),
        speechMouthShapeText: createFakeElement('div'),
        speechTonguePositionText: createFakeElement('div'),
        speechVibrationNoteText: createFakeElement('div'),
        speechLiveScoreVal: createFakeElement('div'),
        speechScoreCircle: createFakeElement('div'),
        speechScoreFill: createFakeElement('div'),
        speechLivePitchHz: createFakeElement('strong'),
        speechFeedbackMessage: createFakeElement('div'),
        speechVisemeSvg: createFakeElement('svg')
      };

      const app = {
        dom,
        showToast: vi.fn()
      };

      const ctrl = new SpeechTutorController(app);
      ctrl.initWorkspace();
      return { ctrl, dom, app, speechCatCards };
    }

    it('tích hợp đủ 8 danh mục (68 bài), hiển thị độ khó & sao, và nhảy đúng tới 3 danh mục trị liệu mới', () => {
      const allLessons = SpeechCurriculumManager.getLessons();
      expect(allLessons).toHaveLength(68);
      expect(SpeechCurriculumManager.getCategories()).toHaveLength(8);

      const { ctrl, dom, speechCatCards } = createSpeechWorkspace();

      // Bấm danh mục Khởi Động Hơi Thở (6 bài)
      speechCatCards.find((c) => c.dataset.cat === 'breath').click();
      expect(ctrl.activeSpeechCategory).toBe('breath');
      expect(dom.speechLessonChipsList.children).toHaveLength(6);
      expect(dom.speechLessonChipsList.children[0].textContent).toContain('Dễ');

      // Bấm danh mục Cặp Âm Dễ Nhầm (8 bài)
      speechCatCards.find((c) => c.dataset.cat === 'pairs').click();
      expect(ctrl.activeSpeechCategory).toBe('pairs');
      expect(dom.speechLessonChipsList.children).toHaveLength(8);

      // Bấm danh mục Giao Tiếp Đời Sống (8 bài)
      speechCatCards.find((c) => c.dataset.cat === 'daily_survival').click();
      expect(ctrl.activeSpeechCategory).toBe('daily_survival');
      expect(dom.speechLessonChipsList.children).toHaveLength(8);

      // Nút gợi ý bài tiếp theo nhảy sang bài breath chưa học đầu tiên
      dom.btnSpeechNextRecommended.click();
      expect(ctrl.activeSpeechCategory).toBe('breath');
      expect(ctrl.activeSpeechLesson.category).toBe('breath');
    });

    it('hiển thị 3 bước vi mô + cues sư phạm, cập nhật 3 trụ cột điểm + thanh giữ 450ms và hạ ngưỡng 68% sau >= 3 lần thử chưa đạt', () => {
      const { ctrl, dom } = createSpeechWorkspace();

      // 3 bước vi mô & 3 thẻ cues sư phạm
      expect(dom.speechMicroStepsList.children).toHaveLength(3);
      expect(dom.speechPedagogyCues.children).toHaveLength(3);
      const cueKeys = dom.speechPedagogyCues.children.map((c) => c.dataset.cueKey);
      expect(cueKeys).toEqual(['breathCue', 'tactileCue', 'commonMistake']);

      // Bấm chuyển sang bước 2 (Khẩu hình trước gương)
      dom.speechMicroStepsList.children[1].click();
      expect(ctrl.learnerCoach.getCurrentStepIndex()).toBe(1);
      expect(dom.speechMicroStepsList.children[1].getAttribute('aria-current')).toBe('step');

      // Cập nhật realtime 3 trụ cột + thanh giữ ổn định 450ms qua onProgress
      ctrl.speechPracticeEngine.onProgress({
        score: 72,
        pitch: 182,
        volume: 32,
        feedback: 'Đang tiến bộ tốt!',
        breakdown: {
          mouth: 86,
          breath: 70,
          pitch: 58,
          holdProgress: 0.65
        }
      });

      expect(dom.speechPillarMouthVal.textContent).toBe('86%');
      expect(dom.speechPillarMouthBar.style.width).toBe('86%');
      expect(dom.speechPillarBreathVal.textContent).toBe('70%');
      expect(dom.speechPillarBreathBar.style.width).toBe('70%');
      expect(dom.speechPillarPitchVal.textContent).toBe('58%');
      expect(dom.speechPillarPitchBar.style.width).toBe('58%');
      expect(dom.speechHoldProgressBar.style.width).toBe('65%');
      expect(dom.speechHoldProgressBar.getAttribute('aria-valuenow')).toBe('65');

      // 3 lần thử liên tiếp chưa đạt 80% -> tự động kích hoạt scaffolding hạ ngưỡng 68% + hiện lời khuyên nghỉ thở ấm áp
      expect(ctrl.speechPracticeEngine.passThreshold).toBe(80);
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        ctrl.speechPracticeEngine.onProgress({
          score: 60,
          pitch: 170,
          volume: 28,
          breakdown: { mouth: 75, breath: 55, pitch: 50, holdProgress: 0 }
        });
        // Kết thúc hơi phát âm -> ghi nhận 1 lần thử
        ctrl.speechPracticeEngine.onProgress({
          score: 0,
          pitch: 0,
          volume: 0,
          breakdown: { mouth: 75, breath: 0, pitch: 0, holdProgress: 0 }
        });
      }

      expect(ctrl.speechPracticeEngine.passThreshold).toBe(SCAFFOLD_PASS_SCORE);
      expect(SCAFFOLD_PASS_SCORE).toBe(68);
      expect(dom.speechCoachHeadline.textContent).toContain(BREAK_HINT_MESSAGE);
      expect(dom.speechCoachHeadline.textContent.toLowerCase()).not.toContain('sai rồi');
      expect(dom.speechCoachTip.textContent.length).toBeGreaterThan(5);
    });

    it('thưởng XP, Sao, Streak, Huy hiệu, Confetti, Rung xúc giác và Toast chúc mừng khi onSuccess', () => {
      const { ctrl, dom, app, speechCatCards } = createSpeechWorkspace();

      // Chọn danh mục breath để mở khóa cả huy hiệu first_breath + first_star + master_85
      speechCatCards.find((c) => c.dataset.cat === 'breath').click();
      const breathLesson = ctrl.activeSpeechLesson;

      ctrl.speechPracticeEngine.onSuccess(breathLesson, 90);

      expect(fireCelebrationConfetti).toHaveBeenCalledTimes(1);
      expect(vibrateMock).toHaveBeenCalled();

      const summary = ctrl.rewardSystem.getSummary();
      expect(summary.totalXp).toBeGreaterThanOrEqual(20);
      expect(summary.streak).toBe(1);
      expect(summary.lessonProgress[breathLesson.id].bestStars).toBe(3);
      expect(summary.unlockedBadges.map((b) => b.id)).toEqual(
        expect.arrayContaining(['first_breath', 'first_star', 'master_85'])
      );

      // Giao diện thanh Gamification & chip bài học được cập nhật ngay lập tức
      expect(dom.speechLevelBadge.textContent).toContain(`${summary.totalXp} XP`);
      expect(dom.speechStreakBadge.textContent).toBe('🔥 1 ngày');
      expect(dom.speechBadgesCount.textContent).toBe(`🏅 ${summary.unlockedBadges.length}/8 huy hiệu`);
      expect(dom.speechBadgesTray.children.length).toBe(summary.unlockedBadges.length);
      expect(dom.speechLessonChipsList.children[0].textContent).toContain('★★★');

      // Toast chúc mừng nêu rõ sao, XP và huy hiệu mới mở khóa
      const lastToast = app.showToast.mock.calls.at(-1)?.[0] || '';
      expect(lastToast).toContain('★★★');
      expect(lastToast).toContain('XP');
      expect(lastToast).toContain('Hơi Thở Đầu Tiên');

      // Đã lưu bền vững vào localStorage
      expect(storageMap.has(SPEECH_PROGRESS_STORAGE_KEY)).toBe(true);
    });
  });

  describe('C. Contract Check — app.html & DomRegistry.js chứa đủ toàn bộ DOM ID nâng cấp', () => {
    it('app.html và DomRegistry.js khai báo đầy đủ tất cả ID & danh mục của Wave 2', () => {
      const html = readFileSync('app.html', 'utf8');
      const registry = readFileSync('src/core/state/DomRegistry.js', 'utf8');

      const requiredIds = [
        // Blind Mode
        'btnBlindThreeZoneScan',
        'blindPowerSaveBadge',
        // Speech Gamification
        'speechGamificationBar',
        'speechLevelBadge',
        'speechStreakBadge',
        'speechBadgesCount',
        'speechBadgesTray',
        'btnSpeechNextRecommended',
        // Speech Coach
        'speechCoachCard',
        'speechMicroStepsList',
        'speechPedagogyCues',
        'speechCoachHeadline',
        'speechCoachTip',
        // Speech 3-pillar breakdown
        'speechBreakdownPanel',
        'speechPillarMouthVal',
        'speechPillarMouthBar',
        'speechPillarBreathVal',
        'speechPillarBreathBar',
        'speechPillarPitchVal',
        'speechPillarPitchBar',
        'speechHoldProgressBar'
      ];

      for (const id of requiredIds) {
        expect(html).toContain(id);
        expect(registry).toContain(id);
      }

      // 3 danh mục trị liệu mới + đủ 8 thẻ .speech-cat-card
      expect(html).toContain('data-cat="breath"');
      expect(html).toContain('data-cat="pairs"');
      expect(html).toContain('data-cat="daily_survival"');
      const catCardMatches = html.match(/speech-cat-card/g) || [];
      expect(catCardMatches.length).toBe(8);
    });
  });
});
