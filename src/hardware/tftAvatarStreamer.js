/**
 * TFT Avatar Streamer (VSL v4 Phase 5 — D3/D4)
 * Captures the Three.js robot <canvas>, crops upper-torso + both-hands with high-contrast
 * black keying onto a 128x98 buffer, encodes to RGB565 Little-Endian uint16_t strips,
 * and streams over the existing ESP32-S3 WebSocket (port 81) with strict drop-stale
 * ACK backpressure and idle-frame skipping.
 *
 * Exact firmware wire protocol match: FW_VERSION = "2026-12-14-VSL-V4-TFTBOT"
 *   - Frame zone: Y = 0..97 (128 x 98), Y = 98 divider, Y = 99..127 Vietnamese subtitle
 *   - Header (8 bytes):
 *       [0] 0x53 ('S')
 *       [1] 0x43 ('C')
 *       [2] frameId & 0xFF
 *       [3] y0 (0..97)
 *       [4] stripHeight (1..59, y0 + stripHeight <= 98)
 *       [5] flags (bit 0 = 0x01 final strip)
 *       [6] payloadBytes & 0xFF
 *       [7] (payloadBytes >> 8) & 0xFF
 *   - Payload: 128 * stripHeight * 2 bytes RGB565 Little-Endian uint16_t
 */

export const TFT_BOT_WIDTH = 128;
export const TFT_BOT_HEIGHT = 98;
export const TFT_FRAME_BYTES = TFT_BOT_WIDTH * TFT_BOT_HEIGHT * 2; // 25,088 bytes

export const TFT_PACKET_MAGIC_0 = 0x53; // 'S'
export const TFT_PACKET_MAGIC_1 = 0x43; // 'C'
export const TFT_PACKET_HEADER_BYTES = 8;
export const TFT_FLAG_FINAL_STRIP = 0x01;

// Default 14 rows/strip -> 7 strips x 3,592 bytes/strip (well under 15,360 B WS limit)
export const TFT_DEFAULT_STRIP_HEIGHT = 14;
export const TFT_MAX_STRIP_HEIGHT = 59; // 8 + 128 * 59 * 2 = 15,112 <= 15,360 B

export const TFT_DEFAULT_MAX_FPS = 5;
export const TFT_DEFAULT_ACK_TIMEOUT_MS = 600;
export const TFT_DEFAULT_IDLE_DIFF_THRESHOLD = 0.008;
export const TFT_DEFAULT_DIFF_PIXEL_STEP = 4;
export const TFT_DEFAULT_DIFF_CHANNEL_TOLERANCE = 1;

// Centered upper 75% width x 82% height so upper torso + both hands fill the 1.44" TFT
export const TFT_DEFAULT_CROP_RECT = Object.freeze({
  x: 0.125,
  y: 0.0,
  width: 0.75,
  height: 0.82
});

