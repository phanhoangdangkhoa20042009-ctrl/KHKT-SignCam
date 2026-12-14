import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/ui/effects/confettiCelebration.js', () => ({
  fireCelebrationConfetti: vi.fn()
}));

import { VslGestureCoach } from '@/learning/coach/vslGestureCoach.js';
import { InferenceLoopController } from '@/app/loop/inferenceLoopController.js';
import { TutorModeController } from '@/ui/controllers/TutorModeController.js';
import { UserModes } from '@/config/modes.js';

const BANNED_NEGATIVE_WORDS = ['sai rồi', 'kém', 'thất bại', 'tệ quá', 'dở quá'];

function makeMockHand(offsetX = 0) {
  return Array.from({ length: 21 }, (_, idx) => ({
    x: 0.5 + offsetX + idx * 0.005,
    y: 0.5 - idx * 0.01,
    z: 0
  }));
}

function makeFakeCanvas() {
  const ctx = {
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    fillStyle: ''
  };
  return {
    width: 340,
    height: 190,
    getContext: () => ctx,
    _ctx: ctx
  };
}

function makeFakeEl(extra = {}) {
  const classes = new Set(extra.classes || []);
  const attrs = new Map();
  const listeners = new Map();
  return {
    textContent: '',
    innerHTML: '',
    style: {},
    dataset: { ...(extra.dataset || {}) },
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, force) => {
        if (typeof force === 'boolean') {
          if (force) classes.add(c);
          else classes.delete(c);
          return force;
        }
        if (classes.has(c)) {
          classes.delete(c);
          return false;
        }
        classes.add(c);
        return true;
      },
      contains: (c) => classes.has(c)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    addEventListener: (type, fn, capture = false) => {
      const key = `${type}:${capture ? 'capture' : 'bubble'}`;
      if (!listeners.has(key)) listeners.set(key, []);
      listeners.get(key).push(fn);
    },
    _listeners: listeners,
    click() {
      const fns = listeners.get('click:bubble') || [];
      fns.forEach((fn) => fn({ target: this, stopImmediatePropagation: vi.fn(), stopPropagation: vi.fn() }));
    }
  };
}

