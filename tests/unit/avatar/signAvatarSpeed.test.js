import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SignAvatarRenderer, ALLOWED_PLAYBACK_SPEEDS } from '@/ui/render/signAvatar.js';

function createMock2DContext() {
  const calls = [];
  const makeGradient = () => ({ addColorStop: vi.fn() });
  const ctx = {
    calls,
    save: vi.fn(() => calls.push(['save'])),
    restore: vi.fn(() => calls.push(['restore'])),
    translate: vi.fn((x, y) => calls.push(['translate', x, y])),
    scale: vi.fn((x, y) => calls.push(['scale', x, y])),
    rotate: vi.fn((a) => calls.push(['rotate', a])),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    roundRect: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(makeGradient),
    createRadialGradient: vi.fn(makeGradient),
    measureText: vi.fn((text) => ({ width: String(text).length * 7 })),
    fillText: vi.fn((text, x, y) => calls.push(['fillText', text, x, y])),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    shadowColor: '',
    shadowBlur: 0,
    font: '',
    textAlign: 'left'
  };
  return ctx;
}

function createMockCanvas(ctx = createMock2DContext()) {
  return {
    width: 480,
    height: 360,
    clientWidth: 480,
    clientHeight: 360,
    style: { transform: '' },
    dataset: {},
    getContext: vi.fn(() => ctx)
  };
}