function _clampByte(v) {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

function _clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function _normalizeCropRect(cropRect) {
  const src = cropRect && typeof cropRect === 'object' ? cropRect : TFT_DEFAULT_CROP_RECT;
  const x = _clampNumber(src.x, 0, 0.95, TFT_DEFAULT_CROP_RECT.x);
  const y = _clampNumber(src.y, 0, 0.95, TFT_DEFAULT_CROP_RECT.y);
  const maxW = Math.max(0.05, 1 - x);
  const maxH = Math.max(0.05, 1 - y);
  const width = _clampNumber(src.width, 0.05, maxW, Math.min(TFT_DEFAULT_CROP_RECT.width, maxW));
  const height = _clampNumber(src.height, 0.05, maxH, Math.min(TFT_DEFAULT_CROP_RECT.height, maxH));
  return { x, y, width, height };
}

/**
 * Encode RGBA8888 pixel buffer to RGB565 Little-Endian uint16_t byte array.
 * Formula: rgb565 = ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)
 * Stored as [rgb565 & 0xFF, (rgb565 >> 8) & 0xFF].
 *
 * Optional high-contrast & dark-background keying:
 *   - bgKeyLuma (>0): pixels with alpha === 0 or luma < bgKeyLuma snap to pure #000000
 *   - contrastGain (!==1): gentle contrast stretch around midpoint 128 on foreground pixels
 *
 * @param {Uint8Array|Uint8ClampedArray} rgba
 * @param {number} [width=128]
 * @param {number} [height=98]
 * @param {{ bgKeyLuma?: number, contrastGain?: number, outBuffer?: Uint8Array }} [options]
 * @returns {Uint8Array}
 */
export function encodeRgbaToRgb565Le(rgba, width = TFT_BOT_WIDTH, height = TFT_BOT_HEIGHT, options = {}) {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const pixelCount = w * h;
  const requiredRgbaBytes = pixelCount * 4;

  if (!rgba || rgba.length < requiredRgbaBytes) {
    throw new RangeError(
      `encodeRgbaToRgb565Le: expected at least ${requiredRgbaBytes} RGBA bytes, got ${rgba ? rgba.length : 0}`
    );
  }

  const outBytes = pixelCount * 2;
  const out =
    options && options.outBuffer instanceof Uint8Array && options.outBuffer.length === outBytes
      ? options.outBuffer
      : new Uint8Array(outBytes);

  const bgKeyLuma = _clampNumber(options?.bgKeyLuma, 0, 255, 0);
  const contrastGain = _clampNumber(options?.contrastGain, 0.25, 3.0, 1.0);
  const applyKey = bgKeyLuma > 0;
  const applyContrast = Math.abs(contrastGain - 1.0) > 1e-4;

  let srcIdx = 0;
  let dstIdx = 0;

  for (let i = 0; i < pixelCount; i++) {
    let r = rgba[srcIdx];
    let g = rgba[srcIdx + 1];
    let b = rgba[srcIdx + 2];
    const a = rgba[srcIdx + 3];
    srcIdx += 4;

    if (applyKey) {
      // Fast integer Rec.601 luma approximation: (77*R + 150*G + 29*B) >> 8
      const luma = (77 * r + 150 * g + 29 * b) >> 8;
      if (a === 0 || luma < bgKeyLuma) {
        out[dstIdx] = 0;
        out[dstIdx + 1] = 0;
        dstIdx += 2;
        continue;
      }
    }

    if (applyContrast) {
      r = _clampByte(Math.round((r - 128) * contrastGain + 128));
      g = _clampByte(Math.round((g - 128) * contrastGain + 128));
      b = _clampByte(Math.round((b - 128) * contrastGain + 128));
    }

    const rgb565 = ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
    out[dstIdx] = rgb565 & 0xff;
    out[dstIdx + 1] = (rgb565 >> 8) & 0xff;
    dstIdx += 2;
  }

  return out;
}

/**
 * Split a full RGB565 LE frame (128 x 98 x 2 = 25,088 bytes) into framed binary WS strip packets.
 *
 * @param {Uint8Array} rgb565LeBytes
 * @param {number} frameId
 * @param {{ width?: number, height?: number, stripHeight?: number }} [options]
 * @returns {Uint8Array[]}
 */
export function buildStripPackets(rgb565LeBytes, frameId, options = {}) {
  const width = Math.max(1, Math.floor(options.width ?? TFT_BOT_WIDTH));
  const height = Math.max(1, Math.floor(options.height ?? TFT_BOT_HEIGHT));
  const expectedBytes = width * height * 2;

  if (!(rgb565LeBytes instanceof Uint8Array) || rgb565LeBytes.byteLength !== expectedBytes) {
    throw new RangeError(
      `buildStripPackets: expected Uint8Array of ${expectedBytes} bytes, got ${rgb565LeBytes ? rgb565LeBytes.byteLength : 0}`
    );
  }

  const rawStripHeight = Math.floor(options.stripHeight ?? TFT_DEFAULT_STRIP_HEIGHT);
  const maxSafeRows = Math.min(TFT_MAX_STRIP_HEIGHT, height);
  const stripHeight = Math.max(1, Math.min(maxSafeRows, rawStripHeight || TFT_DEFAULT_STRIP_HEIGHT));
  const fid = frameId & 0xff;
  const rowStride = width * 2;
  const packets = [];

  for (let y0 = 0; y0 < height; y0 += stripHeight) {
    const h = Math.min(stripHeight, height - y0);
    const isFinal = y0 + h >= height;
    const flags = isFinal ? TFT_FLAG_FINAL_STRIP : 0x00;
    const payloadBytes = h * rowStride;

    const packet = new Uint8Array(TFT_PACKET_HEADER_BYTES + payloadBytes);
    packet[0] = TFT_PACKET_MAGIC_0;
    packet[1] = TFT_PACKET_MAGIC_1;
    packet[2] = fid;
    packet[3] = y0 & 0xff;
    packet[4] = h & 0xff;
    packet[5] = flags;
    packet[6] = payloadBytes & 0xff;
    packet[7] = (payloadBytes >> 8) & 0xff;

    const byteOffset = y0 * rowStride;
    packet.set(
      rgb565LeBytes.subarray(byteOffset, byteOffset + payloadBytes),
      TFT_PACKET_HEADER_BYTES
    );

    packets.push(packet);
  }

  return packets;
}

/**
 * Compute quick subsampled frame diff ratio in [0, 1] between two RGB565 LE frames.
 * Used to skip transmitting static/idle robot frames so WiFi bandwidth stays free for camera.
 *
 * @param {Uint8Array|null} prevRgb565Le
 * @param {Uint8Array} nextRgb565Le
 * @param {{ pixelStep?: number, channelTolerance?: number }} [options]
 * @returns {number}
 */
export function computeFrameDiffRatio(prevRgb565Le, nextRgb565Le, options = {}) {
  if (!(nextRgb565Le instanceof Uint8Array) || nextRgb565Le.byteLength < 2) {
    return 0;
  }
  if (!(prevRgb565Le instanceof Uint8Array) || prevRgb565Le.byteLength !== nextRgb565Le.byteLength) {
    return 1;
  }

  const pixelCount = nextRgb565Le.byteLength >> 1;
  const pixelStep = Math.max(1, Math.floor(options.pixelStep ?? TFT_DEFAULT_DIFF_PIXEL_STEP));
  const tol = Math.max(0, Math.floor(options.channelTolerance ?? TFT_DEFAULT_DIFF_CHANNEL_TOLERANCE));

  let sampled = 0;
  let changed = 0;

  for (let px = 0; px < pixelCount; px += pixelStep) {
    const idx = px << 1;
    const p0 = prevRgb565Le[idx] | (prevRgb565Le[idx + 1] << 8);
    const p1 = nextRgb565Le[idx] | (nextRgb565Le[idx + 1] << 8);
    sampled++;

    if (p0 === p1) continue;

    if (tol === 0) {
      changed++;
      continue;
    }

    const rDiff = Math.abs(((p0 >> 11) & 0x1f) - ((p1 >> 11) & 0x1f));
    const gDiff = Math.abs(((p0 >> 5) & 0x3f) - ((p1 >> 5) & 0x3f));
    const bDiff = Math.abs((p0 & 0x1f) - (p1 & 0x1f));

    if (rDiff > tol || gDiff > tol || bDiff > tol) {
      changed++;
    }
  }

  return sampled > 0 ? changed / sampled : 0;
}

/**
 * Parse ESP32 firmware ACK message `bot:ack:<frameId>`.
 * Returns integer frameId (0..255) or null if the message is not a bot ACK.
 *
 * @param {unknown} msg
 * @returns {number|null}
 */
export function parseBotAckMessage(msg) {
  if (typeof msg !== 'string') return null;
  const match = /^bot:ack:(\d{1,3})$/.exec(msg.trim());
  if (!match) return null;
  const frameId = Number(match[1]);
  if (!Number.isInteger(frameId) || frameId < 0 || frameId > 255) return null;
  return frameId;
}

function _createDefaultOffscreenCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  return null;
}

