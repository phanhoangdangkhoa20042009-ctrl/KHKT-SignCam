/**
 * SettingsController - Quản lý Cài đặt chung, Giao diện (Theme), Ngôn ngữ (i18n), Cỡ chữ và Thiết bị
 */

import { setLanguage, getLanguage } from '../../core/i18n/index.js';
import { MODE_CONFIGS } from '../../core/config/modes.js';
import { MobileControllerUI } from '../mobileControllerUI.js';

export class SettingsController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
  }

  initWorkspace() {
    if (this.dom.selectVoiceSettings && this.app.tts) {
      const voices = this.app.tts.availableVoices;
      this.dom.selectVoiceSettings.innerHTML = voices.map(v => 
        `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`
      ).join('');
      this.dom.selectVoiceSettings.addEventListener('change', () => {
        this.app.tts.setVoice(this.dom.selectVoiceSettings.value);
        this.app.tts.speak('Xin chào, đây là giọng đọc thử nghiệm.', getLanguage(), true);
      });
    }

    if (this.dom.speechRateSettingsSlider && this.app.tts) {
      this.dom.speechRateSettingsSlider.addEventListener('input', (e) => {
        const rate = parseFloat(e.target.value);
        this.app.tts.setRate(rate);
        if (this.dom.speechRateSettingsVal) {
          this.dom.speechRateSettingsVal.textContent = `${rate.toFixed(1)}x`;
        }
      });
    }

    if (this.dom.btnSettingThemeBright) {
      this.dom.btnSettingThemeBright.addEventListener('click', () => {
        this.setTheme('bright');
      });
    }
    if (this.dom.btnSettingThemeDark) {
      this.dom.btnSettingThemeDark.addEventListener('click', () => {
        this.setTheme('dark');
      });
    }

    if (this.dom.btnSettingLangVi) {
      this.dom.btnSettingLangVi.addEventListener('click', () => {
        this.setLanguage('vi');
      });
    }
    if (this.dom.btnSettingLangEn) {
      this.dom.btnSettingLangEn.addEventListener('click', () => {
        this.setLanguage('en');
      });
    }

    if (this.dom.btnSettingToggleCamera) {
      this.dom.btnSettingToggleCamera.addEventListener('click', () => {
        this.toggleCameraFeed();
      });
    }

    if (this.dom.btnSettingConnectBle && this.app.deviceHub) {
      this.dom.btnSettingConnectBle.addEventListener('click', () => {
        this.app.deviceHub.connectBle().then(ok => {
          this.app.showToast(ok ? '✓ Đã kết nối phần cứng qua Bluetooth BLE!' : 'Chưa kết nối BLE.');
        });
      });
    }
    if (this.dom.btnSettingConnectEsp && this.app.deviceHub) {
      this.dom.btnSettingConnectEsp.addEventListener('click', () => {
        if (this.dom.espWsInput) {
          this.app.deviceHub.connectEsp32(this.dom.espWsInput.value);
        }
      });
    }
    if (this.dom.btnSettingOpenIotDiag) {
      this.dom.btnSettingOpenIotDiag.addEventListener('click', () => {
        if (this.dom.iotModal) this.dom.iotModal.classList.add('active');
      });
    }
    if (this.dom.mobileControllerContainer && !this.app.mobileControllerUI) {
      try {
        this.app.mobileControllerUI = new MobileControllerUI(this.dom.mobileControllerContainer);
      } catch (err) {
        console.warn('[SettingsController] MobileControllerUI fallback:', err);
      }
    }

    if (this.dom.btnSettingHandRight) {
      this.dom.btnSettingHandRight.addEventListener('click', () => {
        this.app._setLeftHanded(false);
      });
    }
    if (this.dom.btnSettingHandLeft) {
      this.dom.btnSettingHandLeft.addEventListener('click', () => {
        this.app._setLeftHanded(true);
      });
    }
    if (this.dom.btnConnectBle && this.app.deviceHub) {
      this.dom.btnConnectBle.addEventListener('click', () => {
        this.app.deviceHub.connectBle().then(ok => {
          this.app.showToast(ok ? '✓ Đã kết nối phần cứng qua Bluetooth BLE!' : 'Chưa kết nối BLE.');
        });
      });
    }
    if (this.dom.btnConnectEspWs && this.app.deviceHub) {
      this.dom.btnConnectEspWs.addEventListener('click', () => {
        const url = (this.dom.espWsInput && this.dom.espWsInput.value) ? this.dom.espWsInput.value : 'ws://192.168.4.1:81';
        this.app.deviceHub.connectEsp32(url);
        this.app.showToast(`Đang kết nối ESP32 WebSocket: ${url}`);
      });
    }
    if (this.dom.btnInstallApk) {
      this.dom.btnInstallApk.addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = '/SignCamHat.apk';
        a.download = 'SignCamHat.apk';
        document.body.appendChild(a);
        a.click();
        a.remove();
        this.app.showToast('📥 Đang tải gói cài đặt SignCamHat.apk cho thiết bị Mũ AI...');
      });
    }
    if (this.dom.btnExportData) {
      this.dom.btnExportData.addEventListener('click', () => {
        const allSamples = this.app.povDatasetStore ? this.app.povDatasetStore.getSamples() : [];
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(allSamples, null, 2));
        const dlAnchor = document.createElement('a');
        dlAnchor.setAttribute("href", dataStr);
        dlAnchor.setAttribute("download", `signcam_dataset_${Date.now()}.json`);
        document.body.appendChild(dlAnchor);
        dlAnchor.click();
        dlAnchor.remove();
        this.app.showToast('✓ Đã xuất dữ liệu bộ mẫu SignCam thành công!');
      });
    }
    if (this.dom.btnClearData) {
      this.dom.btnClearData.addEventListener('click', () => {
        if (this.app.povDatasetStore) this.app.povDatasetStore.clearAll();
        if (this.app.obsDatasetStore) this.app.obsDatasetStore.clearAll();
        this.app.showToast('Đã xóa sạch bộ nhớ tạm.');
      });
    }
    if (this.dom.btnResetDefaultDataset) {
      this.dom.btnResetDefaultDataset.addEventListener('click', () => {
        if (this.app.povDatasetStore) this.app.povDatasetStore.resetToDefault();
        if (this.app.obsDatasetStore) this.app.obsDatasetStore.resetToDefault();
        if (this.app.povPipeline) this.app.povPipeline.refresh();
        if (this.app.observerPipeline) this.app.observerPipeline.refresh();
        this.app.showToast('✓ Đã khôi phục thành công kho mẫu cơ sở chuẩn (15 câu VSL)!');
      });
    }
  }

  toggleCameraFeed() {
    if (!this.app.cameraMgr) return;
    const isPaused = this.app.cameraMgr.toggleCamera();

    if (this.dom.btnToggleCamera) {
      this.dom.btnToggleCamera.classList.toggle('paused', isPaused);
    }
    if (this.dom.cameraToggleIcon) {
      this.dom.cameraToggleIcon.textContent = isPaused ? 'videocam_off' : 'videocam';
    }
    if (this.dom.cameraToggleLabel) {
      this.dom.cameraToggleLabel.textContent = isPaused ? 'Camera: Tắt' : 'Camera: Bật';
    }
    if (this.dom.settingCameraIcon) {
      this.dom.settingCameraIcon.textContent = isPaused ? 'videocam_off' : 'videocam';
    }
    if (this.dom.settingCameraText) {
      this.dom.settingCameraText.textContent = isPaused ? 'Đã Tắt Camera' : 'Đang Bật Camera';
    }
    if (this.dom.cameraStandbyOverlay) {
      this.dom.cameraStandbyOverlay.style.display = isPaused ? 'flex' : 'none';
    }

    this.app.showToast(isPaused ? 'Đã tạm dừng camera để bảo vệ quyền riêng tư.' : 'Đã bật lại camera trực tiếp.');
  }

  setFontSize(size) {
    const validSizes = ['sm', 'md', 'lg', 'xl'];
    if (!validSizes.includes(size)) size = 'md';
    validSizes.forEach(s => document.documentElement.classList.remove(`font-${s}`));
    document.documentElement.classList.add(`font-${size}`);
    localStorage.setItem('signcam_font_size', size);

    if (this.dom.fontSizeBtns) {
      this.dom.fontSizeBtns.forEach(b => {
        b.classList.toggle('active', b.dataset.size === size);
        b.classList.toggle('primary', b.dataset.size === size);
      });
    }

    const sizeLabels = { sm: '14px', md: '16px', lg: '18px', xl: '20px' };
    this.app.showToast(`Đã đổi cỡ chữ sang: ${sizeLabels[size]}`);
  }

  setTheme(theme) {
    const isDark = (theme === 'dark');
    const isBright = (theme === 'bright');
    const isDoodle = (!theme || theme === 'doodle' || (!isDark && !isBright));

    document.body.classList.add('theme-doodle-skeuomorphic');
    document.documentElement.classList.toggle('light', !isDark);
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('theme-chalkboard', isDark);
    document.body.classList.toggle('theme-dark', isDark);
    document.body.classList.toggle('theme-bright', isBright);

    localStorage.setItem('signcam_theme', isDark ? 'dark' : (isBright ? 'bright' : 'doodle'));

    if (this.dom.themeLabel) {
      this.dom.themeLabel.textContent = isDark ? 'Bảng Đen 3D' : (isBright ? 'Sáng 3D' : 'Doodle 3D');
    }
    if (this.dom.themeIcon) {
      this.dom.themeIcon.textContent = isDark ? 'dark_mode' : (isBright ? 'wb_sunny' : 'palette');
    }
    if (this.dom.btnSettingThemeBright && this.dom.btnSettingThemeDark) {
      this.dom.btnSettingThemeBright.classList.toggle('primary', !isDark);
      this.dom.btnSettingThemeDark.classList.toggle('primary', isDark);
    }
    const themeName = isDark ? 'Bảng Đen & Kim Loại (Chalkboard Lab)' : (isBright ? 'Tươi Sáng 3D' : 'Skeuomorphic Doodle Studio');
    this.app.showToast(`Đã chuyển sang giao diện ${themeName}`);
  }

  setLanguage(lang = 'vi') {
    if (lang === 'en') {
      this.app.showToast('⚠️ English chưa khả dụng. SignCam hiện chỉ hỗ trợ Tiếng Việt chuẩn bản địa, chưa chuyển ngôn ngữ.', 5000);
      return;
    }
    setLanguage('vi');
    if (this.dom.langLabel) this.dom.langLabel.textContent = 'VI';
    if (this.app.stt) this.app.stt.setLanguage('vi');
    if (this.app.tts) this.app.tts.setLanguage('vi');
    if (this.dom.btnSettingLangVi && this.dom.btnSettingLangEn) {
      this.dom.btnSettingLangVi.classList.add('primary');
      this.dom.btnSettingLangEn.classList.remove('primary');
    }
    this.app._renderQuickChips();
    this.updateUiLanguage();
    this.app.showToast('✓ Hệ thống SignCam đã tối ưu hóa 100% Tiếng Việt chuẩn bản địa.');
  }

  updateUiLanguage() {
    const lang = getLanguage();
    const isEn = (lang === 'en');
    const config = MODE_CONFIGS[this.app.currentMode];
    if (config) {
      if (this.dom.pageTitle) {
        this.dom.pageTitle.textContent = isEn ? (config.titleEn || config.titleVi) : config.titleVi;
      }
      if (this.dom.pageSubtitle) {
        this.dom.pageSubtitle.textContent = isEn ? (config.descEn || config.descVi) : config.descVi;
      }
    }

    const navDict = {
      'pov-speak': { vi: 'Dịch Thủ Ngữ (POV)', en: 'Sign Translation (POV)' },
      'pov-avatar': { vi: 'Robot Avatar VSL', en: 'Robot Avatar VSL' },
      'observer': { vi: 'Quan Sát Đối Diện', en: 'Facing Observer' },
      'learn': { vi: 'Học Ký Hiệu AI', en: 'AI Sign Tutor' },
      'speech-tutor': { vi: 'Luyện Phát Âm', en: 'Speech Tutor' },
      'blind': { vi: 'Dẫn Đường Khiếm Thị', en: 'Blind Guide' },
      'hearing': { vi: 'Trợ Thính DSP', en: 'Hearing DSP' },
      'settings': { vi: 'Cài Đặt Chung', en: 'General Settings' }
    };

    document.querySelectorAll('.sidebar-nav-item').forEach(item => {
      const mode = item.dataset.mode;
      const textSpan = item.querySelector('.nav-text');
      if (textSpan && navDict[mode]) {
        textSpan.textContent = isEn ? navDict[mode].en : navDict[mode].vi;
      }
    });

    const mobileBottomDict = {
      'pov-speak': { vi: 'Dịch POV', en: 'POV Sign' },
      'pov-avatar': { vi: 'Robot VSL', en: 'Robot VSL' },
      'observer': { vi: 'Đối Diện', en: 'Observer' },
      'speech-tutor': { vi: 'Luyện Âm', en: 'Speech' }
    };
    if (this.dom.mobileNavBtns) {
      this.dom.mobileNavBtns.forEach(btn => {
        const mode = btn.dataset.mode;
        const labelSpan = btn.querySelector('.mobile-nav-label');
        if (labelSpan && mobileBottomDict[mode]) {
          labelSpan.textContent = isEn ? mobileBottomDict[mode].en : mobileBottomDict[mode].vi;
        }
      });
    }
    const moreBtnLabel = document.querySelector('#btnMobileMenuMore .mobile-nav-label');
    if (moreBtnLabel) moreBtnLabel.textContent = isEn ? 'More' : 'Thêm';

    const brandSub = document.querySelector('.brand-subtitle');
    if (brandSub) brandSub.textContent = isEn ? 'AI Sign Assistant' : 'Trợ Lý Ký Hiệu AI';

    const profName = document.querySelector('.profile-name');
    if (profName) profName.textContent = 'Develop by KhoaPhan';

    const isCamPaused = this.app.cameraMgr ? this.app.cameraMgr.isPaused : false;
    if (this.dom.cameraToggleLabel) {
      this.dom.cameraToggleLabel.textContent = isEn ? (isCamPaused ? 'Camera: Off' : 'Camera: On') : (isCamPaused ? 'Camera: Tắt' : 'Camera: Bật');
    }

    // fpsMeter hien FPS that do main loop cap nhat, khong ghi de bang chu tinh o day.

    const diaHeading = document.querySelector('.dialogue-header h3');
    if (diaHeading) diaHeading.textContent = isEn ? '2-Way Dialogue Log' : 'Nhật Ký Hội Thoại 2 Chiều';

    if (this.dom.btnClearHistory) {
      this.dom.btnClearHistory.textContent = isEn ? 'Clear' : 'Xóa';
    }

    const quickHeading = document.querySelector('.quick-chips-title');
    if (quickHeading) quickHeading.textContent = isEn ? 'QUICK PHRASES (1-TAP):' : 'CỤM TỪ PHẢN HỒI NHANH (1 CHẠM):';

    if (this.dom.tutorWebcamStatus) {
      this.dom.tutorWebcamStatus.textContent = isEn ? 'AI Grading Active' : 'Đang Chấm Điểm';
    }
  }

  restorePreferences() {
    const savedFontSize = localStorage.getItem('signcam_font_size') || 'md';
    document.documentElement.classList.add(`font-${savedFontSize}`);

    const savedTheme = localStorage.getItem('signcam_theme') || 'doodle';
    this.setTheme(savedTheme);

    this.app.isLeftHanded = localStorage.getItem('signcam_left_handed') === 'true';
    this.app._updateLeftHandedUi();
  }

  populateVoiceSelect() {
    if (!this.dom.selectVoice || !this.app.tts) return;
    const voices = this.app.tts.availableVoices;
    this.dom.selectVoice.innerHTML = voices.map(v => 
      `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`
    ).join('');
    if (this.dom.selectVoiceSettings) {
      this.dom.selectVoiceSettings.innerHTML = this.dom.selectVoice.innerHTML;
    }
  }
}