describe('Phase 4 Coach Calibration & Tutor Integration', () => {
  const sampleLesson = {
    id: 'lesson_test_ily',
    title: 'Tôi yêu bạn',
    signKey: 'yeu_thuong',
    poseKey: 'yeu_thuong',
    targetRule: { type: 'ILY_GESTURE', minScore: 82 },
    steps: [
      { step: 1, text: 'Xòe ngón cái, ngón trỏ và ngón út thẳng lên trên.' },
      { step: 2, text: 'Gập ngón giữa và ngón áp út vào lòng bàn tay.' },
      { step: 3, text: 'Hướng lòng bàn tay về phía người đối diện và giữ 1 nhịp.' }
    ],
    tips: 'Giữ cổ tay thả lỏng và hướng lòng bàn tay ra trước.'
  };

  describe('1. VslGestureCoach — Additive jointTip, Banned-Word Compliance & Compatibility Guard', () => {
    let coach;

    beforeEach(() => {
      coach = new VslGestureCoach();
    });

    it('preserves handTip strictly from lesson.steps/tips while exposing additive jointTip and jointErrors', () => {
      const breakdown = {
        fingerMatch: 68,
        wristMatch: 92,
        motionMatch: 88,
        jointTip: 'Thử gập sát ngón giữa và ngón áp út vào lòng bàn tay thêm một chút nhé.',
        jointErrors: [
          { joint: 'middle', tip: 'Gập nhẹ ngón giữa vào lòng bàn tay.', severity: 0.8 },
          { joint: 'ring', tip: 'Gập nhẹ ngón áp út vào lòng bàn tay.', severity: 0.7 }
        ]
      };

      const fb = coach.recordAttempt(sampleLesson.id, 68, sampleLesson, breakdown);

      // Compatibility guard: handTip must come from lesson.steps/tips
      const validStepTexts = sampleLesson.steps.map((s) => s.text);
      expect(validStepTexts.includes(fb.handTip) || fb.handTip === sampleLesson.tips).toBe(true);
      expect(fb.handTip).not.toBe(breakdown.jointTip);

      // Additive joint fields
      expect(fb.jointTip).toBe(breakdown.jointTip);
      expect(fb.jointErrors).toHaveLength(2);
      expect(fb.jointErrors[0].joint).toBe('middle');
    });

    it('supports both 3-arg recordAttempt(lessonId, accuracy, breakdown) and positional generateFeedback(lesson, accuracy, attemptCount, breakdown)', () => {
      coach.startLesson(sampleLesson);

      const res1 = coach.recordAttempt(sampleLesson.id, 62, {
        fingerMatch: 60,
        wristMatch: 85,
        motionMatch: 80,
        jointErrors: [{ joint: 'pinky', action: 'extend', severity: 0.9 }]
      });
      expect(res1.attemptCount).toBe(1);
      expect(res1.jointTip).toContain('ngón út');
      expect(sampleLesson.steps.map((s) => s.text)).toContain(res1.handTip);

      const res2 = coach.generateFeedback(sampleLesson, 58, 3, {
        fingerMatch: 85,
        wristMatch: 52,
        motionMatch: 80
      });
      expect(res2.suggestSlowSpeed).toBe(true);
      expect(res2.recommendedSpeed).toBe(0.5);
      expect(res2.effectiveThreshold).toBe(65);
      expect(res2.jointTip).toContain('cổ tay');
      expect(sampleLesson.steps.map((s) => s.text)).toContain(res2.handTip);
    });

    it('sanitizes any banned negative words injected via jointTip or jointErrors', () => {
      const harshBreakdown = {
        jointTip: 'Ngón trỏ sai rồi, làm kém và tệ quá, thất bại dở quá!',
        jointErrors: [
          { joint: 'index', message: 'Bạn làm sai rồi, cổ tay quá kém!' }
        ]
      };

      for (const accuracy of [20, 55, 70, 90]) {
        for (const attemptCount of [1, 3]) {
          const fb = coach.generateFeedback({
            lesson: sampleLesson,
            accuracy,
            attemptCount,
            breakdown: harshBreakdown
          });
          const combined = `${fb.praise} ${fb.headline} ${fb.handTip} ${fb.jointTip} ${fb.jointErrors.map((e) => e.tip).join(' ')}`.toLowerCase();
          for (const banned of BANNED_NEGATIVE_WORDS) {
            expect(combined).not.toContain(banned);
          }
          expect(fb.jointTip.length).toBeGreaterThan(5);
        }
      }
    });
  });

  describe('2. InferenceLoopController + TutorModeController — Live Failed-Attempt Scaffolding, Rich Eval Options & Quality Gate 3', () => {
    function createLiveTutorHarness({ isLeftHanded = false, isFlipped = true } = {}) {
      const canvas = makeFakeCanvas();
      const dom = {
        tutorSkeletonCanvas: canvas,
        tutorAccuracyDot: makeFakeEl(),
        tutorAccuracyBadge: makeFakeEl(),
        tutorAccuracyText: makeFakeEl(),
        tutorLiveScoreVal: makeFakeEl(),
        tutorScoreCircle: makeFakeEl(),
        tutorScoreFill: makeFakeEl(),
        tutorFeedbackMessage: makeFakeEl(),
        tutorCoachHeadline: makeFakeEl(),
        tutorCoachTip: makeFakeEl(),
        btnTutorSpeedSlow: makeFakeEl({ dataset: { speed: '0.5' } }),
        btnTutorSpeedMid: makeFakeEl({ dataset: { speed: '0.75' } }),
        btnTutorSpeedNormal: makeFakeEl({ dataset: { speed: '1.0' }, classes: ['active'] }),
        iconTutorPlay: makeFakeEl(),
        textTutorPlay: makeFakeEl()
      };

      let currentEval = {
        score: 54,
        isPassed: false,
        feedback: 'Cần chỉnh dáng tay',
        breakdown: {
          fingerMatch: 55,
          wristMatch: 82,
          motionMatch: 75,
          jointTip: 'Duỗi thẳng ngón út thêm một chút nhé.',
          jointErrors: [{ joint: 'pinky', tip: 'Duỗi thẳng ngón út thêm một chút nhé.' }]
        }
      };

      const evaluateSpy = vi.fn(() => currentEval);
      const avatarMock = {
        playSign: vi.fn(),
        playSequence: vi.fn(),
        setPlaybackSpeed: vi.fn(),
        setSpeed: vi.fn(),
        setMirrorMode: vi.fn()
      };

      const app = {
        dom,
        currentMode: UserModes.LEARN,
        activeLesson: sampleLesson,
        isLeftHanded,
        isSignerLocked: true,
        cameraMgr: { isFlipped, stream: null },
        tutorAvatarRenderer: avatarMock,
        gestureEvaluator: {
          evaluate: evaluateSpy,
          resetLesson: vi.fn(),
          getPlacementStep: vi.fn(() => ({ step: 3, key: 'start_sign', text: 'Bước 3' })),
          hasCelebrated: false,
          onSuccess: null
        },
        _isFrameQualityBlocked: vi.fn(() => false),
        showToast: vi.fn()
      };

      const tutorCtrl = new TutorModeController(app);
      tutorCtrl.tutorAvatarRenderer = avatarMock;
      tutorCtrl.activeLesson = sampleLesson;
      tutorCtrl.gestureCoach.startLesson(sampleLesson);
      app.tutorCtrl = tutorCtrl;
      app.vslGestureCoach = tutorCtrl.gestureCoach;

      const loopCtrl = new InferenceLoopController(app);

      return {
        app,
        dom,
        tutorCtrl,
        loopCtrl,
        avatarMock,
        evaluateSpy,
        setEval: (next) => { currentEval = next; }
      };
    }

    it('passes rich options (handedness, isLeftHanded, isMirrored, secondaryHand, timestampMs, qualityBlocked, passThreshold) and displays jointTip live', () => {
      const { loopCtrl, dom, evaluateSpy } = createLiveTutorHarness({ isLeftHanded: true, isFlipped: true });
      const leftHand = makeMockHand(-0.1);
      const rightHand = makeMockHand(0.1);

      loopCtrl._runTutorFrameEvaluation(leftHand, rightHand, {
        timestampMs: 1000,
        qualityBlocked: false,
        frameWidth: 640,
        frameHeight: 480
      });

      expect(evaluateSpy).toHaveBeenCalledTimes(1);
      const [passedPrimary, passedLesson, passedOpts] = evaluateSpy.mock.calls[0];
      expect(passedPrimary).toBe(leftHand);
      expect(passedLesson).toBe(sampleLesson);
      expect(passedOpts).toMatchObject({
        handedness: 'Left',
        isLeftHanded: true,
        isMirrored: true,
        secondaryHand: rightHand,
        timestampMs: 1000,
        qualityBlocked: false,
        passThreshold: 82
      });

      // Displays specific jointTip in both accuracy text and feedback message
      expect(dom.tutorAccuracyText.textContent).toContain('Duỗi thẳng ngón út thêm một chút nhé.');
      expect(dom.tutorFeedbackMessage.textContent).toContain('Duỗi thẳng ngón út thêm một chút nhé.');
    });

    it('respects Quality Gate 3: skips calling gestureEvaluator.evaluate and does not record failed attempts on blocked frames', () => {
      const { loopCtrl, tutorCtrl, evaluateSpy } = createLiveTutorHarness();
      const rightHand = makeMockHand(0);

      // Good frame first
      loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: 1000, qualityBlocked: false });
      expect(evaluateSpy).toHaveBeenCalledTimes(1);

      // Noisy/blocked frames spanning > 4s
      loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: 2500, qualityBlocked: true });
      loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: 4500, qualityBlocked: true });
      loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: 6500, qualityBlocked: true });

      // Evaluator was NEVER poisoned by blocked frames
      expect(evaluateSpy).toHaveBeenCalledTimes(1);
      // No failed practice attempt recorded while blocked
      expect(tutorCtrl.gestureCoach.getAttemptCount(sampleLesson.id)).toBe(0);
    });

    it('forwards failed practice windows (~3s each) to VslGestureCoach, activates 0.5x + 65% scaffold on attempt 3, and updates green badge threshold dynamically', () => {
      const { loopCtrl, tutorCtrl, dom, avatarMock, setEval } = createLiveTutorHarness();
      const rightHand = makeMockHand(0);

      // Score = 68 is below lesson minScore (82) and default threshold (75)
      setEval({
        score: 68,
        isPassed: false,
        feedback: 'Chỉnh nhẹ ngón giữa',
        breakdown: {
          fingerMatch: 66,
          wristMatch: 88,
          motionMatch: 85,
          jointTip: 'Gập nhẹ ngón giữa thêm một chút nhé.'
        }
      });

      // Before scaffold: 68% is NOT green (effectiveThreshold = 82)
      loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: 1000, forceEval: true });
      expect(dom.tutorScoreCircle.style.borderColor).toBe('var(--primary-cyan)');
      expect(dom.tutorAccuracyDot.style.background).toBe('#F59E0B');

      // Window 1 finishes at 4100ms (continuous signing with < 1.2s gaps)
      for (const ts of [1800, 2600, 3400, 4100]) {
        loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: ts, forceEval: true });
      }
      expect(tutorCtrl.gestureCoach.getAttemptCount(sampleLesson.id)).toBe(1);
      expect(tutorCtrl.avatarPlaybackSpeed).toBe(1.0);

      // Window 2 finishes at 7200ms
      for (const ts of [5000, 5800, 6600, 7200]) {
        loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: ts, forceEval: true });
      }
      expect(tutorCtrl.gestureCoach.getAttemptCount(sampleLesson.id)).toBe(2);
      expect(tutorCtrl.avatarPlaybackSpeed).toBe(1.0);

      // Window 3 finishes at 10300ms -> triggers 0.5x auto-speed + 65% scaffold!
      for (const ts of [8100, 8900, 9700, 10300]) {
        loopCtrl._runTutorFrameEvaluation(null, rightHand, { timestampMs: ts, forceEval: true });
      }
      expect(tutorCtrl.gestureCoach.getAttemptCount(sampleLesson.id)).toBe(3);
      expect(tutorCtrl.gestureCoach.getEffectiveThreshold(sampleLesson.id)).toBe(65);
      expect(tutorCtrl.getEffectivePassThreshold(sampleLesson)).toBe(65);
      expect(tutorCtrl.avatarPlaybackSpeed).toBe(0.5);
      expect(avatarMock.setPlaybackSpeed).toHaveBeenCalledWith(0.5);

      // Immediately at 68% (>= 65% scaffold threshold), badge & score circle turn green!
      expect(dom.tutorAccuracyDot.style.background).toBe('#22C55E');
      expect(dom.tutorScoreCircle.style.borderColor).toBe('var(--accent-green)');
      expect(dom.tutorCoachHeadline.textContent).toContain('0.5x');
      expect(dom.tutorCoachTip.textContent).toContain('Gập nhẹ ngón giữa');
    });
  });

  describe('3. TutorModeController — Mock-Safety, Multi-Token Sequence Replay & Speed Button Conflict Guard', () => {
    it('never crashes when app.gestureEvaluator is a minimal mock without extra methods', () => {
      const app = {
        dom: {
          tutorPoseBadge: makeFakeEl(),
          lessonDescriptionText: makeFakeEl(),
          tutorStepsList: makeFakeEl(),
          tutorTipsBox: makeFakeEl(),
          tutorCoachHeadline: makeFakeEl(),
          tutorCoachTip: makeFakeEl(),
          iconTutorPlay: makeFakeEl(),
          textTutorPlay: makeFakeEl()
        },
        gestureEvaluator: { resetLesson: vi.fn(), onSuccess: null },
        showToast: vi.fn()
      };

      const ctrl = new TutorModeController(app);
      expect(() => ctrl.loadTutorLesson(sampleLesson)).not.toThrow();
      expect(app.gestureEvaluator.resetLesson).toHaveBeenCalledWith(sampleLesson.id);
      expect(() => ctrl.recordPracticeAttempt(50, { jointTip: 'Nâng cổ tay nhẹ lên nhé.' })).not.toThrow();

      // Even a totally empty mock evaluator must not crash
      app.gestureEvaluator = {};
      expect(() => ctrl.loadTutorLesson(sampleLesson)).not.toThrow();
      expect(() => ctrl.recordPracticeAttempt(55)).not.toThrow();
    });

    it('replays finished multi-token corpus lesson cleanly when resume() or toggleAvatarPlayPause() is triggered after currentPoseKey becomes null', () => {
      const dom = {
        tutorPoseBadge: makeFakeEl(),
        lessonDescriptionText: makeFakeEl(),
        tutorStepsList: makeFakeEl(),
        tutorTipsBox: makeFakeEl(),
        tutorCoachHeadline: makeFakeEl(),
        tutorCoachTip: makeFakeEl(),
        iconTutorPlay: makeFakeEl(),
        textTutorPlay: makeFakeEl()
      };

      const multiTokenLesson = {
        id: 'corpus_v08_nha_ban_o_dau',
        title: 'Nhà bạn ở đâu?',
        signKey: 'nha_o_dau',
        poseKey: 'nha',
        poseSequence: ['nha', 'ban', 'o_dau'],
        steps: [{ step: 1, text: 'Làm lần lượt 3 ký hiệu.' }]
      };

      const renderer = {
        isPlaying: false,
        currentPoseKey: null,
        sequenceQueue: [],
        onSequenceComplete: null,
        playSequence: vi.fn(function (seq) {
          this.sequenceQueue = [...seq];
          this.currentPoseKey = seq[0];
          this.isPlaying = true;
          this.onSequenceComplete = null;
        }),
        pause: vi.fn(function () {
          this.isPlaying = false;
        }),
        resume: vi.fn(function () {
          // Simulates ThreeAvatarRenderer's silent no-op when currentPoseKey is null
          if (!this.currentPoseKey && this.sequenceQueue.length === 0) return;
          this.isPlaying = true;
        })
      };

      const app = {
        dom,
        tutorAvatarRenderer: renderer,
        gestureEvaluator: { resetLesson: vi.fn(), onSuccess: null },
        showToast: vi.fn()
      };

      const ctrl = new TutorModeController(app);
      ctrl.tutorAvatarRenderer = renderer;
      ctrl.loadTutorLesson(multiTokenLesson);

      expect(renderer.playSequence).toHaveBeenCalledTimes(1);
      expect(renderer.playSequence).toHaveBeenCalledWith(['nha', 'ban', 'o_dau']);
      expect(renderer.isPlaying).toBe(true);
      expect(typeof renderer.onSequenceComplete).toBe('function');

      // Simulate sequence finishing 1 pass (ThreeAvatarRenderer clears currentPoseKey & sequenceQueue)
      renderer.currentPoseKey = null;
      renderer.sequenceQueue = [];
      renderer.isPlaying = false;
      renderer.onSequenceComplete();

      expect(dom.iconTutorPlay.textContent).toBe('play_arrow');
      expect(dom.textTutorPlay.textContent).toBe('Phát Lại');

      // Clicking #btnTutorPlayPause via globalEventBinder calls renderer.resume() -> MUST replay, NOT no-op!
      renderer.resume();
      expect(renderer.playSequence).toHaveBeenCalledTimes(2);
      expect(renderer.isPlaying).toBe(true);
      expect(renderer.currentPoseKey).toBe('nha');
      expect(dom.iconTutorPlay.textContent).toBe('pause');

      // Pause mid-sequence then toggleAvatarPlayPause resumes cleanly
      ctrl.toggleAvatarPlayPause();
      expect(renderer.isPlaying).toBe(false);
      expect(dom.iconTutorPlay.textContent).toBe('play_arrow');
      ctrl.toggleAvatarPlayPause();
      expect(renderer.isPlaying).toBe(true);
      expect(renderer.playSequence).toHaveBeenCalledTimes(2); // resumed mid-way, did not restart
    });

    it('prevents duplicate speed-btn firing between globalEventBinder and TutorModeController', () => {
      const speedBar = makeFakeEl();
      const btnSlow = makeFakeEl({ dataset: { speed: '0.5' } });
      const btnMid = makeFakeEl({ dataset: { speed: '0.75' } });
      const btnNormal = makeFakeEl({ dataset: { speed: '1.0' }, classes: ['active'] });

      const avatarMock = {
        setPlaybackSpeed: vi.fn(),
        setSpeed: vi.fn()
      };

      const app = {
        dom: {
          tutorAvatarSpeedBar: speedBar,
          btnTutorSpeedSlow: btnSlow,
          btnTutorSpeedMid: btnMid,
          btnTutorSpeedNormal: btnNormal
        },
        tutorAvatarRenderer: avatarMock,
        gestureEvaluator: { resetLesson: vi.fn(), onSuccess: null },
        showToast: vi.fn()
      };

      const ctrl = new TutorModeController(app);
      ctrl.tutorAvatarRenderer = avatarMock;
      ctrl._bindTutorControls();
      // Calling _bindTutorControls a second time must never double-bind
      ctrl._bindTutorControls();

      // Simulate a real browser capture phase on #tutorAvatarSpeedBar stopping propagation before bubbling
      const legacyGlobalListener = vi.fn();
      btnSlow.addEventListener('click', legacyGlobalListener);

      let propagated = true;
      const captureListeners = speedBar._listeners.get('click:capture') || [];
      expect(captureListeners.length).toBe(1);
      captureListeners[0]({
        target: { closest: () => btnSlow },
        stopPropagation: () => { propagated = false; }
      });
      if (propagated) {
        btnSlow.click();
      }

      expect(propagated).toBe(false);
      expect(legacyGlobalListener).not.toHaveBeenCalled();
      expect(avatarMock.setPlaybackSpeed).toHaveBeenCalledTimes(1);
      expect(avatarMock.setPlaybackSpeed).toHaveBeenCalledWith(0.5);
    });
  });
});