/**
 * Streams a Three.js robot avatar <canvas> to the ESP32-S3 ST7735 TFT (128x98 top zone)
 * over the EXISTING WebSocket port 81 transport (never opens a second WebSocket).
 */
export class TftAvatarStreamer {
  /**
   * @param {{
   *   transport?: { sendText: (s: string) => any, sendBinary: (b: Uint8Array) => any, isConnected: () => boolean } | null,
   *   sourceCanvas?: HTMLCanvasElement | (() => HTMLCanvasElement | null) | null,
   *   maxFps?: number,
   *   stripHeight?: number,
   *   ackTimeoutMs?: number,
   *   idleDiffThreshold?: number,
   *   diffPixelStep?: number,
   *   diffChannelTolerance?: number,
   *   cropRect?: { x: number, y: number, width: number, height: number },
   *   contrastGain?: number,
   *   bgKeyLuma?: number,
   *   createOffscreenCanvas?: (w: number, h: number) => any,
   *   now?: () => number,
   *   onStats?: (stats: Record<string, any>) => void
   * }} [options]
   */
  constructor(options = {}) {
    this.width = TFT_BOT_WIDTH;
    this.height = TFT_BOT_HEIGHT;
    this.transport = options.transport || null;
    this._sourceCanvas = options.sourceCanvas || null;

    this.maxFps = _clampNumber(options.maxFps, 1, 15, TFT_DEFAULT_MAX_FPS);
    this.stripHeight = Math.floor(
      _clampNumber(options.stripHeight, 1, TFT_MAX_STRIP_HEIGHT, TFT_DEFAULT_STRIP_HEIGHT)
    );
    this.ackTimeoutMs = Math.floor(
      _clampNumber(options.ackTimeoutMs, 100, 5000, TFT_DEFAULT_ACK_TIMEOUT_MS)
    );
    this.idleDiffThreshold = _clampNumber(
      options.idleDiffThreshold,
      0,
      1,
      TFT_DEFAULT_IDLE_DIFF_THRESHOLD
    );
    this.diffPixelStep = Math.floor(
      _clampNumber(options.diffPixelStep, 1, 64, TFT_DEFAULT_DIFF_PIXEL_STEP)
    );
    this.diffChannelTolerance = Math.floor(
      _clampNumber(options.diffChannelTolerance, 0, 16, TFT_DEFAULT_DIFF_CHANNEL_TOLERANCE)
    );
    this.cropRect = _normalizeCropRect(options.cropRect);
    this.contrastGain = _clampNumber(options.contrastGain, 0.5, 2.5, 1.12);
    this.bgKeyLuma = Math.floor(_clampNumber(options.bgKeyLuma, 0, 128, 16));

    this._createOffscreenCanvas =
      typeof options.createOffscreenCanvas === 'function'
        ? options.createOffscreenCanvas
        : _createDefaultOffscreenCanvas;
    this._now =
      typeof options.now === 'function'
        ? options.now
        : () => (typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now());
    this._onStats = typeof options.onStats === 'function' ? options.onStats : null;

    this._offscreenCanvas = null;
    this._offscreenCtx = null;
    this._encodeBuffer = new Uint8Array(TFT_FRAME_BYTES);
    this._lastSentFrame = null;

    this.isRunning = false;
    this.isPaused = false;
    this._botModeSent = false;
    this._nextFrameId = 0;
    this._inFlightFrameId = null;
    this._inFlightSentAt = 0;

    this._loopTimer = null;
    this._ackWatchdogTimer = null;

    this._lifecycleCleanups = [];
    this._stats = this._createInitialStats();
  }

