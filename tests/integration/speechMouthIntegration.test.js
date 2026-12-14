import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { SpeechTutorController } from '@/ui/controllers/SpeechTutorController.js';
import { SpeechCurriculumManager } from '@/speechTutor/speechCurriculum.js';
import { getRestPoseForLesson } from '@/speechTutor/mouth3d/index.js';

function readCssWithImports(entryPath) {
  const dir = dirname(entryPath);
  const raw = readFileSync(entryPath, 'utf8');
  return raw.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, rel) =>
    readCssWithImports(resolve(dir, rel))
  );
}

function createFakeElement(tag = 'div', attrs = {}) {
  const classes = new Set();
  const listeners = new Map();
  const attributes = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id: attrs.id || '',
    textContent: '',
    innerHTML: '',
    value: attrs.value || '',
    hidden: Boolean(attrs.hidden),
    dataset: { ...(attrs.dataset || {}) },
    style: {},
    children: [],
    clientWidth: attrs.clientWidth || 360,
    clientHeight: attrs.clientHeight || 260,
    getBoundingClientRect() {
      return { width: this.clientWidth, height: this.clientHeight };
    },
    classList: {
      add(...cls) {
        cls.forEach((c) => classes.add(c));
      },
      remove(...cls) {
        cls.forEach((c) => classes.delete(c));
      },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
          return classes.has(c);
        }
        if (force) classes.add(c);
        else classes.delete(c);
        return Boolean(force);
      },
      contains(c) {
        return classes.has(c);
      }
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
    },
    dispatchEvent(evtName, payload = {}) {
      const fns = listeners.get(evtName) || [];
      fns.forEach((fn) => fn({ target: el, ...payload }));
    },
    click() {
      this.dispatchEvent('click');
    },
    setAttribute(k, v) {
      attributes.set(k, String(v));
      if (k === 'hidden') this.hidden = true;
    },
    removeAttribute(k) {
      attributes.delete(k);
      if (k === 'hidden') this.hidden = false;
    },
    getAttribute(k) {
      return attributes.has(k) ? attributes.get(k) : null;
    }
  };
  if (attrs.className) {
    attrs.className.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
  }
  return el;
}

function createControllerHarness() {
  const dom = {
    speechLessonChipsList: createFakeElement('div', { id: 'speechLessonChipsList' }),
    visemeMouthContainer: createFakeElement('div', { id: 'visemeMouthContainer' }),
    speechMouth3dHost: createFakeElement('div', { id: 'speechMouth3dHost', clientWidth: 380, clientHeight: 260 }),
    speechMouthLiveBadge: createFakeElement('div', { id: 'speechMouthLiveBadge', hidden: true }),
    btnMouthViewFront: createFakeElement('button', { id: 'btnMouthViewFront', className: 'mouth-view-pill active' }),
    btnMouthViewSide35: createFakeElement('button', { id: 'btnMouthViewSide35', className: 'mouth-view-pill' }),
    btnSpeechWatchSlow: createFakeElement('button', { id: 'btnSpeechWatchSlow', className: 'mouth-view-pill' }),
    btnSpeechPlaySlow: createFakeElement('button', { id: 'btnSpeechPlaySlow' }),
    speechVisemeSvg: createFakeElement('svg', { id: 'speechVisemeSvg' }),
    speechActiveLessonTitle: createFakeElement('h3'),
    speechActiveSampleWord: createFakeElement('span'),
    speechTargetPitchHz: createFakeElement('strong'),
    speechMouthShapeText: createFakeElement('div'),
    speechTonguePositionText: createFakeElement('div'),
    speechVibrationNoteText: createFakeElement('div')
  };
  dom.btnMouthViewFront.setAttribute('aria-pressed', 'true');
  dom.btnMouthViewSide35.setAttribute('aria-pressed', 'false');

  const tts = {
    rate: 0.95,
    setRate(r) {
      this.rate = r;
    },
    speak: vi.fn(),
    stop: vi.fn()
  };

  const app = {
    dom,
    tts,
    showToast: vi.fn()
  };

  const ctrl = new SpeechTutorController(app);
  ctrl.initWorkspace();
  return { ctrl, dom, tts, app };
}

