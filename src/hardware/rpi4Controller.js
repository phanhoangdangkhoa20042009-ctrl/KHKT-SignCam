/**
 * Raspberry Pi 4 Model B (4GB) + Camera OV5647 Edge Controller
 * - Kết nối WebSocket điều khiển & PULL JPEG cổng :81 (`/ws`) và HTTP REST/MJPEG cổng :80
 * - Đồng bộ trực tiếp với CSDL SQLite trên RPi4B qua `EdgeDatabaseClient`
 * - Bảo toàn 100% tương thích ngược với `ESP32Controller` và hệ thống kiểm thử hiện có
 */
import {
  ESP32Controller,
  ESP32Status,
  isAllowedEsp32Host,
  esp32,
} from './esp32Controller.js';
import { defaultEdgeDbClient, normalizeLocalEdgeHttpBase } from '../data/edgeDatabaseClient.js';

export const Rpi4EdgeStatus = ESP32Status;
export const isAllowedRpi4Host = isAllowedEsp32Host;

export class Rpi4EdgeController extends ESP32Controller {
  constructor(options = {}) {
    super();
    this.boardModel = 'Raspberry Pi 4 Model B (4GB RAM)';
    this.cameraSensor = 'OV5647 (5MP MIPI CSI-2)';
    this.defaultMdnsHost = 'signcam.local';
    this.defaultHttpPort = Number(options.httpPort || 80);
    this.defaultWsPort = Number(options.wsPort || 81);
    this.edgeDbClient = options.edgeDbClient || defaultEdgeDbClient;
  }

  buildWsUrl(host) {
    const cleanHost = typeof host === 'string' ? host.trim() : '';
    if (!isAllowedRpi4Host(cleanHost)) {
      throw new Error(`Địa chỉ RPi4B không hợp lệ hoặc ngoài mạng cục bộ: ${host}`);
    }
    return `ws://${cleanHost}:${this.defaultWsPort}/ws`;
  }

  buildHttpUrl(host, path = '/status') {
    const cleanHost = typeof host === 'string' ? host.trim() : '';
    const hostWithPort = this.defaultHttpPort && this.defaultHttpPort !== 80
      ? `${cleanHost}:${this.defaultHttpPort}`
      : cleanHost;
    const base = normalizeLocalEdgeHttpBase(hostWithPort);
    const suffix = path.startsWith('/') ? path : `/${path}`;
    return `${base}${suffix}`;
  }

  async connect(ip) {
    const normalizedIp = typeof ip === 'string' ? ip.trim() : '';
    const wsUrl = this.buildWsUrl(normalizedIp);

    this._intentionalDisconnect = false;
    clearTimeout(this._reconnectTimer);
    this._reconnectTimer = null;
    this._clearConnectTimer();
    this._stopPing();

    if (this.ws) {
      this._detachSocket(this.ws);
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }

    this.deviceIp = normalizedIp;
    this.cameraStreamUrl = this.buildHttpUrl(normalizedIp, '/stream');
    this._setStatus(ESP32Status.CONNECTING);

    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (fn, value) => {
        if (settled) return;
        settled = true;
        this._clearConnectTimer();
        fn(value);
      };

      try {
        const ws = new WebSocket(wsUrl);
        this.ws = ws;

        ws.onopen = () => {
          this._setStatus(ESP32Status.CONNECTED);
          this._startPing();
          this._emit('connected', { ip: normalizedIp, board: this.boardModel, sensor: this.cameraSensor });
          settle(resolve, { ip: normalizedIp, streamUrl: this.cameraStreamUrl, wsUrl });
        };

        ws.onmessage = (e) => this._handleMessage(e.data);

        ws.onerror = () => {
          this._setStatus(ESP32Status.ERROR);
          settle(reject, new Error(`Không kết nối được RPi4B Edge tại ${wsUrl}`));
        };

        ws.onclose = () => {
          this._clearConnectTimer();
          this._stopPing();
          this._setStatus(ESP32Status.DISCONNECTED);
          this._emit('disconnected', {});
          if (!settled) {
            settle(reject, new Error(`Kết nối RPi4B Edge đã đóng tại ${wsUrl}`));
          }
          if (!this._intentionalDisconnect) {
            this._scheduleReconnect();
          }
        };

        this._connectTimer = setTimeout(() => {
          this._connectTimer = null;
          if (!settled && this.status === ESP32Status.CONNECTING) {
            this._detachSocket(ws);
            try {
              ws.close();
            } catch (_) {}
            if (this.ws === ws) this.ws = null;
            this._setStatus(ESP32Status.ERROR);
            settle(reject, new Error('Timeout kết nối RPi4B Edge'));
          }
        }, 5000);
      } catch (err) {
        this._setStatus(ESP32Status.ERROR);
        settle(reject, err);
      }
    });
  }

  getSnapshotUrl() {
    const target = this.deviceIp || '192.168.4.1';
    return this.buildHttpUrl(target, '/snap');
  }

  async fetchDeviceProfile(host = this.deviceIp || '192.168.4.1') {
    return this.edgeDbClient.getDeviceConfig(host);
  }

  async updateDeviceProfile(patch, host = this.deviceIp || '192.168.4.1') {
    return this.edgeDbClient.updateDeviceConfig(host, patch);
  }

  async syncSignDatabase(datasetStore, host = this.deviceIp || '192.168.4.1') {
    if (!datasetStore || typeof datasetStore.syncWithEdgeBackend !== 'function') {
      throw new Error('Cần truyền DatasetStore hợp lệ để đồng bộ với RPi4B.');
    }
    return datasetStore.syncWithEdgeBackend(host);
  }
}

export const rpi4Edge = new Rpi4EdgeController();

export { ESP32Controller, ESP32Status, isAllowedEsp32Host, esp32 };
