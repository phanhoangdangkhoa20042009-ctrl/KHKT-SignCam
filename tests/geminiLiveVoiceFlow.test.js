import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  VoiceFlowState,
  STOP_KEYWORDS,
  isStopCommand,
  GeminiLiveVoiceFlow
} from '../src/blind/gemini-live/voiceFlow.js';
import {
  GEMINI_API_KEY_STORAGE_KEY,
  getSavedGeminiApiKey,
  saveGeminiApiKey,
  GeminiLiveObjectFinder
} from '../src/blind/gemini-live/index.js';

function createMockSpeechRecognitionClass() {
  const instances = [];

  class MockSpeechRecognition {
    constructor() {
      this.lang = '';
      this.continuous = false;
      this.interimResults = false;
      this.maxAlternatives = 1;
      this.started = false;
      this.stopped = false;
      this.aborted = false;
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      instances.push(this);
    }

    start() {
      this.started = true;
    }

    stop() {
      this.stopped = true;
      if (typeof this.onend === 'function') this.onend();
    }

    abort() {
      this.aborted = true;
      if (typeof this.onend === 'function') this.onend();
    }

    emitTranscript(transcript) {
      if (typeof this.onresult === 'function') {
        this.onresult({
          results: [[{ transcript, confidence: 0.96 }]]
        });
      }
    }
  }

  return { MockSpeechRecognition, instances };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

describe('isStopCommand & STOP_KEYWORDS', () => {
  it('detects Vietnamese stop phrases accurately', () => {
    expect(STOP_KEYWORDS.length).toBeGreaterThanOrEqual(4);
    expect(isStopCommand('thấy rồi')).toBe(true);
    expect(isStopCommand('Mình thấy rồi cảm ơn')).toBe(true);
    expect(isStopCommand('dừng lại')).toBe(true);
    expect(isStopCommand('tắt')).toBe(true);
    expect(isStopCommand('tắt đi')).toBe(true);
    expect(isStopCommand('xong rồi')).toBe(true);
  });

  it('does not falsely stop on normal object names like socks ("đôi tất") or water bottle', () => {
    expect(isStopCommand('chai nước')).toBe(false);
    expect(isStopCommand('đôi tất')).toBe(false);
    expect(isStopCommand('tìm cái chìa khóa')).toBe(false);
    expect(isStopCommand('')).toBe(false);
  });
});

describe('GeminiLiveVoiceFlow', () => {
  it('follows exact sequence: IDLE -> ASKING_TARGET ("Bạn muốn tìm gì?") -> LISTENING_TARGET (vi-VN) -> SEARCHING', async () => {
    const { MockSpeechRecognition, instances } = createMockSpeechRecognitionClass();
    const states = [];
    const onTargetReady = vi.fn();
    let resolveSpeak;
    const speak = vi.fn(() => new Promise((res) => { resolveSpeak = res; }));

    const flow = new GeminiLiveVoiceFlow({
      speak,
      speechRecognitionImpl: MockSpeechRecognition,
      onStateChange: (s) => states.push(s),
      onTargetReady
    });

    expect(flow.state).toBe(VoiceFlowState.IDLE);

    const startPromise = flow.startFlow();
    expect(flow.state).toBe(VoiceFlowState.ASKING_TARGET);
    expect(speak).toHaveBeenCalledWith('Bạn muốn tìm gì?');
    // Must not start listening before TTS finishes
    expect(instances).toHaveLength(0);

    resolveSpeak();
    await startPromise;

    expect(flow.state).toBe(VoiceFlowState.LISTENING_TARGET);
    expect(instances).toHaveLength(1);
    expect(instances[0].lang).toBe('vi-VN');
    expect(instances[0].started).toBe(true);

    // User speaks target object
    instances[0].emitTranscript('chai nước màu xanh');

    expect(flow.state).toBe(VoiceFlowState.SEARCHING);
    expect(flow.targetObject).toBe('chai nước màu xanh');
    expect(onTargetReady).toHaveBeenCalledWith('chai nước màu xanh');
    expect(states).toEqual([
      VoiceFlowState.ASKING_TARGET,
      VoiceFlowState.LISTENING_TARGET,
      VoiceFlowState.SEARCHING
    ]);
  });

  it('stops flow and returns to IDLE when user says "thấy rồi"', async () => {
    const { MockSpeechRecognition, instances } = createMockSpeechRecognitionClass();
    const onStop = vi.fn();
    const onTargetReady = vi.fn();

    const flow = new GeminiLiveVoiceFlow({
      speak: vi.fn().mockResolvedValue(undefined),
      speechRecognitionImpl: MockSpeechRecognition,
      onTargetReady,
      onStop
    });

    await flow.startFlow();
    instances[0].emitTranscript('thấy rồi');

    expect(onTargetReady).not.toHaveBeenCalled();
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(flow.state).toBe(VoiceFlowState.IDLE);
    expect(flow.targetObject).toBe('');
  });

  it('supports manual submitTarget when SpeechRecognition is unavailable and stopFlow cleans up', async () => {
    const onTargetReady = vi.fn();
    const onError = vi.fn();

    const flow = new GeminiLiveVoiceFlow({
      speak: vi.fn().mockResolvedValue(undefined),
      speechRecognitionImpl: null,
      onTargetReady,
      onError
    });

    await flow.startFlow();
    expect(flow.state).toBe(VoiceFlowState.LISTENING_TARGET);

    const res = flow.submitTarget('cái kính mắt');
    expect(res.accepted).toBe(true);
    expect(flow.state).toBe(VoiceFlowState.SEARCHING);
    expect(onTargetReady).toHaveBeenCalledWith('cái kính mắt');

    // Stop command via submitTarget stops flow cleanly
    const stopRes = flow.submitTarget('dừng lại');
    expect(stopRes.stopped).toBe(true);
    expect(flow.state).toBe(VoiceFlowState.IDLE);
    expect(flow.targetObject).toBe('');
  });
});

describe('GeminiLiveObjectFinder orchestrator & API key storage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('saves and retrieves Gemini API key using signcam_gemini_api_key storage key', () => {
    const storage = createMemoryStorage();
    expect(GEMINI_API_KEY_STORAGE_KEY).toBe('signcam_gemini_api_key');
    expect(getSavedGeminiApiKey(storage)).toBe('');

    saveGeminiApiKey('  AIzaKey999  ', storage);
    expect(storage.getItem('signcam_gemini_api_key')).toBe('AIzaKey999');
    expect(getSavedGeminiApiKey(storage)).toBe('AIzaKey999');
  });

  it('orchestrates TTS -> STT -> GeminiLiveClient connect + AudioBridge + 1 FPS frames -> barge-in -> stop cleanup', async () => {
    const { MockSpeechRecognition, instances: sttInstances } = createMockSpeechRecognitionClass();
    const storage = createMemoryStorage();
    const speak = vi.fn().mockResolvedValue(undefined);
    const states = [];
    const transcripts = [];

    let clientHooks = null;
    const mockClient = {
      connect: vi.fn().mockResolvedValue(undefined),
      sendVideoFrame: vi.fn().mockReturnValue(true),
      sendAudioChunk: vi.fn().mockReturnValue(true),
      sendClientText: vi.fn().mockReturnValue(true),
      disconnect: vi.fn()
    };

    const mockAudioBridge = {
      start: vi.fn().mockResolvedValue(true),
      playPcmChunk: vi.fn(),
      clearPlaybackQueue: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined)
    };

    let frameSeq = 0;
    const frameProvider = vi.fn(() => `BASE64_JPEG_${++frameSeq}`);

    const finder = new GeminiLiveObjectFinder({
      speak,
      frameProvider,
      storage,
      speechRecognitionImpl: MockSpeechRecognition,
      onStateChange: (s) => states.push(s),
      onTranscript: (t) => transcripts.push(t),
      clientFactory: (hooks) => {
        clientHooks = hooks;
        return mockClient;
      },
      audioBridgeFactory: () => mockAudioBridge
    });

    // Strict opt-in: nothing connected before start()
    expect(finder.getState()).toEqual({
      state: VoiceFlowState.IDLE,
      targetObject: '',
      isConnected: false,
      framesSent: 0
    });
    expect(mockClient.connect).not.toHaveBeenCalled();

    // Start voice flow (asks "Bạn muốn tìm gì?" -> opens STT)
    await finder.start({ apiKey: 'AIzaLiveDemoKey' });
    expect(speak).toHaveBeenCalledWith('Bạn muốn tìm gì?');
    expect(sttInstances).toHaveLength(1);
    expect(finder.getState().state).toBe(VoiceFlowState.LISTENING_TARGET);

    // User says target via STT
    sttInstances[0].emitTranscript('cốc nước');
    // Wait for async connect + audioBridge start microtasks
    await vi.advanceTimersByTimeAsync(0);

    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    const connectArgs = mockClient.connect.mock.calls[0][0];
    expect(connectArgs.apiKey).toBe('AIzaLiveDemoKey');
    expect(connectArgs.systemInstruction).toContain('cốc nước');
    expect(mockAudioBridge.start).toHaveBeenCalledTimes(1);

    // 1 FPS JPEG capture interval sends 2 frames over 2000ms
    await vi.advanceTimersByTimeAsync(2000);
    expect(frameProvider).toHaveBeenCalledTimes(2);
    expect(mockClient.sendVideoFrame).toHaveBeenCalledTimes(2);
    expect(finder.getState()).toEqual({
      state: VoiceFlowState.SEARCHING,
      targetObject: 'cốc nước',
      isConnected: true,
      framesSent: 2
    });

    // Server sends audio & text, then interrupts (barge-in)
    clientHooks.onAudioChunk('PCM_24K_CHUNK');
    expect(mockAudioBridge.playPcmChunk).toHaveBeenCalledWith('PCM_24K_CHUNK', undefined);

    clientHooks.onText('Đi thẳng 1 mét, né bàn bên phải.');
    expect(transcripts).toContain('Đi thẳng 1 mét, né bàn bên phải.');

    clientHooks.onInterrupted();
    expect(mockAudioBridge.clearPlaybackQueue).toHaveBeenCalledTimes(1);

    // Stop command ("thấy rồi") tears down everything cleanly
    await finder.submitTarget('thấy rồi');
    expect(mockClient.disconnect).toHaveBeenCalledTimes(1);
    expect(mockAudioBridge.stop).toHaveBeenCalledTimes(1);
    expect(finder.getState()).toEqual({
      state: VoiceFlowState.IDLE,
      targetObject: '',
      isConnected: false,
      framesSent: 2
    });

    // No further frames sent after stop
    await vi.advanceTimersByTimeAsync(3000);
    expect(frameProvider).toHaveBeenCalledTimes(2);
  });

  it('supports directTarget to skip TTS/STT and go straight into SEARCHING', async () => {
    const storage = createMemoryStorage();
    const speak = vi.fn();
    const mockClient = {
      connect: vi.fn().mockResolvedValue(undefined),
      sendVideoFrame: vi.fn().mockReturnValue(true),
      sendAudioChunk: vi.fn().mockReturnValue(true),
      disconnect: vi.fn()
    };
    const mockAudioBridge = {
      start: vi.fn().mockResolvedValue(true),
      playPcmChunk: vi.fn(),
      clearPlaybackQueue: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined)
    };

    const finder = new GeminiLiveObjectFinder({
      speak,
      frameProvider: () => 'DIRECT_FRAME',
      storage,
      clientFactory: () => mockClient,
      audioBridgeFactory: () => mockAudioBridge
    });

    await finder.start({ apiKey: 'AIzaDirect', directTarget: 'điện thoại' });
    expect(speak).not.toHaveBeenCalled();
    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(finder.getState().state).toBe(VoiceFlowState.SEARCHING);
    expect(finder.getState().targetObject).toBe('điện thoại');
    expect(finder.getState().isConnected).toBe(true);

    finder.stop();
    expect(finder.getState().state).toBe(VoiceFlowState.IDLE);
    expect(finder.getState().isConnected).toBe(false);
  });

  it('starts 1-tap via ephemeral token proxy without requiring manual API key', async () => {
    const mockClient = {
      connect: vi.fn().mockResolvedValue(undefined),
      sendVideoFrame: vi.fn().mockReturnValue(true),
      sendAudioChunk: vi.fn().mockReturnValue(true),
      disconnect: vi.fn()
    };
    const mockAudioBridge = {
      start: vi.fn().mockResolvedValue(true),
      playPcmChunk: vi.fn(),
      clearPlaybackQueue: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined)
    };
    const tokenFetcher = vi.fn().mockResolvedValue({
      ok: true,
      token: 'auth_tokens/proxy-one-tap',
      wsUrl: 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=auth_tokens%2Fproxy-one-tap',
      model: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
      apiVersion: 'v1alpha',
      expiresAt: '2026-12-13T23:30:00Z'
    });

    const finder = new GeminiLiveObjectFinder({
      frameProvider: () => 'PROXY_FRAME',
      tokenFetcher,
      clientFactory: () => mockClient,
      audioBridgeFactory: () => mockAudioBridge
    });

    const res = await finder.start({ directTarget: 'chìa khóa' });
    expect(res.started).toBe(true);
    expect(tokenFetcher).toHaveBeenCalledWith(expect.objectContaining({ targetObject: 'chìa khóa' }));
    expect(mockClient.connect).toHaveBeenCalledWith({
      wsUrl: expect.stringContaining('BidiGenerateContentConstrained'),
      token: 'auth_tokens/proxy-one-tap',
      model: 'models/gemini-2.5-flash-native-audio-preview-12-2025'
    });
    expect(finder.getState().state).toBe(VoiceFlowState.SEARCHING);
    expect(finder.getState().isConnected).toBe(true);

    finder.stop();
  });

  it('tears down to IDLE and invokes onFallbackOffline when client.connect() throws', async () => {
    const states = [];
    const onFallbackOffline = vi.fn();
    const mockClient = {
      connect: vi.fn().mockRejectedValue(Object.assign(new Error('WS 1008'), { closeCode: 1008 })),
      sendVideoFrame: vi.fn(),
      disconnect: vi.fn()
    };
    const mockAudioBridge = {
      start: vi.fn().mockResolvedValue(true),
      stop: vi.fn().mockResolvedValue(undefined)
    };

    const finder = new GeminiLiveObjectFinder({
      storage: createMemoryStorage(),
      onStateChange: (s) => states.push(s),
      onFallbackOffline,
      clientFactory: () => mockClient,
      audioBridgeFactory: () => mockAudioBridge
    });

    const res = await finder.start({ apiKey: 'AIzaFailConnect', directTarget: 'cốc nước' });
    expect(res.started).toBe(false);
    expect(res.fallbackOffline).toBe(true);
    expect(finder.getState().state).toBe(VoiceFlowState.IDLE);
    expect(finder.getState().isConnected).toBe(false);
    expect(states[states.length - 1]).toBe(VoiceFlowState.IDLE);
    expect(mockClient.disconnect).toHaveBeenCalledTimes(1);
    expect(mockAudioBridge.stop).toHaveBeenCalledTimes(1);
    expect(onFallbackOffline).toHaveBeenCalledTimes(1);
    expect(onFallbackOffline).toHaveBeenCalledWith(expect.objectContaining({
      reason: 'policy_or_model_error',
      targetObject: 'cốc nước',
      messageVi: expect.any(String)
    }));
  });

  it('stops mic + 1 FPS timer, resets to IDLE, and triggers onFallbackOffline on server-initiated WS 1011/1008 close', async () => {
    const states = [];
    const onFallbackOffline = vi.fn();
    let clientHooks = null;
    const mockClient = {
      connect: vi.fn().mockResolvedValue(undefined),
      sendVideoFrame: vi.fn().mockReturnValue(true),
      sendAudioChunk: vi.fn().mockReturnValue(true),
      disconnect: vi.fn()
    };
    const mockAudioBridge = {
      start: vi.fn().mockResolvedValue(true),
      playPcmChunk: vi.fn(),
      clearPlaybackQueue: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined)
    };
    const frameProvider = vi.fn(() => 'FRAME_LIVE');

    const finder = new GeminiLiveObjectFinder({
      frameProvider,
      storage: createMemoryStorage(),
      onStateChange: (s) => states.push(s),
      onFallbackOffline,
      clientFactory: (hooks) => {
        clientHooks = hooks;
        return mockClient;
      },
      audioBridgeFactory: () => mockAudioBridge
    });

    await finder.start({ apiKey: 'AIzaActiveKey', directTarget: 'chai nước' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(frameProvider).toHaveBeenCalledTimes(1);
    expect(finder.getState().state).toBe(VoiceFlowState.SEARCHING);

    // Server initiates close 1011 (quota/server error)
    clientHooks.onClose({ code: 1011, reason: 'Quota exhausted' });

    expect(finder.getState().state).toBe(VoiceFlowState.IDLE);
    expect(finder.getState().isConnected).toBe(false);
    expect(mockAudioBridge.stop).toHaveBeenCalledTimes(1);
    expect(mockClient.disconnect).toHaveBeenCalledTimes(1);
    expect(onFallbackOffline).toHaveBeenCalledTimes(1);
    expect(onFallbackOffline).toHaveBeenCalledWith(expect.objectContaining({
      reason: 'quota_or_server_error',
      targetObject: 'chai nước',
      messageVi: expect.any(String)
    }));
    expect(states[states.length - 1]).toBe(VoiceFlowState.IDLE);

    // Confirm 1 FPS timer is stopped (no further frames captured)
    await vi.advanceTimersByTimeAsync(3000);
    expect(frameProvider).toHaveBeenCalledTimes(1);
  });

  it('never persists raw API key in localStorage and scrubs legacy localStorage key', () => {
    const fakeLocal = createMemoryStorage();
    const fakeSession = createMemoryStorage();
    fakeLocal.setItem(GEMINI_API_KEY_STORAGE_KEY, 'AIzaLegacyPlaintextKey');

    vi.stubGlobal('localStorage', fakeLocal);
    vi.stubGlobal('sessionStorage', fakeSession);

    expect(getSavedGeminiApiKey()).toBe('');
    expect(fakeLocal.getItem(GEMINI_API_KEY_STORAGE_KEY)).toBeNull();

    saveGeminiApiKey('AIzaSessionOnlyKey');
    expect(fakeSession.getItem(GEMINI_API_KEY_STORAGE_KEY)).toBe('AIzaSessionOnlyKey');
    expect(fakeLocal.getItem(GEMINI_API_KEY_STORAGE_KEY)).toBeNull();
    expect(getSavedGeminiApiKey()).toBe('AIzaSessionOnlyKey');

    // Cleanup session memory
    saveGeminiApiKey('');
    vi.unstubAllGlobals();
  });
});
