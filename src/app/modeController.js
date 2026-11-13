/**
 * Mode Controller: Chuyển đổi linh hoạt giữa 8 chế độ người dùng
 * - pov-speak: POV · Phát Loa
 * - pov-avatar: POV · Avatar Ký Hiệu
 * - observer: Quan Sát Đối Diện
 * - hearing: Trợ Thính Lọc Ồn
 * - learn: Học Nói & Ký Hiệu
 * - speech-tutor: Luyện Phát Âm Khiếm Thính
 * - blind: Trợ Năng Khiếm Thị
 * - settings: Cài Đặt Hệ Thống
 */

import { UserModes, MODE_CONFIGS } from '../config/modes.js';
import { appStore } from './appState.js';

export class ModeController {
  constructor(options = {}) {
    this.onModeChange = options.onModeChange || (() => {});
  }

  setMode(modeId) {
    const config = MODE_CONFIGS[modeId];
    if (!config) {
      console.warn('Chế độ không tồn tại:', modeId);
      return;
    }

    appStore.set({
      mode: modeId,
      modeConfig: config,
      isMirrored: config.mirrored
    });

    this.onModeChange(modeId, config);
  }

  getCurrentMode() {
    return appStore.get().mode;
  }

  getCurrentConfig() {
    return appStore.get().modeConfig;
  }
}
