import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TextToSpeechEngine } from '@/audio/tts.js';
import { CameraManager } from '@/camera/cameraManager.js';

describe('HTTPS Local-Only Guard (TTS & CameraManager)', () => {
  let originalWindow;
  let originalFetch;
  let originalSpeechUtterance;
  let originalAudio;
  let originalLocalStorage;

  beforeEach(() => {
    originalWindow = globalThis.window;
    originalFetch = globalThis.fetch;
    originalSpeechUtterance = globalThis.SpeechSynthesisUtterance;
    originalAudio = globalThis.Audio;
    originalLocalStorage = globalThis.localStorage;
  });

  afterEach(() => {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
    globalThis.SpeechSynthesisUtterance = originalSpeechUtterance;
    globalThis.Audio = originalAudio;
    globalThis.localStorage = originalLocalStorage;
  });

  it('TextToSpeechEngine khong goi HTTP bridge va khong goi translate.google.com tren HTTPS', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve({ ok: true }));
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    const audioUrls = [];

    globalThis.fetch = fetchSpy;
    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {}
    };
    globalThis.SpeechSynthesisUtterance = class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
      }
    };
    globalThis.Audio = class MockAudio {
      constructor(src) {
        this._src = src || '';
        if (src) audioUrls.push(src);
      }
      set src(v) {
        this._src = v;
        audioUrls.push(v);
      }
      get src() { return this._src; }
      play() { return Promise.resolve(); }
      pause() {}
    };
    globalThis.window = {
      location: { protocol: 'https:', hostname: 'suachuadanhda-bnh.web.app' },
      isSecureContext: true,
      speechSynthesis: {
        getVoices: () => [{ name: 'Google Tiếng Việt', lang: 'vi-VN', voiceURI: 'vi-google' }],
        speak: speakSpy,
        cancel: cancelSpy
      }
    };

    const tts = new TextToSpeechEngine();
    tts.setVolume(0.5);
    await tts.speak('Xin chào bạn', 'vi', true);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(audioUrls.some((u) => String(u).includes('translate.google.com'))).toBe(false);
    expect(speakSpy).toHaveBeenCalled();
    const spokenTexts = speakSpy.mock.calls.map((c) => c[0]?.text).filter(Boolean);
    expect(spokenTexts).toContain('Xin chào bạn');
  });

  it('CameraManager.checkEsp32Available khong auto-poll http://127.0.0.1:5000/snapshot tren HTTPS', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;
    globalThis.window = {
      location: { protocol: 'https:', hostname: 'suachuadanhda-bnh.web.app' },
      isSecureContext: true
    };

    const res = await CameraManager.checkEsp32Available();
    expect(res).toEqual({ available: false, reason: 'MIXED_CONTENT_BLOCKED' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
