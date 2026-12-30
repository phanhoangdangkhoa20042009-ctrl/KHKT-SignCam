/**
 * Raspberry Pi 4 Model B (4GB) + Camera OV5647 Edge Controller
 * - Điều khiển thiết bị biên SignCam qua WebSocket (:81 `/ws`) và HTTP REST/MJPEG (:80)
 * - Đồng bộ trực tiếp với CSDL SQLite trên RPi4B qua `EdgeDatabaseClient`
 * - Hoạt động trên Web browser + Android app (Capacitor)
 */
import { defaultEdgeDbClient, normalizeLocalEdgeHttpBase } from '../data/edgeDatabaseClient.js';

export const Rpi4EdgeStatus = {
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  ERROR: 'error'
};

const SCAN_MAX_CONCURRENCY = 16;

export const DEFAULT_DISCOVERY_CANDIDATES = [
  'signcam.local',
  '192.168.4.1',
  'localhost:8080',
  '127.0.0.1:8080',
];

function _isValidIpv4Octets(parts) {
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (part.length > 1 && part.startsWith('0')) return false;
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

/**
 * Kiểm tra host/IP thiết bị biên RPi4B có thuộc mạng cục bộ hợp lệ hay không:
 * - Loopback: localhost, 127.0.0.0/8, ::1
 * - RFC1918 private IPv4: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
 * - mDNS cục bộ: *.local (vd: signcam.local)
 * @param {string} rawHost
 * @returns {boolean}
 */
export function isAllowedRpi4Host(rawHost) {
  if (typeof rawHost !== 'string') return false;
  const host = rawHost.trim().toLowerCase();
  if (!host || host.length > 253 || /[\s/@?#\\]/.test(host)) return false;

  if (host === 'localhost' || host === '::1' || host === '[::1]') {
    return true;
  }

  if (/^[\d.]+$/.test(host)) {
    const parts = host.split('.');
    if (!_isValidIpv4Octets(parts)) return false;
    const [a, b] = parts.map(Number);
    if (a === 127) return true;
    if (a === 10) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    return false;
  }

  if (host.endsWith('.local')) {
    const labels = host.split('.');
    if (labels.length < 2) return false;
    return labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
  }

  return false;
}

function _isAllowedScanBaseIp(baseIp) {
  if (typeof baseIp !== 'string') return false;
  const trimmed = baseIp.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;
  return isAllowedRpi4Host(`${trimmed}.1`);
}

export class Rpi4EdgeController {
  constructor(options = {}) {
    this.boardModel = 'Raspberry Pi 4 Model B (4GB RAM)';
    this.cameraSensor = 'OV5647 (5MP MIPI CSI-2)';
    this.defaultMdnsHost = 'signcam.local';
    this.defaultHttpPort = Number(options.httpPort || 80);
    this.defaultWsPort = Number(options.wsPort || 81);
    this._edgeDbClient = options.edgeDbClient || null;

    this.ws = null;
    this.deviceIp = null;
    this.status = Rpi4EdgeStatus.DISCONNECTED;
    this.cameraStreamUrl = null;
    this._listeners = {};
    this._reconnectTimer = null;
    this._pingTimer = null;
    this._connectTimer = null;
    this._healthPollTimer = null;
    this._lastHardwareHealth = null;
    this._intentionalDisconnect = false;
  }

  get edgeDbClient() {
    return this._edgeDbClient || defaultEdgeDbClient;
  }

  set edgeDbClient(client) {
    this._edgeDbClient = client || null;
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
    let wsUrl;
    try {
      wsUrl = this.buildWsUrl(normalizedIp);
    } catch (err) {
      this._setStatus(Rpi4EdgeStatus.ERROR);
      throw err;
    }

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
    this._setStatus(Rpi4EdgeStatus.CONNECTING);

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
          this._setStatus(Rpi4EdgeStatus.CONNECTED);
          this._startPing();
          this._emit('connected', { ip: normalizedIp, board: this.boardModel, sensor: this.cameraSensor });
          settle(resolve, { ip: normalizedIp, streamUrl: this.cameraStreamUrl, wsUrl });
        };

        ws.onmessage = (e) => this._handleMessage(e.data);

        ws.onerror = () => {
          this._setStatus(Rpi4EdgeStatus.ERROR);
          settle(reject, new Error(`Không kết nối được RPi4B Edge tại ${wsUrl}`));
        };

        ws.onclose = () => {
          this._clearConnectTimer();
          this._stopPing();
          this._setStatus(Rpi4EdgeStatus.DISCONNECTED);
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
          if (!settled && this.status === Rpi4EdgeStatus.CONNECTING) {
            this._detachSocket(ws);
            try {
              ws.close();
            } catch (_) {}
            if (this.ws === ws) this.ws = null;
            this._setStatus(Rpi4EdgeStatus.ERROR);
            settle(reject, new Error('Timeout kết nối RPi4B Edge'));
          }
        }, 5000);
      } catch (err) {
        this._setStatus(Rpi4EdgeStatus.ERROR);
        settle(reject, err);
      }
    });
  }

  disconnect() {
    this._intentionalDisconnect = true;
    clearTimeout(this._reconnectTimer);
    this._reconnectTimer = null;
    this._clearConnectTimer();
    this._stopPing();
    this.stopHardwareHealthPolling();
    if (this.ws) {
      this._detachSocket(this.ws);
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
    this._setStatus(Rpi4EdgeStatus.DISCONNECTED);
  }

  setLed(on) {
    this._send({ cmd: 'led', value: on ? 1 : 0 });
  }

  setCameraResolution(res) {
    this._send({ cmd: 'cam_res', value: res });
  }

  setCameraQuality(quality) {
    this._send({ cmd: 'cam_quality', value: Math.max(30, Math.min(95, Number(quality) || 75)) });
  }

  requestStatus() {
    this._send({ cmd: 'status' });
  }

  reboot() {
    this._send({ cmd: 'reboot' });
  }

  getStreamUrl() {
    return this.cameraStreamUrl;
  }

  getSnapshotUrl() {
    const target = this.deviceIp || '192.168.4.1';
    return this.buildHttpUrl(target, '/snap');
  }

  async fetchDeviceProfile(host = this.deviceIp || '192.168.4.1') {
    return this.edgeDbClient.getDeviceConfig(host);
  }

  async fetchHardwareHealth(host = this.deviceIp || this.defaultMdnsHost, options = {}) {
    const report = await this.edgeDbClient.getHardwareHealth(host, options);
    this._lastHardwareHealth = report;
    this._emit('hardware_health', report);
    return report;
  }

  startHardwareHealthPolling(intervalMs = 5000, host = null) {
    this.stopHardwareHealthPolling();
    const targetHost = host || this.deviceIp || this.defaultMdnsHost;
    const poll = () => {
      this.fetchHardwareHealth(targetHost).catch(() => {});
    };
    poll();
    const safeInterval = Math.max(1000, Number(intervalMs) || 5000);
    this._healthPollTimer = setInterval(poll, safeInterval);
  }

  stopHardwareHealthPolling() {
    if (this._healthPollTimer !== null) {
      clearInterval(this._healthPollTimer);
      this._healthPollTimer = null;
    }
  }

  async autoDiscover(options = {}) {
    const discovered = await Rpi4EdgeController.discoverEdgeDevice({
      fetchImpl: this.edgeDbClient?.fetchImpl,
      ...options,
    });
    if (discovered) {
      this._emit('discovered', discovered);
    }
    return discovered;
  }

  static async discoverEdgeDevice(options = {}) {
    const candidates = Array.isArray(options.candidates) && options.candidates.length > 0
      ? options.candidates
      : DEFAULT_DISCOVERY_CANDIDATES;
    const timeoutMs = Math.max(200, Number(options.timeoutMs) || 1200);
    const fetchFn = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (typeof fetchFn !== 'function') {
      return null;
    }

    for (const candidate of candidates) {
      let baseUrl;
      try {
        baseUrl = normalizeLocalEdgeHttpBase(candidate);
      } catch {
        continue;
      }
      const init = {};
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        init.signal = AbortSignal.timeout(timeoutMs);
      }
      try {
        const idRes = await fetchFn(`${baseUrl}/signcam_id`, init);
        if (!idRes.ok) continue;
        const idData = await idRes.json();
        if (idData?.device !== 'SignCam') continue;

        let health = null;
        if (options.includeHealth !== false) {
          try {
            const hRes = await fetchFn(`${baseUrl}/api/health/hardware`, init);
            if (hRes.ok) health = await hRes.json();
          } catch {
            // Hardware health endpoint optional during quick discovery
          }
        }
        return {
          host: candidate,
          baseUrl,
          name: idData.name || 'SignCam RPi4B OV5647',
          version: idData.version || '',
          sensor: idData.sensor || 'ov5647',
          wsPort: Number(idData.ws_port || 81),
          health,
        };
      } catch {
        // Candidate unreachable; try next candidate
      }
    }
    return null;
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

  static async scanNetwork(baseIp = '192.168.1', options = {}) {
    if (!_isAllowedScanBaseIp(baseIp)) {
      throw new Error(`Dải IP quét mạng cục bộ không hợp lệ: ${baseIp}`);
    }

    const found = [];
    const maxConcurrency = Math.max(
      1,
      Math.min(SCAN_MAX_CONCURRENCY, Number(options.concurrency) || SCAN_MAX_CONCURRENCY)
    );
    const totalHosts = 254;
    let nextHost = 1;

    const worker = async () => {
      while (nextHost <= totalHosts) {
        const hostId = nextHost++;
        const ip = `${baseIp.trim()}.${hostId}`;
        try {
          const r = await fetch(`http://${ip}/signcam_id`, { signal: AbortSignal.timeout(500) });
          const data = await r.json();
          if (data?.device === 'SignCam') {
            found.push({ ip, name: data.name, version: data.version });
          }
        } catch {
          // Bỏ qua lỗi timeout hoặc host không phản hồi
        }
      }
    };

    const workers = [];
    for (let i = 0; i < Math.min(maxConcurrency, totalHosts); i++) {
      workers.push(worker());
    }
    await Promise.allSettled(workers);
    return found;
  }

  on(event, cb) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(cb);
    return () => this.off(event, cb);
  }

  off(event, cb) {
    this._listeners[event] = (this._listeners[event] || []).filter((f) => f !== cb);
  }

  _send(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  _handleMessage(raw) {
    try {
      const msg = JSON.parse(raw);
      this._emit(msg.type || 'message', msg);
      if (msg.type === 'status') this._emit('status_update', msg);
      if (msg.type === 'sign_detected') this._emit('sign_detected', msg);
    } catch {
      this._emit('raw', raw);
    }
  }

  _emit(event, data) {
    (this._listeners[event] || []).forEach((cb) => cb(data));
    (this._listeners['*'] || []).forEach((cb) => cb({ event, data }));
  }

  _setStatus(s) {
    this.status = s;
    this._emit('status_change', { status: s });
  }

  _detachSocket(ws) {
    if (!ws) return;
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
  }

  _clearConnectTimer() {
    if (this._connectTimer !== null) {
      clearTimeout(this._connectTimer);
      this._connectTimer = null;
    }
  }

  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      this._send({ cmd: 'ping' });
    }, 5000);
  }

  _stopPing() {
    if (this._pingTimer !== null) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  _scheduleReconnect() {
    if (this._intentionalDisconnect || !this.deviceIp) return;
    clearTimeout(this._reconnectTimer);
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (this._intentionalDisconnect || !this.deviceIp) return;
      this.connect(this.deviceIp).catch(() => {});
    }, 3000);
  }
}

export const rpi4Edge = new Rpi4EdgeController();
