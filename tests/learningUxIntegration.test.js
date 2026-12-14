import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/ui/effects/confettiCelebration.js', () => ({
  fireCelebrationConfetti: vi.fn()
}));

vi.mock('@/ui/render/signAvatar.js', () => ({
  SignAvatarRenderer: vi.fn().mockImplementation(() => ({
    playSign: vi.fn(),
    setPlaybackSpeed: vi.fn(),
    setSpeed: vi.fn(),
    setMirrorMode: vi.fn(),
    stop: vi.fn()
  }))
}));

import { TutorModeController } from '@/ui/controllers/TutorModeController.js';
import { SpeechTutorController } from '@/ui/controllers/SpeechTutorController.js';
import { SpeechCurriculumManager } from '@/speechTutor/speechCurriculum.js';
import {
  VSL_PROGRESS_STORAGE_KEY,
  DAILY_GOAL_STORAGE_KEY
} from '@/learning/progress/index.js';
import { fireCelebrationConfetti } from '@/ui/effects/confettiCelebration.js';

function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach((c) => set.add(c)),
    remove: (...cls) => cls.forEach((c) => set.delete(c)),
    toggle: (cls, force) => {
      if (typeof force === 'boolean') {
        if (force) set.add(cls);
        else set.delete(cls);
        return force;
      }
      if (set.has(cls)) {
        set.delete(cls);
        return false;
      }
      set.add(cls);
      return true;
    },
    contains: (cls) => set.has(cls)
  };
}

