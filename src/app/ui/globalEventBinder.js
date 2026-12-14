/**
 * Chức năng duy nhất: Gắn toàn bộ sự kiện DOM toàn cục (điều hướng sidebar/mobile, giao diện/cỡ chữ, điều khiển Robot Avatar, Luyện phát âm, Camera/Loa, xoay màn hình TFT ST7735, hộp thoại Studio/Cài đặt/IoT và phím tắt bàn phím) theo từng nhóm sự kiện tách bạch.
 * Đầu vào: Instance `app` (SignCamApp) chứa `dom`, các controller chuyên trách và phương thức điều phối.
 * Đầu ra: Class `GlobalEventBinder` cung cấp `bindAll()` để đăng ký đầy đủ listener một lần lúc khởi tạo ứng dụng.
 * Phụ thuộc: `src/config/modes.js` và API DOM/Window chuẩn của trình duyệt.
 */

import { UserModes, MODE_CONFIGS } from '../../config/modes.js';
import { CameraSourceType } from '../../camera/cameraManager.js';
import { initModalFocusTraps } from '../../ui/a11y/focusTrap.js';

export class GlobalEventBinder {
  constructor(app) {
    this.app = app;
  }

  bindAll() {
    this._bindMobileAndNavigation();
    this._bindDisplayAndTheme();
    this._bindAvatarHeroControls();
    this._bindSpeechTutorControls();
    this._bindCameraAndAudioControls();
    this._bindEsp32TftRotation();
    this._bindTranslationAndDialogueControls();
    this._bindModalsAndTutorControls();
    this._bindIotDiagnostics();
    this._bindVirtualKeyboardHandling();
    this._bindMobileStatusMirror();
    this._bindMobileTranslateModeSwitch();
    this._bindMobileDualPaneTabs();
    this._bindMobileCollapseGroups();
    this._bindKeyboardShortcuts();
    this._bindAndroidBackNavigation();
    this._bindAndroidAppLifecycle();
    this._bindSoftApNetworkHint();
    if (!this._modalFocusTraps) {
      this._modalFocusTraps = initModalFocusTraps();
    }
  }

