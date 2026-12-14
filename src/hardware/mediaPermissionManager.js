/**
 * MediaPermissionManager
 * Quản lý tập trung trạng thái quyền Camera & Micro trên trình duyệt (Desktop Chrome/Edge, Android WebView/PWA).
 * - Phân biệt rõ 5 trạng thái: 'prompt' | 'granted' | 'denied' | 'no-device' | 'unsupported'
 * - Kết hợp Permissions API (có try/catch fallback) + enumerateDevices()
 * - Hỗ trợ fallback mượt sang video-only nếu thiếu/chặn micro (và ngược lại)
 */

export const MediaPermissionState = {
  PROMPT: 'prompt',
  GRANTED: 'granted',
  DENIED: 'denied',
  NO_DEVICE: 'no-device',
  UNSUPPORTED: 'unsupported'
};

const DEFAULT_VIDEO_CONSTRAINTS = {
  width: { ideal: 1280, max: 1280 },
  height: { ideal: 720, max: 720 },
  frameRate: { ideal: 30, max: 30 }
};

function _classifyMediaError(err) {
  const name = (err && err.name) ? String(err.name) : '';
  const msg = (err && err.message) ? String(err.message) : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return { state: MediaPermissionState.DENIED, code: 'NotAllowedError', message: msg };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return { state: MediaPermissionState.NO_DEVICE, code: name || 'NotFoundError', message: msg };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return { state: MediaPermissionState.PROMPT, code: name || 'NotReadableError', message: msg };
  }
  return { state: MediaPermissionState.PROMPT, code: name || 'UnknownError', message: msg };
}

export class MediaPermissionManager {
  constructor() {
    this.cameraState = MediaPermissionState.PROMPT;
    this.micState = MediaPermissionState.PROMPT;
    this.cameraCount = 0;
    this.micCount = 0;
    this.hasCheckedDevices = false;
    this.lastError = null;
    this._listeners = new Set();
    this._permStatusHandles = { camera: null, microphone: null };
  }

