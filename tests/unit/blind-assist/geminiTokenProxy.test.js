import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  GEMINI_PROXY_URL_STORAGE_KEY,
  DEFAULT_LOCAL_TOKEN_PROXY_URL,
  detectKeyType,
  resolveTokenProxyUrl,
  fetchGeminiLiveToken
} from '../../../src/blind/gemini-live/tokenProvider.js';
import {
  EPHEMERAL_WS_URL_V1ALPHA,
  GeminiLiveClient
} from '../../../src/blind/gemini-live/liveClient.js';
import {
  VoiceFlowState,
  GeminiLiveObjectFinder
} from '../../../src/blind/gemini-live/index.js';
import { GeminiConfig } from '../../../src/infrastructure/gemini/geminiConfig.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function createMockWebSocketClass() {
  const instances = [];

  class MockWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    constructor(url) {
      this.url = url;
      this.readyState = MockWebSocket.CONNECTING;
      this.sent = [];
      this.closed = false;
      this.onopen = null;
      this.onmessage = null;
      this.onerror = null;
      this.onclose = null;
      instances.push(this);
    }

    send(data) {
      this.sent.push(data);
    }

    close(code = 1000, reason = '') {
      this.closed = true;
      this.readyState = MockWebSocket.CLOSED;
      if (typeof this.onclose === 'function') {
        this.onclose({ code, reason });
      }
    }

    simulateOpen() {
      this.readyState = MockWebSocket.OPEN;
      if (typeof this.onopen === 'function') {
        this.onopen({});
      }
    }

    simulateMessage(payload) {
      const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
      if (typeof this.onmessage === 'function') {
        this.onmessage({ data });
      }
    }
  }

  return { MockWebSocket, instances };
}

describe('detectKeyType', () => {
  it('classifies auth_tokens/, AIza, AQ., and unknown values accurately', () => {
    expect(detectKeyType('auth_tokens/abc-123')).toBe('ephemeral');
    expect(detectKeyType('  auth_tokens/trimmed  ')).toBe('ephemeral');
    expect(detectKeyType('AIzaSyFakeTestKey12345')).toBe('ai_studio');
    expect(detectKeyType('AQ.Ab8RN6FakeExpress')).toBe('ai_studio_auth');
    expect(detectKeyType('')).toBe('unknown');
    expect(detectKeyType('random-string')).toBe('unknown');
    expect(detectKeyType(null)).toBe('unknown');
  });
});

describe('resolveTokenProxyUrl', () => {
  it('prioritizes explicit proxyUrl > VITE_GEMINI_TOKEN_PROXY_URL > localStorage > localhost default', () => {
    const storage = createMemoryStorage();
    storage.setItem(GEMINI_PROXY_URL_STORAGE_KEY, 'https://custom-worker.example.workers.dev/api/gemini-live/token');

    expect(
      resolveTokenProxyUrl({
        proxyUrl: 'https://explicit.example.com/api/gemini-live/token',
        env: { VITE_GEMINI_TOKEN_PROXY_URL: 'https://env.example.com/token' },
        storage,
        hostname: 'localhost'
      })
    ).toBe('https://explicit.example.com/api/gemini-live/token');

    expect(
      resolveTokenProxyUrl({
        env: { VITE_GEMINI_TOKEN_PROXY_URL: 'https://env.example.com/token' },
        storage,
        hostname: 'localhost'
      })
    ).toBe('https://env.example.com/token');

    expect(
      resolveTokenProxyUrl({
        env: {},
        storage,
        hostname: 'suachuadanhda-bnh.web.app'
      })
    ).toBe('https://custom-worker.example.workers.dev/api/gemini-live/token');

    const emptyStorage = createMemoryStorage();
    expect(
      resolveTokenProxyUrl({
        env: {},
        storage: emptyStorage,
        hostname: 'localhost'
      })
    ).toBe(DEFAULT_LOCAL_TOKEN_PROXY_URL);

    expect(
      resolveTokenProxyUrl({
        env: {},
        storage: emptyStorage,
        hostname: '127.0.0.1'
      })
    ).toBe(DEFAULT_LOCAL_TOKEN_PROXY_URL);

    expect(
      resolveTokenProxyUrl({
        env: {},
        storage: emptyStorage,
        hostname: 'suachuadanhda-bnh.web.app'
      })
    ).toBe('');
  });

  it('rejects unsafe schemes or raw keys mistakenly placed in proxyUrl config', () => {
    const storage = createMemoryStorage();
    expect(resolveTokenProxyUrl({ proxyUrl: 'javascript:alert(1)', env: {}, storage, hostname: 'prod.app' })).toBe('');
    expect(resolveTokenProxyUrl({ proxyUrl: 'AIzaNotAUrl', env: {}, storage, hostname: 'prod.app' })).toBe('');
  });
});