describe('SignAvatarRenderer - Playback Speed & Mirror Mode', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('exports ALLOWED_PLAYBACK_SPEEDS = [0.5, 0.75, 1.0]', () => {
    expect(ALLOWED_PLAYBACK_SPEEDS).toEqual([0.5, 0.75, 1.0]);
  });

  it('initializes with playbackSpeed = 1.0 and mirrorMode = false', () => {
    const renderer = new SignAvatarRenderer(createMockCanvas());
    expect(renderer.playbackSpeed).toBe(1.0);
    expect(renderer.getPlaybackSpeed()).toBe(1.0);
    expect(renderer.speedMultiplier).toBe(1.0);
    expect(renderer.mirrorMode).toBe(false);
    expect(renderer.getMirrorMode()).toBe(false);
    renderer.destroy();
  });

  describe('setPlaybackSpeed / getPlaybackSpeed', () => {
    it('accepts preset speeds 0.5, 0.75, 1.0 and valid values in [0.25, 2.0]', () => {
      const renderer = new SignAvatarRenderer(createMockCanvas());

      for (const speed of ALLOWED_PLAYBACK_SPEEDS) {
        renderer.setPlaybackSpeed(speed);
        expect(renderer.getPlaybackSpeed()).toBe(speed);
        expect(renderer.playbackSpeed).toBe(speed);
        expect(renderer.speedMultiplier).toBe(speed);
      }

      renderer.setPlaybackSpeed('0.5');
      expect(renderer.getPlaybackSpeed()).toBe(0.5);

      renderer.setPlaybackSpeed(1.5);
      expect(renderer.getPlaybackSpeed()).toBe(1.5);

      renderer.destroy();
    });

    it('clamps out-of-range numeric speeds safely to [0.25, 2.0]', () => {
      const renderer = new SignAvatarRenderer(createMockCanvas());

      renderer.setPlaybackSpeed(0.1);
      expect(renderer.getPlaybackSpeed()).toBe(0.25);

      renderer.setPlaybackSpeed(0);
      expect(renderer.getPlaybackSpeed()).toBe(0.25);

      renderer.setPlaybackSpeed(-5);
      expect(renderer.getPlaybackSpeed()).toBe(0.25);

      renderer.setPlaybackSpeed(2.5);
      expect(renderer.getPlaybackSpeed()).toBe(2.0);

      renderer.setPlaybackSpeed(99);
      expect(renderer.getPlaybackSpeed()).toBe(2.0);

      renderer.destroy();
    });

    it('falls back safely to 1.0 for invalid non-numeric inputs', () => {
      const renderer = new SignAvatarRenderer(createMockCanvas());
      renderer.setPlaybackSpeed(0.5);

      for (const badInput of [NaN, undefined, null, '', '   ', 'fast', Infinity, -Infinity, false, true, {}]) {
        renderer.setPlaybackSpeed(badInput);
        expect(renderer.getPlaybackSpeed()).toBe(1.0);
        expect(renderer.playbackSpeed).toBe(1.0);
      }

      renderer.destroy();
    });

    it('keeps legacy setSpeed() synchronized with setPlaybackSpeed()', () => {
      const renderer = new SignAvatarRenderer(createMockCanvas());
      renderer.setSpeed(0.75);
      expect(renderer.getPlaybackSpeed()).toBe(0.75);
      expect(renderer.speedMultiplier).toBe(0.75);
      renderer.destroy();
    });

    it('forwards playback speed to vrmEngine or nested adapter engine safely', () => {
      const renderer = new SignAvatarRenderer(createMockCanvas());
      const directSetSpeed = vi.fn();
      renderer.vrmEngine = { setSpeed: directSetSpeed, stop: vi.fn(), destroy: vi.fn() };

      renderer.setPlaybackSpeed(0.5);
      expect(directSetSpeed).toHaveBeenCalledWith(0.5);

      const nestedSetSpeed = vi.fn();
      renderer.vrmEngine = { engine: { setSpeed: nestedSetSpeed }, stop: vi.fn(), destroy: vi.fn() };

      renderer.setPlaybackSpeed(0.75);
      expect(nestedSetSpeed).toHaveBeenCalledWith(0.75);

      renderer.destroy();
    });
  });

  describe('animation progression at 0.5x vs 1.0x', () => {
    it('advances at exactly half speed when playbackSpeed is 0.5x compared to 1.0x', () => {
      const ctx1 = createMock2DContext();
      const renderer1x = new SignAvatarRenderer(createMockCanvas(ctx1));
      renderer1x._vrmFailed = true;
      renderer1x.ctx = ctx1;

      const ctxHalf = createMock2DContext();
      const rendererHalf = new SignAvatarRenderer(createMockCanvas(ctxHalf));
      rendererHalf._vrmFailed = true;
      rendererHalf.ctx = ctxHalf;

      let stepsAt1x = 0;
      let stepsAtHalf = 0;
      renderer1x.onFrameChange = () => { stepsAt1x += 1; };
      rendererHalf.onFrameChange = () => { stepsAtHalf += 1; };

      renderer1x.setPlaybackSpeed(1.0);
      rendererHalf.setPlaybackSpeed(0.5);

      // chao_ban has frame duration 380ms -> 3800ms = 10 steps at 1.0x, 5 steps at 0.5x
      renderer1x.playSign('chao_ban');
      rendererHalf.playSign('chao_ban');

      vi.advanceTimersByTime(3800);

      expect(stepsAt1x).toBe(10);
      expect(stepsAtHalf).toBe(5);
      expect(stepsAtHalf).toBe(stepsAt1x / 2);

      renderer1x.destroy();
      rendererHalf.destroy();
    });

    it('updates active playback timer immediately without resetting frameIndex when speed changes mid-play', () => {
      const ctx = createMock2DContext();
      const renderer = new SignAvatarRenderer(createMockCanvas(ctx));
      renderer._vrmFailed = true;
      renderer.ctx = ctx;

      const history = [];
      renderer.onFrameChange = (idx) => history.push(idx);

      // dong_y has 3 frames, 400ms each
      renderer.playSign('dong_y');
      vi.advanceTimersByTime(400);
      expect(renderer.frameIndex).toBe(1);
      expect(history).toEqual([1]);

      // Switch to 0.5x -> step interval becomes 800ms, frameIndex stays 1
      renderer.setPlaybackSpeed(0.5);
      expect(renderer.frameIndex).toBe(1);

      vi.advanceTimersByTime(400);
      expect(history).toEqual([1]); // Not advanced yet at 400ms

      vi.advanceTimersByTime(400);
      expect(history).toEqual([1, 2]); // Advances at 800ms total

      renderer.pause();
      vi.advanceTimersByTime(2000);
      expect(history).toEqual([1, 2]);

      renderer.destroy();
    });

    it('scales playSequence timing according to playbackSpeed', () => {
      const ctx = createMock2DContext();
      const renderer = new SignAvatarRenderer(createMockCanvas(ctx));
      renderer._vrmFailed = true;
      renderer.ctx = ctx;
      renderer.setPlaybackSpeed(0.5);

      const words = [];
      let completed = false;
      renderer.playSequence(
        ['chao_ban', 'cam_on'],
        (token) => words.push(token),
        () => { completed = true; }
      );

      expect(words).toEqual(['chao_ban']);
      // At 0.5x, 1800ms / 0.5 = 3600ms per word
      vi.advanceTimersByTime(1800);
      expect(words).toEqual(['chao_ban']);

      vi.advanceTimersByTime(1800);
      expect(words).toEqual(['chao_ban', 'cam_on']);

      vi.advanceTimersByTime(3600);
      expect(completed).toBe(true);

      renderer.destroy();
    });
  });

  describe('setMirrorMode / getMirrorMode', () => {
    it('toggles mirrorMode boolean state cleanly', () => {
      const renderer = new SignAvatarRenderer(createMockCanvas());
      expect(renderer.getMirrorMode()).toBe(false);

      renderer.setMirrorMode(true);
      expect(renderer.getMirrorMode()).toBe(true);
      expect(renderer.mirrorMode).toBe(true);

      renderer.setMirrorMode(0);
      expect(renderer.getMirrorMode()).toBe(false);

      renderer.setMirrorMode('yes');
      expect(renderer.getMirrorMode()).toBe(true);

      renderer.destroy();
    });

    it('flips X axis on 2D canvas via translate(w, 0) + scale(-1, 1) while keeping hint overlay text un-mirrored', () => {
      const ctx = createMock2DContext();
      const canvas = createMockCanvas(ctx);
      const renderer = new SignAvatarRenderer(canvas);
      renderer._vrmFailed = true;
      renderer.ctx = ctx;
      renderer.currentPoseKey = 'chao_ban';
      renderer.frameIndex = 0;

      renderer.setMirrorMode(true);
      ctx.calls.length = 0;

      renderer.render();

      const translateIdx = ctx.calls.findIndex(
        (c) => c[0] === 'translate' && c[1] === 480 && c[2] === 0
      );
      expect(translateIdx).toBeGreaterThan(-1);
      expect(ctx.calls[translateIdx + 1]).toEqual(['scale', -1, 1]);

      // Verify hint text is drawn AFTER matching restore (not mirrored)
      const fillTextIdx = ctx.calls.findIndex((c) => c[0] === 'fillText');
      expect(fillTextIdx).toBeGreaterThan(translateIdx);

      let depth = 0;
      let mirrorDepth = -1;
      let mirrorRestoredBeforeText = false;
      for (let i = 0; i < fillTextIdx; i++) {
        const [op, a, b] = ctx.calls[i];
        if (op === 'save') depth += 1;
        if (i === translateIdx && a === 480 && b === 0) mirrorDepth = depth;
        if (op === 'restore') {
          if (depth === mirrorDepth) mirrorRestoredBeforeText = true;
          depth -= 1;
        }
      }
      expect(mirrorRestoredBeforeText).toBe(true);
      // 2D mode must not apply CSS scaleX(-1) (which would double-flip and reverse text)
      expect(canvas.style.transform).toBe('');

      renderer.destroy();
    });

    it('does not apply mirror canvas transform when mirrorMode is false', () => {
      const ctx = createMock2DContext();
      const canvas = createMockCanvas(ctx);
      const renderer = new SignAvatarRenderer(canvas);
      renderer._vrmFailed = true;
      renderer.ctx = ctx;
      renderer.currentPoseKey = 'chao_ban';
      renderer.frameIndex = 0;
      renderer.setMirrorMode(false);
      ctx.calls.length = 0;

      renderer.render();

      const hasCanvasMirror = ctx.calls.some(
        (c) => c[0] === 'translate' && c[1] === 480 && c[2] === 0
      );
      expect(hasCanvasMirror).toBe(false);
      renderer.destroy();
    });

    it('applies clean CSS scaleX(-1) on canvas only in 3D VRM mode and resets on disable/destroy', () => {
      const canvas = createMockCanvas();
      const renderer = new SignAvatarRenderer(canvas);
      renderer.vrmEngine = { stop: vi.fn(), destroy: vi.fn() };

      renderer.setMirrorMode(true);
      expect(canvas.style.transform).toBe('scaleX(-1)');
      expect(canvas.dataset.mirrorMode).toBe('true');

      renderer.setMirrorMode(false);
      expect(canvas.style.transform).toBe('');
      expect(canvas.dataset.mirrorMode).toBe('false');

      renderer.setMirrorMode(true);
      expect(canvas.style.transform).toBe('scaleX(-1)');

      renderer.destroy();
      expect(canvas.style.transform).toBe('');
    });

    it('mirrors renderRest() and preserves stepForward/stepBackward/resume/stop compatibility', () => {
      const ctx = createMock2DContext();
      const canvas = createMockCanvas(ctx);
      const renderer = new SignAvatarRenderer(canvas);
      renderer._vrmFailed = true;
      renderer.ctx = ctx;

      renderer.setMirrorMode(true);
      ctx.calls.length = 0;
      renderer.renderRest();

      const translateIdx = ctx.calls.findIndex(
        (c) => c[0] === 'translate' && c[1] === 480 && c[2] === 0
      );
      expect(translateIdx).toBeGreaterThan(-1);
      expect(ctx.calls[translateIdx + 1]).toEqual(['scale', -1, 1]);

      // Verify existing stepping & playback controls still work cleanly
      renderer.setPlaybackSpeed(0.75);
      renderer.playSign('dong_y');
      expect(renderer.isPlaying).toBe(true);
      expect(renderer.frameIndex).toBe(0);

      renderer.stepForward();
      expect(renderer.isPlaying).toBe(false);
      expect(renderer.frameIndex).toBe(1);

      renderer.stepBackward();
      expect(renderer.frameIndex).toBe(0);

      renderer.resume();
      expect(renderer.isPlaying).toBe(true);

      renderer.stop();
      expect(renderer.isPlaying).toBe(false);
      renderer.destroy();
    });
  });
});