  isSupported() {
    return Boolean(
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
  }

  getStatus() {
    return {
      camera: this.cameraState,
      microphone: this.micState,
      cameraCount: this.cameraCount,
      micCount: this.micCount,
      supported: this.isSupported(),
      lastError: this.lastError
    };
  }

  onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _emitChange() {
    const snapshot = this.getStatus();
    for (const fn of this._listeners) {
      try {
        fn(snapshot);
      } catch {}
    }
  }

  async _enumerateDeviceCounts() {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== 'function'
    ) {
      return { available: false, cameraCount: this.cameraCount, micCount: this.micCount };
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!Array.isArray(devices)) {
        return { available: false, cameraCount: this.cameraCount, micCount: this.micCount };
      }
      const cameraCount = devices.filter((d) => d && d.kind === 'videoinput').length;
      const micCount = devices.filter((d) => d && d.kind === 'audioinput').length;
      this.cameraCount = cameraCount;
      this.micCount = micCount;
      this.hasCheckedDevices = true;
      return { available: true, cameraCount, micCount };
    } catch {
      return { available: false, cameraCount: this.cameraCount, micCount: this.micCount };
    }
  }

  async _querySinglePermission(name) {
    if (
      typeof navigator === 'undefined' ||
      !navigator.permissions ||
      typeof navigator.permissions.query !== 'function'
    ) {
      return null;
    }

    try {
      const status = await navigator.permissions.query({ name });
      if (!status || !status.state) return null;

      if (this._permStatusHandles[name] !== status) {
        this._permStatusHandles[name] = status;
        try {
          status.onchange = () => {
            const next = status.state;
            if (name === 'camera' && this.cameraState !== MediaPermissionState.NO_DEVICE) {
              this.cameraState = next;
            } else if (name === 'microphone' && this.micState !== MediaPermissionState.NO_DEVICE) {
              this.micState = next;
            }
            this._emitChange();
          };
        } catch {}
      }

      if (
        status.state === MediaPermissionState.GRANTED ||
        status.state === MediaPermissionState.DENIED ||
        status.state === MediaPermissionState.PROMPT
      ) {
        return status.state;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Kiểm tra trạng thái hiện tại của Camera và Micro (không bật popup xin quyền).
   */
  async checkPermissions() {
    if (!this.isSupported()) {
      this.cameraState = MediaPermissionState.UNSUPPORTED;
      this.micState = MediaPermissionState.UNSUPPORTED;
      this._emitChange();
      return this.getStatus();
    }

    const [deviceInfo, camPerm, micPerm] = await Promise.all([
      this._enumerateDeviceCounts(),
      this._querySinglePermission('camera'),
      this._querySinglePermission('microphone')
    ]);

    if (deviceInfo.available && deviceInfo.cameraCount === 0) {
      this.cameraState = MediaPermissionState.NO_DEVICE;
    } else if (camPerm) {
      this.cameraState = camPerm;
    } else if (this.cameraState === MediaPermissionState.UNSUPPORTED || this.cameraState === MediaPermissionState.NO_DEVICE) {
      this.cameraState = MediaPermissionState.PROMPT;
    }

    if (deviceInfo.available && deviceInfo.micCount === 0) {
      this.micState = MediaPermissionState.NO_DEVICE;
    } else if (micPerm) {
      this.micState = micPerm;
    } else if (this.micState === MediaPermissionState.UNSUPPORTED || this.micState === MediaPermissionState.NO_DEVICE) {
      this.micState = MediaPermissionState.PROMPT;
    }

    this._emitChange();
    return this.getStatus();
  }

  /**
   * Chủ động yêu cầu quyền truy cập Camera và/hoặc Micro bằng getUserMedia thực tế.
   * Tự động fallback video-only nếu thiếu/chặn micro (và audio-only nếu thiếu/chặn camera).
   */
  async requestMediaAccess({ video = true, audio = true, videoConstraints = null } = {}) {
    if (!this.isSupported()) {
      this.cameraState = MediaPermissionState.UNSUPPORTED;
      this.micState = MediaPermissionState.UNSUPPORTED;
      const err = new Error('Trình duyệt không hỗ trợ Camera/Micro (getUserMedia).');
      err.name = 'UnsupportedError';
      this.lastError = { name: err.name, code: 'UNSUPPORTED', message: err.message };
      this._emitChange();
      return {
        stream: null,
        videoGranted: false,
        audioGranted: false,
        cameraState: this.cameraState,
        micState: this.micState,
        error: err,
        errorCode: 'UNSUPPORTED',
        partialFallback: null
      };
    }

    const resolvedVideo = video
      ? (videoConstraints && typeof videoConstraints === 'object' ? videoConstraints : { ...DEFAULT_VIDEO_CONSTRAINTS })
      : false;
    const resolvedAudio = Boolean(audio);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: resolvedVideo,
        audio: resolvedAudio
      });

      const videoTracks = typeof stream.getVideoTracks === 'function' ? stream.getVideoTracks() : [];
      const audioTracks = typeof stream.getAudioTracks === 'function' ? stream.getAudioTracks() : [];
      const videoGranted = videoTracks.length > 0;
      const audioGranted = audioTracks.length > 0;

      if (videoGranted) this.cameraState = MediaPermissionState.GRANTED;
      if (audioGranted) this.micState = MediaPermissionState.GRANTED;
      this.lastError = null;
      await this._enumerateDeviceCounts();
      this._emitChange();

      return {
        stream,
        videoGranted,
        audioGranted,
        cameraState: this.cameraState,
        micState: this.micState,
        error: null,
        errorCode: null,
        partialFallback: null
      };
    } catch (primaryErr) {
      const classified = _classifyMediaError(primaryErr);
      this.lastError = {
        name: primaryErr?.name || classified.code,
        code: classified.code,
        message: classified.message
      };

      // Nếu yêu cầu cả video & audio -> thử fallback sạch sang video-only, rồi audio-only
      if (video && audio) {
        try {
          const videoOnlyStream = await navigator.mediaDevices.getUserMedia({
            video: resolvedVideo,
            audio: false
          });
          this.cameraState = MediaPermissionState.GRANTED;
          await this._resolveFailedTrackState('microphone', primaryErr);
          this._emitChange();
          return {
            stream: videoOnlyStream,
            videoGranted: true,
            audioGranted: false,
            cameraState: this.cameraState,
            micState: this.micState,
            error: primaryErr,
            errorCode: classified.code,
            partialFallback: 'video-only'
          };
        } catch (videoErr) {
          await this._resolveFailedTrackState('camera', videoErr);
          const vClassified = _classifyMediaError(videoErr);
          this.lastError = {
            name: videoErr?.name || vClassified.code,
            code: vClassified.code,
            message: vClassified.message
          };

          // Video thất bại -> thử fallback sang audio-only để vẫn biết rõ micro có sẵn hay không
          try {
            const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true
            });
            this.micState = MediaPermissionState.GRANTED;
            this._emitChange();
            return {
              stream: audioOnlyStream,
              videoGranted: false,
              audioGranted: true,
              cameraState: this.cameraState,
              micState: this.micState,
              error: videoErr,
              errorCode: vClassified.code,
              partialFallback: 'audio-only'
            };
          } catch (audioErr) {
            await this._resolveFailedTrackState('microphone', audioErr);
            this._emitChange();
            return {
              stream: null,
              videoGranted: false,
              audioGranted: false,
              cameraState: this.cameraState,
              micState: this.micState,
              error: videoErr,
              errorCode: vClassified.code,
              partialFallback: null
            };
          }
        }
      }

      if (video) {
        await this._resolveFailedTrackState('camera', primaryErr);
      }
      if (audio) {
        await this._resolveFailedTrackState('microphone', primaryErr);
      }
      this._emitChange();

      return {
        stream: null,
        videoGranted: false,
        audioGranted: false,
        cameraState: this.cameraState,
        micState: this.micState,
        error: primaryErr,
        errorCode: classified.code,
        partialFallback: null
      };
    }
  }

  async _resolveFailedTrackState(kind, err) {
    const classified = _classifyMediaError(err);
    const deviceInfo = await this._enumerateDeviceCounts();
    const permState = await this._querySinglePermission(kind);

    let nextState = classified.state;

    if (deviceInfo.available) {
      const count = kind === 'camera' ? deviceInfo.cameraCount : deviceInfo.micCount;
      if (count === 0) {
        nextState = MediaPermissionState.NO_DEVICE;
      }
    }

    // Nếu Permissions API trả về rõ ràng 'prompt' (người dùng chỉ đóng popup X chứ chưa bấm Block), giữ 'prompt'
    if (classified.code === 'NotAllowedError' && permState === MediaPermissionState.PROMPT) {
      nextState = MediaPermissionState.PROMPT;
    } else if (permState === MediaPermissionState.DENIED && nextState !== MediaPermissionState.NO_DEVICE) {
      nextState = MediaPermissionState.DENIED;
    }

    if (kind === 'camera') {
      this.cameraState = nextState;
    } else {
      this.micState = nextState;
    }
    return nextState;
  }
}