describe('fetchGeminiLiveToken', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('returns offline immediately when navigator.onLine is false', async () => {
    const fetchImpl = vi.fn();
    const res = await fetchGeminiLiveToken({
      targetObject: 'chìa khóa',
      proxyUrl: 'http://127.0.0.1:5000/api/gemini-live/token',
      fetchImpl,
      navigatorImpl: { onLine: false }
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('offline');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns proxy_not_configured when no proxy URL is available', async () => {
    const fetchImpl = vi.fn();
    const res = await fetchGeminiLiveToken({
      targetObject: 'chai nước',
      env: {},
      storage: createMemoryStorage(),
      hostname: 'suachuadanhda-bnh.web.app',
      fetchImpl,
      navigatorImpl: { onLine: true }
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('proxy_not_configured');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('POSTs { targetObject } and returns validated ephemeral token contract', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        token: 'auth_tokens/v1alpha-ephemeral-abc',
        wsUrl: `${EPHEMERAL_WS_URL_V1ALPHA}?access_token=auth_tokens%2Fv1alpha-ephemeral-abc`,
        model: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
        apiVersion: 'v1alpha',
        expiresAt: '2026-12-13T23:30:00Z'
      })
    });

    const res = await fetchGeminiLiveToken({
      targetObject: '  chai nước\n\t  ',
      proxyUrl: 'http://127.0.0.1:5000/api/gemini-live/token',
      fetchImpl,
      navigatorImpl: { onLine: true }
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:5000/api/gemini-live/token',
      expect.objectContaining({
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify({ targetObject: 'chai nước' })
      })
    );
    expect(res).toEqual({
      ok: true,
      token: 'auth_tokens/v1alpha-ephemeral-abc',
      wsUrl: `${EPHEMERAL_WS_URL_V1ALPHA}?access_token=auth_tokens%2Fv1alpha-ephemeral-abc`,
      model: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
      apiVersion: 'v1alpha',
      expiresAt: '2026-12-13T23:30:00Z'
    });
  });

  it('maps 429 rate_limited, 400 vertex_express_unsupported, timeout, and rejects leaked raw AIza key from proxy', async () => {
    const res429 = await fetchGeminiLiveToken({
      targetObject: 'ví tiền',
      proxyUrl: 'https://proxy.example.com/api/gemini-live/token',
      navigatorImpl: { onLine: true },
      fetchImpl: vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ error: 'RATE_LIMITED', message: 'Too many requests' })
      })
    });
    expect(res429.ok).toBe(false);
    expect(res429.code).toBe('rate_limited');

    // Google AI Studio now issues AQ. (Auth Key) keys which ARE valid for Gemini Live API
    // Proxy should no longer return VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API error
    // If proxy returns any error, it falls through to generic proxy_unavailable
    const resAQ = await fetchGeminiLiveToken({
      targetObject: 'ví tiền',
      proxyUrl: 'https://proxy.example.com/api/gemini-live/token',
      navigatorImpl: { onLine: true },
      fetchImpl: vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: 'SOME_OTHER_ERROR', message: 'Some error' })
      })
    });
    expect(resAQ.ok).toBe(false);
    expect(resAQ.code).toBe('proxy_unavailable');

    // Misconfigured proxy attempting to return a raw AIza key must be rejected
    const resRawKey = await fetchGeminiLiveToken({
      targetObject: 'ví tiền',
      proxyUrl: 'https://proxy.example.com/api/gemini-live/token',
      navigatorImpl: { onLine: true },
      fetchImpl: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          token: 'AIzaLeakedRawKey',
          wsUrl: EPHEMERAL_WS_URL_V1ALPHA
        })
      })
    });
    expect(resRawKey.ok).toBe(false);
    expect(resRawKey.code).toBe('proxy_unavailable');

    // Timeout with signal-triggered late rejection must not cause unhandled rejection
    const abortingFetch = vi.fn((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        reject(abortErr);
      });
    }));
    const timeoutPromise = fetchGeminiLiveToken({
      targetObject: 'ví tiền',
      proxyUrl: 'https://proxy.example.com/api/gemini-live/token',
      timeoutMs: 1200,
      navigatorImpl: { onLine: true },
      fetchImpl: abortingFetch
    });
    await vi.advanceTimersByTimeAsync(1200);
    const resTimeout = await timeoutPromise;
    expect(resTimeout.ok).toBe(false);
    expect(resTimeout.code).toBe('timeout');
  });

  it('rejects wsUrl pointing to non-Google hosts, non-constrained path, or containing ?key=', async () => {
    const badUrls = [
      'wss://evil.example.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=auth_tokens%2Fabc',
      `${EPHEMERAL_WS_URL_V1ALPHA}?key=AIzaLeakedKey&access_token=auth_tokens%2Fabc`,
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?access_token=auth_tokens%2Fabc',
      'https://generativelanguage.googleapis.com/ws/BidiGenerateContentConstrained'
    ];

    for (const badWsUrl of badUrls) {
      const res = await fetchGeminiLiveToken({
        targetObject: 'chìa khóa',
        proxyUrl: 'https://proxy.example.com/api/gemini-live/token',
        navigatorImpl: { onLine: true },
        fetchImpl: vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            token: 'auth_tokens/valid-token-123',
            wsUrl: badWsUrl,
            model: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
            apiVersion: 'v1alpha'
          })
        })
      });
      expect(res.ok).toBe(false);
      expect(res.code).toBe('proxy_unavailable');
    }
  });
});

