import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  GEMINI_LIVE_WS_BASE,
  EPHEMERAL_WS_URL_V1ALPHA,
  DEFAULT_GEMINI_LIVE_MODEL,
  VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API,
  GeminiLiveClient
} from '@/blind/gemini-live/liveClient.js';
import { buildBlindFinderSystemPrompt } from '@/blind/gemini-live/promptBuilder.js';
import {
  GeminiLiveAudioBridge,
  downsampleFloat32ToInt16,
  int16ToBase64,
  base64ToInt16
} from '@/blind/gemini-live/audioBridge.js';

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

    simulateError(error) {
      if (typeof this.onerror === 'function') {
        this.onerror(error);
      }
    }
  }

  return { MockWebSocket, instances };
}

describe('buildBlindFinderSystemPrompt', () => {
  it('builds a concise Vietnamese navigation prompt containing target and 3 required cues', () => {
    const prompt = buildBlindFinderSystemPrompt('chai nước');
    expect(prompt).toContain('chai nước');
    expect(prompt).toMatch(/ESP32/i);
    expect(prompt).toMatch(/hướng/i);
    expect(prompt).toMatch(/vật cản/i);
    expect(prompt).toMatch(/mét|bước/i);
    expect(prompt).toMatch(/quay đầu|quét/i);
  });

  it('handles empty target safely with Vietnamese fallback', () => {
    const prompt = buildBlindFinderSystemPrompt('   ');
    expect(typeof prompt).toBe('string');
    expect(prompt.length).toBeGreaterThan(40);
    expect(prompt).toMatch(/vật cản/i);
  });
});

