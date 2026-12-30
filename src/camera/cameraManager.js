/**
 * Camera Manager: Quản lý đa nguồn video và xử lý hướng lật hình chuẩn xác
 * - Camera trước / Selfie Webcam: Mặc định lật gương (Mirrored) để phản ánh tự nhiên như soi gương.
 * - Camera sau / POV Mũ nhìn xuống tay: KHÔNG lật gương (Un-mirrored) để tay trái ở bên trái, tay phải ở bên phải.
 * - Hỗ trợ nút lật thủ công lưu vào localStorage.
 * - Hỗ trợ luồng camera hồng ngoại ESP32-S3 NoIR qua WebSocket.
 */

export const CameraSourceType = {
  WEBCAM_USER: 'webcam_user',         // Cam trước / Webcam máy tính
  WEBCAM_ENVIRONMENT: 'webcam_env',   // Cam sau điện thoại (POV nhìn xuống tay)
  ESP32_IOT: 'esp32_iot',             // Luồng camera hồng ngoại ESP32-S3 qua WebSocket
  ESP32_USB: 'esp32_usb'              // Luồng camera ESP32-S3 Full HD 1080p @ 60 FPS qua USB CDC
};

export const ESP32_IP_STORAGE_KEY = 'signcam_esp32_ip';
export const DEFAULT_ESP32_IP = '192.168.4.1';
export const DEFAULT_ESP32_WS_PORT = 81;
export const DEFAULT_ESP32_WS_URL = `ws://${DEFAULT_ESP32_IP}:${DEFAULT_ESP32_WS_PORT}`;

function _safeStorageGet(key) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function _safeStorageSet(key, value) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota/security errors
  }
}

function _safeStorageRemove(key) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function _isValidIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (part.length > 1 && part.startsWith('0')) return false;
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

function _isValidHostname(host) {
  if (!host || host.length > 253) return false;
  if (/^[\d.]+$/.test(host)) {
    return _isValidIpv4(host);
  }
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(host);
}

/**
 * Chuẩn hóa chuỗi IP/URL đầu vào cho ESP32 WebSocket (SoftAP hoặc Hotspot LAN).
 * Hỗ trợ: '192.168.43.105', '192.168.43.105:81', 'ws://...', 'wss://...', 'http://...', 'https://...'.
 * Trả về chuỗi WS URL chuẩn hoặc null nếu chuỗi rỗng/không hợp lệ.
 */