  _createInitialStats() {
    return {
      framesSent: 0,
      acksReceived: 0,
      ackTimeouts: 0,
      droppedBackpressure: 0,
      skippedIdle: 0,
      sendErrors: 0,
      bytesSent: 0,
      lastRttMs: 0,
      avgRttMs: 0
    };
  }

  setTransport(transport) {
    this.transport = transport || null;
    if (!this._isTransportConnected()) {
      this._botModeSent = false;
      this._clearInFlight();
    }
  }

  setSourceCanvas(canvasOrGetter) {
    this._sourceCanvas = canvasOrGetter || null;
  }

  setCropRect(cropRect) {
    this.cropRect = _normalizeCropRect(cropRect);
    this._lastSentFrame = null;
  }

  setMaxFps(fps) {
    this.maxFps = _clampNumber(fps, 1, 15, TFT_DEFAULT_MAX_FPS);
    if (this.isRunning && !this.isPaused) {
      this._restartLoopTimer();
    }
  }

  _isTransportConnected() {
    try {
      return Boolean(
        this.transport &&
        typeof this.transport.isConnected === 'function' &&
        this.transport.isConnected() &&
        typeof this.transport.sendText === 'function' &&
        typeof this.transport.sendBinary === 'function'
      );
    } catch {
      return false;
    }
  }

  _resolveSourceCanvas() {
    if (typeof this._sourceCanvas === 'function') {
      try {
        return this._sourceCanvas();
      } catch {
        return null;
      }
    }
    return this._sourceCanvas;
  }

