import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  CameraManager,
  CameraSourceType,
  ESP32_IP_STORAGE_KEY,
  DEFAULT_ESP32_IP,
  DEFAULT_ESP32_WS_URL,
  normalizeEsp32WsUrl
} from '../src/camera/cameraManager.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    }
  };
}

function createMockElements() {
  const video = {
    style: { transform: '', opacity: '1', display: 'block' },
    readyState: 0,
    srcObject: null,
    play: async () => {}
  };
  const ctx = { drawImage: () => {} };
  const canvas = {
    width: 640,
    height: 480,
    style: { display: 'none' },
    getContext: () => ctx
  };
  return { video, canvas, ctx };
}

describe('CameraManager ESP32 Hotspot IP Support', () => {
  let originalLocalStorage;
  let originalWebSocket;

  beforeEach(() => {
    originalLocalStorage = globalThis.localStorage;
    originalWebSocket = globalThis.WebSocket;
    globalThis.localStorage = createMemoryStorage();
  });

  afterEach(() => {
    globalThis.localStorage = originalLocalStorage;
    globalThis.WebSocket = originalWebSocket;
  });

  describe('Exports & Constants', () => {
    it('exports expected constants and helper function', () => {
      expect(ESP32_IP_STORAGE_KEY).toBe('signcam_esp32_ip');
      expect(DEFAULT_ESP32_IP).toBe('192.168.4.1');
      expect(DEFAULT_ESP32_WS_URL).toBe('ws://192.168.4.1:81');
      expect(typeof normalizeEsp32WsUrl).toBe('function');
    });
  });

  describe('normalizeEsp32WsUrl', () => {
    it('normalizes plain IP, ip:port, ws://, wss://, and strips http:///https://', () => {
      expect(normalizeEsp32WsUrl('192.168.43.105')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('   192.168.43.105   ')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('192.168.43.105:81')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('192.168.43.105:8080')).toBe('ws://192.168.43.105:8080');
      expect(normalizeEsp32WsUrl('192.168.43.105:80')).toBe('ws://192.168.43.105:80');
      expect(normalizeEsp32WsUrl('ws://192.168.43.105:81')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('ws://192.168.43.105')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('WS://192.168.43.105:81/')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('ws://192.168.43.105:81/ws')).toBe('ws://192.168.43.105:81/ws');
      expect(normalizeEsp32WsUrl('wss://signcam.local')).toBe('wss://signcam.local');
      expect(normalizeEsp32WsUrl('wss://signcam.local:8443/stream')).toBe('wss://signcam.local:8443/stream');
      expect(normalizeEsp32WsUrl('http://192.168.43.105')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('https://192.168.43.105:81/')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('HTTP://192.168.43.105:8080/')).toBe('ws://192.168.43.105:8080');
      expect(normalizeEsp32WsUrl('192.168.43.105/')).toBe('ws://192.168.43.105:81');
      expect(normalizeEsp32WsUrl('signcam.local')).toBe('ws://signcam.local:81');
      expect(normalizeEsp32WsUrl('localhost')).toBe('ws://localhost:81');
    });

    it('rejects empty and invalid inputs safely by returning null', () => {
      expect(normalizeEsp32WsUrl('')).toBeNull();
      expect(normalizeEsp32WsUrl('   ')).toBeNull();
      expect(normalizeEsp32WsUrl(null)).toBeNull();
      expect(normalizeEsp32WsUrl(undefined)).toBeNull();
      expect(normalizeEsp32WsUrl(12345)).toBeNull();
      expect(normalizeEsp32WsUrl('http://')).toBeNull();
      expect(normalizeEsp32WsUrl('ws://')).toBeNull();
      expect(normalizeEsp32WsUrl('wss://')).toBeNull();
      expect(normalizeEsp32WsUrl('//192.168.43.105')).toBeNull();
      expect(normalizeEsp32WsUrl('ftp://192.168.43.105')).toBeNull();
      expect(normalizeEsp32WsUrl('javascript:alert(1)')).toBeNull();
      expect(normalizeEsp32WsUrl('192.168.43.999')).toBeNull();
      expect(normalizeEsp32WsUrl('192.168.43')).toBeNull();
      expect(normalizeEsp32WsUrl('12345')).toBeNull();
      expect(normalizeEsp32WsUrl('192.168.43.105:0')).toBeNull();
      expect(normalizeEsp32WsUrl('192.168.43.105:99999')).toBeNull();
      expect(normalizeEsp32WsUrl('192.168.43.105:abc')).toBeNull();
      expect(normalizeEsp32WsUrl('192.168.43.105:')).toBeNull();
      expect(normalizeEsp32WsUrl('192.168.43.105 bad')).toBeNull();
      expect(normalizeEsp32WsUrl('user:pass@192.168.43.105')).toBeNull();
    });
  });

  describe('CameraManager default & persistence', () => {
    it('defaults to 192.168.4.1 and ws://192.168.4.1:81 when localStorage is empty', () => {
      const { video, canvas } = createMockElements();
      const mgr = new CameraManager(video, canvas);

      expect(mgr.getEsp32Ip()).toBe('192.168.4.1');
      expect(mgr.getEsp32WsUrl()).toBe('ws://192.168.4.1:81');
      expect(mgr.espUrl).toBe('ws://192.168.4.1:81');
    });

    it('persists new Hotspot IP via setEsp32Ip and reloads it in new instances', () => {
      const { video, canvas } = createMockElements();
      const mgr1 = new CameraManager(video, canvas);

      const savedUrl = mgr1.setEsp32Ip('192.168.43.105');
      expect(savedUrl).toBe('ws://192.168.43.105:81');
      expect(localStorage.getItem(ESP32_IP_STORAGE_KEY)).toBe('192.168.43.105');
      expect(mgr1.espUrl).toBe('ws://192.168.43.105:81');
      expect(mgr1.getEsp32Ip()).toBe('192.168.43.105');
      expect(mgr1.getEsp32WsUrl()).toBe('ws://192.168.43.105:81');

      const mgr2 = new CameraManager(video, canvas);
      expect(mgr2.espUrl).toBe('ws://192.168.43.105:81');
      expect(mgr2.getEsp32Ip()).toBe('192.168.43.105');
      expect(mgr2.getEsp32WsUrl()).toBe('ws://192.168.43.105:81');
    });

    it('persists custom port and wss:// URL across instances', () => {
      const { video, canvas } = createMockElements();
      const mgr1 = new CameraManager(video, canvas);

      expect(mgr1.setEsp32Ip('  http://192.168.43.105:8080/  ')).toBe('ws://192.168.43.105:8080');
      const mgr2 = new CameraManager(video, canvas);
      expect(mgr2.getEsp32WsUrl()).toBe('ws://192.168.43.105:8080');
      expect(mgr2.getEsp32Ip()).toBe('192.168.43.105');

      expect(mgr2.setEsp32Ip('wss://signcam.local:8443/ws')).toBe('wss://signcam.local:8443/ws');
      const mgr3 = new CameraManager(video, canvas);
      expect(mgr3.getEsp32WsUrl()).toBe('wss://signcam.local:8443/ws');
      expect(mgr3.getEsp32Ip()).toBe('signcam.local');
    });

    it('rejects empty or invalid setEsp32Ip without corrupting saved IP', () => {
      const { video, canvas } = createMockElements();
      const mgr = new CameraManager(video, canvas);

      mgr.setEsp32Ip('192.168.43.105');
      expect(mgr.setEsp32Ip('')).toBeNull();
      expect(mgr.setEsp32Ip('   ')).toBeNull();
      expect(mgr.setEsp32Ip('invalid host!!')).toBeNull();
      expect(mgr.espUrl).toBe('ws://192.168.43.105:81');
      expect(localStorage.getItem(ESP32_IP_STORAGE_KEY)).toBe('192.168.43.105');
    });

    it('falls back safely to default when localStorage contains corrupted value', () => {
      localStorage.setItem(ESP32_IP_STORAGE_KEY, 'not a valid ip!!!');
      const { video, canvas } = createMockElements();
      const mgr = new CameraManager(video, canvas);

      expect(mgr.getEsp32Ip()).toBe('192.168.4.1');
      expect(mgr.getEsp32WsUrl()).toBe('ws://192.168.4.1:81');
    });

    it('resets back to default via resetEsp32Ip', () => {
      const { video, canvas } = createMockElements();
      const mgr = new CameraManager(video, canvas);

      mgr.setEsp32Ip('192.168.43.105');
      expect(mgr.resetEsp32Ip()).toBe('ws://192.168.4.1:81');
      expect(localStorage.getItem(ESP32_IP_STORAGE_KEY)).toBeNull();
      expect(mgr.getEsp32Ip()).toBe('192.168.4.1');
      expect(mgr.getEsp32WsUrl()).toBe('ws://192.168.4.1:81');
    });

    it('handles missing localStorage safely without throwing', () => {
      globalThis.localStorage = undefined;
      const { video, canvas } = createMockElements();
      const mgr = new CameraManager(video, canvas);

      expect(mgr.getEsp32Ip()).toBe('192.168.4.1');
      expect(mgr.setEsp32Ip('192.168.43.105')).toBe('ws://192.168.43.105:81');
      expect(mgr.getEsp32Ip()).toBe('192.168.43.105');
      expect(mgr.resetEsp32Ip()).toBe('ws://192.168.4.1:81');
    });
  });

  describe('Compatibility with existing CameraManager methods', () => {
    it('uses configured Hotspot IP when starting ESP32_IOT WebSocket stream and stops cleanly', async () => {
      const openedUrls = [];
      let sentMessages = [];
      let closed = false;

      class MockWebSocket {
        static OPEN = 1;
        constructor(url) {
          this.url = url;
          this.readyState = MockWebSocket.OPEN;
          openedUrls.push(url);
          queueMicrotask(() => {
            if (this.onopen) this.onopen();
          });
        }
        send(msg) {
          sentMessages.push(msg);
        }
        close() {
          closed = true;
          if (this.onclose) this.onclose();
        }
      }
      globalThis.WebSocket = MockWebSocket;

      const { video, canvas } = createMockElements();
      const mgr = new CameraManager(video, canvas);
      mgr.setEsp32Ip('192.168.43.105');

      const started = await mgr.start(CameraSourceType.ESP32_IOT);
      expect(started).toBe(true);
      expect(openedUrls).toEqual(['ws://192.168.43.105:81']);
      expect(sentMessages).toEqual(['f']);
      expect(mgr.isEspConnected).toBe(true);
      expect(mgr.getActiveCanvas()).toBe(canvas);

      mgr.stop();
      expect(closed).toBe(true);
      expect(mgr.isEspConnected).toBe(false);
    });

    it('keeps setEsp32Url working with normalization', () => {
      const { video, canvas } = createMockElements();
      const mgr = new CameraManager(video, canvas);

      expect(mgr.setEsp32Url('192.168.43.200')).toBe('ws://192.168.43.200:81');
      expect(mgr.getEsp32WsUrl()).toBe('ws://192.168.43.200:81');
      expect(mgr.setEsp32Url('bad url!!')).toBeNull();
      expect(mgr.getEsp32WsUrl()).toBe('ws://192.168.43.200:81');
    });
  });
});