describe('SpeechTutor 3D Mouth & Lip-Sync Integration', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'Date',
        'performance'
      ]
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('playSampleAudio(1.0) triggers BOTH tts.speak AND animated lipSyncPlayer pose transitions', () => {
    const { ctrl, dom, tts } = createControllerHarness();
    const lesson = SpeechCurriculumManager.getLessonById('phoneme_a') || SpeechCurriculumManager.getLessons()[0];
    ctrl.loadLesson({
      ...lesson,
      sampleWord: 'Xin chào'
    });

    const setPoseSpy = vi.spyOn(ctrl.mouth3dRenderer, 'setPose');
    const ok = ctrl.playSampleAudio(1.0);

    expect(ok).toBe(true);
    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.speak.mock.calls[0][1]).toBe('vi');
    expect(tts.speak.mock.calls[0][2]).toBe(true);
    expect(tts.speak.mock.calls[0][3]).toEqual(
      expect.objectContaining({
        rate: 1.0,
        onStart: expect.any(Function),
        onBoundary: expect.any(Function),
        onEnd: expect.any(Function)
      })
    );

    // Kích hoạt onStart hoặc fallback 80ms để khẩu hình bắt đầu chuyển động qua nhiều âm vị
    const prosody = tts.speak.mock.calls[0][3];
    prosody.onStart();
    vi.advanceTimersByTime(420);

    const debug = ctrl.getMouthDebugState();
    expect(setPoseSpy).toHaveBeenCalled();
    expect(debug.lipSync.visitedLabels.length).toBeGreaterThanOrEqual(2);
    expect(dom.speechMouthLiveBadge.hidden).toBe(false);
    expect(dom.speechMouthLiveBadge.textContent).toContain('👄 Đang phát:');

    // Hoàn tất phát âm -> badge tự ẩn sạch
    vi.advanceTimersByTime(3000);
    expect(ctrl.lipSyncPlayer.isPlaying()).toBe(false);
    expect(dom.speechMouthLiveBadge.hidden).toBe(true);
  });

  it('playSlowSampleAudio() triggers rate 0.7 lip-sync + audio and preserves TTS rate', () => {
    const { ctrl, tts } = createControllerHarness();
    const lesson = SpeechCurriculumManager.getLessonById('phoneme_o') || SpeechCurriculumManager.getLessons()[0];
    ctrl.loadLesson({
      ...lesson,
      sampleWord: 'Ô tô'
    });

    let observedRate = null;
    tts.speak.mockImplementation(() => {
      observedRate = tts.rate;
    });
    tts.rate = 1.05;

    const ok = ctrl.playSlowSampleAudio();
    expect(ok).toBe(true);
    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(observedRate).toBe(0.7);
    expect(tts.speak.mock.calls[0][3]).toEqual({ rate: 0.7 });
    expect(tts.rate).toBe(1.05);

    const lipSyncState = ctrl.getMouthDebugState().lipSync;
    expect(lipSyncState.playing).toBe(true);
    expect(lipSyncState.rate).toBe(0.7);
    expect(lipSyncState.frameCount).toBeGreaterThan(0);
  });

  it('playSilentSlowMouth() and #btnSpeechWatchSlow trigger rate 0.5 lip-sync WITHOUT calling tts.speak', () => {
    const { ctrl, dom, tts } = createControllerHarness();
    const lesson = SpeechCurriculumManager.getLessonById('phoneme_u') || SpeechCurriculumManager.getLessons()[0];
    ctrl.loadLesson({
      ...lesson,
      sampleWord: 'Cảm ơn'
    });

    const setPoseSpy = vi.spyOn(ctrl.mouth3dRenderer, 'setPose');
    dom.btnSpeechWatchSlow.click();

    expect(tts.speak).not.toHaveBeenCalled();
    expect(ctrl.lipSyncPlayer.isPlaying()).toBe(true);
    const state = ctrl.getMouthDebugState().lipSync;
    expect(state.rate).toBe(0.5);
    expect(state.withAudio).toBe(false);
    expect(dom.btnSpeechWatchSlow.classList.contains('playing')).toBe(true);

    vi.advanceTimersByTime(500);
    expect(setPoseSpy).toHaveBeenCalled();
    expect(tts.speak).not.toHaveBeenCalled();
  });

  it('setMouthViewMode("side35") & toolbar buttons update renderer viewMode and ARIA/active classes', () => {
    const { ctrl, dom } = createControllerHarness();

    expect(ctrl.getMouthDebugState().viewMode).toBe('front');

    dom.btnMouthViewSide35.click();
    expect(ctrl.mouth3dRenderer.getViewMode()).toBe('side35');
    expect(ctrl.getMouthDebugState().viewMode).toBe('side35');
    expect(dom.btnMouthViewSide35.classList.contains('active')).toBe(true);
    expect(dom.btnMouthViewSide35.getAttribute('aria-pressed')).toBe('true');
    expect(dom.btnMouthViewFront.classList.contains('active')).toBe(false);
    expect(dom.btnMouthViewFront.getAttribute('aria-pressed')).toBe('false');

    dom.btnMouthViewFront.click();
    expect(ctrl.mouth3dRenderer.getViewMode()).toBe('front');
    expect(dom.btnMouthViewFront.classList.contains('active')).toBe(true);
    expect(dom.btnMouthViewFront.getAttribute('aria-pressed')).toBe('true');
    expect(dom.btnMouthViewSide35.classList.contains('active')).toBe(false);
    expect(dom.btnMouthViewSide35.getAttribute('aria-pressed')).toBe('false');
  });

  it('onActivate() starts RAF loop + resizes, and onDeactivate() stops lip-sync + RAF loop cleanly', () => {
    const { ctrl, dom } = createControllerHarness();
    const resizeSpy = vi.spyOn(ctrl.mouth3dRenderer, 'resize');

    expect(ctrl.mouth3dRenderer.isLoopRunning()).toBe(false);

    ctrl.onActivate();
    vi.advanceTimersByTime(32);

    expect(ctrl.mouth3dRenderer.isLoopRunning()).toBe(true);
    expect(ctrl.getMouthDebugState().loopRunning).toBe(true);
    expect(resizeSpy).toHaveBeenCalled();

    ctrl.playSilentSlowMouth(0.5);
    expect(ctrl.lipSyncPlayer.isPlaying()).toBe(true);

    ctrl.onDeactivate();
    expect(ctrl.lipSyncPlayer.isPlaying()).toBe(false);
    expect(ctrl.mouth3dRenderer.isLoopRunning()).toBe(false);
    expect(ctrl.getMouthDebugState().loopRunning).toBe(false);
    expect(dom.speechMouthLiveBadge.hidden).toBe(true);
  });

  it('loadLesson() stops active lip-sync playback and immediately applies the new lesson rest pose', () => {
    const { ctrl, dom } = createControllerHarness();
    const lessonA = SpeechCurriculumManager.getLessonById('phoneme_a') || SpeechCurriculumManager.getLessons()[0];
    const lessonU = SpeechCurriculumManager.getLessonById('phoneme_u') || SpeechCurriculumManager.getLessons()[1];

    ctrl.loadLesson(lessonA);
    ctrl.playSilentSlowMouth(0.5);
    expect(ctrl.lipSyncPlayer.isPlaying()).toBe(true);

    const expectedRestU = getRestPoseForLesson(lessonU);
    ctrl.loadLesson(lessonU);

    expect(ctrl.lipSyncPlayer.isPlaying()).toBe(false);
    expect(dom.speechMouthLiveBadge.hidden).toBe(true);

    const currentPose = ctrl.mouth3dRenderer.getCurrentPose();
    expect(currentPose.jawOpen).toBeCloseTo(expectedRestU.jawOpen, 3);
    expect(currentPose.lipRound).toBeCloseTo(expectedRestU.lipRound, 3);
    expect(currentPose.lipStretch).toBeCloseTo(expectedRestU.lipStretch, 3);
    expect(currentPose.lipClose).toBeCloseTo(expectedRestU.lipClose, 3);
    // SVG fallback vẫn được cập nhật song song để tương thích ngược 100%
    expect(dom.speechVisemeSvg.innerHTML).toContain('rm-upper-lip');
  });

  it('app.html, DomRegistry.js, and src/ui/styles/index.css declare all 3D mouth controls and styles', () => {
    const html = readFileSync('app.html', 'utf8');
    const registry = readFileSync('src/core/state/DomRegistry.js', 'utf8');
    const css = readCssWithImports('src/ui/styles/index.css');

    const ids = [
      'speechMouth3dHost',
      'speechMouthLiveBadge',
      'btnMouthViewFront',
      'btnMouthViewSide35',
      'btnSpeechWatchSlow'
    ];
    for (const id of ids) {
      expect(html).toContain(`id="${id}"`);
      expect(registry).toContain(`${id}: document.getElementById('${id}')`);
    }

    expect(css).toContain('#speechMouth3dHost');
    expect(css).toContain('.viseme-mouth-container.has-3d-mouth .speech-mouth-svg-fallback');
    expect(css).toContain('#visemeMouthContainer.has-3d-mouth #speechVisemeSvg');
    expect(css).toContain('display: none !important;');
    expect(css).toContain('.speech-mouth-live-badge');
    expect(css).toContain('.speech-mouth-toolbar');
    expect(css).toContain('.mouth-view-pill');
    expect(css).toContain('background: #FFFDF7;');
    expect(css).toContain('background: #0284C7;');
    expect(css).toContain('background: #FFF1F2;');
  });

  it('prefers lesson.phoneme for sentences/daily_survival/kids and multi-word phrases instead of metadata sampleWord', () => {
    const { ctrl, tts } = createControllerHarness();
    const sentenceLesson = {
      id: 'sent_hello_all',
      category: 'sentences',
      title: 'Câu: "Xin chào mọi người"',
      phoneme: 'Xin chào mọi người',
      sampleWord: 'Giao tiếp hằng ngày'
    };

    ctrl.loadLesson(sentenceLesson);
    const ok = ctrl.playSampleAudio(1.0);
    expect(ok).toBe(true);
    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.speak.mock.calls[0][0]).toBe('Xin chào mọi người');

    // Bài nguyên âm đơn vẫn ưu tiên từ mẫu sampleWord
    tts.speak.mockClear();
    const alphabetLesson = {
      id: 'phoneme_a',
      category: 'alphabet',
      title: 'Nguyên âm A',
      phoneme: 'A',
      sampleWord: 'Áo / An'
    };
    ctrl.loadLesson(alphabetLesson);
    ctrl.playSampleAudio(1.0);
    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.speak.mock.calls[0][0]).toContain('Áo');
  });

  it('hides #speechVisemeSvg inline and resizes canvas to 100% when 3D renderer mounts in webgl/canvas2d mode', () => {
    const { ctrl, dom } = createControllerHarness();
    const resizeSpy = vi.spyOn(ctrl.mouth3dRenderer, 'resize');
    vi.spyOn(ctrl.mouth3dRenderer, 'getRenderMode').mockReturnValue('webgl');

    ctrl._ensureMouth3d();

    expect(dom.visemeMouthContainer.classList.contains('has-3d-mouth')).toBe(true);
    expect(dom.speechVisemeSvg.style.display).toBe('none');
    expect(resizeSpy).toHaveBeenCalledWith(380, 260);
  });
});