describe('GeminiLiveClient', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('enforces strict opt-in: constructor creates zero WebSocket connections', () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket });

    expect(instances).toHaveLength(0);
    expect(client.isConnected).toBe(false);
    expect(client.state).toBe('idle');
  });

  it('rejects connect when apiKey is missing and never opens WebSocket', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const onError = vi.fn();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket, onError });

    await expect(client.connect({ apiKey: '   ' })).rejects.toThrow(/api key/i);
    expect(instances).toHaveLength(0);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('accepts Google AI Studio Auth key (AQ.) for BYOK WebSocket connection', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket });

    const connectPromise = client.connect({ apiKey: 'AQ.Ab8RN6FakeAuthKey' });
    await vi.waitFor(() => expect(instances).toHaveLength(1));
    expect(instances[0].url).toContain('key=AQ.Ab8RN6FakeAuthKey');
    instances[0].simulateOpen();
    instances[0].simulateMessage({ setupComplete: {} });
    await expect(connectPromise).resolves.toBeUndefined();
    expect(client.state).toBe('ready');
  });

  it('routes auth_tokens/ ephemeral token strictly to BidiGenerateContentConstrained?access_token= and never ?key=', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket });

    const connectPromise = client.connect({
      wsUrl: EPHEMERAL_WS_URL_V1ALPHA,
      token: 'auth_tokens/ephemeral-demo-123',
      model: 'models/gemini-2.5-flash-native-audio-preview-12-2025'
    });

    expect(instances).toHaveLength(1);
    const ws = instances[0];
    expect(ws.url).toContain('BidiGenerateContentConstrained');
    expect(ws.url).toContain('access_token=auth_tokens%2Fephemeral-demo-123');
    expect(ws.url).not.toContain('key=');
    expect(client.authMode).toBe('ephemeral');

    ws.simulateOpen();
    ws.simulateMessage({ setupComplete: {} });
    await connectPromise;

    expect(client.setupComplete).toBe(true);
    expect(client.state).toBe('ready');
    const setupPacket = JSON.parse(ws.sent[0]);
    expect(setupPacket.setup.outputAudioTranscription).toEqual({});
  });

  it('connects to BidiGenerateContent, sends setup with outputAudioTranscription, and awaits setupComplete', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const states = [];
    const client = new GeminiLiveClient({
      WebSocketImpl: MockWebSocket,
      onStateChange: (s) => states.push(s)
    });

    const systemInstruction = buildBlindFinderSystemPrompt('chìa khóa');
    let resolved = false;
    const connectPromise = client.connect({
      apiKey: 'AIzaTestKey123',
      systemInstruction
    }).then(() => {
      resolved = true;
    });

    expect(instances).toHaveLength(1);
    const ws = instances[0];
    expect(GEMINI_LIVE_WS_BASE).toBe(
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent'
    );
    expect(DEFAULT_GEMINI_LIVE_MODEL).toBe('models/gemini-2.5-flash-native-audio-preview-12-2025');
    expect(ws.url).toBe(`${GEMINI_LIVE_WS_BASE}?key=AIzaTestKey123`);
    expect(states).toContain('connecting');

    ws.simulateOpen();
    await Promise.resolve();
    // Must NOT resolve before setupComplete arrives
    expect(resolved).toBe(false);
    expect(client.isConnected).toBe(true);
    expect(ws.sent).toHaveLength(1);

    const setupPacket = JSON.parse(ws.sent[0]);
    expect(setupPacket).toEqual({
      setup: {
        model: DEFAULT_GEMINI_LIVE_MODEL,
        generationConfig: {
          responseModalities: ['AUDIO']
        },
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        }
      }
    });

    ws.simulateMessage({ setupComplete: {} });
    await connectPromise;
    expect(resolved).toBe(true);
    expect(client.setupComplete).toBe(true);
    expect(states).toContain('ready');
  });

  it('rejects and closes socket on setupComplete timeout', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const onError = vi.fn();
    const client = new GeminiLiveClient({
      WebSocketImpl: MockWebSocket,
      setupTimeoutMs: 2500,
      onError
    });

    const connectPromise = client.connect({ apiKey: 'AIzaTimeoutKey' });
    const rejectionCheck = expect(connectPromise).rejects.toMatchObject({ code: 'SETUP_TIMEOUT' });
    instances[0].simulateOpen();

    await vi.advanceTimersByTimeAsync(2500);
    await rejectionCheck;
    expect(instances[0].closed).toBe(true);
    expect(client.isConnected).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('rejects cleanly when server closes with 1008 or 1011 before setupComplete', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket });

    const p1008 = client.connect({ apiKey: 'AIzaBadModel' });
    const check1008 = expect(p1008).rejects.toMatchObject({
      code: 'POLICY_OR_MODEL_ERROR',
      closeCode: 1008
    });
    instances[0].simulateOpen();
    instances[0].close(1008, 'Model not found');
    await check1008;
    expect(client.state).toBe('disconnected');

    const p1011 = client.connect({ apiKey: 'AIzaQuotaKey' });
    const check1011 = expect(p1011).rejects.toMatchObject({
      code: 'SERVER_OR_QUOTA_ERROR',
      closeCode: 1011
    });
    instances[1].simulateOpen();
    instances[1].close(1011, 'Quota exceeded');
    await check1011;
    expect(client.state).toBe('disconnected');
  });

  it('throttles sendVideoFrame to 1 FPS (1000ms), uses realtimeInput.video, and strips data URL prefix', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket });

    const p = client.connect({ apiKey: 'test-key' });
    instances[0].simulateOpen();
    instances[0].simulateMessage({ setupComplete: {} });
    await p;

    const first = client.sendVideoFrame('data:image/jpeg;base64,AAAA1111');
    expect(first).toBe(true);
    expect(client.framesSent).toBe(1);

    // Within 500ms -> throttled
    vi.advanceTimersByTime(500);
    const second = client.sendVideoFrame('BBBB2222');
    expect(second).toBe(false);
    expect(client.framesSent).toBe(1);

    // At 1000ms total -> allowed
    vi.advanceTimersByTime(500);
    const third = client.sendVideoFrame('CCCC3333');
    expect(third).toBe(true);
    expect(client.framesSent).toBe(2);

    // ws.sent[0] is setup, [1] is first frame, [2] is third frame
    const framePacket = JSON.parse(instances[0].sent[1]);
    expect(framePacket).toEqual({
      realtimeInput: {
        video: {
          mimeType: 'image/jpeg',
          data: 'AAAA1111'
        }
      }
    });
    expect(framePacket.realtimeInput.mediaChunks).toBeUndefined();
  });

  it('supports 1 FPS startVideoStream interval and cleans up on disconnect', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket });

    const p = client.connect({ apiKey: 'test-key' });
    instances[0].simulateOpen();
    instances[0].simulateMessage({ setupComplete: {} });
    await p;

    let count = 0;
    const provider = vi.fn(() => `FRAME_${++count}`);
    client.startVideoStream(provider, 1000);

    await vi.advanceTimersByTimeAsync(3000);
    expect(provider).toHaveBeenCalledTimes(3);
    expect(client.framesSent).toBe(3);

    client.disconnect();
    expect(client.isConnected).toBe(false);
    expect(instances[0].closed).toBe(true);

    // Advancing timer after disconnect sends nothing
    await vi.advanceTimersByTimeAsync(3000);
    expect(provider).toHaveBeenCalledTimes(3);
    expect(client.framesSent).toBe(3);
  });

  it('sends PCM 16kHz audio chunks via realtimeInput.audio and clientContent text messages', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const client = new GeminiLiveClient({ WebSocketImpl: MockWebSocket });

    const p = client.connect({ apiKey: 'test-key' });
    instances[0].simulateOpen();
    instances[0].simulateMessage({ setupComplete: {} });
    await p;

    expect(client.sendAudioChunk('PCM_BASE64_DATA')).toBe(true);
    expect(client.sendClientText('Nhắc lại hướng đi tới chai nước')).toBe(true);

    const audioMsg = JSON.parse(instances[0].sent[1]);
    expect(audioMsg).toEqual({
      realtimeInput: {
        audio: {
          mimeType: 'audio/pcm;rate=16000',
          data: 'PCM_BASE64_DATA'
        }
      }
    });
    expect(audioMsg.realtimeInput.mediaChunks).toBeUndefined();

    const textMsg = JSON.parse(instances[0].sent[2]);
    expect(textMsg).toEqual({
      clientContent: {
        turns: [
          {
            role: 'user',
            parts: [{ text: 'Nhắc lại hướng đi tới chai nước' }]
          }
        ],
        turnComplete: true
      }
    });
  });

  it('dispatches server audio chunks, text transcripts, outputTranscription, and barge-in interrupted events', async () => {
    const { MockWebSocket, instances } = createMockWebSocketClass();
    const onAudioChunk = vi.fn();
    const onText = vi.fn();
    const onInterrupted = vi.fn();

    const client = new GeminiLiveClient({
      WebSocketImpl: MockWebSocket,
      onAudioChunk,
      onText,
      onInterrupted
    });

    const p = client.connect({ apiKey: 'test-key' });
    instances[0].simulateOpen();
    instances[0].simulateMessage({ setupComplete: {} });
    await p;

    instances[0].simulateMessage({
      serverContent: {
        modelTurn: {
          parts: [
            { inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'AUDIO_24K_B64' } },
            { text: 'Đi thẳng 2 bước, tránh ghế bên trái.' }
          ]
        },
        outputTranscription: {
          text: 'Chai nước ở ngay trước mặt.'
        }
      }
    });

    expect(onAudioChunk).toHaveBeenCalledWith('AUDIO_24K_B64', 'audio/pcm;rate=24000');
    expect(onText).toHaveBeenCalledWith('Đi thẳng 2 bước, tránh ghế bên trái.');
    expect(onText).toHaveBeenCalledWith('Chai nước ở ngay trước mặt.');

    // Barge-in interrupt from server
    instances[0].simulateMessage({
      serverContent: {
        interrupted: true
      }
    });

    expect(onInterrupted).toHaveBeenCalledTimes(1);
  });
});