export function normalizeEsp32WsUrl(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let protocol = 'ws:';
  let rest = trimmed;

  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === 'ws' || scheme === 'wss') {
      protocol = `${scheme}:`;
    } else if (scheme === 'http' || scheme === 'https') {
      protocol = 'ws:';
    } else {
      return null;
    }
    rest = trimmed.slice(schemeMatch[0].length);
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d+(?:[/?#]|$))/.test(trimmed)) {
    return null;
  }

  if (!rest) return null;

  const authority = rest.split(/[/?#]/)[0];
  if (!authority || authority.includes('@')) return null;

  const colonIdx = authority.indexOf(':');
  let rawHost = authority;
  let rawPort = '';
  if (colonIdx !== -1) {
    if (authority.indexOf(':', colonIdx + 1) !== -1) return null;
    rawHost = authority.slice(0, colonIdx);
    rawPort = authority.slice(colonIdx + 1);
    if (!/^\d{1,5}$/.test(rawPort)) return null;
    const portNum = Number(rawPort);
    if (portNum < 1 || portNum > 65535) return null;
  }

  if (!_isValidHostname(rawHost)) return null;

  let parsed;
  try {
    parsed = new URL(`${protocol}//${rest}`);
  } catch {
    return null;
  }

  if (parsed.username || parsed.password) return null;

  const host = rawHost.toLowerCase();
  const portPart = rawPort
    ? `:${Number(rawPort)}`
    : (protocol === 'ws:' ? `:${DEFAULT_ESP32_WS_PORT}` : '');
  const pathname = parsed.pathname && parsed.pathname !== '/'
    ? parsed.pathname.replace(/\/+$/, '')
    : '';
  const search = parsed.search || '';

  return `${protocol}//${host}${portPart}${pathname}${search}`;
}

export class CameraManager {
  constructor(videoElement, canvasElement) {
    this.video = videoElement;
    this.canvas = canvasElement;
    this.ctx = canvasElement ? canvasElement.getContext('2d') : null;
    this.stream = null;
    this.sourceType = CameraSourceType.WEBCAM_USER;

    // Đọc trạng thái lật thủ công nếu có
    const savedFlip = _safeStorageGet('signcam_camera_flip');
    this.isFlipped = savedFlip !== null ? (savedFlip === 'true') : false;

    this.activeDeviceId = null;

    // ESP32 WebSocket stream (mặc định SoftAP 192.168.4.1, hoặc đọc IP LAN Hotspot đã lưu)
    this.ws = null;
    const savedEsp = _safeStorageGet(ESP32_IP_STORAGE_KEY);
    this.espUrl = normalizeEsp32WsUrl(savedEsp) || DEFAULT_ESP32_WS_URL;
    this.isEspConnected = false;
    this.esp32FrameSeq = 0;
    this._wsTextListeners = new Set();
    this._esp32WatchdogTimer = null;
    this._lastEsp32FrameAt = 0;
    this.esp32StallTimeoutMs = 250;

    // FPS Meter
    this.fps = 0;
    this.frameCount = 0;
    this.lastFpsTime = performance.now();
    this.isCameraPaused = false;
    this._isStreaming = false;
    this.cachedCameraCount = null;

    this._applyVideoMirroring();
  }

  get isStreaming() {
    return Boolean(this._isStreaming || (this.stream && this.stream.active) || this.isEspConnected || (this.video && this.video.readyState >= 2));
  }

  set isStreaming(val) {
    this._isStreaming = Boolean(val);
  }

  getActiveCanvas() {
    return this.getSourceElement();
  }

  toggleCamera() {
    this.isCameraPaused = !this.isCameraPaused;
    if (this.stream) {
      this.stream.getVideoTracks().forEach(track => {
        track.enabled = !this.isCameraPaused;
      });
    }
    if (this.video) {
      this.video.style.opacity = this.isCameraPaused ? '0.15' : '1';
    }
    return this.isCameraPaused;
  }

  toggleFlip() {
    this.isFlipped = !this.isFlipped;
    _safeStorageSet('signcam_camera_flip', this.isFlipped.toString());
    this._applyVideoMirroring();
    return this.isFlipped;
  }

  setFlipped(flipped) {
    this.isFlipped = Boolean(flipped);
    _safeStorageSet('signcam_camera_flip', this.isFlipped.toString());
    this._applyVideoMirroring();
  }

  _applyVideoMirroring() {
    if (this.video) {
      this.video.style.transform = this.isFlipped ? 'scaleX(-1)' : 'scaleX(1)';
    }
  }

  async getCameraCount({ refresh = false } = {}) {
    if (!refresh && typeof this.cachedCameraCount === 'number' && this.cachedCameraCount > 0) {
      return this.cachedCameraCount;
    }
    const cams = await CameraManager.getAvailableCameras();
    this.cachedCameraCount = cams.length;
    return this.cachedCameraCount;
  }

  async hasMultipleCameras({ refresh = false } = {}) {
    const count = await this.getCameraCount({ refresh });
    return count >= 2;
  }

  hasLiveWebcamStream() {
    if (!this.stream) return false;
    const isWebcamSource =
      this.sourceType === CameraSourceType.WEBCAM_USER ||
      this.sourceType === CameraSourceType.WEBCAM_ENVIRONMENT;
    if (!isWebcamSource) return false;
    if (typeof this.stream.getVideoTracks === 'function') {
      const videoTracks = this.stream.getVideoTracks();
      return videoTracks.length > 0 && videoTracks.some((t) => t.readyState !== 'ended');
    }
    return Boolean(this.stream.active);
  }

  async canReuseStreamForFacing(desiredSource) {
    if (
      (this.sourceType === CameraSourceType.ESP32_USB || this.sourceType === CameraSourceType.ESP32_IOT) &&
      this.isEspConnected
    ) {
      return true;
    }
    if (!this.hasLiveWebcamStream()) return false;
    if (this.sourceType === desiredSource) return true;
    const cameraCount = await this.getCameraCount();
    // Desktop/Laptop chỉ có 1 webcam: TUYỆT ĐỐI giữ nguyên 1 MediaStream ổn định giữa mọi tab camera
    return cameraCount <= 1;
  }

  attachToVideoElement(videoEl, { mirrored } = {}) {
    if (!videoEl || !this.stream) return false;
    if (videoEl.srcObject !== this.stream) {
      videoEl.srcObject = this.stream;
    }
    if (typeof mirrored === 'boolean') {
      videoEl.style.transform = mirrored ? 'scaleX(-1)' : 'scaleX(1)';
    }
    if (typeof videoEl.play === 'function') {
      try {
        const p = videoEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    }
    return true;
  }

  async attachExternalStream(stream, sourceType = CameraSourceType.WEBCAM_USER, { mirrored } = {}) {
    if (!stream) return false;
    if (this.stream && this.stream !== stream) {
      this.stop();
    }
    this.stream = stream;
    this.sourceType = sourceType;
    this.isEspConnected = false;
    this.isCameraPaused = false;
    this._isStreaming = true;

    if (typeof mirrored === 'boolean') {
      this.isFlipped = mirrored;
    }
    if (this.canvas) this.canvas.style.display = 'none';
    if (this.video) {
      this.video.style.display = 'block';
      this.video.style.opacity = '1';
      this.video.srcObject = stream;
      this._applyVideoMirroring();
      if (typeof this.video.play === 'function') {
        try {
          await this.video.play();
        } catch {}
      }
    }
    await this.getCameraCount({ refresh: true });
    return true;
  }

  static isSecureContext() {
    if (typeof window === 'undefined') return false;
    if (typeof window.isSecureContext === 'boolean') return window.isSecureContext;
    return Boolean(window.location && window.location.protocol === 'https:');
  }

  /**
   * Kiểm tra môi trường Capacitor Android native đã bật Mixed Content (E15/E13).
   * Khi chạy trong APK Android, cho phép kết nối ws://192.168.4.1:81 trực tiếp không chặn sai HTTPS Mixed Content.
   */
  static isAndroidMixedContentAllowed() {
    if (typeof window === 'undefined') return false;
    try {
      if (window.SignCamAndroidBridge && typeof window.SignCamAndroidBridge.isAndroidMixedContentAllowed === 'function') {
        if (window.SignCamAndroidBridge.isAndroidMixedContentAllowed()) {
          return true;
        }
      }
      if (window.Capacitor && typeof window.Capacitor.getPlatform === 'function') {
        if (window.Capacitor.getPlatform() === 'android') {
          return true;
        }
      }
    } catch {
      // Ignore bridge access errors
    }
    return false;
  }

  static isHardwareBridgeOptedIn() {
    return _safeStorageGet('signcam_esp32_bridge_optin') === 'true';
  }

  static async checkEsp32Available({ requireOptIn = false } = {}) {
    if (typeof window === 'undefined') return { available: false, reason: 'NO_WINDOW' };
    const protocol = window.location && window.location.protocol;
    const hostname = window.location && window.location.hostname;
    const isLocalHttp = protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1');
    const isHttps = protocol === 'https:' || (CameraManager.isSecureContext() && !isLocalHttp);
    if (isHttps && !CameraManager.isAndroidMixedContentAllowed()) {
      return { available: false, reason: 'MIXED_CONTENT_BLOCKED' };
    }
    if (requireOptIn && !CameraManager.isHardwareBridgeOptedIn()) {
      return { available: false, reason: 'NOT_OPTED_IN' };
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 400) : null;
    try {
      const opts = { cache: 'no-store' };
      if (controller) opts.signal = controller.signal;
      const res = await fetch('http://127.0.0.1:5000/snapshot?t=' + Date.now(), opts);
      if (timeoutId) clearTimeout(timeoutId);
      if (res.ok) {
        return { available: true };
      }
      return { available: false, reason: 'STATUS_' + res.status };
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      return { available: false, reason: 'NOT_RUNNING', error: err };
    }
  }

  async start(sourceType = CameraSourceType.WEBCAM_USER, deviceId = null) {
    const isWebcamTarget =
      sourceType === CameraSourceType.WEBCAM_USER ||
      sourceType === CameraSourceType.WEBCAM_ENVIRONMENT;

    // Giữ nguyên 1 MediaStream ổn định trên máy 1 webcam khi chuyển qua lại giữa các tab camera
    if (isWebcamTarget && !deviceId && (await this.canReuseStreamForFacing(sourceType))) {
      this.sourceType = sourceType;
      if (this.isCameraPaused && this.stream && typeof this.stream.getVideoTracks === 'function') {
        this.isCameraPaused = false;
        this.stream.getVideoTracks().forEach((track) => {
          track.enabled = true;
        });
      }
      if (this.canvas) this.canvas.style.display = 'none';
      if (this.video) {
        this.video.style.display = 'block';
        this.video.style.opacity = '1';
        if (this.video.srcObject !== this.stream) {
          this.video.srcObject = this.stream;
        }
        this._applyVideoMirroring();
        if (typeof this.video.play === 'function') {
          try {
            await this.video.play();
          } catch {}
        }
      }
      this._isStreaming = true;
      return true;
    }

    this.stop();
    this.sourceType = sourceType;

    if (sourceType === CameraSourceType.ESP32_IOT) {
      this.isFlipped = false;
      this._applyVideoMirroring();
      return this._startEsp32Stream();
    }

    if (sourceType === CameraSourceType.ESP32_USB) {
      this.isFlipped = false;
      this._applyVideoMirroring();
      const check = await CameraManager.checkEsp32Available();
      if (!check.available && check.reason === 'MIXED_CONTENT_BLOCKED') {
        throw new Error('MIXED_CONTENT_BLOCKED');
      }
      return this._startUsbStream();
    }

    const isUserFacing = sourceType === CameraSourceType.WEBCAM_USER;
    // Tự động gán hướng lật phù hợp nếu người dùng chưa ghi đè thủ công
    const savedFlip = _safeStorageGet('signcam_camera_flip');
    if (savedFlip === null) {
      this.isFlipped = isUserFacing;
      this._applyVideoMirroring();
    }

    const constraints = {
      audio: false,
      video: {
        width: { ideal: 1920, max: 1920 },
        height: { ideal: 1080, max: 1080 },
        frameRate: { ideal: 60, min: 30 }
      }
    };

    if (deviceId) {
      constraints.video.deviceId = { exact: deviceId };
    } else {
      constraints.video.facingMode = isUserFacing ? 'user' : { ideal: 'environment' };
    }

    try {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (firstErr) {
        if (firstErr && firstErr.name === 'OverconstrainedError') {
          try {
            this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: Boolean(constraints.audio) });
          } catch (secondErr) {
            if (secondErr && secondErr.name === 'OverconstrainedError') {
              this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: Boolean(constraints.audio) });
            } else {
              throw secondErr;
            }
          }
        } else {
          throw firstErr;
        }
      }
      if (this.video) {
        this.video.srcObject = this.stream;
        if (typeof this.video.play === 'function') {
          await this.video.play();
        }
      }
      this._applyVideoMirroring();
      this._isStreaming = true;
      await this.getCameraCount({ refresh: true });
      return true;
    } catch (err) {
      this._isStreaming = false;
      console.error('Không thể truy cập camera:', err);
      throw err;
    }
  }

  async switchCamera() {
    // Chỉ vòng lặp giữa các camera vật lý có sẵn (Webcam User <-> Webcam Environment)
    // ESP32_USB chỉ được bật khi người dùng CHỌN CHỦ ĐỘNG qua UI settings, không tự động
    const devices = await CameraManager.getAvailableCameras();
    
    if (this.sourceType === CameraSourceType.WEBCAM_USER) {
      // Chuyển sang camera sau (environment) nếu có
      await this.start(CameraSourceType.WEBCAM_ENVIRONMENT);
      return 'Camera sau (POV Môi trường)';
    } else if (this.sourceType === CameraSourceType.WEBCAM_ENVIRONMENT) {
      // Quay lại webcam user, hoặc camera tiếp theo nếu có nhiều camera
      if (devices.length > 1) {
        const currentIndex = devices.findIndex(d => d.deviceId === this.activeDeviceId);
        const nextIndex = (currentIndex + 1) % devices.length;
        const nextDevice = devices[nextIndex];
        this.activeDeviceId = nextDevice.deviceId;
        await this.start(CameraSourceType.WEBCAM_USER, this.activeDeviceId);
        return nextDevice.label || `Camera ${nextIndex + 1}`;
      } else {
        await this.start(CameraSourceType.WEBCAM_USER);
        return 'Webcam máy tính';
      }
    } else if (this.sourceType === CameraSourceType.ESP32_USB) {
      // Nếu đang ở ESP32, quay về webcam user
      await this.start(CameraSourceType.WEBCAM_USER);
      return 'Webcam máy tính';
    }
    
    // Fallback
    await this.start(CameraSourceType.WEBCAM_USER);
    return 'Webcam máy tính';
  }

  _startUsbStream() {
    const protocol = typeof window !== 'undefined' && window.location ? window.location.protocol : '';
    const hostname = typeof window !== 'undefined' && window.location ? window.location.hostname : '';
    const isLocalHttp = protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1');
    if ((protocol === 'https:' || (CameraManager.isSecureContext() && !isLocalHttp)) && !CameraManager.isAndroidMixedContentAllowed()) {
      return Promise.reject(new Error('MIXED_CONTENT_BLOCKED'));
    }

    this.isFlipped = false;
    this._applyVideoMirroring();

    return new Promise((resolve) => {
      this._isStreaming = true;
      this.isEspConnected = true;

      // Canvas tối ưu hiệu năng cao: Kích thước ăn khớp luồng camera để GPU xử lý siêu tốc < 1ms, triệt tiêu 100% lag
      if (this.canvas) {
        this.canvas.style.display = 'block';
        if (!this.canvas.width || this.canvas.width < 100) {
          this.canvas.width = 640;
          this.canvas.height = 480;
        }
      }
      if (this.video) this.video.style.display = 'none';
      const standbyOverlay = typeof document !== 'undefined' ? document.getElementById('cameraStandbyOverlay') : null;
      if (standbyOverlay) standbyOverlay.style.display = 'none';

      // 1. Zero-Lag Dynamic Frame Fetcher: Kéo frame mới nhất trực tiếp, tự động drop frame cũ nếu bị trễ (Triệt tiêu 100% lag tích lũy)
      let isFetching = false;
      const fetchNextUsbFrame = async () => {
        if (!this._isStreaming || this.sourceType !== CameraSourceType.ESP32_USB) return;
        if (isFetching) {
          requestAnimationFrame(fetchNextUsbFrame);
          return;
        }

        isFetching = true;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), 250) : null;

        try {
          const fetchOpts = { cache: 'no-store' };
          if (controller) fetchOpts.signal = controller.signal;

          const res = await fetch('http://127.0.0.1:5000/snapshot?t=' + Date.now(), fetchOpts);

          if (res.ok) {
            const blob = await res.blob();
            if (blob && blob.size > 500) {
              if (typeof createImageBitmap !== 'undefined') {
                const bmp = await createImageBitmap(blob);
                if (this.canvas.width !== bmp.width || this.canvas.height !== bmp.height) {
                  this.canvas.width = bmp.width;
                  this.canvas.height = bmp.height;
                }
                if (this.ctx) {
                  this.ctx.drawImage(bmp, 0, 0);
                }
                bmp.close();
                this._bumpCanvasFrameSeq();
              } else {
                const url = URL.createObjectURL(blob);
                const tempImg = new Image();
                tempImg.onload = () => {
                  if (this.ctx) {
                    if (this.canvas.width !== tempImg.naturalWidth || this.canvas.height !== tempImg.naturalHeight) {
                      this.canvas.width = tempImg.naturalWidth;
                      this.canvas.height = tempImg.naturalHeight;
                    }
                    this.ctx.drawImage(tempImg, 0, 0);
                  }
                  this._bumpCanvasFrameSeq();
                  URL.revokeObjectURL(url);
                };
                tempImg.onerror = () => {
                  URL.revokeObjectURL(url);
                };
                tempImg.src = url;
              }
              this.tickFps();
            }
          }
        } catch (e) {
          // Timeout hoặc abort: tự động bỏ qua để kéo frame mới nhất ngay lập tức
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
          isFetching = false;
          if (this._isStreaming && this.sourceType === CameraSourceType.ESP32_USB) {
            requestAnimationFrame(fetchNextUsbFrame);
          }
        }
      };
      requestAnimationFrame(fetchNextUsbFrame);

      // Active source element in ESP32_USB mode is already this.canvas (via getSourceElement());
      // no redundant MediaStream pipe to the hidden <video> element is needed.
      resolve(true);
    });
  }

  _bumpCanvasFrameSeq() {
    this.esp32FrameSeq += 1;
    if (this.canvas) {
      this.canvas._frameSeq = this.esp32FrameSeq;
    }
    return this.esp32FrameSeq;
  }

  getFrameSeq() {
    return this.esp32FrameSeq;
  }

  isEsp32WsConnected() {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN && this.isEspConnected);
  }

  sendWsText(msg) {
    if (!this.isEsp32WsConnected()) return false;
    try {
      this.ws.send(String(msg));
      return true;
    } catch {
      return false;
    }
  }

  sendWsBinary(uint8Array) {
    if (!this.isEsp32WsConnected() || !uint8Array) return false;
    try {
      this.ws.send(uint8Array);
      return true;
    } catch {
      return false;
    }
  }

  addWsTextListener(fn) {
    if (typeof fn !== 'function') return () => {};
    this._wsTextListeners.add(fn);
    return () => {
      this._wsTextListeners.delete(fn);
    };
  }

  _startEsp32Watchdog() {
    this._clearEsp32Watchdog();
    const timeoutMs = Math.max(200, Number(this.esp32StallTimeoutMs) || 600);
    const pollMs = Math.max(100, Math.floor(timeoutMs / 2));
    this._esp32WatchdogTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.isEspConnected) return;
      const now = Date.now();
      if (now - this._lastEsp32FrameAt >= timeoutMs) {
        this._lastEsp32FrameAt = now;
        try {
          this.ws.send('f');
        } catch {
          // Ignore transient send errors
        }
      }
    }, pollMs);
  }

  _clearEsp32Watchdog() {
    if (this._esp32WatchdogTimer !== null) {
      clearInterval(this._esp32WatchdogTimer);
      this._esp32WatchdogTimer = null;
    }
  }

  _startEsp32Stream() {
    this.isFlipped = false;
    this._applyVideoMirroring();

    // Mixed Content: tren HTTPS trinh duyet chan ws:// truoc khi nguoi dung cho phep Insecure content.
    // Ngoai le (E15): Capacitor Android native cho phep ws://192.168.4.1:81 truc tiep khong bao loi Mixed Content gia.
    const allowAndroidMixed = CameraManager.isAndroidMixedContentAllowed();
    return new Promise((resolve, reject) => {
      let settled = false;
      let connectTimeoutId = null;
      const clearConnectTimeout = () => {
        if (connectTimeoutId !== null) {
          clearTimeout(connectTimeoutId);
          connectTimeoutId = null;
        }
      };
      const settleResolve = (val) => {
        if (settled) return;
        settled = true;
        clearConnectTimeout();
        resolve(val);
      };
      const settleReject = (err) => {
        if (settled) return;
        settled = true;
        clearConnectTimeout();
        reject(err);
      };

      try {
        const ws = new WebSocket(this.espUrl);
        this.ws = ws;
        ws.binaryType = 'blob';

        connectTimeoutId = setTimeout(() => {
          connectTimeoutId = null;
          if (!settled) {
            this._clearEsp32Watchdog();
            this.isEspConnected = false;
            this._isStreaming = false;
            ws.onopen = null;
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            try {
              ws.close();
            } catch {}
            if (this.ws === ws) this.ws = null;
            settleReject(new Error(`Timeout kết nối WebSocket ESP32 tại ${this.espUrl}`));
          }
        }, 6000);

        ws.onopen = () => {
          this.isEspConnected = true;
          this._isStreaming = true;
          this._lastEsp32FrameAt = Date.now();
          if (this.canvas) this.canvas.style.display = 'block';
          if (this.video) this.video.style.display = 'none';
          this._startEsp32Watchdog();
          ws.send('f');
          settleResolve(true);
        };

        ws.onmessage = async (ev) => {
          // Phản hồi văn bản (bot:ack:*, status:*, bat:*, PONG, OK...) chỉ đẩy cho listener, TUYỆT ĐỐI không gửi 'f'
          if (typeof ev.data === 'string') {
            this._wsTextListeners.forEach((fn) => {
              try {
                fn(ev.data);
              } catch {
                // Isolate listener errors
              }
            });
            return;
          }

          let decoded = false;
          try {
            if (typeof createImageBitmap === 'function') {
              const bmp = await createImageBitmap(ev.data);
              if (this.canvas) {
                if (this.canvas.width !== bmp.width || this.canvas.height !== bmp.height) {
                  this.canvas.width = bmp.width;
                  this.canvas.height = bmp.height;
                }
                if (this.ctx) {
                  this.ctx.drawImage(bmp, 0, 0);
                }
              }
              if (typeof bmp.close === 'function') bmp.close();
              decoded = true;
            }
          } catch (e) {
            // Skip malformed JPEG frame and continue pull loop
          }

          this._lastEsp32FrameAt = Date.now();
          if (decoded) {
            this._bumpCanvasFrameSeq();
          }
          this.tickFps();

          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send('f');
          }
        };

        ws.onerror = () => {
          this._clearEsp32Watchdog();
          this.isEspConnected = false;
          this._isStreaming = false;
          if (!settled) {
            if (!allowAndroidMixed && CameraManager.isSecureContext() && this.espUrl.startsWith('ws://')) {
              settleReject(new Error('MIXED_CONTENT_BLOCKED'));
              return;
            }
            settleReject(new Error(`Không thể kết nối WebSocket ESP32 tại ${this.espUrl}`));
          }
        };

        ws.onclose = () => {
          clearConnectTimeout();
          this._clearEsp32Watchdog();
          this.isEspConnected = false;
          this._isStreaming = false;
          if (!settled) {
            if (!allowAndroidMixed && CameraManager.isSecureContext() && this.espUrl.startsWith('ws://')) {
              settleReject(new Error('MIXED_CONTENT_BLOCKED'));
              return;
            }
            settleReject(new Error(`WebSocket ESP32 đóng kết nối trước khi sẵn sàng tại ${this.espUrl}`));
          }
        };
      } catch (err) {
        this._clearEsp32Watchdog();
        if (!allowAndroidMixed && CameraManager.isSecureContext() && this.espUrl.startsWith('ws://')) {
          settleReject(new Error('MIXED_CONTENT_BLOCKED'));
          return;
        }
        settleReject(err);
      }
    });
  }

  getEsp32WsUrl() {
    return this.espUrl;
  }

  getEsp32Ip() {
    try {
      const parsed = new URL(this.espUrl);
      return parsed.hostname || DEFAULT_ESP32_IP;
    } catch {
      return DEFAULT_ESP32_IP;
    }
  }

  setEsp32Ip(ipOrUrl) {
    const normalized = normalizeEsp32WsUrl(ipOrUrl);
    if (!normalized) return null;

    this.espUrl = normalized;
    try {
      const parsed = new URL(normalized);
      const isDefaultWsFormat = normalized === `ws://${parsed.hostname}:${DEFAULT_ESP32_WS_PORT}`;
      _safeStorageSet(ESP32_IP_STORAGE_KEY, isDefaultWsFormat ? parsed.hostname : normalized);
    } catch {
      _safeStorageSet(ESP32_IP_STORAGE_KEY, normalized);
    }
    return this.espUrl;
  }

  resetEsp32Ip() {
    _safeStorageRemove(ESP32_IP_STORAGE_KEY);
    this.espUrl = DEFAULT_ESP32_WS_URL;
    return this.espUrl;
  }

  setEsp32Url(url) {
    const normalized = normalizeEsp32WsUrl(url);
    if (!normalized) return null;
    this.espUrl = normalized;
    return this.espUrl;
  }

  getSourceElement() {
    if (this.sourceType === CameraSourceType.ESP32_IOT || this.sourceType === CameraSourceType.ESP32_USB) {
      return this.canvas;
    }
    return this.video;
  }

  tickFps() {
    this.frameCount++;
    const now = performance.now();
    const elapsed = now - this.lastFpsTime;
    if (elapsed > 2000) {
      this.frameCount = 1;
      this.lastFpsTime = now;
      return this.fps;
    }
    if (elapsed >= 500) {
      this.fps = Math.round((this.frameCount * 1000) / elapsed);
      this.frameCount = 0;
      this.lastFpsTime = now;
    }
    return this.fps;
  }

  static async getAvailableCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter(d => d.kind === 'videoinput');
    } catch {
      return [];
    }
  }

  stop() {
    this._clearEsp32Watchdog();
    this._isStreaming = false;
    this.isCameraPaused = false;
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.usbImg) {
      this.usbImg.src = '';
      this.usbImg = null;
    }
    this.isEspConnected = false;
    if (this.canvas) this.canvas.style.display = 'none';
    if (this.video) {
      this.video.srcObject = null;
      this.video.style.display = 'block';
    }
  }
}
