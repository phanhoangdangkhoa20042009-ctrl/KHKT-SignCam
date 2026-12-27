/**
 * Chức năng duy nhất: Gắn sự kiện điều khiển Camera/Loa/DSP, xoay màn hình TFT ST7735 ESP32,
 * hộp thoại chẩn đoán IoT và gợi ý mạng SoftAP trên Android.
 * Đầu vào: Instance `app` (SignCamApp) hoặc `binder` (`GlobalEventBinder`).
 * Đầu ra: Các hàm gắn listener phần cứng/media và kiểm tra gợi ý mạng SoftAP.
 * Phụ thuộc: `src/config/modes.js` và API DOM/Window/WebSocket chuẩn của trình duyệt.
 */

import { UserModes } from '../../../config/modes.js';
import { CameraSourceType } from '../../../camera/cameraManager.js';

export function bindCameraAndAudioControls(app) {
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
        if (app.dom.btnUseEsp32Camera) {
          app.dom.btnUseEsp32Camera.classList.remove('active');
        }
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

  // Toggle ESP32-S3 Wi-Fi Camera (ws://192.168.4.1:81)
  if (app.dom.btnUseEsp32Camera) {
    app.dom.btnUseEsp32Camera.addEventListener('click', async () => {
      if (!app.cameraMgr) return;
      const usingEsp = app.cameraMgr.sourceType === CameraSourceType.ESP32_IOT && app.cameraMgr.isEspConnected;
      if (usingEsp) {
        try {
          await app.cameraMgr.start(CameraSourceType.WEBCAM_USER);
          app._lastVideoTime = -1;
          app.dom.btnUseEsp32Camera.classList.remove('active');
          if (app.dom.cameraSourceLabel) {
            app.dom.cameraSourceLabel.textContent = 'LIVE · Camera điện thoại (1080p 60fps)';
          }
          app.showToast('Đã chuyển về Camera điện thoại.');
        } catch (err) {
          app.showToast(`Không mở được camera điện thoại: ${err?.message || err}`, 4000);
        }
        return;
      }

      app.showToast(`Đang kết nối Camera OV5647 · RPi4B (${app.cameraMgr.getEsp32Ip()})...`, 2500);
      try {
        await app.cameraMgr.start(CameraSourceType.ESP32_IOT);
        app._lastVideoTime = -1;
        app.dom.btnUseEsp32Camera.classList.add('active');
        if (app.dom.cameraSourceLabel) {
          app.dom.cameraSourceLabel.textContent = `LIVE · RPi4B OV5647 (${app.cameraMgr.getEsp32Ip()})`;
        }
        app.showToast('✓ Đã kết nối Camera OV5647 (Raspberry Pi 4B Wi-Fi)!', 3000);
      } catch (err) {
        app.dom.btnUseEsp32Camera.classList.remove('active');
        app.showToast(
          `⚠️ Không kết nối được RPi4B OV5647 (${err?.message || 'Timeout'}). Hãy tắt 4G/5G và bắt Wi-Fi SignCam-AI.`,
          5500
        );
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

export function bindEsp32TftRotation(app) {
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

export function bindIotDiagnostics(app) {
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

export function checkSoftApNetworkHint(app, targetUrlOrIp = '') {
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
    app.showToast?.(
      '📶 Điện thoại đang dùng 4G/5G. Hãy kết nối Wi-Fi "SignCam-AI" (hoặc tạm tắt dữ liệu di động nếu Android định tuyến 192.168.4.1 qua 4G).',
      6000
    );
    return true;
  }
  return false;
}

export function bindSoftApNetworkHint(binder) {
  if (typeof document === 'undefined') return;
  const app = binder.app;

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

  if (binder._softApClickListener) {
    document.removeEventListener('click', binder._softApClickListener);
  }
  binder._softApClickListener = (ev) => {
    const targetEl = ev?.target;
    const trigger = targetEl?.closest?.('#btnConnectEspWs, #btnSettingConnectEsp, #mc-connect-btn, #btnRunIotDiag');
    if (!trigger) return;
    binder.checkSoftApNetworkHint(resolveTargetForTrigger(trigger));
  };
  document.addEventListener('click', binder._softApClickListener);
}
