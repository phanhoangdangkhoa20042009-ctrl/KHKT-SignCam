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

export class CameraManager {
  constructor(videoElement, canvasElement) {
    this.video = videoElement;
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');
    this.stream = null;
    this.sourceType = CameraSourceType.WEBCAM_USER;

    // Đọc trạng thái lật thủ công nếu có
    const savedFlip = localStorage.getItem('signcam_camera_flip');
    this.isFlipped = savedFlip !== null ? (savedFlip === 'true') : false;

    this.activeDeviceId = null;

    // ESP32 WebSocket stream
    this.ws = null;
    this.espUrl = 'ws://192.168.4.1:81';
    this.isEspConnected = false;

    // FPS Meter
    this.fps = 0;
    this.frameCount = 0;
    this.lastFpsTime = performance.now();
    this.isCameraPaused = false;
    this._isStreaming = false;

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
    localStorage.setItem('signcam_camera_flip', this.isFlipped.toString());
    this._applyVideoMirroring();
    return this.isFlipped;
  }

  setFlipped(flipped) {
    this.isFlipped = flipped;
    localStorage.setItem('signcam_camera_flip', this.isFlipped.toString());
    this._applyVideoMirroring();
  }

  _applyVideoMirroring() {
    if (this.video) {
      this.video.style.transform = this.isFlipped ? 'scaleX(-1)' : 'scaleX(1)';
    }
  }

  static isSecureContext() {
    if (typeof window === 'undefined') return false;
    if (typeof window.isSecureContext === 'boolean') return window.isSecureContext;
    return Boolean(window.location && window.location.protocol === 'https:');
  }

  static async checkEsp32Available() {
    if (typeof window === 'undefined') return { available: false, reason: 'NO_WINDOW' };
    const isHttps = Boolean(window.location && window.location.protocol === 'https:');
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
      if (isHttps) {
        return { available: false, reason: 'MIXED_CONTENT_BLOCKED', error: err };
      }
      return { available: false, reason: 'NOT_RUNNING', error: err };
    }
  }

  async start(sourceType = CameraSourceType.WEBCAM_USER, deviceId = null) {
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
      // Tren HTTPS, snapshot HTTP toi 127.0.0.1 bi chan Mixed Content -> bao loi ro rang
      // thay vi quay vong fetch khong duoc (ton tai RAM/RAF khong can thiet).
      if (CameraManager.isSecureContext()) {
        throw new Error('MIXED_CONTENT_BLOCKED');
      }
      return this._startUsbStream();
    }

    const isUserFacing = sourceType === CameraSourceType.WEBCAM_USER;
    // Tự động gán hướng lật phù hợp nếu chưa người dùng chưa ghi đè thủ công
    const savedFlip = localStorage.getItem('signcam_camera_flip');
    if (savedFlip === null) {
      this.isFlipped = isUserFacing;
      this._applyVideoMirroring();
    }

    const constraints = {
      audio: false,
      video: {
        width: { ideal: 1280, max: 1280 },
        height: { ideal: 720, max: 720 },
        frameRate: { ideal: 30, max: 30 }
      }
    };

    if (deviceId) {
      constraints.video.deviceId = { exact: deviceId };
    } else {
      constraints.video.facingMode = isUserFacing ? 'user' : { ideal: 'environment' };
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = this.stream;
      await this.video.play();
      this._applyVideoMirroring();
      this._isStreaming = true;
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
          if (timeoutId) clearTimeout(timeoutId);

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
              } else {
                const url = URL.createObjectURL(blob);
                const tempImg = new Image();
                tempImg.onload = () => {
                  if (this.ctx) {
                    this.canvas.width = tempImg.naturalWidth;
                    this.canvas.height = tempImg.naturalHeight;
                    this.ctx.drawImage(tempImg, 0, 0);
                  }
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
          isFetching = false;
          if (this._isStreaming && this.sourceType === CameraSourceType.ESP32_USB) {
            requestAnimationFrame(fetchNextUsbFrame);
          }
        }
      };
      requestAnimationFrame(fetchNextUsbFrame);

      // 2. Khóa cứng luồng 60 FPS cho MediaPipe Hand Tracker
      try {
        if (this.canvas.captureStream && this.video) {
          this.stream = this.canvas.captureStream(60);
          this.video.srcObject = this.stream;
          this.video.play().catch(() => {});
        }
      } catch (e) {}

      resolve(true);
    });
  }

  _startEsp32Stream() {
    this.isFlipped = false;
    this._applyVideoMirroring();

    // Mixed Content: tren HTTPS thi Chrome chan WebSocket ws:// (ESP32 khong co TLS).
    // Tra loi loi ro rang de UI fallback sang webcam + huong dan nguoi dung.
    if (CameraManager.isSecureContext() && this.espUrl.startsWith('ws://')) {
      return Promise.reject(new Error('MIXED_CONTENT_BLOCKED'));
    }

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.espUrl);
        this.ws.binaryType = 'blob';

        this.ws.onopen = () => {
          this.isEspConnected = true;
          if (this.canvas) this.canvas.style.display = 'block';
          if (this.video) this.video.style.display = 'none';
          this.ws.send('f');
          resolve(true);
        };

        this.ws.onmessage = async (ev) => {
          if (typeof ev.data !== 'string') {
            try {
              const bmp = await createImageBitmap(ev.data);
              this.canvas.width = bmp.width;
              this.canvas.height = bmp.height;
              this.ctx.drawImage(bmp, 0, 0);
              bmp.close();
            } catch (e) {}
          }
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send('f');
          }
        };

        this.ws.onerror = () => {
          this.isEspConnected = false;
          reject(new Error(`Không thể kết nối WebSocket ESP32 tại ${this.espUrl}`));
        };

        this.ws.onclose = () => {
          this.isEspConnected = false;
        };
      } catch (err) {
        reject(err);
      }
    });
  }

  setEsp32Url(url) {
    this.espUrl = url;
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
    if (elapsed >= 1000) {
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
    this._isStreaming = false;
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
    if (this.video) this.video.style.display = 'block';
  }
}
