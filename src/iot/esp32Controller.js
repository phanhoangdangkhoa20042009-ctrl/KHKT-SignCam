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

export class ESP32Controller {
  constructor() {
    this.ws = null;
    this.deviceIp = null;
    this.status = ESP32Status.DISCONNECTED;
    this.cameraStreamUrl = null;
    this._listeners = {};
    this._reconnectTimer = null;
    this._pingTimer = null;
  }

  // ===================== KẾT NỐI =====================

  /**
   * Kết nối đến ESP32 qua IP (tự động tìm hoặc nhập tay)
   * @param {string} ip - Ví dụ: "192.168.1.105"
   */
  async connect(ip) {
    this.deviceIp = ip;
    this.cameraStreamUrl = `http://${ip}/stream`;
    this._setStatus(ESP32Status.CONNECTING);

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(`ws://${ip}/ws`);

        this.ws.onopen = () => {
          this._setStatus(ESP32Status.CONNECTED);
          this._startPing();
          this._emit('connected', { ip });
          resolve({ ip, streamUrl: this.cameraStreamUrl });
        };

        this.ws.onmessage = (e) => this._handleMessage(e.data);

        this.ws.onerror = () => {
          this._setStatus(ESP32Status.ERROR);
          reject(new Error(`Không kết nối được ESP32 tại ${ip}`));
        };

        this.ws.onclose = () => {
          this._setStatus(ESP32Status.DISCONNECTED);
          this._stopPing();
          this._emit('disconnected', {});
          this._scheduleReconnect();
        };

        // Timeout 5 giây
        setTimeout(() => {
          if (this.status === ESP32Status.CONNECTING) {
            this.ws?.close();
            reject(new Error('Timeout kết nối ESP32'));
          }
        }, 5000);

      } catch (err) {
        this._setStatus(ESP32Status.ERROR);
        reject(err);
      }
    });
  }

  disconnect() {
    clearTimeout(this._reconnectTimer);
    this._stopPing();
    this.ws?.close();
    this.ws = null;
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
  static async scanNetwork(baseIp = '192.168.1') {
    const found = [];
    const promises = [];

    for (let i = 1; i <= 254; i++) {
      const ip = `${baseIp}.${i}`;
      promises.push(
        fetch(`http://${ip}/signcam_id`, { signal: AbortSignal.timeout(500) })
          .then(r => r.json())
          .then(data => {
            if (data?.device === 'SignCam') {
              found.push({ ip, name: data.name, version: data.version });
            }
          })
          .catch(() => {}) // Bỏ qua lỗi timeout
      );
    }

    await Promise.allSettled(promises);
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

  _startPing() {
    this._pingTimer = setInterval(() => {
      this._send({ cmd: 'ping' });
    }, 5000);
  }

  _stopPing() {
    clearInterval(this._pingTimer);
  }

  _scheduleReconnect() {
    if (this.deviceIp) {
      this._reconnectTimer = setTimeout(() => {
        this.connect(this.deviceIp).catch(() => {});
      }, 3000);
    }
  }
}

// Singleton toàn app
export const esp32 = new ESP32Controller();
