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
    this.isFlipped = savedFlip !== null ? (savedFlip === 'true') : true;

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
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 60, min: 30 }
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
    // Thứ tự vòng lặp camera: Webcam máy tính -> Camera ngoài ESP32-S3 (USB 1080p @ 60 FPS) -> Camera sau (POV)
    if (this.sourceType === CameraSourceType.WEBCAM_USER) {
      try {
        await this.start(CameraSourceType.ESP32_USB);
        return 'ESP32-S3 USB Camera (1080p @ 60 FPS)';
      } catch (e) {
        console.warn('Khong the chuyen sang ESP32-S3 USB Camera:', e);
      }
    } else if (this.sourceType === CameraSourceType.ESP32_USB) {
      await this.start(CameraSourceType.WEBCAM_ENVIRONMENT);
      return 'Camera sau (POV Môi trường)';
    }

    const devices = await CameraManager.getAvailableCameras();
    if (devices.length > 1) {
      const currentIndex = devices.findIndex(d => d.deviceId === this.activeDeviceId);
      const nextIndex = (currentIndex + 1) % devices.length;
      const nextDevice = devices[nextIndex];
      this.activeDeviceId = nextDevice.deviceId;
      await this.start(CameraSourceType.WEBCAM_USER, this.activeDeviceId);
      return nextDevice.label || `Camera ${nextIndex + 1}`;
    } else {
      await this.start(CameraSourceType.WEBCAM_USER);
      return 'Camera trước (Selfie)';
    }
  }

  _startUsbStream() {
    this.isFlipped = false;
    this._applyVideoMirroring();

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = 'http://127.0.0.1:5000/stream.mjpg';
      this.usbImg = img;

      let hasResolved = false;

      const finishConnect = () => {
        if (hasResolved) return;
        hasResolved = true;
        this._isStreaming = true;
        this.isEspConnected = true;

        const render = () => {
          if (!this._isStreaming || this.sourceType !== CameraSourceType.ESP32_USB) return;
          try {
            if (img.naturalWidth > 0) {
              if (this.canvas.width !== img.naturalWidth || this.canvas.height !== img.naturalHeight) {
                this.canvas.width = img.naturalWidth;
                this.canvas.height = img.naturalHeight;
              }
              this.ctx.drawImage(img, 0, 0);
            }
          } catch (e) {}
          requestAnimationFrame(render);
        };
        requestAnimationFrame(render);

        try {
          if (this.canvas.captureStream && this.video) {
            this.stream = this.canvas.captureStream(60);
            this.video.srcObject = this.stream;
            this.video.play().catch(() => {});
          }
        } catch (e) {}
        resolve(true);
      };

      img.onload = finishConnect;
      // Trình duyệt load stream multipart MJPEG có thể trigger onload hoặc load ngay khung đầu
      setTimeout(finishConnect, 600);
    });
  }

  _startEsp32Stream() {
    this.isFlipped = false;
    this._applyVideoMirroring();

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.espUrl);
        this.ws.binaryType = 'blob';

        this.ws.onopen = () => {
          this.isEspConnected = true;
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
  }
}