describe('GeminiLiveAudioBridge', () => {
  it('downsamples 48kHz Float32 audio to 16kHz Int16 and round-trips base64 cleanly', () => {
    const input48k = new Float32Array(480); // 10ms at 48kHz -> 160 samples at 16kHz
    for (let i = 0; i < input48k.length; i++) {
      input48k[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5;
    }

    const pcm16k = downsampleFloat32ToInt16(input48k, 48000, 16000);
    expect(pcm16k).toBeInstanceOf(Int16Array);
    expect(pcm16k.length).toBe(160);

    const b64 = int16ToBase64(pcm16k);
    const decoded = base64ToInt16(b64);
    expect(decoded.length).toBe(160);
    expect(decoded[10]).toBe(pcm16k[10]);
  });

  it('handles playback queue, barge-in clearPlaybackQueue, and stop safely without hardware', async () => {
    const stopSourceMock = vi.fn();
    const startSourceMock = vi.fn();
    const closeCtxMock = vi.fn().mockResolvedValue(undefined);
    const trackStopMock = vi.fn();

    class FakeAudioContext {
      constructor() {
        this.sampleRate = 48000;
        this.currentTime = 1.0;
        this.state = 'running';
        this.destination = {};
      }
      createBuffer(channels, length, sampleRate) {
        const data = new Float32Array(length);
        return {
          channels,
          length,
          sampleRate,
          duration: length / sampleRate,
          copyToChannel: (src) => data.set(src),
          getChannelData: () => data
        };
      }
      createBufferSource() {
        return {
          buffer: null,
          onended: null,
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: startSourceMock,
          stop: stopSourceMock
        };
      }
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
      createScriptProcessor() {
        return { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null };
      }
      createGain() {
        return { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        this.state = 'closed';
        return closeCtxMock();
      }
    }

    const fakeMediaDevices = {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [{ stop: trackStopMock }]
      })
    };

    const bridge = new GeminiLiveAudioBridge({
      audioContextClass: FakeAudioContext,
      mediaDevices: fakeMediaDevices
    });

    const started = await bridge.start(vi.fn());
    expect(started).toBe(true);
    expect(fakeMediaDevices.getUserMedia).toHaveBeenCalledWith({ audio: true });

    const samplePcm = int16ToBase64(new Int16Array([1000, -1000, 500, -500]));
    bridge.playPcmChunk(samplePcm, 24000);
    expect(startSourceMock).toHaveBeenCalledTimes(1);

    // Barge-in immediately stops active sources and clears queue
    bridge.clearPlaybackQueue();
    expect(stopSourceMock).toHaveBeenCalledTimes(1);

    await bridge.stop();
    expect(trackStopMock).toHaveBeenCalledTimes(1);
    expect(closeCtxMock).toHaveBeenCalled();
  });

  it('does not crash in headless/jsdom environments with no audio APIs', async () => {
    const bridge = new GeminiLiveAudioBridge({
      audioContextClass: null,
      mediaDevices: null
    });

    const samplePcm = int16ToBase64(new Int16Array([0, 100, -100]));
    expect(() => bridge.playPcmChunk(samplePcm)).not.toThrow();
    expect(() => bridge.clearPlaybackQueue()).not.toThrow();
    await expect(bridge.stop()).resolves.toBeUndefined();
  });
});
