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
    // 100% sử dụng phần cứng ESP32-S3 (Camera OV2640, Loa MAX98357A, Micro INMP441)
    // Tuyệt đối không yêu cầu quyền camera/mic của máy tính
    return true;
  }
}
