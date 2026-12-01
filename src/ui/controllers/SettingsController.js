/**
 * SettingsController - Quản lý Cài đặt chung, Giao diện (Theme), Ngôn ngữ (i18n), Cỡ chữ và Thiết bị
 */

import { setLanguage, getLanguage } from '../../core/i18n/index.js';
import { MODE_CONFIGS } from '../../core/config/modes.js';
import { MobileControllerUI } from '../mobileControllerUI.js';

/**
 * Link tai APK Android.
 * - APK 101MB: KHONG commit vao git va KHONG deploy duoc qua Firebase Hosting goi Spark
 *   ("Executable files are forbidden on the Spark billing plan").
 * - Giu tai day: GitHub Release (repo KHKT-SignCam dang PRIVATE => can dang nhap GitHub de tai).
 * - Neu len goi Blaze: dat bien moi SIGNCAM_INCLUDE_APK=1 khi build => phuc vu truc tiep /SignCamHat.apk.
 */
export const APK_DOWNLOAD_URL = 'https://github.com/phanhoangdangkhoa20042009-ctrl/KHKT-SignCam/releases/tag/apk-v2.9.0';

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

    // Điều chỉnh độ lớn loa ESP32 (MAX98357A)
    const updateSpeakerVolumeUi = (pct) => {
      const volNum = Math.round(pct);
      if (this.dom.speakerVolumeSettingsSlider) this.dom.speakerVolumeSettingsSlider.value = volNum;
      if (this.dom.speakerVolumeSettingsVal) this.dom.speakerVolumeSettingsVal.textContent = `${volNum}%`;
      if (this.dom.quickSpeakerVolSlider) this.dom.quickSpeakerVolSlider.value = volNum;
      if (this.dom.quickSpeakerVolBadge) this.dom.quickSpeakerVolBadge.textContent = `${volNum}%`;
      if (this.dom.speakerVolIcon) {
        if (volNum === 0) this.dom.speakerVolIcon.textContent = 'volume_off';
        else if (volNum < 50) this.dom.speakerVolIcon.textContent = 'volume_down';
        else this.dom.speakerVolIcon.textContent = 'volume_up';
      }
    };

    if (this.app.tts) {
      const currentPct = Math.round((this.app.tts.volume !== undefined ? this.app.tts.volume : 1.0) * 100);
      updateSpeakerVolumeUi(currentPct);
    }

    if (this.dom.speakerVolumeSettingsSlider && this.app.tts) {
      this.dom.speakerVolumeSettingsSlider.addEventListener('input', (e) => {
        const pct = parseInt(e.target.value, 10);
        this.app.tts.setVolume(pct / 100.0);
        updateSpeakerVolumeUi(pct);
      });
    }

    if (this.dom.quickSpeakerVolSlider && this.app.tts) {
      this.dom.quickSpeakerVolSlider.addEventListener('input', (e) => {
        const pct = parseInt(e.target.value, 10);
        this.app.tts.setVolume(pct / 100.0);
        updateSpeakerVolumeUi(pct);
      });
    }

    const setVol = (pct) => {
      if (this.app.tts) {
        this.app.tts.setVolume(pct / 100.0);
        updateSpeakerVolumeUi(pct);
      }
    };

    if (this.dom.btnVolPreset0) this.dom.btnVolPreset0.addEventListener('click', () => setVol(0));
    if (this.dom.btnVolPreset30) this.dom.btnVolPreset30.addEventListener('click', () => setVol(30));
    if (this.dom.btnVolPreset70) this.dom.btnVolPreset70.addEventListener('click', () => setVol(70));
    if (this.dom.btnVolPreset100) this.dom.btnVolPreset100.addEventListener('click', () => setVol(100));

    if (this.dom.btnTestSpeakerVol && this.app.tts) {
      this.dom.btnTestSpeakerVol.addEventListener('click', () => {
        const pct = Math.round((this.app.tts.volume || 1.0) * 100);
        this.app.tts.speak(`Kiểm tra âm lượng loa ESP32, mức ${pct} phần trăm.`, 'vi', true);
        if (this.app.showToast) this.app.showToast(`🔊 Đang thử loa ESP32 ở mức ${pct}%...`);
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
    const btnBtScan = this.dom.btnBluetoothScan || document.getElementById('btnBluetoothScan');
    if (btnBtScan) {
      btnBtScan.addEventListener('click', async () => {
        if (!navigator.bluetooth) {
          this.app.showToast('⚠️ Trình duyệt hiện tại chưa hỗ trợ Web Bluetooth API.');
          return;
        }
        try {
          this.app.showToast('🔍 Đang mở hộp thoại quét thiết bị Bluetooth...');
          const device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true
          });
          const listEl = document.getElementById('bluetoothDeviceList');
          if (listEl && device) {
            listEl.innerHTML = `<div style="padding:0.5rem 0.75rem; background:rgba(34,197,94,0.1); border:1px solid rgba(34,197,94,0.3); border-radius:8px; color:var(--accent-green, #22c55e); display:flex; align-items:center; gap:8px;">
              <span class="material-symbols-outlined">check_circle</span>
              <span>Đã chọn thiết bị: <strong>${device.name || device.id}</strong></span>
            </div>`;
          }
          this.app.showToast(`✓ Đã kết nối thiết bị: ${device.name || 'Bluetooth'}`);
        } catch (e) {
          if (e.name !== 'NotFoundError') {
            console.warn('[SettingsController] Bluetooth scan error:', e);
            this.app.showToast(`Lỗi quét Bluetooth: ${e.message}`);
          }
        }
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
      // Expose link de E2E/QA kiem tra duoc (khong phai click de doc gia tri)
      this.dom.btnInstallApk.setAttribute('data-apk-url', APK_DOWNLOAD_URL);
      this.dom.btnInstallApk.addEventListener('click', () => {
        const host = window.location.hostname || 'localhost';
        const isLocalBridge = window.location.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1');
        // Local: bridge daemon (port 5000) phuc vu APK. Production/HTTPS: GitHub Release (repo PRIVATE).
        const apkUrl = isLocalBridge ? `http://${host}:5000/apk` : APK_DOWNLOAD_URL;
        const a = document.createElement('a');
        a.href = apkUrl;
        a.download = 'SignCamHat.apk';
        document.body.appendChild(a);
        a.click();
        a.remove();
        this.app.showToast(isLocalBridge
          ? '📥 Đang tải gói cài đặt SignCamHat.apk cho thiặt bị5 Mũ AI...'
          : '📥 Đang mở trang tải SignCamHat.apk (GitHub Release — cần đăng nhập GitHub).');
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
