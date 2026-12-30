import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  Rpi4EdgeController as ESP32Controller,
  Rpi4EdgeStatus as ESP32Status,
  isAllowedRpi4Host as isAllowedEsp32Host
} from '@/hardware/rpi4Controller.js';
import { SpeechPracticeEngine } from '@/speechTutor/speechPracticeEngine.js';
import { MultiFactorSpeechScorer } from '@/speechTutor/scoring/index.js';
import { HearingDspEngine } from '@/audio/dsp.js';
import { DomRegistry } from '@/core/state/DomRegistry.js';
import { CameraManager, CameraSourceType } from '@/camera/cameraManager.js';
import { DeviceHub } from '@/hardware/devices/deviceHub.js';
import {
  TftAvatarStreamer,
  TFT_BOT_WIDTH,
  TFT_BOT_HEIGHT
} from '@/hardware/tftAvatarStreamer.js';
import { atomicWriteFileSync } from '../../e2e/helpers/mobileAuditHelper.ts';

describe('Phase 1 Reliability Fixes (H-06, H-07, M-01, M-03, M-04, M-05, M-15)', () => {
  const originalWebSocket = globalThis.WebSocket;
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalNavigator = globalThis.navigator;
  const originalMediaRecorder = globalThis.MediaRecorder;
  const originalAudio = globalThis.Audio;
  const originalImage = globalThis.Image;
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    globalThis.WebSocket = originalWebSocket;
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true
    });
    globalThis.MediaRecorder = originalMediaRecorder;
    globalThis.Audio = originalAudio;
    globalThis.Image = originalImage;
    globalThis.createImageBitmap = originalCreateImageBitmap;
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
  });

  // =========================================================================
  // H-06: ESP32Controller
  // =========================================================================
  describe('H-06: ESP32Controller IP validation, disconnect, timers & scan concurrency', () => {
    it('validates loopback, RFC1918 private IPv4 and *.local, rejecting public hosts', async () => {
      expect(isAllowedEsp32Host('127.0.0.1')).toBe(true);
      expect(isAllowedEsp32Host('localhost')).toBe(true);
      expect(isAllowedEsp32Host('::1')).toBe(true);
      expect(isAllowedEsp32Host('10.0.0.12')).toBe(true);
      expect(isAllowedEsp32Host('172.16.5.9')).toBe(true);
      expect(isAllowedEsp32Host('172.31.255.1')).toBe(true);
      expect(isAllowedEsp32Host('192.168.4.1')).toBe(true);
      expect(isAllowedEsp32Host('signcam.local')).toBe(true);

      expect(isAllowedEsp32Host('8.8.8.8')).toBe(false);
      expect(isAllowedEsp32Host('172.32.0.1')).toBe(false);
      expect(isAllowedEsp32Host('192.168.1.999')).toBe(false);
      expect(isAllowedEsp32Host('evil.example.com')).toBe(false);
      expect(isAllowedEsp32Host('192.168.1.1/ws')).toBe(false);
      expect(isAllowedEsp32Host('user@192.168.1.1')).toBe(false);

      const ctrl = new ESP32Controller();
      await expect(ctrl.connect('8.8.8.8')).rejects.toThrow();
      expect(ctrl.status).toBe(ESP32Status.ERROR);
    });

    it('does not schedule reconnect after intentional disconnect() and clears connect/ping timers', async () => {
      vi.useFakeTimers();
      const createdSockets = [];
      class MockWS {
        static OPEN = 1;
        constructor(url) {
          this.url = url;
          this.readyState = MockWS.OPEN;
          this.sent = [];
          createdSockets.push(this);
        }
        send(data) {
          this.sent.push(data);
        }
        close() {
          // Simulate async onclose if still attached
          const handler = this.onclose;
          setTimeout(() => {
            if (typeof handler === 'function') handler();
          }, 10);
        }
      }
      globalThis.WebSocket = MockWS;

      const ctrl = new ESP32Controller();
      const connectPromise = ctrl.connect('192.168.4.1');
      expect(createdSockets).toHaveLength(1);
      createdSockets[0].onopen();
      await connectPromise;

      // Calling _startPing twice must not leak an extra interval
      ctrl._startPing();
      ctrl._startPing();
      vi.advanceTimersByTime(5000);
      expect(createdSockets[0].sent).toHaveLength(1);

      // Intentional disconnect detaches ws.onclose and prevents any reconnect
      ctrl.disconnect();
      expect(ctrl._intentionalDisconnect).toBe(true);
      expect(createdSockets[0].onclose).toBeNull();
      expect(ctrl.status).toBe(ESP32Status.DISCONNECTED);

      vi.advanceTimersByTime(15000);
      expect(createdSockets).toHaveLength(1);
    });

    it('rejects on 5s connect timeout when socket never opens', async () => {
      vi.useFakeTimers();
      class SilentWS {
        static OPEN = 1;
        constructor() {
          this.closed = false;
        }
        close() {
          this.closed = true;
        }
      }
      globalThis.WebSocket = SilentWS;

      const ctrl = new ESP32Controller();
      const promise = ctrl.connect('192.168.4.1');
      vi.advanceTimersByTime(5000);
      await expect(promise).rejects.toThrow(/Timeout/);
    });

    it('caps scanNetwork() in-flight fetches to <= 16 concurrent requests', async () => {
      let inFlight = 0;
      let maxInFlight = 0;
      let totalCalls = 0;

      globalThis.fetch = vi.fn(async (url) => {
        totalCalls++;
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 1));
        inFlight--;
        if (url.includes('192.168.1.42')) {
          return {
            ok: true,
            json: async () => ({ device: 'SignCam', name: 'Cam42', version: '1.0' })
          };
        }
        throw new Error('timeout');
      });

      const results = await ESP32Controller.scanNetwork('192.168.1');
      expect(totalCalls).toBe(254);
      expect(maxInFlight).toBeLessThanOrEqual(16);
      expect(maxInFlight).toBeGreaterThan(1);
      expect(results).toEqual([{ ip: '192.168.1.42', name: 'Cam42', version: '1.0' }]);
      await expect(ESP32Controller.scanNetwork('8.8.8')).rejects.toThrow();
    });
  });

  // =========================================================================
  // H-07: SpeechPracticeEngine & MultiFactorSpeechScorer
  // =========================================================================
  describe('H-07: SpeechPracticeEngine AudioContext leak, _autoCorrelate & ESP32 pitch:null', () => {
    beforeEach(() => {
      SpeechPracticeEngine.resetEsp32ProbeCache();
    });

    it('does not leak AudioContext when getUserMedia rejects', async () => {
      const audioCtxCtor = vi.fn();
      globalThis.window = {
        location: { protocol: 'https:' },
        AudioContext: audioCtxCtor
      };
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          mediaDevices: {
            getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied'))
          }
        },
        configurable: true,
        writable: true
      });

      const engine = new SpeechPracticeEngine();
      const started = await engine.start({ id: 'a', targetPitchHz: 180 });
      expect(started).toBe(false);
      expect(audioCtxCtor).not.toHaveBeenCalled();
      expect(engine.audioCtx).toBeNull();
    });

    it('never returns Infinity or NaN on edge buffers and detects 220Hz sine accurately', () => {
      const engine = new SpeechPracticeEngine();
      const sr = 44100;

      // 1. All zeros
      expect(engine._autoCorrelate(new Float32Array(2048), sr)).toBe(-1);

      // 2. Clipped / constant DC buffer
      const dc = new Float32Array(2048).fill(0.8);
      expect(engine._autoCorrelate(dc, sr)).toBe(-1);

      // 3. Red-team counterexample: spike outside [r1, r2) with zeros inside
      const spike = new Float32Array(2048);
      spike[0] = 1.0;
      spike[2047] = 1.0;
      const spikeRes = engine._autoCorrelate(spike, sr);
      expect(Number.isFinite(spikeRes)).toBe(true);
      expect(spikeRes).toBe(-1);

      // 4. Buffer with NaN
      const nanBuf = new Float32Array(2048).fill(0.5);
      nanBuf[100] = Number.NaN;
      expect(engine._autoCorrelate(nanBuf, sr)).toBe(-1);

      // 5. Synthetic 220Hz sine wave: accurate within ±5 Hz and reuses Float32Array
      const sine = new Float32Array(2048);
      for (let i = 0; i < sine.length; i++) {
        sine[i] = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sr);
      }
      const f1 = engine._autoCorrelate(sine, sr);
      expect(f1).toBeGreaterThanOrEqual(215);
      expect(f1).toBeLessThanOrEqual(225);
      const bufRef = engine._autocorrBuffer;
      expect(bufRef).toBeInstanceOf(Float32Array);

      const f2 = engine._autoCorrelate(sine, sr);
      expect(f2).toBeCloseTo(f1, 4);
      expect(engine._autocorrBuffer).toBe(bufRef);
    });

    it('passes abort signal in ESP32 mic loop and redistributes pitch:null weight in scorer', async () => {
      vi.useFakeTimers();
      globalThis.window = { location: { protocol: 'http:' } };
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ mic_ok: true, mic_rms: 2800, mic_peak: 999 })
      });
      globalThis.fetch = fetchMock;

      const onProgress = vi.fn();
      const engine = new SpeechPracticeEngine({ onProgress });
      const lesson = { id: 'a', targetPitchHz: 180 };
      engine.isListening = true;
      engine.useEsp32Mic = true;
      engine._startEsp32MicLoop(lesson);

      await Promise.resolve();
      await Promise.resolve();

      expect(fetchMock).toHaveBeenCalled();
      expect(fetchMock.mock.calls[0][1]).toHaveProperty('signal');
      expect(engine.currentPitch).toBeNull();
      expect(onProgress).toHaveBeenCalled();
      expect(onProgress.mock.calls[0][0].pitch).toBeNull();
      expect(onProgress.mock.calls[0][0].score).toBeGreaterThanOrEqual(80);
      engine.stop();

      // Verify MultiFactorSpeechScorer directly with pitchHz: null (both camera & audio-only)
      const scorerAudio = new MultiFactorSpeechScorer();
      const audioRes = scorerAudio.evaluateFrame({
        hasMouthData: false,
        volume: 55,
        pitchHz: null,
        targetPitchHz: 180,
        passThreshold: 80,
        now: 1000
      });
      expect(audioRes.pitch).toBeNull();
      expect(audioRes.total).toBe(100);

      const scorerCam = new MultiFactorSpeechScorer();
      const camRes = scorerCam.evaluateFrame({
        mouthScore: 90,
        hasMouthData: true,
        volume: 55,
        pitchHz: null,
        targetPitchHz: 180,
        passThreshold: 80,
        now: 1000
      });
      expect(camRes.pitch).toBeNull();
      expect(camRes.total).toBeGreaterThanOrEqual(94);
    });
  });

  // =========================================================================
  // M-01: HearingDspEngine (src/audio/dsp.js)
  // =========================================================================
  describe('M-01: HearingDspEngine AudioContext deferral, mimeType check & cleanup', () => {
    it('defers AudioContext creation until after getUserMedia succeeds', async () => {
      const audioCtxCtor = vi.fn();
      globalThis.window = {
        location: { protocol: 'https:' },
        AudioContext: audioCtxCtor
      };
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          mediaDevices: {
            getUserMedia: vi.fn().mockRejectedValue(new Error('NotAllowedError'))
          }
        },
        configurable: true,
        writable: true
      });

      const dsp = new HearingDspEngine();
      await expect(dsp.start()).rejects.toThrow('NotAllowedError');
      expect(audioCtxCtor).not.toHaveBeenCalled();
      expect(dsp.audioCtx).toBeNull();
    });

    it('checks MediaRecorder.isTypeSupported, revokes old Blob URLs, and cleans up in stop()', () => {
      const createdUrls = [];
      let urlSeq = 0;
      const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
        const u = `blob:clean-${++urlSeq}`;
        createdUrls.push(u);
        return u;
      });
      const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      const recorderArgs = [];
      class MockMediaRecorder {
        static isTypeSupported = vi.fn((t) => t === 'audio/mp4');
        constructor(stream, opts) {
          this.stream = stream;
          this.opts = opts;
          this.mimeType = opts?.mimeType || '';
          recorderArgs.push(opts);
        }
        start() {}
        stop() {
          if (this.onstop) this.onstop();
        }
      }
      globalThis.MediaRecorder = MockMediaRecorder;

      const pauseSpy = vi.fn();
      const playSpy = vi.fn(async () => {});
      globalThis.Audio = vi.fn(function MockAudio() {
        return { pause: pauseSpy, play: playSpy, currentTime: 5 };
      });

      const dsp = new HearingDspEngine();
      const stopTrack = vi.fn();
      dsp.micStream = { getTracks: () => [{ stop: stopTrack }] };
      dsp.audioCtx = { close: vi.fn(async () => {}) };
      dsp.useEsp32Mic = true;
      dsp.isActive = true;

      // 1st recording picks supported 'audio/mp4'
      expect(dsp.startRecordingCleanVoice()).toBe(true);
      expect(MockMediaRecorder.isTypeSupported).toHaveBeenCalled();
      expect(recorderArgs[0]).toEqual({ mimeType: 'audio/mp4' });
      dsp.stopRecordingCleanVoice();
      expect(dsp.cleanAudioUrl).toBe('blob:clean-1');

      // 2nd recording revokes prior URL before creating new one
      expect(dsp.startRecordingCleanVoice()).toBe(true);
      dsp.stopRecordingCleanVoice();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:clean-1');
      expect(dsp.cleanAudioUrl).toBe('blob:clean-2');

      // Playback then stop() pauses player, revokes URL, resets useEsp32Mic & closes audioCtx
      dsp.playRecordedCleanVoice();
      dsp.stop();

      expect(pauseSpy).toHaveBeenCalled();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:clean-2');
      expect(dsp.cleanAudioUrl).toBeNull();
      expect(dsp.audioPlayer).toBeNull();
      expect(dsp.useEsp32Mic).toBe(false);
      expect(dsp.isActive).toBe(false);
      expect(stopTrack).toHaveBeenCalled();
      expect(createUrlSpy).toHaveBeenCalledTimes(2);
    });
  });

  // =========================================================================
  // M-03: DomRegistry duplicate key removal & speechRateSlider intact
  // =========================================================================
  describe('M-03: DomRegistry has zero duplicate keys and preserves speechRateSlider', () => {
    it('contains zero duplicate object keys in DomRegistry.getElements()', () => {
      const filePath = path.resolve(process.cwd(), 'src/core/state/DomRegistry.js');
      const source = fs.readFileSync(filePath, 'utf8');
      const keyMatches = [...source.matchAll(/^\s{6}([a-zA-Z0-9_]+)\s*:/gm)].map((m) => m[1]);
      const seen = new Set();
      const duplicates = [];
      for (const key of keyMatches) {
        if (seen.has(key)) duplicates.push(key);
        seen.add(key);
      }

      expect(duplicates).toEqual([]);
      expect(seen.has('speechRateSlider')).toBe(true);
      expect(seen.has('selectVoiceSettings')).toBe(true);
      expect(seen.has('speechRateSettingsSlider')).toBe(true);
      expect(seen.has('speechRateSettingsVal')).toBe(true);
      expect(seen.has('quickSpeakerVolSlider')).toBe(true);
      expect(seen.has('speakerVolumeSettingsSlider')).toBe(true);
      expect(seen.has('btnTestSpeakerVol')).toBe(true);
    });

    it('resolves speechRateSlider via document.getElementById at runtime', () => {
      const fakeEl = { id: 'speechRateSlider' };
      globalThis.document = {
        getElementById: vi.fn((id) => (id === 'speechRateSlider' ? fakeEl : null)),
        querySelectorAll: vi.fn(() => [])
      };

      const elements = DomRegistry.getElements();
      expect(elements.speechRateSlider).toBe(fakeEl);
    });
  });

  // =========================================================================
  // M-04: CameraManager WS onclose reject, 6s timeout & USB cleanup
  // =========================================================================
  describe('M-04: CameraManager _startEsp32Stream & _startUsbStream reliability', () => {
    function createMockCameraDom() {
      return {
        video: { style: { transform: '', opacity: '1', display: 'block' }, readyState: 0, srcObject: null, play: vi.fn(async () => {}) },
        canvas: { width: 640, height: 480, style: { display: 'none' }, getContext: () => ({ drawImage: vi.fn() }) }
      };
    }

    it('rejects _startEsp32Stream() when ws.onclose fires before onopen', async () => {
      class ClosingWS {
        static OPEN = 1;
        constructor() {
          queueMicrotask(() => {
            if (this.onclose) this.onclose();
          });
        }
        close() {}
      }
      globalThis.WebSocket = ClosingWS;

      const { video, canvas } = createMockCameraDom();
      const mgr = new CameraManager(video, canvas);
      await expect(mgr.start(CameraSourceType.ESP32_IOT)).rejects.toThrow(/WebSocket ESP32/);
      expect(mgr.isEspConnected).toBe(false);
    });

    it('rejects _startEsp32Stream() after 6000ms connect timeout if socket hangs', async () => {
      vi.useFakeTimers();
      let closedOnTimeout = false;
      class HangingWS {
        static OPEN = 1;
        constructor() {}
        close() {
          closedOnTimeout = true;
        }
      }
      globalThis.WebSocket = HangingWS;

      const { video, canvas } = createMockCameraDom();
      const mgr = new CameraManager(video, canvas);
      const promise = mgr.start(CameraSourceType.ESP32_IOT);
      vi.advanceTimersByTime(6000);
      await expect(promise).rejects.toThrow(/Timeout/);
      expect(closedOnTimeout).toBe(true);
    });

    it('revokes Blob URL on tempImg.onerror and clears fetch timeout in finally', async () => {
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:corrupt-jpeg');
      globalThis.createImageBitmap = undefined;
      globalThis.window = { location: { protocol: 'http:', hostname: 'localhost' }, isSecureContext: true };

      const imgInstances = [];
      globalThis.Image = class MockImage {
        constructor() {
          imgInstances.push(this);
        }
        set src(val) {
          this._src = val;
        }
      };

      const rafQueue = [];
      globalThis.requestAnimationFrame = vi.fn((cb) => {
        rafQueue.push(cb);
        return rafQueue.length;
      });

      const bigBlob = new Blob([new Uint8Array(600)], { type: 'image/jpeg' });
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => bigBlob
      });

      const { video, canvas } = createMockCameraDom();
      const mgr = new CameraManager(video, canvas);
      mgr.sourceType = CameraSourceType.ESP32_USB;
      await mgr._startUsbStream();
      expect(rafQueue).toHaveLength(1);

      await rafQueue[0]();
      expect(imgInstances).toHaveLength(1);
      expect(typeof imgInstances[0].onerror).toBe('function');
      imgInstances[0].onerror();
      expect(revokeSpy).toHaveBeenCalledWith('blob:corrupt-jpeg');
      mgr.stop();
    });
  });

  // =========================================================================
  // M-05: DeviceHub battery 0% + WS timeout close & TftAvatarStreamer stale ACK
  // =========================================================================
  describe('M-05: DeviceHub battery 0% & timeout close + TftAvatarStreamer stale ACK guard', () => {
    it('preserves 0% battery instead of defaulting to 85%, while invalid falls back to 85%', () => {
      const hub = new DeviceHub();
      hub._handleBleMessage('bat:0,0');
      expect(hub.state.batteryPercent).toBe(0);
      expect(hub.state.isCharging).toBe(false);

      hub._handleBleMessage('bat:notanumber,1');
      expect(hub.state.batteryPercent).toBe(85);
      expect(hub.state.isCharging).toBe(true);
    });

    it('closes wsTransport and clears timer when connectEsp32 times out after 5s', async () => {
      vi.useFakeTimers();
      const closeSpies = [];
      class HangingWS {
        static OPEN = 1;
        constructor() {
          this.close = vi.fn();
          closeSpies.push(this.close);
        }
      }
      globalThis.WebSocket = HangingWS;

      const hub = new DeviceHub();
      const connectPromise = hub.connectEsp32('ws://192.168.4.1:81');
      vi.advanceTimersByTime(5000);
      const connected = await connectPromise;

      expect(connected).toBe(false);
      expect(hub.state.espConnected).toBe(false);
      expect(closeSpies[0]).toHaveBeenCalledTimes(1);
    });

    it('ignores stale bot:ack:<oldId> without unlocking in-flight frame or corrupting stats', () => {
      let clockMs = 1000;
      const transport = {
        sendText: vi.fn(() => true),
        sendBinary: vi.fn(() => true),
        isConnected: vi.fn(() => true)
      };

      const rgba = new Uint8ClampedArray(TFT_BOT_WIDTH * TFT_BOT_HEIGHT * 4).fill(200);
      const factory = (w, h) => {
        const ctx = {
          fillStyle: '',
          imageSmoothingEnabled: false,
          fillRect: vi.fn(),
          drawImage: vi.fn(),
          getImageData: vi.fn(() => ({ width: w, height: h, data: rgba }))
        };
        return { width: w, height: h, getContext: () => ctx };
      };

      const streamer = new TftAvatarStreamer({
        transport,
        sourceCanvas: { width: 256, height: 256 },
        createOffscreenCanvas: factory,
        now: () => clockMs,
        ackTimeoutMs: 600
      });

      streamer.start();

      // Send frame 0 -> ack frame 0 -> send frame 1 (force)
      const r0 = streamer.captureAndSendFrame({ force: true });
      expect(r0.frameId).toBe(0);
      clockMs = 1050;
      expect(streamer.handleWsText('bot:ack:0')).toEqual({
        handled: true,
        type: 'ack',
        frameId: 0,
        rttMs: 50
      });

      clockMs = 1100;
      const r1 = streamer.captureAndSendFrame({ force: true });
      expect(r1.frameId).toBe(1);
      expect(streamer.getStats().inFlightFrameId).toBe(1);

      // Delayed stale ACK for frame 0 arrives while frame 1 is in flight
      clockMs = 1300;
      const stale = streamer.handleWsText('bot:ack:0');
      expect(stale).toEqual({
        handled: true,
        type: 'stale_ack',
        frameId: 0,
        rttMs: 0
      });
      // In-flight lock for frame 1 MUST remain intact and RTT/ACK stats MUST NOT change
      expect(streamer.getStats().inFlightFrameId).toBe(1);
      expect(streamer.getStats().acksReceived).toBe(1);
      expect(streamer.getStats().lastRttMs).toBe(50);

      // Matching ACK for frame 1 clears in-flight lock and records RTT (250ms)
      clockMs = 1350;
      const ok1 = streamer.handleWsText('bot:ack:1');
      expect(ok1).toEqual({
        handled: true,
        type: 'ack',
        frameId: 1,
        rttMs: 250
      });
      expect(streamer.getStats().inFlightFrameId).toBeNull();
      expect(streamer.getStats().acksReceived).toBe(2);
      expect(streamer.getStats().lastRttMs).toBe(250);

      streamer.stop();
    });
  });

  // =========================================================================
  // M-15: mobileAuditHelper atomicWriteFileSync
  // =========================================================================
  describe('M-15: mobileAuditHelper atomicWriteFileSync with Windows EBUSY/EPERM retry', () => {
    it('writes atomically via sibling .tmp.<pid> and leaves no temp file behind', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'signcam-atomic-'));
      try {
        const target = path.join(tmpDir, 'report.json');
        const body = JSON.stringify({ ok: true, count: 42 }, null, 2);
        atomicWriteFileSync(target, body);

        expect(fs.readFileSync(target, 'utf8')).toBe(body);
        expect(fs.existsSync(`${target}.tmp.${process.pid}`)).toBe(false);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('retries renameSync on EBUSY/EPERM/UNKNOWN up to 5 times and cleans up on hard failure', () => {
      const calls = [];
      let attempts = 0;
      const writeFileSync = vi.fn((p, c) => calls.push(['write', p, c]));
      const renameSync = vi.fn((from, to) => {
        attempts++;
        if (attempts === 1) {
          const err = new Error('busy');
          err.code = 'EBUSY';
          throw err;
        }
        if (attempts === 2) {
          const err = new Error('perm');
          err.code = 'EPERM';
          throw err;
        }
        if (attempts === 3) {
          const err = new Error('unknown');
          err.code = 'UNKNOWN';
          throw err;
        }
        calls.push(['rename', from, to]);
      });
      const rmSync = vi.fn();

      atomicWriteFileSync('C:/fake/report.json', '{"a":1}', {
        maxRetries: 5,
        backoffMs: 0,
        writeFileSync,
        renameSync,
        rmSync
      });

      expect(attempts).toBe(4);
      expect(writeFileSync).toHaveBeenCalledWith(`C:/fake/report.json.tmp.${process.pid}`, '{"a":1}', 'utf8');
      expect(rmSync).not.toHaveBeenCalled();

      // Exhausted retries should remove temp file and rethrow
      const alwaysBusy = vi.fn(() => {
        const err = new Error('still busy');
        err.code = 'EBUSY';
        throw err;
      });
      const rmOnFail = vi.fn();
      expect(() =>
        atomicWriteFileSync('C:/fake/report.json', '{"a":2}', {
          maxRetries: 2,
          backoffMs: 0,
          writeFileSync: vi.fn(),
          renameSync: alwaysBusy,
          rmSync: rmOnFail
        })
      ).toThrow('still busy');
      expect(alwaysBusy).toHaveBeenCalledTimes(3); // initial + 2 retries
      expect(rmOnFail).toHaveBeenCalledWith(`C:/fake/report.json.tmp.${process.pid}`, { force: true });
    });
  });
});
