import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  TFT_BOT_WIDTH,
  TFT_BOT_HEIGHT,
  TFT_FRAME_BYTES,
  TFT_PACKET_MAGIC_0,
  TFT_PACKET_MAGIC_1,
  TFT_PACKET_HEADER_BYTES,
  TFT_FLAG_FINAL_STRIP,
  TFT_DEFAULT_STRIP_HEIGHT,
  encodeRgbaToRgb565Le,
  buildStripPackets,
  computeFrameDiffRatio,
  parseBotAckMessage,
  TftAvatarStreamer
} from '@/hardware/tftAvatarStreamer.js';

function createSolidRgba(width, height, r, g, b, a = 255) {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = a;
  }
  return buf;
}

function createMockOffscreenFactory(rgbaProvider) {
  const drawCalls = [];
  const fillRectCalls = [];
  const factory = (w, h) => {
    const ctx = {
      fillStyle: '',
      imageSmoothingEnabled: false,
      fillRect: vi.fn((x, y, rw, rh) => {
        fillRectCalls.push({ fillStyle: ctx.fillStyle, x, y, rw, rh });
      }),
      drawImage: vi.fn((...args) => {
        drawCalls.push(args);
      }),
      getImageData: vi.fn((_x, _y, iw, ih) => ({
        width: iw,
        height: ih,
        data: rgbaProvider(iw, ih)
      }))
    };
    return {
      width: w,
      height: h,
      getContext: vi.fn(() => ctx),
      _ctx: ctx
    };
  };
  return { factory, drawCalls, fillRectCalls };
}

function createMockTransport(initialConnected = true) {
  let connected = initialConnected;
  const textMessages = [];
  const binaryPackets = [];
  return {
    sendText: vi.fn((msg) => {
      textMessages.push(msg);
      return true;
    }),
    sendBinary: vi.fn((pkt) => {
      binaryPackets.push(pkt);
      return true;
    }),
    isConnected: vi.fn(() => connected),
    setConnected: (next) => {
      connected = Boolean(next);
    },
    textMessages,
    binaryPackets
  };
}

