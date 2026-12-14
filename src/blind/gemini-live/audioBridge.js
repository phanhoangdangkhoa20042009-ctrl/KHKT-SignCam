/**
 * GeminiLiveAudioBridge — Cầu nối âm thanh 2 chiều cho Gemini Live:
 *   1. Thu mic điện thoại -> downsample sang PCM 16kHz Int16 base64 -> onPcmChunk(base64)
 *   2. Phát âm thanh PCM 24kHz (hoặc 16kHz) từ Gemini ra loa/tai nghe theo hàng đợi tuần tự
 *   3. Ngắt lời tức thì (barge-in) qua clearPlaybackQueue()
 *   4. Dọn sạch MediaStream & AudioContext an toàn (không crash trong jsdom/Node)
 */

export function downsampleFloat32ToInt16(float32Buffer, inputSampleRate, targetSampleRate = 16000) {
  if (!float32Buffer || float32Buffer.length === 0) return new Int16Array(0);
  const srcRate = Number.isFinite(inputSampleRate) && inputSampleRate > 0 ? inputSampleRate : targetSampleRate;
  const dstRate = Number.isFinite(targetSampleRate) && targetSampleRate > 0 ? targetSampleRate : 16000;

  if (srcRate === dstRate) {
    const out = new Int16Array(float32Buffer.length);
    for (let i = 0; i < float32Buffer.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Buffer[i]));
      out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
    }
    return out;
  }

  const ratio = srcRate / dstRate;
  const newLength = Math.max(1, Math.floor(float32Buffer.length / ratio));
  const result = new Int16Array(newLength);

  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(float32Buffer.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += float32Buffer[i];
      count += 1;
    }
    const sample = count > 0 ? accum / count : float32Buffer[Math.min(offsetBuffer, float32Buffer.length - 1)];
    const clamped = Math.max(-1, Math.min(1, sample));
    result[offsetResult] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }

  return result;
}

export function int16ToBase64(int16Array) {
  if (!int16Array || int16Array.length === 0) return '';
  const bytes = new Uint8Array(int16Array.buffer, int16Array.byteOffset, int16Array.byteLength);

  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return globalThis.btoa(binary);
}

export function base64ToInt16(base64) {
  if (typeof base64 !== 'string' || !base64.trim()) return new Int16Array(0);
  const clean = base64.trim();

  let bytes;
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    const buf = Buffer.from(clean, 'base64');
    bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } else {
    const binary = globalThis.atob(clean);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  }

  const alignedLength = bytes.byteLength - (bytes.byteLength % 2);
  const copy = new Uint8Array(alignedLength);
  copy.set(bytes.subarray(0, alignedLength));
  return new Int16Array(copy.buffer);
}

