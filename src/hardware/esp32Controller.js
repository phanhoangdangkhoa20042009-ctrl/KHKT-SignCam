/**
 * ESP32 Device Controller
 * Điều khiển ESP32-S3 SignCam qua WebSocket (cùng WiFi)
 * Hoạt động trên: Web browser + Android app (Capacitor)
 */

export const ESP32Status = {
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  ERROR: 'error'
};

const SCAN_MAX_CONCURRENCY = 16;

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
 * Kiểm tra host/IP ESP32 có thuộc mạng cục bộ hợp lệ hay không:
 * - Loopback: localhost, 127.0.0.0/8, ::1
 * - RFC1918 private IPv4: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
 * - mDNS cục bộ: *.local
 * @param {string} rawHost
 * @returns {boolean}
 */
export function isAllowedEsp32Host(rawHost) {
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
  return isAllowedEsp32Host(`${trimmed}.1`);
}

export class ESP32Controller {
  constructor() {
    this.ws = null;
    this.deviceIp = null;
    this.status = ESP32Status.DISCONNECTED;
    this.cameraStreamUrl = null;
    this._listeners = {};
    this._reconnectTimer = null;
    this._pingTimer = null;
    this._connectTimer = null;
    this._intentionalDisconnect = false;
  }

  // ===================== KẾT NỐI =====================

  /**
   * Kết nối đến ESP32 qua IP (tự động tìm hoặc nhập tay)
   * @param {string} ip - Ví dụ: "192.168.1.105"
   */
  async connect(ip) {
    const normalizedIp = typeof ip === 'string' ? ip.trim() : '';
    if (!isAllowedEsp32Host(normalizedIp)) {
      this._setStatus(ESP32Status.ERROR);
      throw new Error(`Địa chỉ IP/host ESP32 không hợp lệ hoặc không phải mạng cục bộ: ${ip}`);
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
    this.cameraStreamUrl = `http://${normalizedIp}/stream`;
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
        const ws = new WebSocket(`ws://${normalizedIp}/ws`);
        this.ws = ws;

        ws.onopen = () => {
          this._setStatus(ESP32Status.CONNECTED);
          this._startPing();
          this._emit('connected', { ip: normalizedIp });
          settle(resolve, { ip: normalizedIp, streamUrl: this.cameraStreamUrl });
        };

        ws.onmessage = (e) => this._handleMessage(e.data);

        ws.onerror = () => {
          this._setStatus(ESP32Status.ERROR);
          settle(reject, new Error(`Không kết nối được ESP32 tại ${normalizedIp}`));
        };

        ws.onclose = () => {
          this._clearConnectTimer();
          this._stopPing();
          this._setStatus(ESP32Status.DISCONNECTED);
          this._emit('disconnected', {});
          if (!settled) {
            settle(reject, new Error(`Kết nối ESP32 đã đóng tại ${normalizedIp}`));
          }
          if (!this._intentionalDisconnect) {
            this._scheduleReconnect();
          }
        };

        // Timeout 5 giây
        this._connectTimer = setTimeout(() => {
          this._connectTimer = null;
          if (!settled && this.status === ESP32Status.CONNECTING) {
            this._detachSocket(ws);
            try {
              ws.close();
            } catch (_) {}
            if (this.ws === ws) this.ws = null;
            this._setStatus(ESP32Status.ERROR);
            settle(reject, new Error('Timeout kết nối ESP32'));
          }
        }, 5000);

      } catch (err) {
        this._setStatus(ESP32Status.ERROR);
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
    if (this.ws) {
      this._detachSocket(this.ws);
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
    this._setStatus(ESP32Status.DISCONNECTED);
  }

  // ===================== ĐIỀU KHIỂN =====================

  /** Bật/tắt LED trên ESP32 */
  setLed(on) {
    this._send({ cmd: 'led', value: on ? 1 : 0 });
  }

  /** Thay đổi độ phân giải camera: 'QVGA'|'VGA'|'SVGA'|'XGA' */
  setCameraResolution(res) {
    this._send({ cmd: 'cam_res', value: res });
  }

  /** Thay đổi quality JPEG camera (0-63, thấp = tốt) */
  setCameraQuality(quality) {
    this._send({ cmd: 'cam_quality', value: Math.max(0, Math.min(63, quality)) });
  }

  /** Lấy trạng thái hệ thống từ ESP32 */
  requestStatus() {
    this._send({ cmd: 'status' });
  }

  /** Reboot ESP32 */
  reboot() {
    this._send({ cmd: 'reboot' });
  }

  // ===================== STREAM CAMERA =====================

  /**
   * Lấy URL stream MJPEG để hiển thị trong <img> hoặc <video>
   */
  getStreamUrl() {
    return this.cameraStreamUrl;
  }

  /**
   * Lấy snapshot 1 frame JPEG
   */
  getSnapshotUrl() {
    return `http://${this.deviceIp}/snapshot`;
  }

  // ===================== AUTO-DISCOVERY =====================

  /**
   * Tự động scan mạng LAN để tìm ESP32 SignCam
   * Thử range 192.168.x.1 - 192.168.x.254
   */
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

  // ===================== EVENT SYSTEM =====================

  on(event, cb) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(cb);
    return () => this.off(event, cb);
  }

  off(event, cb) {
    this._listeners[event] = (this._listeners[event] || []).filter(f => f !== cb);
  }

  // ===================== PRIVATE =====================

  _send(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  _handleMessage(raw) {
    try {
      const msg = JSON.parse(raw);
      this._emit(msg.type || 'message', msg);
      // Forward các sự kiện quan trọng
      if (msg.type === 'status') this._emit('status_update', msg);
      if (msg.type === 'sign_detected') this._emit('sign_detected', msg);
    } catch {
      this._emit('raw', raw);
    }
  }

  _emit(event, data) {
    (this._listeners[event] || []).forEach(cb => cb(data));
    (this._listeners['*'] || []).forEach(cb => cb({ event, data }));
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

// Singleton toàn app (tương thích cả Raspberry Pi 4 Model B Edge Daemon & ESP32-S3 archive)
export const esp32 = new ESP32Controller();
export const Rpi4EdgeController = ESP32Controller;
export const Rpi4EdgeStatus = ESP32Status;
export const isAllowedRpi4Host = isAllowedEsp32Host;
export const rpi4Edge = esp32;