describe('tftAvatarStreamer — pure protocol & encoding functions', () => {
  it('encodes exact RGB565 Little-Endian values for Red, Green, Blue, White, and Black', () => {
    // 5 pixels in a 5x1 buffer: R, G, B, White, Black
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255,       // Red   -> 0xF800 -> LE [0x00, 0xF8]
      0, 255, 0, 255,       // Green -> 0x07E0 -> LE [0xE0, 0x07]
      0, 0, 255, 255,       // Blue  -> 0x001F -> LE [0x1F, 0x00]
      255, 255, 255, 255,   // White -> 0xFFFF -> LE [0xFF, 0xFF]
      0, 0, 0, 255          // Black -> 0x0000 -> LE [0x00, 0x00]
    ]);

    const encoded = encodeRgbaToRgb565Le(rgba, 5, 1);
    expect(encoded).toBeInstanceOf(Uint8Array);
    expect(Array.from(encoded)).toEqual([
      0x00, 0xf8,
      0xe0, 0x07,
      0x1f, 0x00,
      0xff, 0xff,
      0x00, 0x00
    ]);
  });

  it('keys near-black and transparent background pixels to pure #000000 while keeping foreground vivid', () => {
    const rgba = new Uint8ClampedArray([
      10, 12, 10, 255,    // Dark bg below bgKeyLuma -> 0x0000
      200, 200, 200, 0,   // Transparent pixel -> 0x0000
      240, 200, 100, 255  // Bright foreground robot pixel -> non-zero
    ]);

    const encoded = encodeRgbaToRgb565Le(rgba, 3, 1, { bgKeyLuma: 20, contrastGain: 1.15 });
    expect(encoded[0]).toBe(0x00);
    expect(encoded[1]).toBe(0x00);
    expect(encoded[2]).toBe(0x00);
    expect(encoded[3]).toBe(0x00);
    const fgVal = encoded[4] | (encoded[5] << 8);
    expect(fgVal).toBeGreaterThan(0);
  });

  it('builds 7 framed strip packets (14 rows x 3,592 B) matching ESP32 firmware header spec', () => {
    const rgba = createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 0, 255, 0, 255);
    const rgb565 = encodeRgbaToRgb565Le(rgba, TFT_BOT_WIDTH, TFT_BOT_HEIGHT);
    expect(rgb565.byteLength).toBe(TFT_FRAME_BYTES);

    const frameId = 42;
    const packets = buildStripPackets(rgb565, frameId);

    expect(TFT_DEFAULT_STRIP_HEIGHT).toBe(14);
    expect(packets).toHaveLength(7);

    const expectedPayload = TFT_BOT_WIDTH * 14 * 2; // 3,584 bytes
    const expectedPacketLen = TFT_PACKET_HEADER_BYTES + expectedPayload; // 3,592 bytes

    packets.forEach((pkt, idx) => {
      expect(pkt.byteLength).toBe(expectedPacketLen);
      expect(pkt.byteLength).toBeLessThan(15360); // strictly under default WS max data size

      expect(pkt[0]).toBe(TFT_PACKET_MAGIC_0); // 0x53 'S'
      expect(pkt[1]).toBe(TFT_PACKET_MAGIC_1); // 0x43 'C'
      expect(pkt[2]).toBe(frameId);
      expect(pkt[3]).toBe(idx * 14); // y0: 0, 14, 28, 42, 56, 70, 84
      expect(pkt[4]).toBe(14); // stripHeight
      expect(pkt[5]).toBe(idx === 6 ? TFT_FLAG_FINAL_STRIP : 0x00);

      const payloadBytes = pkt[6] | (pkt[7] << 8);
      expect(payloadBytes).toBe(expectedPayload);
      expect(pkt.byteLength).toBe(8 + payloadBytes);

      // Verify first and last pixel of strip payload are pure green (0x07E0 LE -> 0xE0, 0x07)
      expect(pkt[8]).toBe(0xe0);
      expect(pkt[9]).toBe(0x07);
      expect(pkt[pkt.byteLength - 2]).toBe(0xe0);
      expect(pkt[pkt.byteLength - 1]).toBe(0x07);
    });
  });

  it('handles non-divisible stripHeight cleanly (e.g. 25 -> 25, 25, 25, 23 rows)', () => {
    const rgb565 = new Uint8Array(TFT_FRAME_BYTES);
    const packets = buildStripPackets(rgb565, 260, { stripHeight: 25 });

    expect(packets).toHaveLength(4);
    expect(packets.map((p) => p[2])).toEqual([4, 4, 4, 4]); // 260 & 0xFF === 4
    expect(packets.map((p) => p[3])).toEqual([0, 25, 50, 75]);
    expect(packets.map((p) => p[4])).toEqual([25, 25, 25, 23]);
    expect(packets.map((p) => p[5])).toEqual([0, 0, 0, 1]);
    expect(packets[3][6] | (packets[3][7] << 8)).toBe(TFT_BOT_WIDTH * 23 * 2);
  });

  it('computes frame diff ratio accurately for idle skip vs motion frames', () => {
    const frameA = encodeRgbaToRgb565Le(createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 16, 32, 64));
    const frameSame = new Uint8Array(frameA);
    const frameDiff = encodeRgbaToRgb565Le(createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 240, 240, 240));

    expect(computeFrameDiffRatio(frameA, frameSame)).toBe(0);
    expect(computeFrameDiffRatio(frameA, frameDiff)).toBe(1);
    expect(computeFrameDiffRatio(null, frameA)).toBe(1);
  });

  it('parses valid bot:ack:<frameId> messages and rejects unrelated strings', () => {
    expect(parseBotAckMessage('bot:ack:0')).toBe(0);
    expect(parseBotAckMessage('bot:ack:255')).toBe(255);
    expect(parseBotAckMessage('  bot:ack:19 \n')).toBe(19);
    expect(parseBotAckMessage('bot:ack:256')).toBeNull();
    expect(parseBotAckMessage('bot:ack:-1')).toBeNull();
    expect(parseBotAckMessage('status:botmode_on')).toBeNull();
    expect(parseBotAckMessage(null)).toBeNull();
  });
});

