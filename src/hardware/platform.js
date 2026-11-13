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
