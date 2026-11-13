/**
 * BlindModeController - Quản lý không gian làm việc Dẫn đường Khiếm thị & Radar Sonar 180°
 * Bao gồm: Camera AI Tracking, Radar Sonar 180°, Voice Object Finder, Rung Haptic & Báo động SOS
 */

import { MobilityMode } from '../../blind/mobilityAssistant.js';
import { BLIND_ENV_STORAGE_KEY, DEFAULT_BLIND_ENVIRONMENT, ENVIRONMENT_PROFILES, parseBlindEnvironmentCommand } from '../../domains/blind-assist/environmentProfiles.js';
import { HapticFeedback } from '../../domains/blind-assist/hapticFeedback.js';

export class BlindModeController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
  }

  initWorkspace() {
    const updateBlindViewBtns = (activeBtn) => {
      [this.dom.btnBlindViewCamera, this.dom.btnBlindViewRadar, this.dom.btnBlindViewSplit].forEach(b => {
        if (b) b.classList.remove('active');
      });
      if (activeBtn) activeBtn.classList.add('active');
    };

    const blindEnvBtns = [
      { id: 'street', btn: this.dom.btnBlindEnvStreet },
      { id: 'home', btn: this.dom.btnBlindEnvHome },
      { id: 'public', btn: this.dom.btnBlindEnvPublic },
      { id: 'quiet', btn: this.dom.btnBlindEnvQuiet }
    ];
    const updateBlindEnvBtns = (activeId) => {
      blindEnvBtns.forEach(({ id, btn }) => { if (btn) btn.classList.toggle('active', id === activeId); });
    };
    const applyBlindEnv = (profileId, silent) => {
      const profile = ENVIRONMENT_PROFILES[profileId] || ENVIRONMENT_PROFILES[DEFAULT_BLIND_ENVIRONMENT];
      if (this.app.mobilityAssistant && typeof this.app.mobilityAssistant.setEnvironmentProfile === 'function') {
        this.app.mobilityAssistant.setEnvironmentProfile(profile.id);
      }
      try { localStorage.setItem(BLIND_ENV_STORAGE_KEY, profile.id); } catch (e) {}
      updateBlindEnvBtns(profile.id);
      if (!silent) {
        this.app.showToast('Đã chuyển môi trường: ' + profile.labelVi + '.');
        if (this.app.tts) this.app.tts.speak('Đã chuyển: ' + profile.labelVi, 'vi', true);
        try { if (navigator.vibrate) navigator.vibrate(profile.id === 'quiet' ? [30, 50, 30] : 60); } catch (e) {}
      }
      return profile;
    };
    blindEnvBtns.forEach(({ id, btn }) => {
      if (btn) btn.addEventListener('click', () => applyBlindEnv(id));
    });
    if (this.dom.btnBlindEnvVoice) {
      this.dom.btnBlindEnvVoice.addEventListener('click', () => {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) { this.app.showToast('Trình duyệt chưa hỗ trợ nhận diện giọng nói. Hãy dùng Chrome/Edge và cấp quyền micro.'); return; }
        try {
          const rec = new SpeechRec();
          rec.lang = 'vi-VN';
          rec.continuous = false;
          rec.interimResults = false;
          rec.onresult = (evt) => {
            const transcript = evt.results[0]?.[0]?.transcript || '';
            const envId = parseBlindEnvironmentCommand(transcript);
            if (envId) applyBlindEnv(envId);
            else { this.app.showToast('Không nhận ra môi trường. Hãy nói: ngoài đường, trong nhà, nơi công cộng, hoặc chỉ nguy hiểm.'); if (this.app.tts) this.app.tts.speak('Không nhận ra môi trường', 'vi', true); }
          };
          rec.onerror = () => { this.app.showToast('Không nhận diện được giọng nói. Vui lòng thử lại!'); };
          rec.start();
          this.app.showToast('🎤 Đang nghe lệnh môi trường... Hãy nói ngoài đường, trong nhà, nơi công cộng, hoặc chỉ nguy hiểm.');
        } catch (err) { console.warn('SpeechRecognition start error:', err); }
      });
    }
    try {
      const savedEnv = localStorage.getItem(BLIND_ENV_STORAGE_KEY) || DEFAULT_BLIND_ENVIRONMENT;
      applyBlindEnv(savedEnv, true);
    } catch (e) {
      updateBlindEnvBtns(DEFAULT_BLIND_ENVIRONMENT);
    };

    if (this.dom.btnBlindViewCamera) {
      this.dom.btnBlindViewCamera.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.setViewMode('camera');
        }
        updateBlindViewBtns(this.dom.btnBlindViewCamera);
        this.app.showToast('Đang bật Camera AI Tracking vật thể trực tiếp.');
        if (this.app.tts) this.app.tts.speak('Đã bật Camera nhận diện vật thể trực tiếp', 'vi', true);
      });
    }

    if (this.dom.btnBlindViewRadar) {
      this.dom.btnBlindViewRadar.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.setViewMode('radar');
        }
        updateBlindViewBtns(this.dom.btnBlindViewRadar);
        this.app.showToast('Đang bật Radar Sonar 180° quét mặt đường.');
        if (this.app.tts) this.app.tts.speak('Đã bật Radar quét một trăm tám mươi độ', 'vi', true);
      });
    }

    if (this.dom.btnBlindViewSplit) {
      this.dom.btnBlindViewSplit.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.setViewMode('split');
        }
        updateBlindViewBtns(this.dom.btnBlindViewSplit);
        this.app.showToast('Đang bật chế độ Xem Kép: Camera AI + Radar.');
        if (this.app.tts) this.app.tts.speak('Đã bật chế độ xem kép', 'vi', true);
      });
    }

    if (this.dom.blindTrackingCanvas && this.app.mobilityAssistant) {
      this.app.mobilityAssistant.setTrackingCanvas(this.dom.blindTrackingCanvas);
    }

    if (this.dom.btnBlindDayMode) {
      this.dom.btnBlindDayMode.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.setMode(MobilityMode.DAY_VISION);
        }
        this.dom.btnBlindDayMode.classList.add('active');
        this.dom.btnBlindNightMode.classList.remove('active');
        if (this.dom.blindVisionStatusBadge) {
          this.dom.blindVisionStatusBadge.innerHTML = `<span style="width:6px; height:6px; border-radius:50%; background:var(--primary-cyan); display:inline-block;"></span> <span>Chế độ: Ban ngày (RGB + Edge)</span>`;
        }
      });
    }

    if (this.dom.btnBlindNightMode) {
      this.dom.btnBlindNightMode.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.setMode(MobilityMode.NIGHT_VISION);
        }
        this.dom.btnBlindNightMode.classList.add('active');
        this.dom.btnBlindDayMode.classList.remove('active');
        if (this.dom.blindVisionStatusBadge) {
          this.dom.blindVisionStatusBadge.innerHTML = `<span style="width:6px; height:6px; border-radius:50%; background:var(--accent-green); display:inline-block;"></span> <span>Chế độ: Ban đêm (NoIR IR 850nm)</span>`;
        }
      });
    }

    if (this.dom.btnBlindSosAlarm) {
      this.dom.btnBlindSosAlarm.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.triggerEmergencySos();
        }
        this.app.showToast('🚨 ĐÃ PHÁT CÒI SOS VÀ TÍN HIỆU CẦU CỨU!');
      });
    }

    if (this.dom.btnSpeakEnvironment) {
      this.dom.btnSpeakEnvironment.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.readEnvironmentSummary();
        }
      });
    }

    if (this.dom.btnTriggerHapticPulse) {
      this.dom.btnTriggerHapticPulse.addEventListener('click', () => {
        const ok = HapticFeedback.trigger('emergency');
        this.app.showToast(ok ? 'Đang phát nhịp rung xúc giác cảnh báo...' : 'Thiết bị không hỗ trợ bộ rung Haptic.');
      });
    }

    if (this.dom.btnToggleHighContrast) {
      this.dom.btnToggleHighContrast.addEventListener('click', () => {
        document.body.classList.toggle('high-contrast');
        const isHc = document.body.classList.contains('high-contrast');
        this.app.showToast(isHc ? 'Đã bật Chế độ Tương phản cao AAA' : 'Đã tắt Tương phản cao');
      });
    }

    // Audio Sign lessons in Blind workspace
    if (this.dom.btnNextBlindLesson2) {
      this.dom.btnNextBlindLesson2.addEventListener('click', () => {
        if (this.app.audioDescription) {
          const nextIdx = (this.app.audioDescription.currentLessonIndex + 1) % 5;
          const lesson = this.app.audioDescription.startLesson(nextIdx);
          if (lesson) {
            if (this.dom.blindLessonTitle2) this.dom.blindLessonTitle2.textContent = lesson.title;
            if (this.dom.blindLessonInstruction2) this.dom.blindLessonInstruction2.textContent = lesson.instruction;
            this.app.showToast(`Bắt đầu: ${lesson.title}`);
          }
        }
      });
    }

    if (this.dom.btnSpeakLesson2) {
      this.dom.btnSpeakLesson2.addEventListener('click', () => {
        if (this.app.audioDescription && this.app.tts) {
          const lesson = this.app.audioDescription.getCurrentLesson();
          if (lesson) {
            this.app.tts.speak(`${lesson.title}. ${lesson.instruction}`, 'vi', true);
          }
        }
      });
    }

    if (this.dom.btnNextBlindLesson) {
      this.dom.btnNextBlindLesson.addEventListener('click', () => {
        if (this.dom.btnNextBlindLesson2) this.dom.btnNextBlindLesson2.click();
      });
    }
    if (this.dom.btnSpeakLesson) {
      this.dom.btnSpeakLesson.addEventListener('click', () => {
        if (this.dom.btnSpeakLesson2) this.dom.btnSpeakLesson2.click();
      });
    }
    if (this.dom.btnTestHaptic) {
      this.dom.btnTestHaptic.addEventListener('click', () => {
        if (this.dom.btnTriggerHapticPulse) this.dom.btnTriggerHapticPulse.click();
      });
    }

    if (this.dom.cameraVideo && this.app.mobilityAssistant) {
      this.app.mobilityAssistant.setVideoSource(this.dom.cameraVideo);
    }

    // Voice Object Finder: Tìm đồ vật bằng giọng nói
    if (this.dom.btnStartFindObject) {
      this.dom.btnStartFindObject.addEventListener('click', () => {
        const query = this.dom.inputTargetObject?.value.trim() || 'chai nước';
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.startFinding(query);
        }
        if (this.dom.btnStopFindObject) this.dom.btnStopFindObject.style.display = 'inline-block';
        if (this.dom.btnStartFindObject) this.dom.btnStartFindObject.style.display = 'none';
      });
    }

    if (this.dom.btnStopFindObject) {
      this.dom.btnStopFindObject.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.stopFinding();
        }
        if (this.dom.btnStopFindObject) this.dom.btnStopFindObject.style.display = 'none';
        if (this.dom.btnStartFindObject) this.dom.btnStartFindObject.style.display = 'inline-block';
      });
    }

    if (this.dom.inputTargetObject) {
      this.dom.inputTargetObject.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (this.dom.btnStartFindObject) this.dom.btnStartFindObject.click();
        }
      });
    }

    document.querySelectorAll('.finder-quick-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.name;
        if (this.dom.inputTargetObject) this.dom.inputTargetObject.value = name;
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.startFinding(name);
        }
        if (this.dom.btnStopFindObject) this.dom.btnStopFindObject.style.display = 'inline-block';
        if (this.dom.btnStartFindObject) this.dom.btnStartFindObject.style.display = 'none';
      });
    });
  }
}