describe('TftAvatarStreamer — single-WS reuse, backpressure, idle skip, and lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends botmode:on on start(), draws cropped high-contrast canvas, and sends botmode:off on stop()', () => {
    const transport = createMockTransport(true);
    const rgba = createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 220, 180, 120);
    const { factory, drawCalls, fillRectCalls } = createMockOffscreenFactory(() => rgba);
    const sourceCanvas = { width: 400, height: 300 };

    const streamer = new TftAvatarStreamer({
      transport,
      sourceCanvas,
      createOffscreenCanvas: factory,
      maxFps: 5
    });

    streamer.start();
    expect(transport.textMessages).toEqual(['botmode:on']);
    expect(streamer.getStats().isRunning).toBe(true);

    const res = streamer.captureAndSendFrame();
    expect(res.sent).toBe(true);
    expect(res.frameId).toBe(0);
    expect(res.stripCount).toBe(7);
    expect(res.bytesSent).toBe(7 * 3592);
    expect(transport.binaryPackets).toHaveLength(7);

    // Offscreen canvas filled with pure #000000 before cropped drawImage
    expect(fillRectCalls[0]).toEqual({ fillStyle: '#000000', x: 0, y: 0, rw: 128, rh: 98 });
    expect(drawCalls).toHaveLength(1);
    const [, sx, sy, sw, sh] = drawCalls[0];
    expect(sx).toBe(50);  // 400 * 0.125
    expect(sy).toBe(0);   // 300 * 0.0
    expect(sw).toBe(300); // 400 * 0.75
    expect(sh).toBe(246); // 300 * 0.82

    streamer.stop();
    expect(transport.textMessages).toEqual(['botmode:on', 'botmode:off']);
    expect(streamer.getStats().isRunning).toBe(false);
    expect(streamer.getStats().inFlightFrameId).toBeNull();
  });

  it('enforces strict drop-stale backpressure (1 frame in flight) and paces via bot:ack:<frameId>', () => {
    let clockMs = 1000;
    const transport = createMockTransport(true);
    let colorStep = 0;
    const { factory } = createMockOffscreenFactory(() => {
      const c = (colorStep * 60 + 40) & 0xff;
      colorStep++;
      return createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, c, 200, 100);
    });

    const streamer = new TftAvatarStreamer({
      transport,
      sourceCanvas: { width: 320, height: 240 },
      createOffscreenCanvas: factory,
      now: () => clockMs,
      ackTimeoutMs: 600
    });

    streamer.start();

    // Frame 0 transmits immediately
    const r0 = streamer.captureAndSendFrame();
    expect(r0.sent).toBe(true);
    expect(r0.frameId).toBe(0);
    expect(transport.binaryPackets).toHaveLength(7);

    // While waiting for bot:ack:0, new frames are strictly dropped (never queued!)
    clockMs = 1150;
    const dropped1 = streamer.captureAndSendFrame();
    const dropped2 = streamer.captureAndSendFrame();
    expect(dropped1).toEqual({ sent: false, reason: 'backpressure' });
    expect(dropped2).toEqual({ sent: false, reason: 'backpressure' });
    expect(transport.binaryPackets).toHaveLength(7);
    expect(streamer.getStats().droppedBackpressure).toBe(2);

    // Receiving bot:ack:0 clears in-flight lock and records RTT
    clockMs = 1185;
    const ack = streamer.handleWsText('bot:ack:0');
    expect(ack).toEqual({ handled: true, type: 'ack', frameId: 0, rttMs: 185 });
    expect(streamer.getStats().acksReceived).toBe(1);
    expect(streamer.getStats().lastRttMs).toBe(185);
    expect(streamer.getStats().inFlightFrameId).toBeNull();

    // Now frame 1 sends cleanly
    clockMs = 1200;
    const r1 = streamer.captureAndSendFrame();
    expect(r1.sent).toBe(true);
    expect(r1.frameId).toBe(1);
    expect(transport.binaryPackets).toHaveLength(14);
    expect(transport.binaryPackets[7][2]).toBe(1);

    streamer.stop();
  });

  it('recovers automatically after 600ms ACK timeout when an ACK is lost', () => {
    let clockMs = 2000;
    const transport = createMockTransport(true);
    let toggle = false;
    const { factory } = createMockOffscreenFactory(() => {
      toggle = !toggle;
      return toggle
        ? createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 255, 80, 80)
        : createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 80, 255, 80);
    });

    const streamer = new TftAvatarStreamer({
      transport,
      sourceCanvas: { width: 256, height: 256 },
      createOffscreenCanvas: factory,
      now: () => clockMs,
      maxFps: 1,
      ackTimeoutMs: 600
    });

    streamer.start();
    expect(streamer.captureAndSendFrame().sent).toBe(true);
    expect(streamer.getStats().inFlightFrameId).toBe(0);

    // Advance past 600ms watchdog timeout without ACK (before 1000ms loop tick)
    clockMs = 2650;
    vi.advanceTimersByTime(650);
    expect(streamer.getStats().ackTimeouts).toBe(1);
    expect(streamer.getStats().inFlightFrameId).toBeNull();

    // Next frame transmits normally
    const r1 = streamer.captureAndSendFrame();
    expect(r1.sent).toBe(true);
    expect(r1.frameId).toBe(1);

    streamer.stop();
  });

  it('skips sending unchanged static frames to save WiFi bandwidth for ESP32 camera', () => {
    let currentRgba = createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 100, 180, 220);
    const transport = createMockTransport(true);
    const { factory } = createMockOffscreenFactory(() => currentRgba);

    const streamer = new TftAvatarStreamer({
      transport,
      sourceCanvas: { width: 256, height: 256 },
      createOffscreenCanvas: factory
    });

    streamer.start();

    // First frame sends
    const r0 = streamer.captureAndSendFrame();
    expect(r0.sent).toBe(true);
    streamer.handleWsText('bot:ack:0');

    // Identical second frame is skipped as idle
    const rIdle = streamer.captureAndSendFrame();
    expect(rIdle.sent).toBe(false);
    expect(rIdle.reason).toBe('idle');
    expect(rIdle.diffRatio).toBe(0);
    expect(streamer.getStats().skippedIdle).toBe(1);
    expect(transport.binaryPackets).toHaveLength(7);

    // Changed robot pose transmits immediately
    currentRgba = createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 240, 60, 60);
    const rMove = streamer.captureAndSendFrame();
    expect(rMove.sent).toBe(true);
    expect(rMove.frameId).toBe(1);
    expect(transport.binaryPackets).toHaveLength(14);

    streamer.stop();
  });

  it('pauses and resumes cleanly via visibilitychange and Android signcam:app-lifecycle hooks', () => {
    const transport = createMockTransport(true);
    const rgba = createSolidRgba(TFT_BOT_WIDTH, TFT_BOT_HEIGHT, 200, 200, 200);
    const { factory } = createMockOffscreenFactory(() => rgba);

    const docListeners = new Map();
    const winListeners = new Map();
    const mockDoc = {
      hidden: false,
      addEventListener: vi.fn((ev, fn) => docListeners.set(ev, fn)),
      removeEventListener: vi.fn((ev) => docListeners.delete(ev))
    };
    const mockWin = {
      addEventListener: vi.fn((ev, fn) => winListeners.set(ev, fn)),
      removeEventListener: vi.fn((ev) => winListeners.delete(ev))
    };

    const streamer = new TftAvatarStreamer({
      transport,
      sourceCanvas: { width: 256, height: 256 },
      createOffscreenCanvas: factory,
      maxFps: 5
    });

    streamer.attachLifecycleHooks(mockDoc, mockWin);
    streamer.start();

    // Hide tab -> pauses streaming
    mockDoc.hidden = true;
    docListeners.get('visibilitychange')();
    expect(streamer.getStats().isPaused).toBe(true);
    expect(streamer.captureAndSendFrame()).toEqual({ sent: false, reason: 'stopped' });

    // Show tab -> resumes streaming
    mockDoc.hidden = false;
    docListeners.get('visibilitychange')();
    expect(streamer.getStats().isPaused).toBe(false);

    // Android lifecycle pause/resume
    winListeners.get('signcam:app-lifecycle')({ detail: { state: 'pause' } });
    expect(streamer.getStats().isPaused).toBe(true);
    winListeners.get('signcam:app-lifecycle')({ detail: { state: 'resume' } });
    expect(streamer.getStats().isPaused).toBe(false);

    streamer.destroy();
    expect(docListeners.size).toBe(0);
    expect(winListeners.size).toBe(0);
  });
});
