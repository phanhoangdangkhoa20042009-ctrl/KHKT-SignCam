/**
 * SettingsController - Quản lý Cài đặt chung, Giao diện (Theme), Ngôn ngữ (i18n), Cỡ chữ và Thiết bị
 */

import { setLanguage, getLanguage } from '../../core/i18n/index.js';
import { MODE_CONFIGS } from '../../config/modes.js';
import { MobileControllerUI } from '../mobileControllerUI.js';
import { CameraSourceType } from '../../camera/cameraManager.js';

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
    this._deferredInstallPrompt = null;
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        this._deferredInstallPrompt = e;
      });
    }
  }

  _ensureHighContrastMediaStyles() {
    if (typeof document === 'undefined' || document.getElementById('signcam-media-audio-styles')) return;
    const style = document.createElement('style');
    style.id = 'signcam-media-audio-styles';
    style.textContent = `
      .signcam-media-perm-overlay {
        position: absolute;
        inset: 0;
        z-index: 30;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: rgba(15, 23, 42, 0.88);
        -webkit-backdrop-filter: blur(6px);
        backdrop-filter: blur(6px);
        border-radius: inherit;
      }
      .signcam-media-perm-card {
        width: min(100%, 420px);
        background: #FFFFFF;
        color: #0F172A;
        border: 2px solid #0F172A;
        border-radius: 14px;
        padding: 1.15rem 1.25rem;
        text-align: center;
        box-shadow: 4px 4px 0 #0F172A;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.6rem;
      }
      .signcam-media-perm-title {
        font-size: 1rem;
        font-weight: 800;
        color: #0F172A;
        line-height: 1.35;
      }
      .signcam-media-perm-desc {
        font-size: 0.84rem;
        color: #1E293B;
        line-height: 1.48;
        margin: 0;
      }
      .signcam-media-perm-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        margin-top: 0.25rem;
        width: 100%;
      }
      .signcam-media-perm-btn-primary {
        background: #1D4ED8;
        color: #FFFFFF;
        border: 2px solid #0F172A;
        border-radius: 10px;
        padding: 0.65rem 1.15rem;
        min-height: 44px;
        font-size: 0.9rem;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
      }
      .signcam-media-perm-btn-primary:hover,
      .signcam-media-perm-btn-primary:focus-visible {
        background: #1E40AF;
        outline: 3px solid #93C5FD;
        outline-offset: 2px;
      }
      .signcam-media-perm-btn-secondary {
        background: #F1F5F9;
        color: #0F172A;
        border: 2px solid #334155;
        border-radius: 10px;
        padding: 0.55rem 0.95rem;
        min-height: 44px;
        font-size: 0.84rem;
        font-weight: 700;
        cursor: pointer;
      }
      .signcam-tts-status-banner {
        margin-top: 0.65rem;
        padding: 0.65rem 0.85rem;
        border-radius: 10px;
        font-size: 0.83rem;
        font-weight: 700;
        line-height: 1.45;
        background: #E2E8F0;
        color: #0F172A;
        border: 1.5px solid #334155;
      }
      .signcam-tts-status-banner.is-ok {
        background: #DCFCE7;
        color: #14532D;
        border-color: #15803D;
      }
      .signcam-tts-status-banner.is-warn {
        background: #FEF3C7;
        color: #78350F;
        border-color: #B45309;
      }
      .signcam-tts-test-feedback {
        margin-top: 0.65rem;
        padding: 0.55rem 0.8rem;
        border-radius: 8px;
        font-size: 0.83rem;
        font-weight: 700;
        background: #EFF6FF;
        color: #1E3A8A;
        border: 1.5px solid #1D4ED8;
      }
      .signcam-tts-fallback-card {
        background: #FFFFFF;
        color: #0F172A;
        border: 1.5px solid #334155;
      }
      .signcam-tts-fallback-label {
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        cursor: pointer;
        color: #0F172A;
        font-size: 0.88rem;
        line-height: 1.45;
      }
      .signcam-tts-fallback-checkbox {
        width: 20px;
        height: 20px;
        min-width: 20px;
        margin-top: 2px;
        accent-color: #1D4ED8;
        cursor: pointer;
      }
      .signcam-tts-fallback-desc {
        display: block;
        margin-top: 0.25rem;
        font-size: 0.78rem;
        font-weight: 500;
        color: #334155;
      }
      body.theme-dark .signcam-media-perm-card,
      body.theme-chalkboard .signcam-media-perm-card {
        background: #0F172A;
        color: #F8FAFC;
        border-color: #38BDF8;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
      }
      body.theme-dark .signcam-media-perm-title,
      body.theme-chalkboard .signcam-media-perm-title {
        color: #F8FAFC;
      }
      body.theme-dark .signcam-media-perm-desc,
      body.theme-chalkboard .signcam-media-perm-desc {
        color: #E2E8F0;
      }
      body.theme-dark .signcam-media-perm-btn-primary,
      body.theme-chalkboard .signcam-media-perm-btn-primary {
        background: #38BDF8;
        color: #0F172A;
        border-color: #BAE6FD;
      }
      body.theme-dark .signcam-media-perm-btn-primary:hover,
      body.theme-chalkboard .signcam-media-perm-btn-primary:hover {
        background: #7DD3FC;
      }
      body.theme-dark .signcam-media-perm-btn-secondary,
      body.theme-chalkboard .signcam-media-perm-btn-secondary {
        background: #1E293B;
        color: #F8FAFC;
        border-color: #94A3B8;
      }
      body.theme-dark .signcam-tts-status-banner,
      body.theme-chalkboard .signcam-tts-status-banner {
        background: #1E293B;
        color: #F8FAFC;
        border-color: #64748B;
      }
      body.theme-dark .signcam-tts-status-banner.is-ok,
      body.theme-chalkboard .signcam-tts-status-banner.is-ok {
        background: #052E16;
        color: #DCFCE7;
        border-color: #22C55E;
      }
      body.theme-dark .signcam-tts-status-banner.is-warn,
      body.theme-chalkboard .signcam-tts-status-banner.is-warn {
        background: #451A03;
        color: #FEF3C7;
        border-color: #F59E0B;
      }
      body.theme-dark .signcam-tts-test-feedback,
      body.theme-chalkboard .signcam-tts-test-feedback {
        background: #1E3A8A;
        color: #F8FAFC;
        border-color: #60A5FA;
      }
      body.theme-dark .signcam-tts-fallback-card,
      body.theme-chalkboard .signcam-tts-fallback-card {
        background: #1E293B;
        color: #F8FAFC;
        border-color: #64748B;
      }
      body.theme-dark .signcam-tts-fallback-label,
      body.theme-chalkboard .signcam-tts-fallback-label {
        color: #F8FAFC;
      }
      body.theme-dark .signcam-tts-fallback-desc,
      body.theme-chalkboard .signcam-tts-fallback-desc {
        color: #CBD5E1;
      }
      @media (max-width: 1024px) {
        .signcam-tts-fallback-checkbox {
          width: 44px;
          height: 44px;
          min-width: 44px;
          min-height: 44px;
          padding: 10px;
          box-sizing: border-box;
          margin-top: 0;
        }
      }
      @media (max-width: 768px) {
        .signcam-media-perm-overlay {
          padding: 0.5rem;
          align-items: center;
          overflow-y: auto;
          z-index: 20;
        }
        .signcam-media-perm-card {
          padding: 0.65rem 0.75rem;
          gap: 0.4rem;
          max-height: 100%;
          overflow-y: auto;
        }
        .signcam-media-perm-title {
          font-size: 0.88rem;
          line-height: 1.25;
        }
        .signcam-media-perm-desc {
          font-size: 0.78rem;
          line-height: 1.35;
        }
        .signcam-media-perm-actions {
          gap: 8px;
          margin-top: 0.15rem;
        }
        .signcam-media-perm-btn-primary,
        .signcam-media-perm-btn-secondary {
          min-height: 44px;
          min-width: 44px;
          padding: 0.45rem 0.85rem;
          font-size: 0.8rem;
        }
      }
    `;
    document.head.appendChild(style);
  }

  updateVoiceStatusUi() {
    if (!this.app.tts || typeof document === 'undefined') return;
    const status = typeof this.app.tts.getVoiceStatus === 'function'
      ? this.app.tts.getVoiceStatus()
      : { hasVietnameseVoice: false, voiceName: null, totalVoices: 0, isUnlocked: false, onlineFallbackEnabled: false };

    const banner = document.getElementById('ttsVoiceStatusBanner');
    if (banner) {
      banner.classList.remove('is-ok', 'is-warn');
      if (status.hasVietnameseVoice) {
        banner.classList.add('is-ok');
        banner.textContent = `✅ Giọng Tiếng Việt sẵn sàng: ${status.voiceName} (Âm lượng ${Math.round((this.app.tts.volume || 0) * 100)}%)`;
      } else if (status.onlineFallbackEnabled) {
        banner.classList.add('is-ok');
        banner.textContent = '🌐 Đang bật Giọng Tiếng Việt dự phòng (Online — chỉ gửi chữ ngắn). Bấm "🔊 Test Loa" để nghe thử.';
      } else {
        banner.classList.add('is-warn');
        banner.textContent = '⚠️ Trình duyệt chưa có giọng đọc Tiếng Việt (vi-VN). Hãy dùng Microsoft Edge (giọng HoaiMy Natural), cài gói Tiếng Việt trên Windows, hoặc bật tùy chọn dự phòng Online bên dưới.';
      }
    }

    const quickUnlockBtn = document.getElementById('btnQuickAudioUnlock');
    const quickUnlockLabel = document.getElementById('quickAudioUnlockLabel');
    if (quickUnlockBtn) {
      const needsAttention = Boolean(this.app.tts.isMuted || !status.isUnlocked || (this.app.tts.volume <= 0));
      quickUnlockBtn.style.display = needsAttention ? 'inline-flex' : 'none';
      if (quickUnlockLabel) {
        if (this.app.tts.isMuted || this.app.tts.volume <= 0) {
          quickUnlockLabel.textContent = 'Bật Loa';
        } else if (!status.isUnlocked) {
          quickUnlockLabel.textContent = 'Kích hoạt Loa';
        }
      }
    }
  }

  _renderVoiceSelectOptions(selectEl, orderedVoices, activeUri) {
    if (!selectEl || typeof document === 'undefined') return;
    while (selectEl.firstChild) {
      selectEl.removeChild(selectEl.firstChild);
    }
    if (!orderedVoices || orderedVoices.length === 0) {
      const fallbackOpt = document.createElement('option');
      fallbackOpt.value = '';
      fallbackOpt.textContent = 'Mặc định hệ thống (vi-VN)';
      selectEl.appendChild(fallbackOpt);
      return;
    }
    for (const v of orderedVoices) {
      const opt = document.createElement('option');
      opt.value = v.voiceURI || v.name || '';
      opt.textContent = `${v.name || 'Unknown'} (${v.lang || 'vi-VN'})`;
      selectEl.appendChild(opt);
    }
    if (activeUri) {
      selectEl.value = activeUri;
    }
  }

  initWorkspace() {
    this._ensureHighContrastMediaStyles();

    const syncVoiceSelects = () => {
      if (!this.app.tts) return;
      const viVoices = typeof this.app.tts.getVietnameseVoices === 'function'
        ? this.app.tts.getVietnameseVoices()
        : [];
      const allVoices = this.app.tts.availableVoices || [];
      const ordered = viVoices.length > 0
        ? [...viVoices, ...allVoices.filter(v => !viVoices.includes(v))]
        : allVoices;

      const activeUri = this.app.tts.lockedVoiceURI || this.app.tts.currentVoice?.voiceURI || '';
      this._renderVoiceSelectOptions(this.dom.selectVoiceSettings, ordered, activeUri);
      this._renderVoiceSelectOptions(this.dom.selectVoice, ordered, activeUri);
      this.updateVoiceStatusUi();
    };

    if (this.app.tts) {
      syncVoiceSelects();
      if (typeof this.app.tts.onVoicesChange === 'function') {
        this.app.tts.onVoicesChange(() => syncVoiceSelects());
      }
    }

    if (this.dom.selectVoiceSettings && this.app.tts) {
      this.dom.selectVoiceSettings.addEventListener('change', () => {
        this.app.tts.setVoice(this.dom.selectVoiceSettings.value);
        this.updateVoiceStatusUi();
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

    // Điều chỉnh độ lớn loa (đồng bộ thanh trượt trong Cài đặt + thanh nhanh)
    const updateSpeakerVolumeUi = (pct) => {
      const volNum = Math.max(0, Math.min(100, Math.round(pct)));
      if (this.dom.speakerVolumeSettingsSlider) this.dom.speakerVolumeSettingsSlider.value = volNum;
      if (this.dom.speakerVolumeSettingsVal) this.dom.speakerVolumeSettingsVal.textContent = `${volNum}%`;
      if (this.dom.quickSpeakerVolSlider) this.dom.quickSpeakerVolSlider.value = volNum;
      if (this.dom.quickSpeakerVolBadge) this.dom.quickSpeakerVolBadge.textContent = `${volNum}%`;
      if (this.dom.speakerVolIcon) {
        if (volNum === 0) this.dom.speakerVolIcon.textContent = 'volume_off';
        else if (volNum < 50) this.dom.speakerVolIcon.textContent = 'volume_down';
        else this.dom.speakerVolIcon.textContent = 'volume_up';
      }
      this.updateVoiceStatusUi();
    };
    this._updateSpeakerVolumeUi = updateSpeakerVolumeUi;

    if (this.app.tts) {
      const currentPct = Math.round((this.app.tts.volume !== undefined ? this.app.tts.volume : 0.85) * 100);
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

    const runSpeakerTest = () => {
      if (!this.app.tts) return;
      this.app.tts.isMuted = false;
      if (this.dom.audioIcon) {
        this.dom.audioIcon.textContent = 'volume_up';
        this.dom.audioIcon.style.opacity = '1';
      }
      if ((this.app.tts.volume || 0) < 0.85) {
        this.app.tts.setVolume(0.85);
        updateSpeakerVolumeUi(85);
      }
      // Gọi speak() ĐỒNG BỘ ngay trong user click để không bị Chrome Autoplay chặn
      this.app.tts.speak('Xin chào, loa SignCam đang hoạt động tốt!', 'vi', true);

      const status = typeof this.app.tts.getVoiceStatus === 'function'
        ? this.app.tts.getVoiceStatus()
        : { hasVietnameseVoice: false, voiceName: null, onlineFallbackEnabled: false };

      let feedbackMsg = '';
      if (status.hasVietnameseVoice && status.voiceName) {
        feedbackMsg = `🔊 Đang phát bằng giọng: ${status.voiceName} (${Math.round(this.app.tts.volume * 100)}%)`;
      } else if (status.onlineFallbackEnabled) {
        feedbackMsg = `🌐 Đang phát bằng giọng Tiếng Việt dự phòng Online (${Math.round(this.app.tts.volume * 100)}%)`;
      } else {
        feedbackMsg = '⚠️ Không tìm thấy giọng vi-VN trên trình duyệt — đã phát âm báo kiểm tra loa. Gợi ý: dùng Edge (HoaiMy Natural) hoặc bật giọng dự phòng Online bên dưới.';
      }

      const fbEl = typeof document !== 'undefined' ? document.getElementById('ttsTestFeedback') : null;
      if (fbEl) {
        fbEl.style.display = 'block';
        fbEl.textContent = feedbackMsg;
      }
      this.updateVoiceStatusUi();
      if (this.app.showToast) this.app.showToast(feedbackMsg, 4500);
    };
    this.runSpeakerTest = runSpeakerTest;

    if (this.dom.btnTestSpeakerVol && this.app.tts) {
      this.dom.btnTestSpeakerVol.addEventListener('click', runSpeakerTest);
    }

    const btnQuickAudioUnlock = typeof document !== 'undefined' ? document.getElementById('btnQuickAudioUnlock') : null;
    if (btnQuickAudioUnlock && this.app.tts) {
      btnQuickAudioUnlock.addEventListener('click', () => {
        runSpeakerTest();
      });
    }

    const toggleOnlineFallback = typeof document !== 'undefined' ? document.getElementById('toggleTtsOnlineFallback') : null;
    if (toggleOnlineFallback && this.app.tts) {
      toggleOnlineFallback.checked = typeof this.app.tts.isOnlineFallbackEnabled === 'function'
        ? this.app.tts.isOnlineFallbackEnabled()
        : false;
      toggleOnlineFallback.addEventListener('change', (e) => {
        const enabled = Boolean(e.target.checked);
        if (typeof this.app.tts.setOnlineFallbackEnabled === 'function') {
          this.app.tts.setOnlineFallbackEnabled(enabled);
        }
        this.updateVoiceStatusUi();
        if (this.app.showToast) {
          this.app.showToast(
            enabled
              ? '🌐 Đã bật Giọng Tiếng Việt dự phòng (Online — chỉ gửi chữ ngắn).'
              : '🔒 Đã tắt giọng Online — chỉ dùng giọng đọc cục bộ trên thiết bị.',
            3500
          );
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
            listEl.textContent = '';
            const card = document.createElement('div');
            card.style.cssText = 'padding:0.5rem 0.75rem; background:rgba(34,197,94,0.1); border:1px solid rgba(34,197,94,0.3); border-radius:8px; color:var(--accent-green, #22c55e); display:flex; align-items:center; gap:8px;';

            const icon = document.createElement('span');
            icon.className = 'material-symbols-outlined';
            icon.textContent = 'check_circle';

            const labelSpan = document.createElement('span');
            labelSpan.appendChild(document.createTextNode('Đã chọn thiết bị: '));
            const strong = document.createElement('strong');
            strong.textContent = String(device.name || device.id || 'Bluetooth');
            labelSpan.appendChild(strong);

            card.appendChild(icon);
            card.appendChild(labelSpan);
            listEl.appendChild(card);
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
    const connectEspAndSwitchCamera = async (rawUrl) => {
      this.app.deviceHub.connectEsp32(rawUrl);
      if (!this.app.cameraMgr) return;
      try {
        this.app.cameraMgr.setEsp32Ip(rawUrl);
        await this.app.cameraMgr.start(CameraSourceType.ESP32_IOT);
        if (this.dom.btnUseEsp32Camera) this.dom.btnUseEsp32Camera.classList.add('active');
        if (this.dom.cameraSourceLabel) {
          this.dom.cameraSourceLabel.textContent = `LIVE · ESP32-S3 (${this.app.cameraMgr.getEsp32Ip()})`;
        }
      } catch (err) {
        this.app.showToast(`⚠️ Chưa kết nối được cam ESP32: ${err?.message || 'Timeout'}`, 4500);
      }
    };

    if (this.dom.btnSettingConnectEsp && this.app.deviceHub) {
      this.dom.btnSettingConnectEsp.addEventListener('click', () => {
        if (this.dom.espWsInput) {
          void connectEspAndSwitchCamera(this.dom.espWsInput.value);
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
        this.app.showToast(`Đang kết nối ESP32 WebSocket: ${url}`);
        void connectEspAndSwitchCamera(url);
      });
    }
    const btnInstallPwa = this.dom.btnInstallPwa || (typeof document !== 'undefined' ? document.getElementById('btnInstallPwa') : null);
    if (btnInstallPwa) {
      btnInstallPwa.addEventListener('click', async () => {
        if (this._deferredInstallPrompt) {
          try {
            this._deferredInstallPrompt.prompt();
            const choice = await this._deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
              this.app.showToast('✅ Đang cài đặt SignCam AI lên màn hình chính (PWA)...', 4000);
            } else {
              this.app.showToast('Bạn có thể cài đặt lại bất cứ lúc nào từ mục Cài đặt.', 3500);
            }
          } catch (err) {
            console.warn('[SettingsController] PWA prompt error:', err);
          } finally {
            this._deferredInstallPrompt = null;
          }
          return;
        }
        const isStandalone = typeof window !== 'undefined' && (
          (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
          window.navigator.standalone === true
        );
        if (isStandalone) {
          this.app.showToast('✅ Ứng dụng SignCam AI đã được cài đặt ở chế độ PWA!', 4000);
        } else {
          this.app.showToast('📲 Android Chrome: bấm ⋮ → "Cài đặt ứng dụng". iPhone Safari: bấm Chia sẻ ⬆️ → "Thêm vào MH chính".', 6000);
        }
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

  setTheme(theme, { silent = false } = {}) {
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
    if (!silent) {
      this.app.showToast(`Đã chuyển sang giao diện ${themeName}`);
    }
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
      'pov-speak': { vi: 'Dịch', en: 'Translate' },
      'pov-avatar': { vi: 'Robot VSL', en: 'Robot VSL' },
      'learn': { vi: 'Luyện Tập', en: 'Practice' },
      'blind': { vi: 'Khiếm Thị', en: 'Blind' }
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
    this.setTheme(savedTheme, { silent: true });

    this.app.isLeftHanded = localStorage.getItem('signcam_left_handed') === 'true';
    this.app._updateLeftHandedUi();
  }

  populateVoiceSelect() {
    if (!this.app.tts) return;
    const viVoices = typeof this.app.tts.getVietnameseVoices === 'function'
      ? this.app.tts.getVietnameseVoices()
      : [];
    const allVoices = this.app.tts.availableVoices || [];
    const ordered = viVoices.length > 0
      ? [...viVoices, ...allVoices.filter(v => !viVoices.includes(v))]
      : allVoices;
    const activeUri = this.app.tts.lockedVoiceURI || this.app.tts.currentVoice?.voiceURI || '';
    this._renderVoiceSelectOptions(this.dom.selectVoice, ordered, activeUri);
    this._renderVoiceSelectOptions(this.dom.selectVoiceSettings, ordered, activeUri);
  }
}
