/**
 * Chức năng duy nhất: Cầu nối điều khiển phiên Gemini Live (dừng phiên khi rời tab, khôi phục ngoại tuyến, phát lời nhắc qua hàng đợi giọng nói khiếm thị và chụp khung hình JPEG <=640px từ camera/ESP32).
 * Đầu vào: Instance `app` (SignCamApp) chứa `geminiLiveFinder`, `mobilityAssistant`, `blindSpeechQueue`, `tts`, `cameraMgr` và `dom`.
 * Đầu ra: Class `GeminiLiveBridge` cung cấp `stopIfActive()`, `restoreOfflineNavigation(options)`, `speak(text)` (Promise) và `captureFrame()` (chuỗi data URL JPEG hoặc chuỗi rỗng).
 * Phụ thuộc: Các thực thể thời gian chạy gắn trên `app` (DOM `document.createElement('canvas')` khi cần thu nhỏ khung hình).
 */

export const DEFAULT_OFFLINE_FALLBACK_MESSAGE_VI =
  'Không kết nối được dẫn đường đám mây, đang chuyển sang dẫn đường ngoại tuyến bằng Sonar và phát hiện vật cản.';

export class GeminiLiveBridge {
  constructor(app) {
    this.app = app;
  }

  restoreOfflineVoice() {
    const app = this.app;
    if (app.blindSpeechQueue && typeof app.blindSpeechQueue.setExternalVoiceActive === 'function') {
      app.blindSpeechQueue.setExternalVoiceActive(false);
    }
    if (
      app.mobilityAssistant?.speechQueue &&
      typeof app.mobilityAssistant.speechQueue.setExternalVoiceActive === 'function'
    ) {
      app.mobilityAssistant.speechQueue.setExternalVoiceActive(false);
    }
    if (app.mobilityAssistant && typeof app.mobilityAssistant.setFocusMode === 'function') {
      if (app.mobilityAssistant.objectFinder?.isSearching) {
        app.mobilityAssistant.setFocusMode(
          'object_finding',
          app.mobilityAssistant.objectFinder.targetQuery || '',
          { geminiLiveActive: false }
        );
      } else {
        app.mobilityAssistant.setFocusMode('normal', '', { geminiLiveActive: false });
      }
    }
  }

  stopIfActive() {
    const app = this.app;
    if (!app.geminiLiveFinder || typeof app.geminiLiveFinder.getState !== 'function') {
      this.restoreOfflineVoice();
      return;
    }
    const st = app.geminiLiveFinder.getState();
    const idleState = String(app._voiceFlowIdleState || 'idle').toLowerCase();
    const currentState = String(st?.state || '').toLowerCase();
    if (st && (currentState !== idleState || st.isConnected)) {
      if (typeof app.geminiLiveFinder.stop === 'function') {
        app.geminiLiveFinder.stop();
      }
    }
    this.restoreOfflineVoice();
  }

  restoreOfflineNavigation({ reason = 'unavailable', targetObject = '', messageVi = '', speakNotice = true } = {}) {
    const app = this.app;
    const cleanTarget = typeof targetObject === 'string' ? targetObject.trim() : '';
    const notice = (typeof messageVi === 'string' && messageVi.trim())
      ? messageVi.trim()
      : DEFAULT_OFFLINE_FALLBACK_MESSAGE_VI;

    this.restoreOfflineVoice();

    let findingResult = null;
    let offlineFindingStarted = false;
    if (cleanTarget && app.mobilityAssistant) {
      if (typeof app.mobilityAssistant.restoreOfflineNavigation === 'function') {
        const res = app.mobilityAssistant.restoreOfflineNavigation(cleanTarget);
        findingResult = res?.findingResult || null;
        offlineFindingStarted = Boolean(res?.findingStarted);
      } else if (typeof app.mobilityAssistant.startFinding === 'function') {
        findingResult = app.mobilityAssistant.startFinding(cleanTarget);
        offlineFindingStarted = Boolean(!findingResult || findingResult.supported !== false);
        if (!offlineFindingStarted && typeof app.mobilityAssistant.setFocusMode === 'function') {
          app.mobilityAssistant.setFocusMode('normal', '', { geminiLiveActive: false });
        }
      }
    }

    const combinedNotice = offlineFindingStarted && cleanTarget
      ? `${notice} Đang chuyển sang tìm ${cleanTarget} bằng camera cục bộ.`
      : notice;

    if (speakNotice) {
      if (app.blindSpeechQueue && typeof app.blindSpeechQueue.speak === 'function') {
        app.blindSpeechQueue.speak(combinedNotice, {
          priority: app._blindSpeechPriority?.SYSTEM_FEEDBACK ?? 3,
          categoryKey: 'blind:gemini_offline_fallback',
          force: true
        });
      } else if (app.mobilityAssistant?.speechQueue && typeof app.mobilityAssistant.speechQueue.speak === 'function') {
        app.mobilityAssistant.speechQueue.speak(combinedNotice, {
          priority: app._blindSpeechPriority?.SYSTEM_FEEDBACK ?? 3,
          categoryKey: 'blind:gemini_offline_fallback',
          force: true
        });
      }
    }

    return {
      fellBack: true,
      reason,
      targetObject: cleanTarget,
      messageVi: combinedNotice,
      offlineFindingStarted,
      findingResult
    };
  }