function createFakeElement(tag = 'div', attrs = {}) {
  const listeners = new Map();
  const attributes = new Map();
  const children = [];

  const el = {
    tagName: tag.toUpperCase(),
    id: attrs.id || '',
    className: attrs.className || '',
    type: attrs.type || '',
    value: attrs.value || '',
    title: '',
    href: '',
    src: '',
    dataset: { ...(attrs.dataset || {}) },
    style: { cssText: '' },
    children,
    classList: createClassList(attrs.classes || []),
    _textContent: attrs.textContent || '',
    _innerHTML: '',
    get textContent() {
      return this._textContent;
    },
    set textContent(v) {
      this._textContent = String(v ?? '');
      if (this._textContent === '') {
        children.length = 0;
      }
    },
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(v) {
      this._innerHTML = String(v ?? '');
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    setAttribute(name, val) {
      attributes.set(name, String(val));
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(type, eventObj = {}) {
      const fns = listeners.get(type) || [];
      fns.forEach((fn) => fn({ target: el, ...eventObj }));
    },
    click() {
      this.dispatchEvent('click');
    }
  };
  return el;
}

describe('Learning UX Integration — Tutor (VSL) & SpeechTutor Wave 1+2', () => {
  let storageMap;
  let origDocument;
  let origLocalStorage;
  let origNavigator;
  let vibrateMock;

  beforeEach(() => {
    vi.clearAllMocks();
    storageMap = new Map();

    origLocalStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: (k) => storageMap.delete(k),
        clear: () => storageMap.clear()
      }
    });

    origDocument = globalThis.document;
    globalThis.document = {
      createElement: (tag) => createFakeElement(tag),
      getElementById: () => null
    };

    origNavigator = globalThis.navigator;
    vibrateMock = vi.fn();
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: { vibrate: vibrateMock }
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: origLocalStorage
    });
    globalThis.document = origDocument;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: origNavigator
    });
  });

  function createSharedAppAndControllers() {
    const speechCatCards = [
      'alphabet',
      'words',
      'sentences',
      'tones',
      'kids',
      'breath',
      'pairs',
      'daily_survival'
    ].map((cat) => createFakeElement('div', {
      dataset: { cat },
      classes: cat === 'alphabet' ? ['active'] : []
    }));

    const dom = {
      // Tutor DOM
      tutorProgressBar: createFakeElement('div', { id: 'tutorProgressBar' }),
      tutorLevelBadge: createFakeElement('span', { id: 'tutorLevelBadge' }),
      tutorStreakBadge: createFakeElement('span', { id: 'tutorStreakBadge' }),
      tutorDailyGoalBadge: createFakeElement('span', { id: 'tutorDailyGoalBadge' }),
      tutorReviewDueBadge: createFakeElement('span', { id: 'tutorReviewDueBadge' }),
      btnTutorReviewDue: createFakeElement('button', { id: 'btnTutorReviewDue' }),
      btnTutorNextRecommended: createFakeElement('button', { id: 'btnTutorNextRecommended' }),
      btnTutorJumpToSpeech: createFakeElement('button', { id: 'btnTutorJumpToSpeech' }),
      tutorAvatarSpeedBar: createFakeElement('div', { id: 'tutorAvatarSpeedBar' }),
      btnTutorSpeedSlow: createFakeElement('button', { id: 'btnTutorSpeedSlow', dataset: { speed: '0.5' } }),
      btnTutorSpeedMid: createFakeElement('button', { id: 'btnTutorSpeedMid', dataset: { speed: '0.75' } }),
      btnTutorSpeedNormal: createFakeElement('button', { id: 'btnTutorSpeedNormal', dataset: { speed: '1.0' }, classes: ['active'] }),
      btnTutorMirrorToggle: createFakeElement('button', { id: 'btnTutorMirrorToggle' }),
      tutorCoachCard: createFakeElement('div', { id: 'tutorCoachCard' }),
      tutorMicroStepsList: createFakeElement('div', { id: 'tutorMicroStepsList' }),
      tutorCoachHeadline: createFakeElement('div', { id: 'tutorCoachHeadline' }),
      tutorCoachTip: createFakeElement('div', { id: 'tutorCoachTip' }),
      btnTutorCompletePractice: createFakeElement('button', { id: 'btnTutorCompletePractice' }),
      tutorAvatarCanvas: createFakeElement('canvas', { id: 'tutorAvatarCanvas' }),
      tutorPoseBadge: createFakeElement('span', { id: 'tutorPoseBadge' }),
      tutorStepsList: createFakeElement('div', { id: 'tutorStepsList' }),
      tutorTipsBox: createFakeElement('div', { id: 'tutorTipsBox' }),
      curriculumChipsList: createFakeElement('div', { id: 'curriculumChipsList' }),
      lessonDescriptionText: createFakeElement('div', { id: 'lessonDescriptionText' }),
      tutorCelebrationOverlay: createFakeElement('div', { id: 'tutorCelebrationOverlay' }),
      iconTutorPlay: createFakeElement('span'),
      textTutorPlay: createFakeElement('span'),

      // Speech Tutor DOM
      speechCatCards,
      speechLessonChipsList: createFakeElement('div', { id: 'speechLessonChipsList' }),
      speechGamificationBar: createFakeElement('div', { id: 'speechGamificationBar' }),
      speechLevelBadge: createFakeElement('span', { id: 'speechLevelBadge' }),
      speechStreakBadge: createFakeElement('span', { id: 'speechStreakBadge' }),
      speechDailyGoalBadge: createFakeElement('span', { id: 'speechDailyGoalBadge' }),
      speechBadgesCount: createFakeElement('span', { id: 'speechBadgesCount' }),
      speechBadgesTray: createFakeElement('div', { id: 'speechBadgesTray' }),
      btnSpeechJumpToSign: createFakeElement('button', { id: 'btnSpeechJumpToSign' }),
      btnSpeechNextRecommended: createFakeElement('button', { id: 'btnSpeechNextRecommended' }),
      btnSpeechPlaySlow: createFakeElement('button', { id: 'btnSpeechPlaySlow' }),
      speechBreathingPacerBox: createFakeElement('div', { id: 'speechBreathingPacerBox' }),
      speechPacerOrb: createFakeElement('div', { id: 'speechPacerOrb' }),
      speechPacerPhaseLabel: createFakeElement('div', { id: 'speechPacerPhaseLabel' }),
      speechPacerCueText: createFakeElement('div', { id: 'speechPacerCueText' }),
      btnSpeechPacerToggle: createFakeElement('button', { id: 'btnSpeechPacerToggle' }),
      selectSpeechPacerPreset: createFakeElement('select', { id: 'selectSpeechPacerPreset', value: 'normal' }),
      speechCoachCard: createFakeElement('div', { id: 'speechCoachCard' }),
      speechMicroStepsList: createFakeElement('div', { id: 'speechMicroStepsList' }),
      speechPedagogyCues: createFakeElement('div', { id: 'speechPedagogyCues' }),
      speechCoachHeadline: createFakeElement('div', { id: 'speechCoachHeadline' }),
      speechCoachTip: createFakeElement('div', { id: 'speechCoachTip' }),
      speechActiveLessonTitle: createFakeElement('h3'),
      speechActiveSampleWord: createFakeElement('div'),
      speechTargetPitchHz: createFakeElement('span'),
      speechMouthShapeText: createFakeElement('div'),
      speechTonguePositionText: createFakeElement('div'),
      speechVibrationNoteText: createFakeElement('div'),
      speechVisemeSvg: createFakeElement('svg'),
      speechMicStatusBadge: createFakeElement('span'),
      speechMicActionIcon: createFakeElement('span'),
      speechMicActionText: createFakeElement('span'),
      btnToggleSpeechPractice: createFakeElement('button')
    };

    const avatarMock = {
      playSign: vi.fn(),
      setPlaybackSpeed: vi.fn(),
      setSpeed: vi.fn(),
      setMirrorMode: vi.fn(),
      stop: vi.fn()
    };

    const ttsMock = {
      rate: 0.95,
      setRate(r) {
        this.rate = r;
      },
      speak: vi.fn()
    };

    const app = {
      dom,
      tutorAvatarRenderer: avatarMock,
      gestureEvaluator: { resetLesson: vi.fn(), onSuccess: null },
      tts: ttsMock,
      switchMode: vi.fn(),
      showToast: vi.fn()
    };

    const tutorCtrl = new TutorModeController(app);
    const speechCtrl = new SpeechTutorController(app);
    app.tutorCtrl = tutorCtrl;
    app.speechCtrl = speechCtrl;

    tutorCtrl.initWorkspace();
    speechCtrl.initWorkspace();

    return { app, dom, tutorCtrl, speechCtrl, avatarMock, ttsMock };
  }

  describe('A. TutorModeController — Tốc độ Avatar, Lật gương, Tiến độ VSL, Coach & Cầu nối Speech', () => {
    it('chỉnh tốc độ Avatar 0.5x / 0.75x / 1.0x và bật/tắt Lật gương gọi đúng SignAvatarRenderer', () => {
      const { dom, tutorCtrl, avatarMock } = createSharedAppAndControllers();

      dom.btnTutorSpeedSlow.click();
      expect(avatarMock.setPlaybackSpeed).toHaveBeenCalledWith(0.5);
      expect(tutorCtrl.avatarPlaybackSpeed).toBe(0.5);
      expect(dom.btnTutorSpeedSlow.classList.contains('active')).toBe(true);
      expect(dom.btnTutorSpeedNormal.classList.contains('active')).toBe(false);

      dom.btnTutorSpeedMid.click();
      expect(avatarMock.setPlaybackSpeed).toHaveBeenCalledWith(0.75);
      expect(dom.btnTutorSpeedMid.classList.contains('active')).toBe(true);

      dom.btnTutorSpeedNormal.click();
      expect(avatarMock.setPlaybackSpeed).toHaveBeenCalledWith(1.0);
      expect(dom.btnTutorSpeedNormal.classList.contains('active')).toBe(true);

      expect(dom.btnTutorMirrorToggle.textContent).toBe('🪞 Lật gương: TẮT');
      dom.btnTutorMirrorToggle.click();
      expect(avatarMock.setMirrorMode).toHaveBeenCalledWith(true);
      expect(dom.btnTutorMirrorToggle.textContent).toBe('🪞 Lật gương: BẬT');
      expect(dom.btnTutorMirrorToggle.getAttribute('aria-pressed')).toBe('true');

      dom.btnTutorMirrorToggle.click();
      expect(avatarMock.setMirrorMode).toHaveBeenCalledWith(false);
      expect(dom.btnTutorMirrorToggle.textContent).toBe('🪞 Lật gương: TẮT');
    });

    it('hiển thị 3 bước vi mô, ghi nhận luyện tập cập nhật XP, Sao trên chip, Mục tiêu ngày & Ôn tập giãn cách', () => {
      const { dom, tutorCtrl } = createSharedAppAndControllers();

      expect(dom.tutorMicroStepsList.children).toHaveLength(3);
      dom.tutorMicroStepsList.children[1].click();
      expect(tutorCtrl.gestureCoach.getCurrentStepIndex(tutorCtrl.activeLesson.id)).toBe(1);
      expect(dom.tutorCoachHeadline.textContent).toContain('2. Khớp hình bàn tay');

      // Đánh dấu hoàn thành bài hiện tại không cần webcam
      const activeId = tutorCtrl.activeLesson.id;
      dom.btnTutorCompletePractice.click();

      const summary = tutorCtrl.vslProgress.getSummary();
      expect(summary.totalXp).toBeGreaterThanOrEqual(20);
      expect(summary.streak).toBe(1);
      expect(summary.lessonProgress[activeId].bestStars).toBe(3);

      expect(dom.tutorLevelBadge.textContent).toContain(`${summary.totalXp} XP`);
      expect(dom.tutorStreakBadge.textContent).toBe('🔥 1 ngày');
      expect(dom.tutorDailyGoalBadge.textContent).toBe('🎯 Hôm nay: 1/3 bài');
      expect(dom.speechDailyGoalBadge.textContent).toBe('🎯 Hôm nay: 1/3 bài');
      expect(dom.curriculumChipsList.innerHTML).toContain('★★★');
      expect(fireCelebrationConfetti).toHaveBeenCalledTimes(1);
      expect(vibrateMock).toHaveBeenCalled();
      expect(storageMap.has(VSL_PROGRESS_STORAGE_KEY)).toBe(true);
      expect(storageMap.has(DAILY_GOAL_STORAGE_KEY)).toBe(true);

      // Kiểm tra bài tiếp theo gợi ý nhảy sang bài chưa học khác
      dom.btnTutorNextRecommended.click();
      expect(tutorCtrl.activeLesson.id).not.toBe(activeId);

      // Giả lập bài đầu tiên đến hạn ôn tập giãn cách -> nút Ôn lại nhảy đúng bài đó
      const allLessons = tutorCtrl.getAllLessons();
      const pastMs = Date.now() - 10 * 24 * 60 * 60 * 1000;
      tutorCtrl.vslProgress.recordSignPractice({
        lesson: allLessons[0],
        accuracy: 72,
        now: pastMs
      });
      tutorCtrl.renderProgressBar();
      expect(dom.tutorReviewDueBadge.textContent).toBe('🔁 Ôn lại (1 bài)');

      dom.btnTutorReviewDue.click();
      expect(tutorCtrl.activeLesson.id).toBe(allLessons[0].id);
    });

    it('bấm cầu nối "🗣️ Luyện Phát Âm từ này" đánh dấu dual_learner, chuyển sang speech-tutor và nạp đúng bài phát âm', () => {
      const { app, dom, tutorCtrl, speechCtrl } = createSharedAppAndControllers();
      const loadSpy = vi.spyOn(speechCtrl, 'loadLessonById');

      // Chọn bài Xin chào (hoặc bài đầu tiên trong VSL)
      const helloVsl = tutorCtrl.getAllLessons().find((l) => l.title.toLowerCase().includes('xin chào')) || tutorCtrl.activeLesson;
      tutorCtrl.loadLessonById(helloVsl.id);

      dom.btnTutorJumpToSpeech.click();

      expect(app.switchMode).toHaveBeenCalledWith('speech-tutor');
      expect(loadSpy).toHaveBeenCalledTimes(1);
      expect(speechCtrl.activeSpeechLesson).toBeTruthy();
      expect(speechCtrl.activeSpeechLesson.id).toBe(loadSpy.mock.calls[0][0]);
      expect(tutorCtrl.vslProgress.getSummary().unlockedBadges.some((b) => b.id === 'dual_learner')).toBe(true);
    });
  });

  describe('B. SpeechTutorController — Nhịp Thở Trực Quan, Nghe Chậm 0.7x, Mục Tiêu Ngày & Cầu nối VSL', () => {
    it('bật/dừng VisualBreathingPacer, đổi preset, co giãn #speechPacerOrb và tự dừng khi đổi bài', () => {
      vi.useFakeTimers();
      const { dom, speechCtrl } = createSharedAppAndControllers();

      expect(speechCtrl.breathingPacer.isRunning()).toBe(false);
      dom.btnSpeechPacerToggle.click();

      expect(speechCtrl.breathingPacer.isRunning()).toBe(true);
      expect(dom.btnSpeechPacerToggle.textContent).toBe('⏹ Dừng Nhịp Thở');
      expect(dom.speechPacerPhaseLabel.textContent).toBe('Hít vào nhẹ bằng mũi');
      expect(dom.speechPacerOrb.style.transform).toContain('scale(');

      // Tiến thời gian sang pha Đẩy hơi & Phát âm (~4200ms với preset normal)
      vi.advanceTimersByTime(4200);
      expect(dom.speechPacerPhaseLabel.textContent).toBe('Đẩy hơi & Phát âm');
      expect(dom.speechPacerOrb.dataset.phase).toBe('exhale_speak');

      // Đổi preset sang slow
      dom.selectSpeechPacerPreset.value = 'slow';
      dom.selectSpeechPacerPreset.dispatchEvent('change');
      expect(speechCtrl.breathingPacer.getState().preset).toBe('slow');

      // Chuyển sang bài học khác -> tự động dừng pacer, không rò rỉ timer
      const otherLesson = SpeechCurriculumManager.getLessons()[2];
      speechCtrl.loadLesson(otherLesson);
      expect(speechCtrl.breathingPacer.isRunning()).toBe(false);
      expect(dom.btnSpeechPacerToggle.textContent).toBe('🌬️ Bật Nhịp Thở Trực Quan');
    });

    it('bấm "🐢 Nghe mẫu chậm 0.7x" đọc tốc độ 0.7 và khôi phục rate gốc (cả sync lẫn async Promise)', async () => {
      const { dom, speechCtrl, ttsMock } = createSharedAppAndControllers();

      let observedRateDuringSpeak = null;
      ttsMock.speak.mockImplementation(() => {
        observedRateDuringSpeak = ttsMock.rate;
      });

      ttsMock.rate = 0.95;
      dom.btnSpeechPlaySlow.click();

      expect(ttsMock.speak).toHaveBeenCalledTimes(1);
      expect(observedRateDuringSpeak).toBe(0.7);
      expect(ttsMock.speak.mock.calls[0][1]).toBe('vi');
      expect(ttsMock.speak.mock.calls[0][2]).toBe(true);
      expect(ttsMock.speak.mock.calls[0][3]).toEqual({ rate: 0.7 });
      expect(ttsMock.rate).toBe(0.95);

      // Trường hợp tts.speak trả về Promise (như TextToSpeechEngine thật)
      let resolveSpeak;
      ttsMock.speak.mockImplementation(() => {
        observedRateDuringSpeak = ttsMock.rate;
        return new Promise((resolve) => {
          resolveSpeak = resolve;
        });
      });

      ttsMock.rate = 1.1;
      speechCtrl.playSlowSampleAudio();
      expect(observedRateDuringSpeak).toBe(0.7);
      expect(ttsMock.rate).toBe(0.7);
      resolveSpeak();
      await Promise.resolve();
      await Promise.resolve();
      expect(ttsMock.rate).toBe(1.1);
    });

    it('cập nhật UnifiedDailyGoal dùng chung giữa Sign & Speech và cầu nối "🤟 Xem Ký Hiệu VSL" nhảy sang TutorModeController', () => {
      const { app, dom, tutorCtrl, speechCtrl } = createSharedAppAndControllers();
      const tutorLoadSpy = vi.spyOn(tutorCtrl, 'loadLessonById');

      // 1 bài Sign + 1 bài Speech = 2/3 bài mục tiêu ngày chung
      tutorCtrl.completeCurrentPractice(88);
      expect(dom.speechDailyGoalBadge.textContent).toBe('🎯 Hôm nay: 1/3 bài');

      const speechLesson = SpeechCurriculumManager.getLessons().find((l) => l.category === 'daily_survival') || speechCtrl.activeSpeechLesson;
      speechCtrl.loadLessonById(speechLesson.id);
      speechCtrl.speechPracticeEngine.onSuccess(speechLesson, 92);

      expect(dom.speechDailyGoalBadge.textContent).toBe('🎯 Hôm nay: 2/3 bài');
      expect(dom.tutorDailyGoalBadge.textContent).toBe('🎯 Hôm nay: 2/3 bài');

      // Bật pacer rồi bấm cầu nối sang VSL -> tự dừng pacer, chuyển mode 'learn' và nạp đúng bài VSL
      speechCtrl.startBreathingPacer();
      expect(speechCtrl.breathingPacer.isRunning()).toBe(true);

      dom.btnSpeechJumpToSign.click();
      expect(speechCtrl.breathingPacer.isRunning()).toBe(false);
      expect(app.switchMode).toHaveBeenCalledWith('learn');
      expect(tutorLoadSpy).toHaveBeenCalledTimes(1);
      expect(tutorCtrl.activeLesson.id).toBe(tutorLoadSpy.mock.calls[0][0]);
    });
  });

  describe('C. DOM Contract Check — app.html & DomRegistry.js đủ 100% ID mới', () => {
    it('khai báo đầy đủ toàn bộ ID của Học Ký Hiệu AI & Luyện Phát Âm nâng cấp', () => {
      const html = readFileSync('app.html', 'utf8');
      const registry = readFileSync('src/core/state/DomRegistry.js', 'utf8');

      const requiredIds = [
        // Tutor Progress & Bridge
        'tutorProgressBar',
        'tutorLevelBadge',
        'tutorStreakBadge',
        'tutorDailyGoalBadge',
        'tutorReviewDueBadge',
        'btnTutorReviewDue',
        'btnTutorNextRecommended',
        'btnTutorJumpToSpeech',
        // Tutor Avatar Speed & Mirror
        'tutorAvatarSpeedBar',
        'btnTutorSpeedSlow',
        'btnTutorSpeedMid',
        'btnTutorSpeedNormal',
        'btnTutorMirrorToggle',
        // Tutor Coach Card
        'tutorCoachCard',
        'tutorMicroStepsList',
        'tutorCoachHeadline',
        'tutorCoachTip',
        'btnTutorCompletePractice',
        // Speech Tutor Breathing Pacer, Slow TTS, Daily Goal & VSL Bridge
        'speechDailyGoalBadge',
        'btnSpeechJumpToSign',
        'btnSpeechPlaySlow',
        'speechBreathingPacerBox',
        'speechPacerOrb',
        'speechPacerPhaseLabel',
        'speechPacerCueText',
        'btnSpeechPacerToggle',
        'selectSpeechPacerPreset'
      ];

      for (const id of requiredIds) {
        expect(html, `app.html thiếu id="${id}"`).toContain(`id="${id}"`);
        expect(registry, `DomRegistry.js thiếu ${id}`).toContain(id);
      }
      expect(html).toContain('tutor-speed-btn');
    });
  });
});
