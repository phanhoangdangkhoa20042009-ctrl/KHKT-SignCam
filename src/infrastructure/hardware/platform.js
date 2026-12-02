/**
 * Platform Detection & Mobile App Bridge
 * Hỗ trợ chuyển đổi từ Web App sang Ứng dụng Di động Native (Capacitor / Android APK)
 */

export const PlatformType = {
  WEB: 'web',
  CAPACITOR: 'capacitor',
  CORDOVA: 'cordova',
  ELECTRON: 'electron'
};

export class PlatformBridge {
  static getPlatform() {
    if (window.Capacitor && window.Capacitor.isNativePlatform()) {
      return PlatformType.CAPACITOR;
    }
    if (window.cordova) {
      return PlatformType.CORDOVA;
    }
    return PlatformType.WEB;
  }

  static isNative() {
    return this.getPlatform() !== PlatformType.WEB;
  }

  static async requestPermissions() {
    try {
      const ping = await fetch('http://127.0.0.1:5000/status', { signal: AbortSignal.timeout(800) });
      if (ping.ok) {
        return true; // ESP32-S3 đã sẵn sàng, không cần quyền webcam/mic laptop
      }
    } catch (_) {}

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