describe('End-to-end GeminiLiveObjectFinder + GeminiLiveClient + Ephemeral Token flow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('connects via ephemeral token URL, sends realtimeInput.video/audio, and recovers cleanly to IDLE on WS 1008/1011', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const onFallbackOffline = vi.fn();
    const states = [];
    const mockAudioBridge = {
      start: vi.fn().mockResolvedValue(true),
      playPcmChunk: vi.fn(),
      clearPlaybackQueue: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined)
    };
    const frameProvider = vi.fn(() => 'BASE64_JPEG_FRAME');

    const tokenFetcher = vi.fn().mockResolvedValue({
      ok: true,
      token: 'auth_tokens/live-session-999',
      wsUrl: EPHEMERAL_WS_URL_V1ALPHA,
      model: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
      apiVersion: 'v1alpha',
      expiresAt: '2026-12-13T23:45:00Z'
    });

    const finder = new GeminiLiveObjectFinder({
      frameProvider,
      tokenFetcher,
      onStateChange: (s) => states.push(s),
      onFallbackOffline,
      clientFactory: (hooks) => new GeminiLiveClient({ ...hooks, WebSocketImpl: MockWebSocket }),
      audioBridgeFactory: () => mockAudioBridge
    });

    const startPromise = finder.start({ directTarget: 'kính mắt' });
    await vi.advanceTimersByTimeAsync(0);

    expect(instances).toHaveLength(1);
    const ws = instances[0];
    expect(ws.url).toBe(`${EPHEMERAL_WS_URL_V1ALPHA}?access_token=auth_tokens%2Flive-session-999`);
    expect(ws.url).not.toContain('key=');

    ws.simulateOpen();
    ws.simulateMessage({ setupComplete: {} });
    const startRes = await startPromise;

    expect(startRes.started).toBe(true);
    expect(finder.getState().state).toBe(VoiceFlowState.SEARCHING);
    expect(finder.getState().isConnected).toBe(true);

    // 1 FPS frame uses realtimeInput.video
    await vi.advanceTimersByTimeAsync(1000);
    expect(frameProvider).toHaveBeenCalledTimes(1);
    const framePayload = JSON.parse(ws.sent[1]);
    expect(framePayload).toEqual({
      realtimeInput: {
        video: {
          mimeType: 'image/jpeg',
          data: 'BASE64_JPEG_FRAME'
        }
      }
    });

    // Server closes with 1008 -> immediate teardown to IDLE + onFallbackOffline
    ws.close(1008, 'Policy violation');
    expect(finder.getState().state).toBe(VoiceFlowState.IDLE);
    expect(finder.getState().isConnected).toBe(false);
    expect(mockAudioBridge.stop).toHaveBeenCalledTimes(1);
    expect(onFallbackOffline).toHaveBeenCalledTimes(1);
    expect(onFallbackOffline).toHaveBeenCalledWith(expect.objectContaining({
      reason: 'policy_or_model_error',
      targetObject: 'kính mắt',
      messageVi: expect.any(String)
    }));
    expect(states[states.length - 1]).toBe(VoiceFlowState.IDLE);

    // Timer stopped -> no more frames
    await vi.advanceTimersByTimeAsync(3000);
    expect(frameProvider).toHaveBeenCalledTimes(1);
  });

  it('GeminiConfig ignores window.__GEMINI_API_KEY__ global to prevent browser secret leakage', () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('VITE_GEMINI_API_KEY', '');
    vi.stubEnv('GOOGLE_API_KEY', '');
    vi.stubGlobal('window', { __GEMINI_API_KEY__: 'AIzaShouldNeverBeRead' });

    const cfg = new GeminiConfig();
    expect(cfg.apiKey).toBe('');
    expect(cfg.isOnlineCapable).toBe(false);

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
