import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  Rpi4EdgeController,
  DEFAULT_DISCOVERY_CANDIDATES,
} from '../../../src/hardware/rpi4Controller.js';
import {
  EdgeDatabaseClient,
  SignCamLocalDB,
} from '../../../src/data/edgeDatabaseClient.js';

const MOCK_HEALTH_PAYLOAD = {
  ok: true,
  overall_status: 'ok',
  uptime_sec: 42.5,
  subsystems: {
    camera: { status: 'ok', resolution: '640x480', sensor: 'ov5647' },
    display: { status: 'ok', model: 'ST7735 1.44 128x128 SPI0' },
    microphone: { status: 'degraded', rms: 0.0, model: 'INMP441 I2S MEMS' },
    speaker: { status: 'ok', volume: 0.3, model: 'MAX98357A I2S Amp' },
    database: { status: 'ok', journal_mode: 'wal', lessons_count: 24 },
  },
  pinout_safety: {
    camera_ov5647: { forbid_1080p_crop: true },
    mic_inmp441: { sd_bcm: 20, vdd_rail: '3.3V (Pin 17) — NEVER 5V' },
  },
};

describe('Track A: RPi4B Plug-and-Play Auto-Discovery, Hardware Health & Polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('auto-discovers signcam.local -> 192.168.4.1 -> localhost fallback in priority order', async () => {
    expect(DEFAULT_DISCOVERY_CANDIDATES[0]).toBe('signcam.local');
    expect(DEFAULT_DISCOVERY_CANDIDATES[1]).toBe('192.168.4.1');

    const triedUrls = [];
    const mockFetch = vi.fn(async (url) => {
      const s = String(url);
      triedUrls.push(s);
      if (s.startsWith('http://signcam.local')) {
        throw new Error('mDNS unreachable');
      }
      if (s === 'http://192.168.4.1/signcam_id') {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              device: 'SignCam',
              name: 'SignCam RPi4B OV5647',
              sensor: 'ov5647',
              version: '2026-12-RPI4-OV5647',
              ws_port: 81,
            };
          },
        };
      }
      if (s === 'http://192.168.4.1/api/health/hardware') {
        return {
          ok: true,
          status: 200,
          async json() {
            return MOCK_HEALTH_PAYLOAD;
          },
        };
      }
      return { ok: false, status: 404, async json() { return {}; } };
    });

    const localDb = new SignCamLocalDB({ forceMemoryFallback: true });
    const edgeDbClient = new EdgeDatabaseClient({ localDb, fetchImpl: mockFetch });
    const ctrl = new Rpi4EdgeController({ edgeDbClient });

    const discovered = await ctrl.autoDiscover();
    expect(discovered).not.toBeNull();
    expect(discovered.host).toBe('192.168.4.1');
    expect(discovered.sensor).toBe('ov5647');
    expect(discovered.health?.overall_status).toBe('ok');
    expect(triedUrls[0]).toBe('http://signcam.local/signcam_id');
    expect(triedUrls[1]).toBe('http://192.168.4.1/signcam_id');
  });

  it('falls back to localhost dev server and blocks external hosts during discovery', async () => {
    const mockFetch = vi.fn(async (url) => {
      const s = String(url);
      if (s === 'http://localhost:8080/signcam_id') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { device: 'SignCam', name: 'Dev Mock Pi4', sensor: 'ov5647', ws_port: 81 };
          },
        };
      }
      throw new Error('unreachable');
    });

    const discovered = await Rpi4EdgeController.discoverEdgeDevice({
      candidates: ['evil.example.com', '8.8.8.8', 'localhost:8080'],
      fetchImpl: mockFetch,
      includeHealth: false,
    });

    expect(discovered).not.toBeNull();
    expect(discovered.host).toBe('localhost:8080');
    // Ensure external hosts were never fetched
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe('http://localhost:8080/signcam_id');
  });

  it('polls /api/health/hardware, emits hardware_health events, and stops cleanly on disconnect', async () => {
    const mockFetch = vi.fn(async (url) => {
      expect(String(url)).toBe('http://signcam.local/api/health/hardware');
      return {
        ok: true,
        status: 200,
        async json() {
          return MOCK_HEALTH_PAYLOAD;
        },
      };
    });

    const localDb = new SignCamLocalDB({ forceMemoryFallback: true });
    const edgeDbClient = new EdgeDatabaseClient({ localDb, fetchImpl: mockFetch });
    const ctrl = new Rpi4EdgeController({ edgeDbClient });

    const received = [];
    ctrl.on('hardware_health', (rep) => received.push(rep));

    ctrl.startHardwareHealthPolling(2000, 'signcam.local');
    await vi.advanceTimersByTimeAsync(0);
    expect(received).toHaveLength(1);
    expect(received[0].subsystems.database.lessons_count).toBe(24);

    await vi.advanceTimersByTimeAsync(2000);
    expect(received).toHaveLength(2);

    ctrl.disconnect();
    await vi.advanceTimersByTimeAsync(6000);
    expect(received).toHaveLength(2);
  });

  it('clamps RPi4B JPEG camera quality to 30..95 range', () => {
    const ctrl = new Rpi4EdgeController();
    const sent = [];
    ctrl._send = (obj) => sent.push(obj);

    ctrl.setCameraQuality(10);
    ctrl.setCameraQuality(75);
    ctrl.setCameraQuality(100);

    expect(sent).toEqual([
      { cmd: 'cam_quality', value: 30 },
      { cmd: 'cam_quality', value: 75 },
      { cmd: 'cam_quality', value: 95 },
    ]);
  });

  it('rejects external URLs in EdgeDatabaseClient.getHardwareHealth()', async () => {
    const client = new EdgeDatabaseClient({
      localDb: new SignCamLocalDB({ forceMemoryFallback: true }),
      fetchImpl: vi.fn(),
    });
    await expect(client.getHardwareHealth('https://malicious.example.com')).rejects.toThrow(
      /cục bộ|local/i
    );
  });

  it('renders all 5 per-peripheral hardware health badges safely in MobileControllerUI', async () => {
    const { MobileControllerUI } = await import('../../../src/ui/mobileControllerUI.js');
    const createdNodes = [];
    const makeEl = (tag) => {
      const node = {
        tagName: tag.toUpperCase(),
        style: {},
        dataset: {},
        className: '',
        textContent: '',
        children: [],
        appendChild(child) {
          this.children.push(child);
          return child;
        },
      };
      createdNodes.push(node);
      return node;
    };
    const panel = makeEl('div');
    const badges = makeEl('div');
    const prevDoc = globalThis.document;
    globalThis.document = {
      getElementById: (id) => (id === 'mc-hw-health' ? panel : id === 'mc-hw-badges' ? badges : null),
      createElement: (tag) => makeEl(tag),
      createTextNode: (text) => ({ nodeType: 3, textContent: text }),
    };
    try {
      const ui = Object.create(MobileControllerUI.prototype);
      ui._updateHardwareHealth(MOCK_HEALTH_PAYLOAD);
      expect(panel.style.display).toBe('block');
      expect(badges.children).toHaveLength(5);
      const bySub = Object.fromEntries(badges.children.map((row) => [row.dataset.subsystem, row]));
      expect(bySub.camera.dataset.status).toBe('ok');
      expect(bySub.microphone.dataset.status).toBe('degraded');
      expect(bySub.database.dataset.status).toBe('ok');
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