  speak(text) {
    const app = this.app;
    if (!text) return Promise.resolve();
    if (app.blindSpeechQueue) {
      app.blindSpeechQueue.speak(text, {
        priority: app._blindSpeechPriority?.FIND_OBJECT ?? 2,
        categoryKey: 'gemini_live:prompt',
        force: true
      });
    } else if (app.tts) {
      void app.tts.speak(text, 'vi', true);
    }

    return new Promise((resolve) => {
      const startedAt = Date.now();
      const poll = () => {
        const elapsed = Date.now() - startedAt;
        const speaking = Boolean(app.tts && app.tts.isSpeaking);
        if ((!speaking && elapsed >= 350) || elapsed >= 1600) {
          resolve();
          return;
        }
        setTimeout(poll, 100);
      };
      setTimeout(poll, 200);
    });
  }

  captureFrame() {
    const app = this.app;
    try {
      const primary = app.cameraMgr && typeof app.cameraMgr.getActiveCanvas === 'function'
        ? app.cameraMgr.getActiveCanvas()
        : null;
      const source = primary || app.dom.blindTrackingVideo || app.dom.cameraVideo || null;
      if (!source) return '';

      // Trường hợp nguồn là Canvas (ESP32_IOT / ESP32_USB)
      if (typeof source.toDataURL === 'function') {
        const srcW = source.width || 0;
        const srcH = source.height || 0;
        if (srcW <= 0 || srcH <= 0) return '';
        if (srcW <= 640) {
          return source.toDataURL('image/jpeg', 0.65);
        }
        const scale = 640 / srcW;
        const dstW = 640;
        const dstH = Math.max(1, Math.round(srcH * scale));
        if (!app._geminiCaptureCanvas && typeof document !== 'undefined') {
          app._geminiCaptureCanvas = document.createElement('canvas');
        }
        if (!app._geminiCaptureCanvas) return '';
        app._geminiCaptureCanvas.width = dstW;
        app._geminiCaptureCanvas.height = dstH;
        const ctx = app._geminiCaptureCanvas.getContext('2d');
        if (!ctx) return '';
        ctx.drawImage(source, 0, 0, dstW, dstH);
        return app._geminiCaptureCanvas.toDataURL('image/jpeg', 0.65);
      }

      // Trường hợp nguồn là Video (Webcam User / Environment)
      const videoW = source.videoWidth || 0;
      const videoH = source.videoHeight || 0;
      const readyState = typeof source.readyState === 'number' ? source.readyState : 0;
      if (readyState < 2 || videoW <= 0 || videoH <= 0) return '';

      const maxWidth = 640;
      const scale = videoW > maxWidth ? (maxWidth / videoW) : 1;
      const dstW = Math.max(1, Math.round(videoW * scale));
      const dstH = Math.max(1, Math.round(videoH * scale));

      if (!app._geminiCaptureCanvas && typeof document !== 'undefined') {
        app._geminiCaptureCanvas = document.createElement('canvas');
      }
      if (!app._geminiCaptureCanvas) return '';
      app._geminiCaptureCanvas.width = dstW;
      app._geminiCaptureCanvas.height = dstH;
      const ctx = app._geminiCaptureCanvas.getContext('2d');
      if (!ctx) return '';
      ctx.drawImage(source, 0, 0, dstW, dstH);
      return app._geminiCaptureCanvas.toDataURL('image/jpeg', 0.65);
    } catch {
      return '';
    }
  }
}
