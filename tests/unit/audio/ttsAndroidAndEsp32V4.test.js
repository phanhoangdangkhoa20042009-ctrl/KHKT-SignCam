import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TextToSpeechEngine,
  ESP32_BRIDGE_OPTIN_KEY,
  ESP32_IP_STORAGE_KEY,
  setEsp32WsTextSender,
  sanitizeEsp32DisplayText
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

describe('TextToSpeechEngine V4 — Vietnamese ESP32 WS disp:, dynamic IP HTTP fallback & Android Native TTS', () => {
  let originalWindow;
  let originalDocument;
  let originalFetch;
  let originalLocalStorage;
  let originalUtterance;
  let originalAudio;
  let originalAndroidTts;
  let originalAndroidBridge;
  let originalWsGlobal;

  beforeEach(() => {
    originalWindow = globalThis.window;
    originalDocument = globalThis.document;
    originalFetch = globalThis.fetch;
    originalLocalStorage = globalThis.localStorage;
    originalUtterance = globalThis.SpeechSynthesisUtterance;
    originalAudio = globalThis.Audio;
    originalAndroidTts = globalThis.SignCamAndroidTTS;
    originalAndroidBridge = globalThis.SignCamAndroidBridge;
    originalWsGlobal = globalThis.__signcamSendEsp32WsText;

    setEsp32WsTextSender(null);
    delete globalThis.SignCamAndroidTTS;
    delete globalThis.SignCamAndroidBridge;
    delete globalThis.__signcamSendEsp32WsText;

    globalThis.SpeechSynthesisUtterance = class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
        this.voice = null;
        this.onstart = null;
        this.onend = null;
        this.onerror = null;
      }
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    setEsp32WsTextSender(null);
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    globalThis.fetch = originalFetch;
    globalThis.localStorage = originalLocalStorage;
    globalThis.SpeechSynthesisUtterance = originalUtterance;
    globalThis.Audio = originalAudio;
    if (originalAndroidTts === undefined) {
      delete globalThis.SignCamAndroidTTS;
    } else {
      globalThis.SignCamAndroidTTS = originalAndroidTts;
    }
    if (originalAndroidBridge === undefined) {
      delete globalThis.SignCamAndroidBridge;
    } else {
      globalThis.SignCamAndroidBridge = originalAndroidBridge;
    }
    if (originalWsGlobal === undefined) {
      delete globalThis.__signcamSendEsp32WsText;
    } else {
      globalThis.__signcamSendEsp32WsText = originalWsGlobal;
    }
  });

  function setupEnv({
    protocol = 'http:',
    hostname = 'localhost',
    storage = {},
    synth = undefined,
    androidTts = undefined,
    androidBridge = undefined,
    wsGlobalSender = undefined
  } = {}) {
    const fetchSpy = vi.fn(() => Promise.resolve({ ok: true }));
    globalThis.localStorage = createMemoryStorage(storage);
    globalThis.fetch = fetchSpy;
    globalThis.document = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    };

    const win = {
      location: { protocol, hostname },
      isSecureContext: protocol === 'https:'
    };
    if (synth !== undefined) {
      win.speechSynthesis = synth;
    }
    if (androidTts !== undefined) {
      win.SignCamAndroidTTS = androidTts;
      globalThis.SignCamAndroidTTS = androidTts;
    }
    if (androidBridge !== undefined) {
      win.SignCamAndroidBridge = androidBridge;
      globalThis.SignCamAndroidBridge = androidBridge;
    }
    if (wsGlobalSender !== undefined) {
      win.__signcamSendEsp32WsText = wsGlobalSender;
    }
    globalThis.window = win;
    return { fetchSpy, win };
  }

  it('sanitizeEsp32DisplayText preserves Vietnamese diacritics (NFC), strips control chars, and clamps <= 48 chars', () => {
    const nfdVietnamese = 'Xin\ncha\u0300o\tVi\u00ea\u0323t Nam!\x00  \r\nĐe\u0323p qua\u0301!';
    const cleaned = sanitizeEsp32DisplayText(nfdVietnamese);
    expect(cleaned).toBe('Xin chào Việt Nam! Đẹp quá!');
    expect(cleaned).not.toMatch(/[\x00-\x1F\x7F]/);

    const longText = 'Xin chào tất cả các bạn học sinh trường trung học phổ thông Việt Nam';
    const clamped = sanitizeEsp32DisplayText(longText);
    expect(Array.from(clamped).length).toBeLessThanOrEqual(48);
    expect(clamped).toContain('Xin chào tất cả các bạn');
  });

  it('updateEsp32Display sends disp:<UTF-8 Vietnamese> directly over active WS sender without stripping accents or calling fetch', () => {
    const { fetchSpy } = setupEnv({
      protocol: 'https:',
      hostname: 'suachuadanhda-bnh.web.app'
    });
    const wsSent = [];
    const tts = new TextToSpeechEngine();
    tts.setEsp32WsTextSender((msg) => {
      wsSent.push(msg);
      return true;
    });

    const ok = tts.updateEsp32Display('Xin chào Việt Nam — Cảm ơn bạn!\n');
    expect(ok).toBe(true);
    expect(wsSent).toEqual(['disp:Xin chào Việt Nam — Cảm ơn bạn!']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('updateEsp32Display supports window.__signcamSendEsp32WsText global hook and fires during speak()', async () => {
    const wsSent = [];
    const speakSpy = vi.fn();
    setupEnv({
      protocol: 'https:',
      hostname: 'localhost',
      wsGlobalSender: (msg) => {
        wsSent.push(msg);
        return true;
      },
      synth: {
        speaking: false,
        pending: false,
        paused: false,
        getVoices: () => [{ name: 'Google Tiếng Việt', lang: 'vi-VN', voiceURI: 'vi' }],
        speak: speakSpy,
        cancel: vi.fn(),
        resume: vi.fn()
      }
    });

    const tts = new TextToSpeechEngine();
    await tts.speak('Tôi cần giúp đỡ', 'vi', true);

    expect(wsSent).toEqual(['disp:Tôi cần giúp đỡ']);
    expect(speakSpy).toHaveBeenCalledTimes(1);
  });

  it('updateEsp32Display falls back to HTTP with configured dynamic IP and preserves Vietnamese UTF-8 encoding', () => {
    const { fetchSpy } = setupEnv({
      protocol: 'http:',
      hostname: 'localhost',
      storage: {
        [ESP32_BRIDGE_OPTIN_KEY]: 'true',
        [ESP32_IP_STORAGE_KEY]: 'ws://192.168.43.105:81'
      }
    });

    const tts = new TextToSpeechEngine();
    const ok = tts.updateEsp32Display('Xin chào Việt Nam', { directOnly: true });

    expect(ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const calledUrl = fetchSpy.mock.calls[0][0];
    expect(calledUrl).toBe(`http://192.168.43.105/display?text=${encodeURIComponent('Xin chào Việt Nam')}`);
    expect(decodeURIComponent(calledUrl.split('text=')[1])).toBe('Xin chào Việt Nam');
  });

  it('updateEsp32Display falls back to 192.168.4.1 when no IP stored and strictly blocks external hosts', () => {
    const { fetchSpy } = setupEnv({
      protocol: 'http:',
      hostname: 'localhost',
      storage: {
        [ESP32_BRIDGE_OPTIN_KEY]: 'true'
      }
    });

    const tts = new TextToSpeechEngine();

    // External host MUST be blocked (local-only security invariant)
    expect(tts.updateEsp32Display('Xin chào', { esp32Ip: 'https://evil.example.com', directOnly: true })).toBe(false);
    expect(tts.updateEsp32Display('Xin chào', { esp32Ip: '8.8.8.8', directOnly: true })).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Default SoftAP IP 192.168.4.1 when no configured IP
    expect(tts.updateEsp32Display('Cảm ơn', { directOnly: true })).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toContain('http://192.168.4.1/display?text=');
  });

  it('allows local ESP32 HTTP fallback on Capacitor Android HTTPS when SignCamAndroidBridge.isAndroidMixedContentAllowed() is true', () => {
    const { fetchSpy } = setupEnv({
      protocol: 'https:',
      hostname: 'localhost',
      storage: {
        [ESP32_BRIDGE_OPTIN_KEY]: 'true',
        [ESP32_IP_STORAGE_KEY]: '192.168.4.1'
      },
      androidBridge: {
        isAndroidMixedContentAllowed: () => true,
        isNativeApp: () => true
      }
    });

    const tts = new TextToSpeechEngine();
    expect(tts.updateEsp32Display('Chào buổi sáng', { directOnly: true })).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      `http://192.168.4.1/display?text=${encodeURIComponent('Chào buổi sáng')}`
    );
  });

  it('uses Android SignCamAndroidTTS when window.speechSynthesis is absent and sanitizes input against injection', async () => {
    const nativeSpeak = vi.fn(() => true);
    const nativeStop = vi.fn();
    setupEnv({
      protocol: 'https:',
      hostname: 'localhost',
      synth: undefined,
      androidTts: {
        isAvailable: () => true,
        speak: nativeSpeak,
        stop: nativeStop,
        isSpeaking: () => true
      }
    });

    const tts = new TextToSpeechEngine();
    expect(tts.getVoiceStatus().hasVietnameseVoice).toBe(true);
    expect(tts.getVoiceStatus().nativeAndroidTtsAvailable).toBe(true);

    const res = await tts.speak('<script>alert(1)</script>Xin chào\x07 Việt Nam!', 'vi', true);
    expect(res).toBe(true);
    expect(nativeSpeak).toHaveBeenCalledTimes(1);
    const [spokenText, rate, pitch] = nativeSpeak.mock.calls[0];
    expect(spokenText).toBe('Xin chào Việt Nam!');
    expect(spokenText).not.toContain('script');
    expect(spokenText).not.toContain('alert');
    expect(rate).toBe(0.95);
    expect(pitch).toBe(1.0);
    expect(tts.isSpeaking).toBe(true);

    tts.stop();
    expect(nativeStop).toHaveBeenCalledTimes(1);
    expect(tts.isSpeaking).toBe(false);
  });

  it('uses Android SignCamAndroidTTS immediately when window.speechSynthesis has 0 voices', async () => {
    const nativeSpeak = vi.fn(() => true);
    const webSpeak = vi.fn();
    setupEnv({
      protocol: 'https:',
      hostname: 'localhost',
      synth: {
        speaking: false,
        pending: false,
        paused: false,
        getVoices: () => [],
        speak: webSpeak,
        cancel: vi.fn(),
        resume: vi.fn()
      },
      androidTts: {
        isAvailable: () => true,
        speak: nativeSpeak,
        stop: vi.fn(),
        isSpeaking: () => false
      }
    });

    const tts = new TextToSpeechEngine();
    const res = await tts.speak('Hẹn gặp lại', 'vi', true);

    expect(res).toBe(true);
    expect(nativeSpeak).toHaveBeenCalledWith('Hẹn gặp lại', 0.95, 1.0);
    expect(webSpeak).not.toHaveBeenCalled();
  });

  it('falls back to Android SignCamAndroidTTS after 350ms when Web Speech fails to emit onstart', async () => {
    vi.useFakeTimers();
    const nativeSpeak = vi.fn(() => true);
    const webSpeak = vi.fn();
    const webCancel = vi.fn();
    setupEnv({
      protocol: 'https:',
      hostname: 'localhost',
      synth: {
        speaking: false,
        pending: false,
        paused: false,
        getVoices: () => [{ name: 'Google Tiếng Việt', lang: 'vi-VN', voiceURI: 'vi-google' }],
        speak: webSpeak,
        cancel: webCancel,
        resume: vi.fn()
      },
      androidTts: {
        isAvailable: () => true,
        speak: nativeSpeak,
        stop: vi.fn(),
        isSpeaking: () => true
      }
    });

    const tts = new TextToSpeechEngine();
    await tts.speak('Cấp cứu 115', 'vi', true);

    expect(webSpeak).toHaveBeenCalledTimes(1);
    expect(nativeSpeak).not.toHaveBeenCalled();

    // Advance 350ms without utterance.onstart firing -> fallback triggers!
    vi.advanceTimersByTime(350);
    expect(webCancel).toHaveBeenCalledTimes(1);
    expect(nativeSpeak).toHaveBeenCalledTimes(1);
    expect(nativeSpeak).toHaveBeenCalledWith('Cấp cứu một một năm', 0.95, 1.0);
  });

  it('does NOT trigger Android fallback if Web Speech emits onstart before 350ms', async () => {
    vi.useFakeTimers();
    const nativeSpeak = vi.fn(() => true);
    const webSpeak = vi.fn((utt) => {
      setTimeout(() => {
        utt.onstart?.({});
      }, 50);
    });
    setupEnv({
      protocol: 'https:',
      hostname: 'localhost',
      synth: {
        speaking: false,
        pending: false,
        paused: false,
        getVoices: () => [{ name: 'Google Tiếng Việt', lang: 'vi-VN', voiceURI: 'vi-google' }],
        speak: webSpeak,
        cancel: vi.fn(),
        resume: vi.fn()
      },
      androidTts: {
        isAvailable: () => true,
        speak: nativeSpeak,
        stop: vi.fn(),
        isSpeaking: () => false
      }
    });

    const tts = new TextToSpeechEngine();
    await tts.speak('Xin cảm ơn', 'vi', true);

    vi.advanceTimersByTime(500);
    expect(webSpeak).toHaveBeenCalledTimes(1);
    expect(nativeSpeak).not.toHaveBeenCalled();
  });
});