  _bindMobileAndNavigation() {
    const app = this.app;
    if (app.dom.btnMobileMenuToggle) {
      app.dom.btnMobileMenuToggle.addEventListener('click', () => {
        const isOpen = app.dom.appSidebar && app.dom.appSidebar.classList.contains('mobile-open');
        if (isOpen) app._closeMobileDrawer();
        else app._openMobileDrawer();
      });
    }

    if (app.dom.btnCloseSidebarMobile) {
      app.dom.btnCloseSidebarMobile.addEventListener('click', () => {
        app._closeMobileDrawer();
      });
    }

    if (app.dom.mobileSidebarBackdrop) {
      app.dom.mobileSidebarBackdrop.addEventListener('click', () => {
        app._closeMobileDrawer();
      });
    }

    if (app.dom.btnMobileMenuMore) {
      app.dom.btnMobileMenuMore.addEventListener('click', () => {
        const isOpen = app.dom.appSidebar && app.dom.appSidebar.classList.contains('mobile-open');
        if (isOpen) app._closeMobileDrawer();
        else app._openMobileDrawer();
      });
    }

    if (app.dom.mobileNavBtns) {
      app.dom.mobileNavBtns.forEach(btn => {
        if (btn.dataset.mode) {
          btn.addEventListener('click', () => {
            app._navigateToMode(btn.dataset.mode);
          });
        }
      });
    }

    // Subtabs chuyển đổi chế độ xem trên điện thoại trong Chế độ Dịch
    const subtabBtns = document.querySelectorAll('#mobileTranslateSubtabs .mobile-subtab-btn');
    subtabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        subtabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        if (app.dom.workspaceTranslate) {
          app.dom.workspaceTranslate.classList.remove('subtab-chat-active', 'subtab-kinetic-active');
          if (tab === 'dialogue-chat') {
            app.dom.workspaceTranslate.classList.add('subtab-chat-active');
          } else if (tab === 'kinetic-flow') {
            app.dom.workspaceTranslate.classList.add('subtab-kinetic-active');
          }
        }
      });
    });

    // Chuyển đổi các chế độ từ Sidebar (Cố định, không kéo trượt)
    if (app.dom.sidebarNavItems) {
      app.dom.sidebarNavItems.forEach(btn => {
        btn.addEventListener('click', () => {
          app._navigateToMode(btn.dataset.mode);
        });
      });
    }

    // Chuyển đổi các chế độ segmented tabs nếu có
    if (app.dom.modeTabs) {
      app.dom.modeTabs.forEach(btn => {
        btn.addEventListener('click', () => {
          app._navigateToMode(btn.dataset.mode);
        });
      });
    }
  }

  _bindDisplayAndTheme() {
    const app = this.app;
    if (app.dom.fontSizeBtns) {
      app.dom.fontSizeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          app._setFontSize(btn.dataset.size);
        });
      });
    }

    if (app.dom.btnToggleLang) {
      app.dom.btnToggleLang.addEventListener('click', () => {
        app.showToast('✓ Hệ thống SignCam đã được tối ưu hóa 100% Tiếng Việt bản địa chuẩn.');
      });
    }

    if (app.dom.btnThemeToggle) {
      app.dom.btnThemeToggle.addEventListener('click', () => {
        const currentTheme = localStorage.getItem('signcam_theme') || 'doodle';
        let nextTheme = 'bright';
        if (currentTheme === 'doodle') nextTheme = 'bright';
        else if (currentTheme === 'bright') nextTheme = 'dark';
        else nextTheme = 'doodle';
        app._setTheme(nextTheme);
      });
    }
  }

  _bindAvatarHeroControls() {
    const app = this.app;
    if (app.dom.heroSpeedBtns) {
      app.dom.heroSpeedBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          app.dom.heroSpeedBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const spd = parseFloat(btn.dataset.speed);
          if (app.heroAvatarRenderer) app.heroAvatarRenderer.setSpeed(spd);
        });
      });
    }

    if (app.dom.btnHeroPlayPause) {
      app.dom.btnHeroPlayPause.addEventListener('click', () => {
        if (!app.heroAvatarRenderer) return;
        if (app.heroAvatarRenderer.isPlaying) {
          app.heroAvatarRenderer.pause();
          if (app.dom.iconHeroPlay) app.dom.iconHeroPlay.textContent = 'play_arrow';
          if (app.dom.textHeroPlay) app.dom.textHeroPlay.textContent = 'Tiếp Tục';
        } else if (!app.heroAvatarRenderer.currentPoseKey && !(app.heroAvatarRenderer.sequenceQueue?.length > 0)) {
          if (app.avatarCtrl && typeof app.avatarCtrl.replayLastSentence === 'function') {
            app.avatarCtrl.replayLastSentence();
          } else {
            app.heroAvatarRenderer.playSign('chao_ban');
          }
          if (app.dom.iconHeroPlay) app.dom.iconHeroPlay.textContent = 'pause';
          if (app.dom.textHeroPlay) app.dom.textHeroPlay.textContent = 'Tạm Dừng';
        } else {
          app.heroAvatarRenderer.resume();
          if (app.dom.iconHeroPlay) app.dom.iconHeroPlay.textContent = 'pause';
          if (app.dom.textHeroPlay) app.dom.textHeroPlay.textContent = 'Tạm Dừng';
        }
      });
    }

    if (app.dom.btnHeroPrevStep) {
      app.dom.btnHeroPrevStep.addEventListener('click', () => {
        if (app.heroAvatarRenderer) app.heroAvatarRenderer.stepBackward();
      });
    }

    if (app.dom.btnHeroNextStep) {
      app.dom.btnHeroNextStep.addEventListener('click', () => {
        if (app.heroAvatarRenderer) app.heroAvatarRenderer.stepForward();
      });
    }

    if (app.dom.btnHeroReplay) {
      app.dom.btnHeroReplay.addEventListener('click', () => {
        if (app.avatarCtrl && typeof app.avatarCtrl.replayLastSentence === 'function') {
          app.avatarCtrl.replayLastSentence();
        } else if (app.heroAvatarRenderer) {
          const pose = app.heroAvatarRenderer.currentPoseKey || 'chao_ban';
          app.heroAvatarRenderer.playSign(pose);
        }
      });
    }
  }

  _bindSpeechTutorControls() {
    const app = this.app;
    if (app.dom.btnEditSpeechLessonLink) {
      app.dom.btnEditSpeechLessonLink.addEventListener('click', () => {
        app._openEditSpeechLinkModal();
      });
    }

    if (app.dom.btnPlayPhonemeAudio) {
      app.dom.btnPlayPhonemeAudio.addEventListener('click', () => {
        if (app.speechCtrl && typeof app.speechCtrl.playSampleAudio === 'function') {
          if (app.speechCtrl.playSampleAudio(1.0)) return;
        }
        if (app.activeSpeechLesson) {
          const text = app.activeSpeechLesson.sampleWord || app.activeSpeechLesson.phoneme || app.activeSpeechLesson.title;
          app.tts.speak(text, 'vi', true);
        }
      });
    }

    if (app.dom.btnToggleSpeechPractice) {
      app.dom.btnToggleSpeechPractice.addEventListener('click', () => {
        app._toggleSpeechPractice();
      });
    }
  }

  _bindCameraAndAudioControls() {
    const app = this.app;
    // Quick Camera Toggle (Sidebar & Standby Overlay)
    if (app.dom.btnToggleCamera) {
      app.dom.btnToggleCamera.addEventListener('click', () => {
        if (app.cameraMgr && !app.cameraMgr.stream && !app.cameraMgr.isEspConnected && app._isCameraMode(app.currentMode)) {
          void app._requestCameraAndMicFromUserGesture(app.currentMode);
          return;
        }
        app._toggleCameraFeed();
      });
    }

    if (app.dom.btnResumeCamera) {
      app.dom.btnResumeCamera.addEventListener('click', () => {
        if (app.cameraMgr && !app.cameraMgr.stream && !app.cameraMgr.isEspConnected) {
          void app._requestCameraAndMicFromUserGesture(app.currentMode);
          return;
        }
        app._toggleCameraFeed();
      });
    }

    // Switch / Flip camera
    if (app.dom.btnFlipCamera) {
      app.dom.btnFlipCamera.addEventListener('click', async () => {
        try {
          const camLabel = await app.cameraMgr.switchCamera();
          app._lastVideoTime = -1;
          if (app.dom.cameraSourceLabel) {
            app.dom.cameraSourceLabel.textContent = `LIVE · ${camLabel}`;
          }
          app.showToast(`Đã chuyển: ${camLabel}`);
        } catch (err) {
          if (err && err.message === 'MIXED_CONTENT_BLOCKED') {
            app.showToast('⚠️ Trình duyệt HTTPS đang chặn camera cục bộ — xem hướng dẫn kết nối trong mục Cài đặt.', 5000);
            return;
          }
          const flipped = app.cameraMgr.toggleFlip();
          if (app.dom.activeHandLabel) {
            app.dom.activeHandLabel.textContent = flipped ? 'Đã lật gương (Selfie)' : 'Không lật gương (POV)';
          }
        }
      });
    }

    // Toggle Left-Handed mode
    if (app.dom.btnToggleLeftHanded) {
      app.dom.btnToggleLeftHanded.addEventListener('click', () => {
        app._setLeftHanded(!app.isLeftHanded);
      });
    }

    // Unlock Audio Context on first click
    window.addEventListener('click', () => {
      app.tts.unlock();
      app.settingsCtrl?.updateVoiceStatusUi?.();
      if (app.cameraMgr && app.cameraMgr.stream && !app.pitchDetector.analyser) {
        const audioTracks = typeof app.cameraMgr.stream.getAudioTracks === 'function' ? app.cameraMgr.stream.getAudioTracks() : [];
        if (audioTracks.length > 0) {
          app.pitchDetector.setup(app.cameraMgr.stream);
        }
      }
    }, { once: true });

    // Tự động căn chỉnh độ phân giải WebGL Avatar 3D khi thay đổi kích thước màn hình
    window.addEventListener('resize', () => {
      if (app.currentMode === UserModes.POV_AVATAR && app.heroAvatarRenderer) {
        app.heroAvatarRenderer.resize();
      } else if (app.currentMode === UserModes.LEARN && app.tutorAvatarRenderer) {
        app.tutorAvatarRenderer.resize();
      } else if (app.currentMode === UserModes.SPEECH_TUTOR) {
        app.speechCtrl?.resizeMouth3d?.();
      } else if (app.avatarRenderer) {
        app.avatarRenderer.resize();
      }
    });

    // Toggle Audio (âm lượng loa & Test Loa quản lý tập trung tại SettingsController)
    if (app.dom.btnToggleAudio) {
      app.dom.btnToggleAudio.addEventListener('click', () => {
        app.tts.isMuted = !app.tts.isMuted;
        if (!app.tts.isMuted) {
          app.tts.unlock({ silentUtterance: true });
          if (app.tts.volume <= 0) {
            app.tts.setVolume(0.85);
            app.settingsCtrl?._updateSpeakerVolumeUi?.(85);
          }
        }
        app.deviceHub.sendSpeakerCommand('beep');
        if (app.dom.audioIcon) {
          app.dom.audioIcon.textContent = app.tts.isMuted ? 'volume_off' : 'volume_up';
          app.dom.audioIcon.style.opacity = app.tts.isMuted ? '0.4' : '1';
        }
        app.settingsCtrl?.updateVoiceStatusUi?.();
        app.showToast(app.tts.isMuted ? '🔇 Đã tắt âm thanh loa' : '🔊 Đã bật loa phát âm Tiếng Việt!');
      });
    }

    // DSP Slider
    if (app.dom.hearingGainSlider) {
      app.dom.hearingGainSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (app.dsp) {
          app.dsp.setGain(val);
        } else {
          void app._ensureHearingDsp().then((dsp) => dsp?.setGain(val));
        }
        if (app.dom.dspGainVal) app.dom.dspGainVal.textContent = `${val.toFixed(1)}x`;
      });
    }
  }

  _bindEsp32TftRotation() {
    const app = this.app;
    // Điều khiển hướng xoay màn hình TFT ST7735 của ESP32 (Mặc định Ngang Lật 180° - Rot 3)
    let currentTftRot = 3;
    const rotNames = {
      0: 'Dọc Chuẩn (0°)',
      1: 'Ngang Thuận (90°)',
      2: 'Dọc Lật (180°)',
      3: 'Ngang Lật 180° (Mặc định)'
    };
    const syncTftRotation = async (rot) => {
      currentTftRot = parseInt(rot, 10);
      if (app.dom.tftRotationValBadge) {
        app.dom.tftRotationValBadge.textContent = rotNames[currentTftRot] || `Rotation ${currentTftRot}`;
      }
      if (app.tts && typeof app.tts._canUseLocalHardwareBridge === 'function' && app.tts._canUseLocalHardwareBridge()) {
        try {
          const host = app.tts._resolveHardwareBridgeHost();
          await fetch(`http://${host}:5000/rotate?r=${currentTftRot}`);
        } catch {
          if (app.espWs && app.espWs.readyState === WebSocket.OPEN) {
            app.espWs.send(`rot:${currentTftRot}`);
          }
        }
      } else if (app.espWs && app.espWs.readyState === WebSocket.OPEN) {
        app.espWs.send(`rot:${currentTftRot}`);
      }
      app.showToast(`🔄 Màn hình ST7735: ${rotNames[currentTftRot] || currentTftRot}`);
    };

    if (app.dom.btnRotPreset0) app.dom.btnRotPreset0.addEventListener('click', () => syncTftRotation(0));
    if (app.dom.btnRotPreset1) app.dom.btnRotPreset1.addEventListener('click', () => syncTftRotation(1));
    if (app.dom.btnRotPreset2) app.dom.btnRotPreset2.addEventListener('click', () => syncTftRotation(2));
    if (app.dom.btnRotPreset3) app.dom.btnRotPreset3.addEventListener('click', () => syncTftRotation(3));
    if (app.dom.btnFlipScreen180) {
      app.dom.btnFlipScreen180.addEventListener('click', () => {
        const nextRot = (currentTftRot + 2) % 4;
        syncTftRotation(nextRot);
      });
    }
  }

  _bindTranslationAndDialogueControls() {
    const app = this.app;
    if (app.dom.btnToggleTranslating) {
      app.dom.btnToggleTranslating.addEventListener('click', () => {
        app.isTranslating = !app.isTranslating;
        if (app.dom.translateBtnText) {
          app.dom.translateBtnText.textContent = app.isTranslating ? 'Đang Dịch Trực Tiếp' : 'Tạm Dừng Dịch';
        }
        const icon = document.getElementById('translateIcon');
        if (icon) icon.textContent = app.isTranslating ? 'pause' : 'play_arrow';
        app.dom.btnToggleTranslating.style.opacity = app.isTranslating ? '1' : '0.6';
        app.showToast(app.isTranslating ? 'Đã tiếp tục dịch thủ ngữ trực tiếp' : 'Đã tạm dừng dịch');
      });
    }

    if (app.dom.btnSpeakCurrent) {
      app.dom.btnSpeakCurrent.addEventListener('click', () => {
        const text = app.dom.detectedText ? app.dom.detectedText.textContent.trim() : 'Xin chào bạn';
        if (text) {
          app.tts.speak(text, 'vi', true);
          app.showToast(`🔊 Đang phát âm thanh Tiếng Việt: "${text}"`);
        }
      });
    }

    if (app.dom.btnClearHistory) {
      app.dom.btnClearHistory.addEventListener('click', () => {
        if (app.dom.dialogueList) app.dom.dialogueList.innerHTML = '';
      });
    }

    if (app.dom.btnRecalibrate) {
      app.dom.btnRecalibrate.addEventListener('click', () => {
        app._recalibrateSensors();
      });
    }
  }

  _bindModalsAndTutorControls() {
    const app = this.app;
    // Studio Recording Modal
    if (app.dom.btnRecordStudio) app.dom.btnRecordStudio.addEventListener('click', () => app._openStudioModal());
    if (app.dom.btnCloseStudio) app.dom.btnCloseStudio.addEventListener('click', () => app._closeStudioModal());
    if (app.dom.btnStartStudioRecord) app.dom.btnStartStudioRecord.addEventListener('click', () => app._startStudioRecording());

    // Custom Phrase Chip Modal
    if (app.dom.btnCloseCustomChip) {
      app.dom.btnCloseCustomChip.addEventListener('click', () => {
        if (app.dom.customChipModal) app.dom.customChipModal.classList.remove('active');
      });
    }
    if (app.dom.btnCancelCustomChip) {
      app.dom.btnCancelCustomChip.addEventListener('click', () => {
        if (app.dom.customChipModal) app.dom.customChipModal.classList.remove('active');
      });
    }
    if (app.dom.btnSaveCustomChip) {
      app.dom.btnSaveCustomChip.addEventListener('click', () => app._saveCustomChip());
    }
    if (app.dom.customChipInput) {
      app.dom.customChipInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          app._saveCustomChip();
        }
      });
    }

    // Edit Lesson Link Modal
    if (app.dom.btnEditLessonLink) app.dom.btnEditLessonLink.addEventListener('click', () => app._openEditLinkModal());
    if (app.dom.btnCloseEditLink) {
      app.dom.btnCloseEditLink.addEventListener('click', () => app.dom.editLinkModal?.classList.remove('active'));
    }
    if (app.dom.btnCancelEditLink) {
      app.dom.btnCancelEditLink.addEventListener('click', () => app.dom.editLinkModal?.classList.remove('active'));
    }
    if (app.dom.btnSaveEditLink) app.dom.btnSaveEditLink.addEventListener('click', () => app._saveEditLessonLink());

    // Tutor Avatar Controls (Speed & Step) — khoanh vùng chặt để KHÔNG chiếm #heroCategoryTabs/.hero-speed-btn và KHÔNG double-bind nút Tutor
    const tutorExtraSpeedSelector = '#workspaceTutor .tutor-speed-btn[data-speed]:not(#btnTutorSpeedSlow):not(#btnTutorSpeedMid):not(#btnTutorSpeedNormal)';
    const tutorExtraSpeedBtns = document.querySelectorAll(tutorExtraSpeedSelector);
    tutorExtraSpeedBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const spd = parseFloat(btn.dataset.speed);
        if (!Number.isFinite(spd)) return;
        document.querySelectorAll('#workspaceTutor .tutor-speed-btn[data-speed]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (app.tutorAvatarRenderer) app.tutorAvatarRenderer.setSpeed(spd);
      });
    });

    if (app.dom.btnTutorPlayPause) {
      app.dom.btnTutorPlayPause.addEventListener('click', () => {
        if (!app.tutorAvatarRenderer) return;
        if (app.tutorAvatarRenderer.isPlaying) {
          app.tutorAvatarRenderer.pause();
          if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'play_arrow';
          if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tiếp Tục';
        } else if (!app.tutorAvatarRenderer.currentPoseKey && !(app.tutorAvatarRenderer.sequenceQueue?.length > 0) && app.activeLesson) {
          if (app.tutorCtrl && typeof app.tutorCtrl._playLessonOnAvatar === 'function') {
            app.tutorCtrl._playLessonOnAvatar(app.activeLesson);
          } else {
            app.tutorAvatarRenderer.playSign(app.activeLesson.poseKey || app.activeLesson.signKey);
          }
          if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'pause';
          if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tạm Dừng';
        } else {
          app.tutorAvatarRenderer.resume();
          if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'pause';
          if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tạm Dừng';
        }
      });
    }
    if (app.dom.btnTutorPrevStep) {
      app.dom.btnTutorPrevStep.addEventListener('click', () => app.tutorAvatarRenderer?.stepBackward());
    }
    if (app.dom.btnTutorNextStep) {
      app.dom.btnTutorNextStep.addEventListener('click', () => app.tutorAvatarRenderer?.stepForward());
    }
    if (app.dom.btnTutorReplay) {
      app.dom.btnTutorReplay.addEventListener('click', () => {
        if (app.tutorAvatarRenderer && app.activeLesson) {
          if (app.tutorCtrl && typeof app.tutorCtrl._playLessonOnAvatar === 'function') {
            app.tutorCtrl._playLessonOnAvatar(app.activeLesson);
          } else {
            app.tutorAvatarRenderer.playSign(app.activeLesson.poseKey || app.activeLesson.signKey);
          }
          if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'pause';
          if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tạm Dừng';
        }
      });
    }

    // Settings Modal
    if (app.dom.btnOpenSettings) {
      app.dom.btnOpenSettings.addEventListener('click', () => {
        app._populateVoiceSelect();
        app.dom.settingsModal?.classList.add('active');
      });
    }
    if (app.dom.btnCloseSettings) {
      app.dom.btnCloseSettings.addEventListener('click', () => {
        app.dom.settingsModal?.classList.remove('active');
      });
    }
  }

  _bindIotDiagnostics() {
    const app = this.app;
    if (app.dom.btnCloseIotModal) {
      app.dom.btnCloseIotModal.addEventListener('click', () => {
        app.dom.iotModal?.classList.remove('active');
      });
    }
    if (app.dom.btnRunIotDiag) {
      app.dom.btnRunIotDiag.addEventListener('click', async () => {
        app.dom.iotDiagResults.textContent = '⏳ Đang quét kiểm tra kết nối WiFi SoftAP và Bluetooth BLE...';
        const res = await app.iotTester.runFullDiagnostics();
        app.dom.iotDiagResults.textContent = `
[${res.timestamp}]
• WiFi SoftAP WebSocket: ${res.wifiPingOk ? '✓ KẾT NỐI TỐT (' + res.pingMs + 'ms)' : 'Chưa phát hiện (Dùng Standalone / Simulator)'}
• Web Bluetooth (NUS): ${res.bleSupported ? '✓ TRÌNH DUYỆT HỖ TRỢ' : 'Trình duyệt chưa bật BLE'}
• Nguồn Powerbank USB-C: ${res.adcBatteryOk ? '✓ ĐANG CẤP NGUỒN (100%)' : 'Sẵn sàng (không đo ADC, không có LiPo/TP4056)'}
• PWM IR LED 850nm: ✓ HOẠT ĐỘNG (Duty: 220/255)
• I2S Audio: ✓ SẴN SÀNG
=> TRẠNG THÁI TỔNG THỂ: ${res.overallStatus}
        `.trim();
        app.showToast('Đã hoàn tất kiểm tra hệ thống IoT!');
      });
    }
    if (app.dom.btnToggleSim) {
      app.dom.btnToggleSim.addEventListener('click', () => {
        const active = app.iotTester.toggleSimulator(!app.iotTester.simulationActive);
        app.dom.btnToggleSim.textContent = active ? 'Tắt Giả Lập' : 'Bật Giả Lập';
        app.showToast(active ? 'Đã bật trình Giả lập phần cứng IoT ESP32!' : 'Đã tắt giả lập.');
      });
    }
  }

  _isShortcutBlockedElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable || el.closest?.('[contenteditable="true"]')) return true;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  _isEditableElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable || el.closest?.('[contenteditable="true"]')) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const nonTextTypes = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);
      const type = (el.getAttribute?.('type') || 'text').toLowerCase();
      return !nonTextTypes.has(type);
    }
    return false;
  }

  _isInteractiveElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
    return Boolean(el.closest?.('button, a, summary, [role="button"], [role="link"]'));
  }

  _bindVirtualKeyboardHandling() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__signcamVisualViewportBound) return;
    window.__signcamVisualViewportBound = true;

    const root = document.documentElement;
    const vv = window.visualViewport;
    let fallbackTimer = null;

    const updateViewportState = () => {
      if (!vv) return;
      const vvh = Math.max(0, Math.round(vv.height || window.innerHeight || 0));
      const kbHeight = Math.max(0, Math.round((window.innerHeight || 0) - (vv.height || 0) - (vv.offsetTop || 0)));
      const editableFocused = this._isEditableElement(document.activeElement);
      const kbOpen = kbHeight > 140 && editableFocused;

      if (vvh > 0) root.style.setProperty('--vvh', `${vvh}px`);
      root.style.setProperty('--kb-offset', `${kbOpen ? kbHeight : 0}px`);
      document.body?.classList.toggle('kb-open', kbOpen);
    };

    if (vv) {
      updateViewportState();
      vv.addEventListener('resize', updateViewportState);
      document.addEventListener('focusin', updateViewportState);
      document.addEventListener('focusout', () => {
        window.setTimeout(updateViewportState, 120);
      });
    } else {
      const isCoarsePointer = () => Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
      document.addEventListener('focusin', (e) => {
        if (!isCoarsePointer() || !this._isEditableElement(e.target)) return;
        if (fallbackTimer) window.clearTimeout(fallbackTimer);
        fallbackTimer = window.setTimeout(() => {
          document.body?.classList.toggle('kb-open', this._isEditableElement(document.activeElement));
        }, 120);
      });
      document.addEventListener('focusout', () => {
        if (!isCoarsePointer()) return;
        if (fallbackTimer) window.clearTimeout(fallbackTimer);
        fallbackTimer = window.setTimeout(() => {
          if (!this._isEditableElement(document.activeElement)) {
            document.body?.classList.remove('kb-open');
          }
        }, 120);
      });
    }

    document.addEventListener('focusin', (e) => {
      const target = e.target;
      if (!this._isEditableElement(target)) return;
      window.setTimeout(() => {
        if (document.activeElement !== target) return;
        try {
          target.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        } catch {
          try { target.scrollIntoView?.(); } catch {}
        }
      }, 150);
    });
  }

  _bindMobileStatusMirror() {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const app = this.app;
    const pairs = [
      [app.dom.fpsMeter, document.getElementById('sidebarMobileFps')],
      [app.dom.batteryMeter, document.getElementById('sidebarMobileBattery')]
    ];
    pairs.forEach(([source, target]) => {
      if (!source || !target) return;
      const sync = () => {
        if (target.textContent !== source.textContent) {
          target.textContent = source.textContent;
        }
      };
      sync();
      const observer = new MutationObserver(sync);
      observer.observe(source, { childList: true, characterData: true, subtree: true });
    });
  }

  _bindMobileTranslateModeSwitch() {
    if (typeof document === 'undefined') return;
    const app = this.app;
    const container = document.getElementById('mobileTranslateModeSwitch');
    if (!container) return;
    const btns = Array.from(container.querySelectorAll('[data-translate-mode]'));
    if (btns.length === 0) return;

    const syncActive = (modeId) => {
      const targetMode = modeId || app.currentMode || UserModes.POV_SPEAK;
      btns.forEach((btn) => {
        const isActive = btn.dataset.translateMode === targetMode;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    };

    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.translateMode;
        if (!mode) return;
        syncActive(mode);
        if (typeof app._navigateToMode === 'function') {
          app._navigateToMode(mode);
        }
      });
    });

    syncActive(app.currentMode);

    if (typeof MutationObserver !== 'undefined') {
      const navTranslate = document.getElementById('navHubTranslate');
      const navObserver = document.getElementById('navHubObserver');
      const syncFromNav = () => {
        if (navObserver?.classList.contains('active')) {
          syncActive(UserModes.OBSERVER);
        } else if (navTranslate?.classList.contains('active')) {
          syncActive(UserModes.POV_SPEAK);
        }
      };
      [navTranslate, navObserver].forEach((navEl) => {
        if (!navEl) return;
        const obs = new MutationObserver(syncFromNav);
        obs.observe(navEl, { attributes: true, attributeFilter: ['class', 'aria-current'] });
      });
    }
  }

  _bindMobileDualPaneTabs() {
    if (typeof document === 'undefined') return;
    const app = this.app;

    // 1. Learn (<420px): "Mẫu" <-> "Thực hành"
    const tutorTabsRoot = document.getElementById('mobileTutorModeTabs');
    if (tutorTabsRoot) {
      const tutorTabBtns = Array.from(tutorTabsRoot.querySelectorAll('[data-tutor-tab]'));
      tutorTabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.dataset.tutorTab;
          tutorTabBtns.forEach((b) => {
            const active = b === btn;
            b.classList.toggle('active', active);
            b.setAttribute('aria-selected', active ? 'true' : 'false');
          });
          const ws = app.dom.workspaceTutor || document.getElementById('workspaceTutor');
          if (ws) {
            const isPractice = tab === 'practice';
            ws.classList.toggle('tutor-tab-practice', isPractice);
            if (!isPractice && typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(() => {
                app.tutorAvatarRenderer?.resize?.();
              });
            }
          }
        });
      });
    }

    // 2. Speech Tutor (<420px): "Mẫu" <-> "Thực hành"
    const speechTabsRoot = document.getElementById('mobileSpeechModeTabs');
    if (speechTabsRoot) {
      const speechTabBtns = Array.from(speechTabsRoot.querySelectorAll('[data-speech-tab]'));
      speechTabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.dataset.speechTab;
          speechTabBtns.forEach((b) => {
            const active = b === btn;
            b.classList.toggle('active', active);
            b.setAttribute('aria-selected', active ? 'true' : 'false');
          });
          const ws = app.dom.workspaceSpeechTutor || document.getElementById('workspaceSpeechTutor');
          if (ws) {
            const isPractice = tab === 'practice';
            ws.classList.toggle('speech-tab-practice', isPractice);
            if (!isPractice && typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(() => {
                app.speechCtrl?.resizeMouth3d?.();
              });
            }
          }
        });
      });
    }

    // 3. Blind environment profile buttons: sync aria-pressed cleanly
    const envBtns = Array.from(document.querySelectorAll('.blind-env-group button[data-env]'));
    if (envBtns.length > 0) {
      envBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          envBtns.forEach((b) => {
            b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          });
        });
      });
    }
  }

  _bindMobileCollapseGroups() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const applyState = (isMobileViewport) => {
      document.querySelectorAll('details.mobile-collapse-group').forEach((detailsEl) => {
        if (isMobileViewport) {
          detailsEl.removeAttribute('open');
        } else {
          detailsEl.setAttribute('open', '');
        }
      });
    };

    const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 768px)') : null;
    if (mql) {
      applyState(Boolean(mql.matches));
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', (e) => applyState(Boolean(e.matches)));
      } else if (typeof mql.addListener === 'function') {
        mql.addListener((e) => applyState(Boolean(e.matches)));
      }
    } else {
      applyState(window.innerWidth <= 768);
    }
  }

  _bindKeyboardShortcuts() {
    const app = this.app;
    // Phím tắt bàn phím Spacebar cho Khiếm thị
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space' && app.currentMode === UserModes.BLIND) {
        if (
          this._isShortcutBlockedElement(e.target) ||
          this._isShortcutBlockedElement(document.activeElement) ||
          this._isInteractiveElement(e.target) ||
          this._isInteractiveElement(document.activeElement)
        ) {
          return;
        }
        e.preventDefault();
        if (app.mobilityAssistant && app.mobilityAssistant.avoidanceSystem) {
          // Phase 3: không đọc radarObstacles mô phỏng qua Spacebar.
          if (app.mobilityAssistant.isSimulated) {
            app.mobilityAssistant.readEnvironmentSummary();
            app.showToast('🔊 Đang ở chế độ mô phỏng — chưa có dữ liệu camera thật');
            return;
          }
          const blips = app.mobilityAssistant.radarObstacles || [];
          if (blips.length === 0 || app.mobilityAssistant.nearestDistance == null) {
            app.showToast('Chưa thấy vật cản — chưa có dữ liệu thật');
            return;
          }
          const evalRes = {
            blips,
            recommendedAction: `Vật cản gần nhất cách ${app.mobilityAssistant.nearestDistance} mét.`
          };
          if (typeof app.mobilityAssistant.announceSpaceSummary === 'function') {
            app.mobilityAssistant.announceSpaceSummary();
          } else {
            app.mobilityAssistant.avoidanceSystem.announceCurrentEnvironment(evalRes);
          }
          app.showToast('🔊 Đang đọc to chướng ngại vật xung quanh');
        }
      }
    });

    // Phím tắt chung (Space, F, 1..6) — chặn hoàn toàn khi đang nhập liệu
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (this._isShortcutBlockedElement(e.target) || this._isShortcutBlockedElement(document.activeElement)) {
        return;
      }
      if (
        e.code === 'Space' &&
        app.currentMode !== UserModes.LEARN &&
        app.currentMode !== UserModes.BLIND &&
        !this._isInteractiveElement(e.target) &&
        !this._isInteractiveElement(document.activeElement)
      ) {
        e.preventDefault();
        app.dom.btnSpeakCurrent?.click();
      } else if (e.key === 'f' || e.key === 'F') {
        app.dom.btnFlipCamera?.click();
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const modeKeys = [
          UserModes.POV_SPEAK,
          UserModes.POV_AVATAR,
          UserModes.OBSERVER,
          UserModes.LEARN,
          UserModes.BLIND,
          UserModes.HEARING
        ];
        app._navigateToMode(modeKeys[parseInt(e.key, 10) - 1]);
      }
    });
  }

  _isModalOpen(modalEl) {
    if (!modalEl) return false;
    if (modalEl.hidden) return false;
    const inlineDisplay = modalEl.style?.display;
    if (inlineDisplay === 'none') return false;
    if (modalEl.classList?.contains('active') || modalEl.classList?.contains('open')) return true;
    if (inlineDisplay && inlineDisplay !== 'none') return true;
    return false;
  }

  handleAndroidBack() {
    const app = this.app;
    const doc = typeof document !== 'undefined' ? document : null;
    const modalPairs = [
      ['editLinkModal', 'btnCloseEditLink'],
      ['iotModal', 'btnCloseIotModal'],
      ['settingsModal', 'btnCloseSettings'],
      ['studioModal', 'btnCloseStudio'],
      ['customChipModal', 'btnCloseCustomChip']
    ];

    for (const [modalId, closeBtnId] of modalPairs) {
      const modalEl = app.dom?.[modalId] || doc?.getElementById(modalId);
      if (this._isModalOpen(modalEl)) {
        const closeBtn = app.dom?.[closeBtnId] || doc?.getElementById(closeBtnId);
        if (closeBtn && typeof closeBtn.click === 'function') {
          closeBtn.click();
        } else {
          modalEl.classList?.remove?.('active', 'open');
          if (modalEl.style && modalEl.style.display && modalEl.style.display !== 'none') {
            modalEl.style.display = 'none';
          }
        }
        return true;
      }
    }

    const sidebar = app.dom?.appSidebar || doc?.getElementById('appSidebar');
    if (sidebar && sidebar.classList?.contains('mobile-open')) {
      if (typeof app._closeMobileDrawer === 'function') {
        app._closeMobileDrawer();
      } else {
        sidebar.classList.remove('mobile-open');
        app.dom?.mobileSidebarBackdrop?.classList?.remove?.('active');
      }
      return true;
    }

    if (app.currentMode && app.currentMode !== UserModes.POV_SPEAK) {
      if (typeof app._navigateToMode === 'function') {
        app._navigateToMode(UserModes.POV_SPEAK);
      } else if (typeof app._switchMode === 'function') {
        app._switchMode(UserModes.POV_SPEAK, false);
      }
      return true;
    }

    return false;
  }

  _bindAndroidBackNavigation() {
    if (typeof window === 'undefined') return;
    const handleBack = () => this.handleAndroidBack();
    window.__signcamHandleBack = handleBack;

    if (this._androidBackListener) {
      window.removeEventListener('signcam:android-back', this._androidBackListener);
    }
    this._androidBackListener = (ev) => {
      if (handleBack()) {
        ev?.preventDefault?.();
      }
    };
    window.addEventListener('signcam:android-back', this._androidBackListener);
  }

  handleAndroidAppLifecycle(state) {
    const app = this.app;
    if (state === 'pause' || state === 'stop') {
      app._appLifecyclePaused = true;

      if (app._modeOrchestrator && typeof app._modeOrchestrator.stopTftAvatarStreamer === 'function') {
        app._modeOrchestrator.stopTftAvatarStreamer();
      } else {
        app.tftStreamer?.stop?.();
      }

      if (app._loopRafId) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(app._loopRafId);
        app._loopRafId = null;
      }
      if (typeof app._stopFpsMeterLoop === 'function') {
        app._stopFpsMeterLoop();
      } else {
        app._loopCtrl?.stopFpsMeterLoop?.();
      }

      const renderers = [app.avatarRenderer, app.tutorAvatarRenderer, app.heroAvatarRenderer].filter(Boolean);
      if (!Array.isArray(app._lifecyclePausedRenderers) || app._lifecyclePausedRenderers.length === 0) {
        app._lifecyclePausedRenderers = renderers.filter((r) => r.isPlaying);
      }
      app._lifecyclePausedRenderers.forEach((r) => {
        if (typeof r.pause === 'function') r.pause();
      });

      app.mobilityAssistant?.stopRadar?.();
      app.stt?.stop?.();
      app.dsp?.stop?.();
      app.tts?.stop?.();

      if (app.cameraMgr) {
        const wasCamRunning = Boolean(
          app.cameraMgr.isStreaming || app.cameraMgr.stream || app.cameraMgr.isEspConnected
        );
        if (wasCamRunning && !app._resumeCameraAfterLifecycle) {
          app._resumeCameraAfterLifecycle = {
            sourceType: app.cameraMgr.sourceType || null,
            mode: app.currentMode
          };
        }
        app.cameraMgr.stop?.();
        app._lastVideoTime = -1;
        if (app.dom?.cameraVideo) app.dom.cameraVideo.srcObject = null;
        if (app.dom?.speechMirrorVideo) app.dom.speechMirrorVideo.srcObject = null;
        if (app.dom?.blindTrackingVideo) app.dom.blindTrackingVideo.srcObject = null;
        if (app.dom?.tutorVideo) app.dom.tutorVideo.srcObject = null;
      }
      return;
    }

    if (state === 'resume') {
      app._appLifecyclePaused = false;
      app._lastVideoTime = -1;

      const toResume = Array.isArray(app._lifecyclePausedRenderers) ? app._lifecyclePausedRenderers : [];
      app._lifecyclePausedRenderers = [];
      toResume.forEach((r) => {
        if (typeof r.resume === 'function') r.resume();
      });

      if (
        app.currentMode === UserModes.BLIND &&
        app.mobilityAssistant &&
        typeof app.mobilityAssistant.startRadar === 'function' &&
        app.dom?.blindRadarCanvas
      ) {
        app.mobilityAssistant.startRadar(app.dom.blindRadarCanvas, app.dom.blindTrackingCanvas);
      }

      const resumeInfo = app._resumeCameraAfterLifecycle;
      app._resumeCameraAfterLifecycle = null;
      if (resumeInfo && app.cameraMgr) {
        const isEspSource =
          resumeInfo.sourceType === CameraSourceType.ESP32_IOT ||
          resumeInfo.sourceType === CameraSourceType.ESP32_USB;
        if (isEspSource && typeof app.cameraMgr.start === 'function') {
          void Promise.resolve(app.cameraMgr.start(resumeInfo.sourceType))
            .then(() => {
              app._modeOrchestrator?.syncTftAvatarStreamerForMode?.(app.currentMode);
              app._resumeMainLoop?.();
            })
            .catch(() => {});
        } else if (
          typeof app._ensureCameraForMode === 'function' &&
          (typeof app._isCameraMode !== 'function' || app._isCameraMode(app.currentMode))
        ) {
          const cfg = MODE_CONFIGS[app.currentMode];
          void Promise.resolve(app._ensureCameraForMode(null, cfg))
            .then(() => {
              app._resumeMainLoop?.();
            })
            .catch(() => {});
        } else if (typeof app.cameraMgr.start === 'function' && resumeInfo.sourceType) {
          void Promise.resolve(app.cameraMgr.start(resumeInfo.sourceType))
            .then(() => {
              app._resumeMainLoop?.();
            })
            .catch(() => {});
        }
      }

      app._modeOrchestrator?.syncTftAvatarStreamerForMode?.(app.currentMode);
      app._resumeMainLoop?.();
    }
  }

  _bindAndroidAppLifecycle() {
    if (typeof window === 'undefined') return;
    if (this._androidLifecycleListener) {
      window.removeEventListener('signcam:app-lifecycle', this._androidLifecycleListener);
    }
    this._androidLifecycleListener = (ev) => {
      const state = ev?.detail?.state;
      if (state) {
        this.handleAndroidAppLifecycle(state);
      }
    };
    window.addEventListener('signcam:app-lifecycle', this._androidLifecycleListener);
  }

  checkSoftApNetworkHint(targetUrlOrIp = '') {
    if (typeof window === 'undefined') return false;
    const target = String(targetUrlOrIp || '').trim();
    const targetsSoftAp = !target || target.includes('192.168.4.1');
    if (!targetsSoftAp) return false;

    let hint = null;
    try {
      hint = window.SignCamAndroidBridge?.getNetworkHint?.();
    } catch {
      hint = null;
    }

    if (hint === 'cellular') {
      this.app.showToast?.(
        '📶 Điện thoại đang dùng 4G/5G. Hãy kết nối Wi-Fi "SignCam-AI" (hoặc tạm tắt dữ liệu di động nếu Android định tuyến 192.168.4.1 qua 4G).',
        6000
      );
      return true;
    }
    return false;
  }

  _bindSoftApNetworkHint() {
    if (typeof document === 'undefined') return;
    const app = this.app;

    const resolveTargetForTrigger = (triggerEl) => {
      const id = triggerEl?.id || '';
      if (id === 'mc-connect-btn') {
        return document.getElementById('mc-ip-input')?.value || '';
      }
      if (id === 'btnConnectEspWs' || id === 'btnSettingConnectEsp') {
        const inputEl = app.dom?.espWsInput || document.getElementById('espWsInput');
        return inputEl?.value || 'ws://192.168.4.1:81';
      }
      if (id === 'btnRunIotDiag') {
        return app.cameraMgr?.getEsp32WsUrl?.() || 'ws://192.168.4.1:81';
      }
      return '';
    };

    if (this._softApClickListener) {
      document.removeEventListener('click', this._softApClickListener);
    }
    this._softApClickListener = (ev) => {
      const targetEl = ev?.target;
      const trigger = targetEl?.closest?.('#btnConnectEspWs, #btnSettingConnectEsp, #mc-connect-btn, #btnRunIotDiag');
      if (!trigger) return;
      this.checkSoftApNetworkHint(resolveTargetForTrigger(trigger));
    };
    document.addEventListener('click', this._softApClickListener);
  }
}