  _ensureOffscreenContext() {
    if (!this._offscreenCanvas) {
      this._offscreenCanvas = this._createOffscreenCanvas(this.width, this.height);
    }
    if (!this._offscreenCanvas) return null;
    if (!this._offscreenCtx && typeof this._offscreenCanvas.getContext === 'function') {
      this._offscreenCtx = this._offscreenCanvas.getContext('2d', { willReadFrequently: true });
    }
    return this._offscreenCtx;
  }

  _clearLoopTimer() {
    if (this._loopTimer !== null) {
      clearInterval(this._loopTimer);
      this._loopTimer = null;
    }
  }

  _clearAckWatchdog() {
    if (this._ackWatchdogTimer !== null) {
      clearTimeout(this._ackWatchdogTimer);
      this._ackWatchdogTimer = null;
    }
  }

  _clearInFlight() {
    this._clearAckWatchdog();
    this._inFlightFrameId = null;
    this._inFlightSentAt = 0;
  }

  _restartLoopTimer() {
    this._clearLoopTimer();
    const intervalMs = Math.max(16, Math.round(1000 / this.maxFps));
    this._loopTimer = setInterval(() => {
      this.captureAndSendFrame();
    }, intervalMs);
  }

  _emitStats() {
    if (this._onStats) {
      try {
        this._onStats(this.getStats());
      } catch {
        // Ignore observer callback errors
      }
    }
  }

  /**
   * Start streaming: sends `botmode:on` and starts throttled capture loop.
   */
  start() {
    if (this.isRunning) {
      if (this.isPaused) {
        this.resume();
      }
      return true;
    }

    this.isRunning = true;
    this.isPaused = false;
    this._lastSentFrame = null;
    this._clearInFlight();

    if (this._isTransportConnected()) {
      try {
        this.transport.sendText('botmode:on');
        this._botModeSent = true;
      } catch {
        this._botModeSent = false;
      }
    } else {
      this._botModeSent = false;
    }

    this._restartLoopTimer();
    return true;
  }

  /**
   * Stop streaming: cancels timers, sends `botmode:off` if connected, resets state.
   */
  stop() {
    const shouldNotifyOff = this.isRunning || this._botModeSent;
    this._clearLoopTimer();
    this._clearInFlight();

    if (shouldNotifyOff && this._isTransportConnected()) {
      try {
        this.transport.sendText('botmode:off');
      } catch {
        // Ignore send errors on disconnect/shutdown
      }
    }

    this.isRunning = false;
    this.isPaused = false;
    this._botModeSent = false;
    this._lastSentFrame = null;
    this._emitStats();
  }

  /**
   * Temporarily pause frame capture/streaming (e.g. tab hidden or app backgrounded).
   */
  pause() {
    if (!this.isRunning || this.isPaused) return;
    this.isPaused = true;
    this._clearLoopTimer();
    this._clearInFlight();
  }

  /**
   * Resume frame capture/streaming after pause().
   */
  resume() {
    if (!this.isRunning || !this.isPaused) return;
    this.isPaused = false;
    this._lastSentFrame = null;
    this._restartLoopTimer();
  }

  /**
   * Hook compatible with document `visibilitychange` and TabLifecycleManager.
   * @param {boolean|Event} hiddenOrEvent
   */
  onVisibilityChange(hiddenOrEvent) {
    const isHidden =
      typeof hiddenOrEvent === 'boolean'
        ? hiddenOrEvent
        : Boolean(typeof document !== 'undefined' && document.hidden);
    if (isHidden) {
      this.pause();
    } else {
      this.resume();
    }
  }

  /**
   * Hook compatible with Android native `signcam:app-lifecycle` event.
   * @param {string|CustomEvent} stateOrEvent
   */
  onAppLifecycle(stateOrEvent) {
    const state =
      typeof stateOrEvent === 'string'
        ? stateOrEvent
        : stateOrEvent?.detail?.state;
    if (state === 'pause' || state === 'stop') {
      this.pause();
    } else if (state === 'resume') {
      this.resume();
    }
  }

