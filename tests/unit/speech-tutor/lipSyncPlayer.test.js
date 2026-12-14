import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LipSyncPlayer } from '@/speechTutor/mouth3d/lipSyncPlayer.js';
import { POSE_KEYS } from '@/speechTutor/mouth3d/vietnameseLipSync.js';
import { TextToSpeechEngine } from '@/audio/tts.js';

function createFakeClock() {
  let now = 0;
  let nextRafId = 1;
  const rafQueue = new Map();

  return {
    get now() {
      return now;
    },
    nowFn: () => now,
    rafFn: (cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelRafFn: (id) => {
      rafQueue.delete(id);
    },
    pendingRafCount: () => rafQueue.size,
    step(ms) {
      now += ms;
      const callbacks = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of callbacks) {
        cb(now);
      }
    },
    runFrames(steps, stepMs = 30) {
      for (let i = 0; i < steps; i++) {
        this.step(stepMs);
      }
    }
  };
}

describe('LipSyncPlayer — Đồng bộ khẩu hình 3D với TTS & chế độ chậm không tiếng', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('transitions through multiple distinct consonant/vowel poses for "Xin chào" and returns to restPose on completion', () => {
    const clock = createFakeClock();
    const poses = [];
    const renderer = {
      setPose: vi.fn((pose) => poses.push({ ...pose }))
    };
    const syllables = [];
    const stateEvents = [];
    const tts = {
      speak: vi.fn((_text, _lang, _force, prosody) => {
        prosody?.onStart?.();
      }),
      stop: vi.fn()
    };

    const player = new LipSyncPlayer({
      renderer,
      tts,
      onStateChange: (state) => stateEvents.push(state),
      onSyllableChange: (syl) => syllables.push(syl),
      nowFn: clock.nowFn,
      rafFn: clock.rafFn,
      cancelRafFn: clock.cancelRafFn
    });

    player.play({ text: 'Xin chào', rate: 1.0, withAudio: true });
    expect(player.isPlaying()).toBe(true);
    expect(tts.speak).toHaveBeenCalledTimes(1);

    // Advance enough ticks to traverse entire timeline
    clock.runFrames(60, 25);

    const debug = player.getDebugState();
    expect(player.isPlaying()).toBe(false);
    expect(debug.visitedLabels.length).toBeGreaterThanOrEqual(5);
    expect(debug.visitedLabels).toContain('x');
    expect(debug.visitedLabels).toContain('i');
    expect(debug.visitedLabels).toContain('ch');
    expect(debug.visitedLabels).toContain('a');
    expect(debug.visitedLabels).toContain('o');

    // Verify poses actually varied meaningfully across jawOpen, lipStretch, lipRound
    const maxJaw = Math.max(...poses.map((p) => p.jawOpen));
    const maxStretch = Math.max(...poses.map((p) => p.lipStretch));
    const maxRound = Math.max(...poses.map((p) => p.lipRound));
    expect(maxJaw).toBeGreaterThanOrEqual(0.75);
    expect(maxStretch).toBeGreaterThanOrEqual(0.85);
    expect(maxRound).toBeGreaterThanOrEqual(0.7);

    // Every pose parameter must remain in [0, 1]
    for (const p of poses) {
      for (const key of POSE_KEYS) {
        expect(p[key]).toBeGreaterThanOrEqual(0);
        expect(p[key]).toBeLessThanOrEqual(1);
      }
    }

    expect(syllables.length).toBeGreaterThanOrEqual(2);
    expect(stateEvents.some((s) => s.playing === true)).toBe(true);
    expect(stateEvents[stateEvents.length - 1].playing).toBe(false);
  });

  it('activates the 80ms start-fallback timer when TTS never fires onStart (headless Chrome safety)', () => {
    const clock = createFakeClock();
    const renderer = { setPose: vi.fn() };
    const tts = {
      speak: vi.fn(), // Deliberately never invokes prosody.onStart
      stop: vi.fn()
    };

    const player = new LipSyncPlayer({
      renderer,
      tts,
      nowFn: clock.nowFn,
      rafFn: clock.rafFn,
      cancelRafFn: clock.cancelRafFn
    });

    player.play({ text: 'Xin chào', rate: 1.0, withAudio: true });
    expect(player.isPlaying()).toBe(true);
    expect(renderer.setPose).not.toHaveBeenCalled();

    // Advance fake timers past 80ms fallback
    vi.advanceTimersByTime(85);
    expect(renderer.setPose).toHaveBeenCalled();
    expect(clock.pendingRafCount()).toBeGreaterThan(0);

    clock.runFrames(50, 25);
    expect(player.getDebugState().visitedLabels.length).toBeGreaterThanOrEqual(4);
  });

  it('uses onBoundary(event) charIndex to sync timeline position to the matching word', () => {
    const clock = createFakeClock();
    const renderer = { setPose: vi.fn() };
    let capturedProsody = null;
    const tts = {
      speak: vi.fn((_text, _lang, _force, prosody) => {
        capturedProsody = prosody;
        prosody?.onStart?.();
      }),
      stop: vi.fn()
    };

    const player = new LipSyncPlayer({
      renderer,
      tts,
      nowFn: clock.nowFn,
      rafFn: clock.rafFn,
      cancelRafFn: clock.cancelRafFn
    });

    player.play({ text: 'Xin chào mọi người', rate: 1.0, withAudio: true });
    expect(capturedProsody).toBeTruthy();

    // At t = 20ms we are still near start ("Xin")
    clock.step(20);
    const beforeMs = player.getDebugState().currentTimeMs;

    // SpeechSynthesis fires boundary for "mọi" (charIndex = 9 in "Xin chào mọi người")
    capturedProsody.onBoundary({ charIndex: 9 });
    const afterState = player.getDebugState();

    expect(afterState.currentTimeMs).toBeGreaterThan(beforeMs + 150);
  });

  it('never jumps backward to an earlier syllable on late onStart or earlier onBoundary', () => {
    const clock = createFakeClock();
    const renderer = { setPose: vi.fn() };
    const syllables = [];
    let capturedProsody = null;
    const tts = {
      speak: vi.fn((_text, _lang, _force, prosody) => {
        capturedProsody = prosody;
        // Deliberately do NOT fire onStart immediately — let 80ms fallback start playback
      }),
      stop: vi.fn()
    };

    const player = new LipSyncPlayer({
      renderer,
      tts,
      onSyllableChange: (syl) => syllables.push(syl),
      nowFn: clock.nowFn,
      rafFn: clock.rafFn,
      cancelRafFn: clock.cancelRafFn
    });

    player.play({ text: 'Xin chào mọi người', rate: 1.0, withAudio: true });

    // Start via 80ms fallback and advance well into syllable 2 ("chào", > 400ms)
    vi.advanceTimersByTime(85);
    clock.runFrames(17, 25); // 425ms elapsed

    const beforeLateEvents = player.getDebugState();
    expect(beforeLateEvents.currentTimeMs).toBeGreaterThanOrEqual(400);
    expect(beforeLateEvents.activeSyllable).toBe('chào');
    expect(syllables).toEqual(['Xin', 'chào']);

    // Late onStart arrives after fallback has already advanced > 120ms
    capturedProsody.onStart();
    const afterLateStart = player.getDebugState();
    expect(afterLateStart.currentTimeMs).toBeGreaterThanOrEqual(beforeLateEvents.currentTimeMs);
    expect(afterLateStart.activeSyllable).toBe('chào');

    // Stale/earlier onBoundary for syllable 1 ("Xin", charIndex = 0) arrives while on "chào"
    capturedProsody.onBoundary({ charIndex: 0 });
    const afterEarlierBoundary = player.getDebugState();
    expect(afterEarlierBoundary.currentTimeMs).toBeGreaterThanOrEqual(beforeLateEvents.currentTimeMs);
    expect(afterEarlierBoundary.activeSyllable).toBe('chào');
    expect(syllables).toEqual(['Xin', 'chào']);
  });

  it('playSilentSlow does not call tts.speak and runs at 0.5x speed', () => {
    const clock = createFakeClock();
    const renderer = { setPose: vi.fn() };
    const tts = {
      speak: vi.fn(),
      stop: vi.fn()
    };

    const player = new LipSyncPlayer({
      renderer,
      tts,
      nowFn: clock.nowFn,
      rafFn: clock.rafFn,
      cancelRafFn: clock.cancelRafFn
    });

    player.playSilentSlow({ text: 'Ba / Bé' });
    expect(tts.speak).not.toHaveBeenCalled();
    expect(player.isPlaying()).toBe(true);
    expect(player.getDebugState().rate).toBeCloseTo(0.5, 5);
    expect(player.getDebugState().withAudio).toBe(false);

    clock.runFrames(120, 30);
    expect(player.isPlaying()).toBe(false);
    expect(player.getDebugState().visitedLabels).toContain('b');
    expect(player.getDebugState().visitedLabels).toContain('a');
    expect(player.getDebugState().visitedLabels).toContain('pause');
    expect(player.getDebugState().visitedLabels).toContain('e');
  });

  it('stop() clears all timers/RAF, stops audio, and ignores stale callbacks', () => {
    const clock = createFakeClock();
    const renderer = { setPose: vi.fn() };
    let capturedProsody = null;
    const tts = {
      speak: vi.fn((_text, _lang, _force, prosody) => {
        capturedProsody = prosody;
      }),
      stop: vi.fn()
    };

    const player = new LipSyncPlayer({
      renderer,
      tts,
      nowFn: clock.nowFn,
      rafFn: clock.rafFn,
      cancelRafFn: clock.cancelRafFn
    });

    player.play({ text: 'Xin chào', rate: 1.0, withAudio: true });
    player.stop({ resetToRest: true });

    expect(player.isPlaying()).toBe(false);
    expect(tts.stop).toHaveBeenCalledTimes(1);
    expect(clock.pendingRafCount()).toBe(0);

    const callsAfterStop = renderer.setPose.mock.calls.length;

    // Fire fallback timer and stale TTS callbacks — none should trigger further updates
    vi.advanceTimersByTime(500);
    capturedProsody?.onStart?.();
    capturedProsody?.onBoundary?.({ charIndex: 4 });
    capturedProsody?.onEnd?.();
    clock.runFrames(10, 30);

    expect(renderer.setPose.mock.calls.length).toBe(callsAfterStop);
    expect(player.isPlaying()).toBe(false);
  });

  it('does not call tts.stop() when stopping silent playback and cleans up on dispose()', () => {
    const clock = createFakeClock();
    const renderer = { setPose: vi.fn() };
    const tts = { speak: vi.fn(), stop: vi.fn() };

    const player = new LipSyncPlayer({
      renderer,
      tts,
      nowFn: clock.nowFn,
      rafFn: clock.rafFn,
      cancelRafFn: clock.cancelRafFn
    });

    player.playSilentSlow({ text: 'Xin chào', rate: 0.5 });
    player.stop();
    expect(tts.stop).not.toHaveBeenCalled();

    player.dispose();
    expect(player.play({ text: 'Xin chào' })).toBeNull();
    expect(player.isPlaying()).toBe(false);
  });

  it('TextToSpeechEngine.speak forwards prosody onStart, onBoundary, onEnd, onError callbacks', async () => {
    const originalWindow = globalThis.window;
    const originalUtterance = globalThis.SpeechSynthesisUtterance;
    const originalFetch = globalThis.fetch;
    const originalLocalStorage = globalThis.localStorage;

    const utterances = [];
    const mockSynth = {
      getVoices: vi.fn(() => [{ name: 'Google Tiếng Việt', lang: 'vi-VN', voiceURI: 'google-vi' }]),
      speak: vi.fn((u) => {
        if (u && u.text) utterances.push(u);
      }),
      cancel: vi.fn(),
      onvoiceschanged: null
    };

    globalThis.SpeechSynthesisUtterance = class MockUtterance {
      constructor(text) {
        this.text = text;
        this.voice = null;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
        this.onstart = null;
        this.onboundary = null;
        this.onend = null;
        this.onerror = null;
      }
    };
    globalThis.window = { speechSynthesis: mockSynth, location: { hostname: 'localhost', protocol: 'https:' } };
    globalThis.localStorage = { getItem: () => null, setItem: () => {} };
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false });

    try {
      const tts = new TextToSpeechEngine();
      const onStart = vi.fn();
      const onBoundary = vi.fn();
      const onEnd = vi.fn();
      const onError = vi.fn();

      await tts.speak('Xin chào', 'vi', true, {
        rate: 0.8,
        onStart,
        onBoundary,
        onEnd,
        onError
      });

      expect(utterances).toHaveLength(1);
      const u = utterances[0];
      expect(u.rate).toBe(0.8);

      u.onstart?.({ type: 'start' });
      u.onboundary?.({ charIndex: 4 });
      u.onend?.({ type: 'end' });
      u.onerror?.({ error: 'interrupted' });

      expect(onStart).toHaveBeenCalledTimes(1);
      expect(onBoundary).toHaveBeenCalledWith({ charIndex: 4 });
      expect(onEnd).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith({ error: 'interrupted' });
    } finally {
      globalThis.window = originalWindow;
      globalThis.SpeechSynthesisUtterance = originalUtterance;
      globalThis.fetch = originalFetch;
      globalThis.localStorage = originalLocalStorage;
    }
  });
});