function parseSampleRate(sampleRateOrMime, fallbackRate = 24000) {
  if (typeof sampleRateOrMime === 'number' && Number.isFinite(sampleRateOrMime) && sampleRateOrMime > 0) {
    return sampleRateOrMime;
  }
  if (typeof sampleRateOrMime === 'string') {
    const match = sampleRateOrMime.match(/rate=(\d+)/i);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return fallbackRate;
}

export class GeminiLiveAudioBridge {
  constructor(options = {}) {
    this.onPcmChunk = options.onPcmChunk || null;
    this.onError = options.onError || null;
    this.inputSampleRate = options.inputSampleRate || 16000;
    this.outputSampleRate = options.outputSampleRate || 24000;
    this.bufferSize = options.bufferSize || 2048;

    this._hasCustomAudioCtx = Object.prototype.hasOwnProperty.call(options, 'audioContextClass');
    this._audioContextClass = options.audioContextClass ?? null;
    this._hasCustomMediaDevices = Object.prototype.hasOwnProperty.call(options, 'mediaDevices');
    this._mediaDevices = options.mediaDevices ?? null;

    this._captureContext = null;
    this._playbackContext = null;
    this._mediaStream = null;
    this._sourceNode = null;
    this._processorNode = null;
    this._muteGainNode = null;

    this._playbackQueue = [];
    this._activeSources = new Set();
    this._nextPlayTime = 0;
    this._playbackGeneration = 0;
    this._captureGeneration = 0;
    this.isCapturing = false;
  }

  _resolveAudioContextClass() {
    if (this._hasCustomAudioCtx) return this._audioContextClass;
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
  }

  _resolveMediaDevices() {
    if (this._hasCustomMediaDevices) return this._mediaDevices;
    return globalThis.navigator?.mediaDevices || null;
  }

  _ensurePlaybackContext() {
    if (this._playbackContext && this._playbackContext.state !== 'closed') {
      return this._playbackContext;
    }
    const AudioCtx = this._resolveAudioContextClass();
    if (typeof AudioCtx !== 'function') return null;

    try {
      this._playbackContext = new AudioCtx();
      return this._playbackContext;
    } catch (err) {
      this._emitError(err);
      return null;
    }
  }

  _emitError(err) {
    if (typeof this.onError === 'function') {
      this.onError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  /**
   * Mở micro điện thoại và bắt đầu thu PCM 16kHz Int16 base64.
   * @param {(base64Pcm16k: string) => void} [onPcmChunk]
   * @returns {Promise<boolean>}
   */
  async start(onPcmChunk) {
    if (typeof onPcmChunk === 'function') {
      this.onPcmChunk = onPcmChunk;
    }

    const mediaDevices = this._resolveMediaDevices();
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      this._emitError(new Error('Thiết bị hoặc môi trường không hỗ trợ thu âm micro (getUserMedia).'));
      return false;
    }

    const AudioCtx = this._resolveAudioContextClass();
    if (typeof AudioCtx !== 'function') {
      this._emitError(new Error('Trình duyệt không hỗ trợ Web Audio API (AudioContext).'));
      return false;
    }

    const gen = ++this._captureGeneration;

    try {
      const stream = await mediaDevices.getUserMedia({ audio: true });
      if (gen !== this._captureGeneration) {
        if (stream && typeof stream.getTracks === 'function') {
          for (const track of stream.getTracks()) {
            try { track.stop(); } catch { /* noop */ }
          }
        }
        return false;
      }

      this._mediaStream = stream;
      this._captureContext = new AudioCtx();
      if (typeof this._captureContext.resume === 'function' && this._captureContext.state === 'suspended') {
        await this._captureContext.resume();
      }
      if (gen !== this._captureGeneration) {
        await this.stop();
        return false;
      }

      this._sourceNode = this._captureContext.createMediaStreamSource(this._mediaStream);

      if (typeof this._captureContext.createScriptProcessor === 'function') {
        this._processorNode = this._captureContext.createScriptProcessor(this.bufferSize, 1, 1);
        this._muteGainNode = this._captureContext.createGain();
        this._muteGainNode.gain.value = 0;

        this._processorNode.onaudioprocess = (event) => {
          if (!this.isCapturing) return;
          const inputData = event?.inputBuffer?.getChannelData?.(0);
          if (!inputData || inputData.length === 0) return;

          const pcm16 = downsampleFloat32ToInt16(
            inputData,
            this._captureContext?.sampleRate || 48000,
            this.inputSampleRate
          );
          const base64 = int16ToBase64(pcm16);
          if (base64 && typeof this.onPcmChunk === 'function') {
            this.onPcmChunk(base64);
          }
        };

        this._sourceNode.connect(this._processorNode);
        this._processorNode.connect(this._muteGainNode);
        this._muteGainNode.connect(this._captureContext.destination);
      }

      this.isCapturing = true;
      return true;
    } catch (err) {
      this._emitError(err);
      await this.stop();
      return false;
    }
  }

  /**
   * Phát 1 đoạn âm thanh PCM (mặc định 24kHz Int16) từ Gemini theo hàng đợi tuần tự.
   * @param {string} base64Pcm
   * @param {number | string} [sampleRateOrMime=24000]
   */
  playPcmChunk(base64Pcm, sampleRateOrMime = this.outputSampleRate) {
    if (typeof base64Pcm !== 'string' || !base64Pcm.trim()) return false;

    const pcm16 = base64ToInt16(base64Pcm);
    if (pcm16.length === 0) return false;

    const sampleRate = parseSampleRate(sampleRateOrMime, this.outputSampleRate);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768;
    }

    const ctx = this._ensurePlaybackContext();
    if (!ctx) {
      // Headless/jsdom fallback: lưu hàng đợi để không crash và vẫn hỗ trợ clearPlaybackQueue()
      this._playbackQueue.push({ float32, sampleRate });
      return true;
    }

    if (typeof ctx.resume === 'function' && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    try {
      const audioBuffer = ctx.createBuffer(1, float32.length, sampleRate);
      if (typeof audioBuffer.copyToChannel === 'function') {
        audioBuffer.copyToChannel(float32, 0);
      } else if (typeof audioBuffer.getChannelData === 'function') {
        audioBuffer.getChannelData(0).set(float32);
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
      const startAt = Math.max(now, this._nextPlayTime);
      const duration = Number.isFinite(audioBuffer.duration)
        ? audioBuffer.duration
        : float32.length / sampleRate;

      this._nextPlayTime = startAt + duration;
      const gen = this._playbackGeneration;
      this._activeSources.add(source);

      source.onended = () => {
        this._activeSources.delete(source);
        if (gen === this._playbackGeneration && this._activeSources.size === 0) {
          this._nextPlayTime = 0;
        }
      };

      source.start(startAt);
      return true;
    } catch (err) {
      this._emitError(err);
      return false;
    }
  }

  /**
   * Ngắt lời ngay lập tức (barge-in): xóa toàn bộ hàng đợi và dừng mọi nguồn phát đang chạy.
   */
  clearPlaybackQueue() {
    this._playbackGeneration += 1;
    this._playbackQueue.length = 0;
    this._nextPlayTime = 0;

    for (const source of this._activeSources) {
      try {
        source.onended = null;
        if (typeof source.stop === 'function') source.stop();
        if (typeof source.disconnect === 'function') source.disconnect();
      } catch {
        // Ignore already-stopped AudioBufferSourceNode errors
      }
    }
    this._activeSources.clear();
  }

  /**
   * Giải phóng toàn bộ MediaStream track và đóng AudioContext an toàn.
   */
  async stop() {
    this._captureGeneration += 1;
    this.isCapturing = false;
    this.clearPlaybackQueue();

    try {
      if (this._processorNode) {
        this._processorNode.onaudioprocess = null;
        if (typeof this._processorNode.disconnect === 'function') this._processorNode.disconnect();
      }
      if (this._sourceNode && typeof this._sourceNode.disconnect === 'function') {
        this._sourceNode.disconnect();
      }
      if (this._muteGainNode && typeof this._muteGainNode.disconnect === 'function') {
        this._muteGainNode.disconnect();
      }
    } catch {
      // Ignore disconnect errors during teardown
    }

    this._processorNode = null;
    this._sourceNode = null;
    this._muteGainNode = null;

    if (this._mediaStream && typeof this._mediaStream.getTracks === 'function') {
      for (const track of this._mediaStream.getTracks()) {
        try {
          if (typeof track.stop === 'function') track.stop();
        } catch {
          // Ignore individual track stop error
        }
      }
    }
    this._mediaStream = null;

    const contexts = [this._captureContext, this._playbackContext];
    this._captureContext = null;
    this._playbackContext = null;

    for (const ctx of contexts) {
      if (ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
        try {
          await ctx.close();
        } catch {
          // Ignore close errors in headless/browser teardown
        }
      }
    }
  }
}