  /**
   * Subscribe to visibilitychange and Android app lifecycle events cleanly.
   */
  attachLifecycleHooks(targetDocument = typeof document !== 'undefined' ? document : null, targetWindow = typeof window !== 'undefined' ? window : null) {
    this.detachLifecycleHooks();

    if (targetDocument && typeof targetDocument.addEventListener === 'function') {
      const onVis = () => this.onVisibilityChange(Boolean(targetDocument.hidden));
      targetDocument.addEventListener('visibilitychange', onVis);
      this._lifecycleCleanups.push(() => {
        try {
          targetDocument.removeEventListener('visibilitychange', onVis);
        } catch {}
      });
    }

    if (targetWindow && typeof targetWindow.addEventListener === 'function') {
      const onLifecycle = (ev) => this.onAppLifecycle(ev);
      targetWindow.addEventListener('signcam:app-lifecycle', onLifecycle);
      this._lifecycleCleanups.push(() => {
        try {
          targetWindow.removeEventListener('signcam:app-lifecycle', onLifecycle);
        } catch {}
      });
    }
  }

  detachLifecycleHooks() {
    while (this._lifecycleCleanups.length > 0) {
      const cleanup = this._lifecycleCleanups.pop();
      try {
        cleanup();
      } catch {}
    }
  }

  /**
   * Feed incoming WebSocket text messages from ESP32 port 81 into the streamer.
   * Parses `bot:ack:<frameId>` to clear the in-flight lock and record RTT stats.
   *
   * @param {string} msg
   * @returns {{ handled: boolean, type?: string, frameId?: number, rttMs?: number }}
   */
  handleWsText(msg) {
    if (typeof msg !== 'string') return { handled: false };
    const trimmed = msg.trim();

    const ackFrameId = parseBotAckMessage(trimmed);
    if (ackFrameId !== null) {
      if (this._inFlightFrameId !== null && ackFrameId === this._inFlightFrameId) {
        const rttMs = Math.max(0, this._now() - this._inFlightSentAt);
        this._stats.lastRttMs = rttMs;
        this._stats.avgRttMs =
          this._stats.acksReceived === 0
            ? rttMs
            : this._stats.avgRttMs * 0.7 + rttMs * 0.3;
        this._clearInFlight();
        this._stats.acksReceived++;
        this._emitStats();
        return { handled: true, type: 'ack', frameId: ackFrameId, rttMs };
      }
      return { handled: true, type: 'stale_ack', frameId: ackFrameId, rttMs: 0 };
    }

    if (trimmed === 'status:botmode_on') {
      this._botModeSent = true;
      return { handled: true, type: 'botmode_on' };
    }
    if (trimmed === 'status:botmode_off') {
      this._botModeSent = false;
      this._clearInFlight();
      return { handled: true, type: 'botmode_off' };
    }

    return { handled: false };
  }

  /**
   * Capture cropped upper-torso + hands from source Three.js canvas onto 128x98 black canvas.
   * @param {HTMLCanvasElement} sourceCanvas
   * @returns {Uint8ClampedArray|Uint8Array|null}
   */
  _captureCroppedRgba(sourceCanvas) {
    const sw = Number(sourceCanvas?.width) || 0;
    const sh = Number(sourceCanvas?.height) || 0;
    if (sw <= 0 || sh <= 0) return null;

    const ctx = this._ensureOffscreenContext();
    if (!ctx) return null;

    // Pure #000000 background so dark space stays black on 1.44" ST7735
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.width, this.height);

    const sx = Math.floor(sw * this.cropRect.x);
    const sy = Math.floor(sh * this.cropRect.y);
    const sWidth = Math.max(1, Math.min(sw - sx, Math.round(sw * this.cropRect.width)));
    const sHeight = Math.max(1, Math.min(sh - sy, Math.round(sh * this.cropRect.height)));

