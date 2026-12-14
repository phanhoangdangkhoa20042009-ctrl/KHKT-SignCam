import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TextToSpeechEngine,
  DEFAULT_TTS_VOLUME,
  TTS_VOLUME_STORAGE_KEY,
  TTS_ONLINE_FALLBACK_KEY,
  ESP32_BRIDGE_OPTIN_KEY
} from '@/audio/tts.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(String(k), String(v)),
    removeItem: (k) => map.delete(String(k)),
    clear: () => map.clear()
  };
}

describe('TextToSpeechEngine (Phase 2 Root Fixes)', () => {
  let originalWindow;
  let originalDocument;
  let originalFetch;
  let originalLocalStorage;
  let originalUtterance;
  let originalAudio;

  beforeEach(() => {
    originalWindow = globalThis.window;
    originalDocument = globalThis.document;
    originalFetch = globalThis.fetch;
    originalLocalStorage = globalThis.localStorage;
    originalUtterance = globalThis.SpeechSynthesisUtterance;
    originalAudio = globalThis.Audio;

    globalThis.SpeechSynthesisUtterance = class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
        this.voice = null;
      }
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    globalThis.fetch = originalFetch;
    globalThis.localStorage = originalLocalStorage;
    globalThis.SpeechSynthesisUtterance = originalUtterance;
    globalThis.Audio = originalAudio;
  });

  function setupBrowserEnv({
    protocol = 'https:',
    hostname = 'suachuadanhda-bnh.web.app',
    voices = [],
    speaking = false,
    pending = false,
    paused = false,
    storage = {}
  } = {}) {
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    const resumeSpy = vi.fn();
    const fetchSpy = vi.fn(() => Promise.resolve({ ok: true }));
    const audioUrls = [];
    const chimeEvents = [];
    const docListeners = new Map();

    globalThis.localStorage = createMemoryStorage(storage);
    globalThis.fetch = fetchSpy;
    globalThis.Audio = class MockAudio {
      constructor(src) {
        this.src = src || '';
        this.volume = 1;
        if (src) audioUrls.push(src);
      }
      play() {
        return Promise.resolve();
      }
      pause() {}
    };

    class MockAudioCtx {
      constructor() {
        this.state = 'suspended';
        this.currentTime = 0;
        this.destination = {};
      }
      resume() {
        this.state = 'running';
        return Promise.resolve();
      }
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: () => chimeEvents.push('start'),
          stop: () => chimeEvents.push('stop')
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), value: 1 },
          connect: vi.fn()
        };
      }
    }

    const synth = {
      speaking,
      pending,
      paused,
      getVoices: () => voices,
      speak: speakSpy,
      cancel: cancelSpy,
      resume: resumeSpy,
      onvoiceschanged: null
    };

    globalThis.window = {
      location: { protocol, hostname },
      isSecureContext: protocol === 'https:',
      speechSynthesis: synth,
      AudioContext: MockAudioCtx
    };

    globalThis.document = {
      addEventListener: vi.fn((evt, fn) => {
        docListeners.set(evt, fn);
      }),
      removeEventListener: vi.fn((evt) => {
        docListeners.delete(evt);
      })
    };

    return { synth, speakSpy, cancelSpy, resumeSpy, fetchSpy, audioUrls, chimeEvents, docListeners };
  }

  it('defaults volume to 0.85 and respects user-saved localStorage volume', () => {
    setupBrowserEnv();
    const ttsDefault = new TextToSpeechEngine();
    expect(DEFAULT_TTS_VOLUME).toBe(0.85);
    expect(ttsDefault.volume).toBe(0.85);

    setupBrowserEnv({ storage: { [TTS_VOLUME_STORAGE_KEY]: '0.65' } });
    const ttsSaved = new TextToSpeechEngine();
    expect(ttsSaved.volume).toBe(0.65);
  });

  it('calls speechSynthesis.speak() SYNCHRONOUSLY before _streamPcmToEsp32() resolves (preserves user gesture)', () => {
    const { speakSpy, cancelSpy } = setupBrowserEnv({
      protocol: 'http:',
      hostname: 'localhost',
      voices: [{ name: 'Microsoft HoaiMy Online (Natural) - Vietnamese', lang: 'vi-VN', voiceURI: 'hoaimy' }],
      storage: { [ESP32_BRIDGE_OPTIN_KEY]: 'true' }
    });

    const tts = new TextToSpeechEngine();
    let resolveEsp32;
    const esp32Spy = vi.spyOn(tts, '_streamPcmToEsp32').mockImplementation(
      () => new Promise((resolve) => { resolveEsp32 = resolve; })
    );

    // Call speak() WITHOUT awaiting — speechSynthesis.speak MUST already have fired synchronously!
    tts.speak('Xin chào, loa SignCam đang hoạt động tốt!', 'vi', true);

    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(speakSpy.mock.calls[0][0].text).toBe('Xin chào, loa SignCam đang hoạt động tốt!');
    expect(speakSpy.mock.calls[0][0].volume).toBe(0.85);
    // Idle synth -> must NOT call cancel()
    expect(cancelSpy).not.toHaveBeenCalled();
    // ESP32 stream ran in parallel without blocking local speaker
    expect(esp32Spy).toHaveBeenCalledTimes(1);
    resolveEsp32(false);
  });

  it('resumes paused speechSynthesis and avoids same-tick cancel+speak drop when busy', () => {
    vi.useFakeTimers();
    const { synth, speakSpy, cancelSpy, resumeSpy } = setupBrowserEnv({
      voices: [{ name: 'Google Tiếng Việt', lang: 'vi-VN', voiceURI: 'google-vi' }],
      speaking: true,
      paused: true
    });

    const tts = new TextToSpeechEngine();
    tts.speak('Cảm ơn bạn', 'vi', true);

    expect(resumeSpy).toHaveBeenCalled();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    // Deferred 25ms after cancel() so Chromium does not silently drop it
    expect(speakSpy).not.toHaveBeenCalled();

    synth.speaking = false;
    vi.advanceTimersByTime(30);
    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(speakSpy.mock.calls[0][0].text).toBe('Cảm ơn bạn');
  });

  it('reports getVoiceStatus() accurately with and without vi-VN voices, and plays chime when vi-VN missing', () => {
    // 1. With vi-VN voice
    setupBrowserEnv({
      voices: [
        { name: 'English US', lang: 'en-US', voiceURI: 'en' },
        { name: 'Microsoft HoaiMy Online (Natural)', lang: 'vi-VN', voiceURI: 'hoaimy' }
      ]
    });
    const ttsVi = new TextToSpeechEngine();
    const stVi = ttsVi.getVoiceStatus();
    expect(stVi.hasVietnameseVoice).toBe(true);
    expect(stVi.voiceName).toContain('HoaiMy');
    expect(stVi.totalVoices).toBe(2);
    expect(stVi.onlineFallbackEnabled).toBe(false);

    // 2. Without vi-VN voice (default onlineFallbackEnabled === false -> NO external URL, plays chime!)
    const { audioUrls, chimeEvents, fetchSpy } = setupBrowserEnv({
      voices: [{ name: 'Microsoft David Desktop', lang: 'en-US', voiceURI: 'david' }]
    });
    const ttsNoVi = new TextToSpeechEngine();
    const stNoVi = ttsNoVi.getVoiceStatus();
    expect(stNoVi.hasVietnameseVoice).toBe(false);
    expect(stNoVi.voiceName).toBeNull();
    expect(stNoVi.onlineFallbackEnabled).toBe(false);

    ttsNoVi.speak('Xin chào', 'vi', true);
    expect(audioUrls.length).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(chimeEvents).toContain('start');
  });

  it('does NOT falsely match built-in Edge English/Japanese voices like Maisie (en-GB) or Mai (ja-JP) as vi-VN', () => {
    const { chimeEvents } = setupBrowserEnv({
      voices: [
        { name: 'Microsoft Maisie Online (Natural) - English (United Kingdom)', lang: 'en-GB', voiceURI: 'maisie-en-gb' },
        { name: 'Microsoft Mai Online (Natural) - Japanese (Japan)', lang: 'ja-JP', voiceURI: 'mai-ja-jp' },
        { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'aria-en-us' }
      ]
    });

    const tts = new TextToSpeechEngine();
    const status = tts.getVoiceStatus();

    expect(tts.getVietnameseVoices()).toEqual([]);
    expect(status.hasVietnameseVoice).toBe(false);
    expect(status.voiceName).toBeNull();
    expect(status.totalVoices).toBe(3);

    tts.speak('Xin chào', 'vi', true);
    expect(chimeEvents).toContain('start');
  });

  it('supports opt-in online Vietnamese fallback ONLY when explicitly enabled', () => {
    const { audioUrls } = setupBrowserEnv({
      voices: [{ name: 'Microsoft David Desktop', lang: 'en-US', voiceURI: 'david' }]
    });
    const tts = new TextToSpeechEngine();
    expect(tts.isOnlineFallbackEnabled()).toBe(false);

    tts.setOnlineFallbackEnabled(true);
    expect(globalThis.localStorage.getItem(TTS_ONLINE_FALLBACK_KEY)).toBe('true');
    expect(tts.getVoiceStatus().onlineFallbackEnabled).toBe(true);

    tts.speak('Xin chào bạn', 'vi', true);
    expect(audioUrls.length).toBe(1);
    expect(audioUrls[0]).toContain('tl=vi');
  });

  it('auto-unlocks on first document pointerdown/click/keydown event', () => {
    const { docListeners } = setupBrowserEnv({
      voices: [{ name: 'Google Tiếng Việt', lang: 'vi-VN', voiceURI: 'google-vi' }]
    });
    const tts = new TextToSpeechEngine();
    expect(tts.isUnlocked).toBe(false);
    expect(docListeners.has('pointerdown')).toBe(true);
    expect(docListeners.has('click')).toBe(true);
    expect(docListeners.has('keydown')).toBe(true);

    docListeners.get('pointerdown')();
    expect(tts.isUnlocked).toBe(true);
  });
});