    // Preserve aspect ratio centered within 128x98 so hands are never distorted
    const scale = Math.min(this.width / sWidth, this.height / sHeight);
    const dWidth = Math.max(1, Math.round(sWidth * scale));
    const dHeight = Math.max(1, Math.round(sHeight * scale));
    const dx = Math.floor((this.width - dWidth) / 2);
    const dy = Math.floor((this.height - dHeight) / 2);

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sourceCanvas, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);

    const imageData = ctx.getImageData(0, 0, this.width, this.height);
    return imageData && imageData.data ? imageData.data : null;
  }

  /**
   * Capture current robot frame and transmit strip packets if not backpressured or idle.
   * Strictly drop-stale: only 1 frame in flight at a time, never queues old frames.
   *
   * @param {{ force?: boolean }} [options]
   * @returns {{ sent: boolean, reason?: string, frameId?: number, stripCount?: number, bytesSent?: number, diffRatio?: number }}
   */
  captureAndSendFrame(options = {}) {
    const force = Boolean(options.force);

    if (!this.isRunning || this.isPaused) {
      return { sent: false, reason: 'stopped' };
    }

    if (!this._isTransportConnected()) {
      this._botModeSent = false;
      this._clearInFlight();
      return { sent: false, reason: 'disconnected' };
    }

    if (!this._botModeSent) {
      try {
        this.transport.sendText('botmode:on');
        this._botModeSent = true;
      } catch {
        this._stats.sendErrors++;
        return { sent: false, reason: 'botmode_error' };
      }
    }

    const nowMs = this._now();

    // Strict drop-stale backpressure: allow only 1 frame in flight; auto-recover after ackTimeoutMs
    if (this._inFlightFrameId !== null) {
      if (nowMs - this._inFlightSentAt >= this.ackTimeoutMs) {
        this._stats.ackTimeouts++;
        this._clearInFlight();
      } else {
        this._stats.droppedBackpressure++;
        this._emitStats();
        return { sent: false, reason: 'backpressure' };
      }
    }

    const sourceCanvas = this._resolveSourceCanvas();
    if (!sourceCanvas) {
      return { sent: false, reason: 'no_source' };
    }

    const rgba = this._captureCroppedRgba(sourceCanvas);
    if (!rgba) {
      return { sent: false, reason: 'capture_failed' };
    }

    const rgb565Le = encodeRgbaToRgb565Le(rgba, this.width, this.height, {
      bgKeyLuma: this.bgKeyLuma,
      contrastGain: this.contrastGain,
      outBuffer: this._encodeBuffer
    });

    // Idle skip: preserve WiFi bandwidth for ESP32 camera when robot is static
    if (!force && this._lastSentFrame !== null) {
      const diffRatio = computeFrameDiffRatio(this._lastSentFrame, rgb565Le, {
        pixelStep: this.diffPixelStep,
        channelTolerance: this.diffChannelTolerance
      });
      if (diffRatio < this.idleDiffThreshold) {
        this._stats.skippedIdle++;
        this._emitStats();
        return { sent: false, reason: 'idle', diffRatio };
      }
    }

    const frameId = this._nextFrameId & 0xff;
    const packets = buildStripPackets(rgb565Le, frameId, {
      width: this.width,
      height: this.height,
      stripHeight: this.stripHeight
    });

    let bytesSent = 0;
    for (let i = 0; i < packets.length; i++) {
      try {
        const res = this.transport.sendBinary(packets[i]);
        if (res === false) {
          this._stats.sendErrors++;
          return { sent: false, reason: 'send_rejected' };
        }
        bytesSent += packets[i].byteLength;
      } catch {
        this._stats.sendErrors++;
        return { sent: false, reason: 'send_error' };
      }
    }

    this._nextFrameId = (frameId + 1) & 0xff;
    this._inFlightFrameId = frameId;
    this._inFlightSentAt = nowMs;

    if (!this._lastSentFrame || this._lastSentFrame.length !== rgb565Le.length) {
      this._lastSentFrame = new Uint8Array(rgb565Le.length);
    }
    this._lastSentFrame.set(rgb565Le);

    this._stats.framesSent++;
    this._stats.bytesSent += bytesSent;

    // Watchdog timer releases in-flight lock automatically if ESP32 drops an ACK
    this._clearAckWatchdog();
    this._ackWatchdogTimer = setTimeout(() => {
      this._ackWatchdogTimer = null;
      if (this._inFlightFrameId === frameId) {
        this._stats.ackTimeouts++;
        this._inFlightFrameId = null;
        this._inFlightSentAt = 0;
        this._emitStats();
      }
    }, this.ackTimeoutMs);

    this._emitStats();
    return {
      sent: true,
      frameId,
      stripCount: packets.length,
      bytesSent
    };
  }

  getStats() {
    return {
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      botModeActive: this._botModeSent,
      inFlightFrameId: this._inFlightFrameId,
      maxFps: this.maxFps,
      stripHeight: this.stripHeight,
      ...this._stats
    };
  }

  destroy() {
    this.stop();
    this.detachLifecycleHooks();
    this._offscreenCanvas = null;
    this._offscreenCtx = null;
    this.transport = null;
    this._sourceCanvas = null;
  }
}
