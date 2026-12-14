/**
 * Blind Mode Workspace DOM Event Bindings
 * Wires environment profiles, voice commands, camera/radar/split views,
 * day/night vision, SOS/haptic/lessons, and offline voice object finder.
 */

import { MobilityMode } from '../../../blind/mobilityAssistant.js';
import {
  BLIND_ENV_STORAGE_KEY,
  DEFAULT_BLIND_ENVIRONMENT,
  ENVIRONMENT_PROFILES,
  FOCUS_MODES,
  parseBlindEnvironmentCommand
} from '../../../blind/environmentProfiles.js';
import { SpeechPriority } from '../../../blind/speechQueue.js';
import { HapticFeedback } from '../../../blind/hapticFeedback.js';
import { parseGeminiLiveVoiceTrigger } from './blindVoiceTrigger.js';

function bindEnvironmentControls(ctrl) {
  const blindEnvBtns = [
    { id: 'street', btn: ctrl.dom.btnBlindEnvStreet },
    { id: 'home', btn: ctrl.dom.btnBlindEnvHome },
    { id: 'public', btn: ctrl.dom.btnBlindEnvPublic },
    { id: 'quiet', btn: ctrl.dom.btnBlindEnvQuiet }
  ];
  const updateBlindEnvBtns = (activeId) => {
    blindEnvBtns.forEach(({ id, btn }) => {
      if (btn) btn.classList.toggle('active', id === activeId);
    });
  };
  const applyBlindEnv = (profileId, silent) => {
    const profile = ENVIRONMENT_PROFILES[profileId] || ENVIRONMENT_PROFILES[DEFAULT_BLIND_ENVIRONMENT];
    if (ctrl.app.mobilityAssistant && typeof ctrl.app.mobilityAssistant.setEnvironmentProfile === 'function') {
      ctrl.app.mobilityAssistant.setEnvironmentProfile(profile.id);
    }
    try { localStorage.setItem(BLIND_ENV_STORAGE_KEY, profile.id); } catch (e) {}
    updateBlindEnvBtns(profile.id);
    ctrl.updateActiveModulesBar();
    if (!silent) {
      ctrl.app.showToast('Đã chuyển môi trường: ' + profile.labelVi + '.');
      ctrl._speakBlind('Đã chuyển: ' + profile.labelVi, {
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: 'blind:env_change'
      });
      try { if (navigator.vibrate) navigator.vibrate(profile.id === 'quiet' ? [30, 50, 30] : 60); } catch (e) {}
    }
    return profile;
  };

  blindEnvBtns.forEach(({ id, btn }) => {
    if (btn) btn.addEventListener('click', () => applyBlindEnv(id));
  });

  if (ctrl.dom.btnBlindEnvVoice) {
    ctrl.dom.btnBlindEnvVoice.addEventListener('click', () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        ctrl.app.showToast('Trình duyệt chưa hỗ trợ nhận diện giọng nói. Hãy dùng Chrome/Edge và cấp quyền micro.');
        return;
      }
      try {
        const rec = new SpeechRec();
        rec.lang = 'vi-VN';
        rec.continuous = false;
        rec.interimResults = false;
        rec.onresult = (evt) => {
          const transcript = evt.results[0]?.[0]?.transcript || '';
          const envId = parseBlindEnvironmentCommand(transcript);
          if (envId) {
            applyBlindEnv(envId);
            return;
          }
          const liveTrigger = parseGeminiLiveVoiceTrigger(transcript);
          if (liveTrigger) {
            if (liveTrigger.action === 'stop') {
              if (ctrl._isGeminiLiveActive()) {
                ctrl.app.geminiLiveFinder.stop();
                ctrl.app.showToast('⏹ Đã dừng Tìm Đồ Thông Minh.');
              }
            } else if (liveTrigger.action === 'start') {
              void ctrl.startGeminiLiveFromVoice(liveTrigger.directTarget);
            }
            return;
          }
          ctrl.app.showToast('Không nhận ra lệnh. Hãy nói: ngoài đường, trong nhà, nơi công cộng, chỉ nguy hiểm, hoặc tìm đồ.');
          ctrl._speakBlind('Không nhận ra lệnh', {
            priority: SpeechPriority.SYSTEM_FEEDBACK,
            categoryKey: 'blind:voice_cmd_unknown'
          });
        };
        rec.onerror = () => {
          ctrl.app.showToast('Không nhận diện được giọng nói. Vui lòng thử lại!');
        };
        rec.start();
        ctrl.app.showToast('🎤 Đang nghe lệnh... Hãy nói ngoài đường, trong nhà, nơi công cộng, chỉ nguy hiểm, hoặc "tìm đồ".');
      } catch (err) {
        console.warn('SpeechRecognition start error:', err);
      }
    });
  }

  try {
    const savedEnv = localStorage.getItem(BLIND_ENV_STORAGE_KEY) || DEFAULT_BLIND_ENVIRONMENT;
    applyBlindEnv(savedEnv, true);
  } catch (e) {
    updateBlindEnvBtns(DEFAULT_BLIND_ENVIRONMENT);
  }
}

function bindViewAndVisionControls(ctrl) {
  const updateBlindViewBtns = (activeBtn) => {
    [ctrl.dom.btnBlindViewCamera, ctrl.dom.btnBlindViewRadar, ctrl.dom.btnBlindViewSplit].forEach((b) => {
      if (b) b.classList.remove('active');
    });
    if (activeBtn) activeBtn.classList.add('active');
  };

  if (ctrl.dom.btnBlindViewCamera) {
    ctrl.dom.btnBlindViewCamera.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.setViewMode('camera');
      }
      updateBlindViewBtns(ctrl.dom.btnBlindViewCamera);
      ctrl.app.showToast('Đang bật Camera AI Tracking vật thể trực tiếp.');
      ctrl._speakBlind('Đã bật Camera nhận diện vật thể trực tiếp', {
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: 'blind:view_mode'
      });
    });
  }

  if (ctrl.dom.btnBlindViewRadar) {
    ctrl.dom.btnBlindViewRadar.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.setViewMode('radar');
      }
      updateBlindViewBtns(ctrl.dom.btnBlindViewRadar);
      ctrl.app.showToast('Đang bật Radar Sonar 180° quét mặt đường.');
      ctrl._speakBlind('Đã bật Radar quét một trăm tám mươi độ', {
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: 'blind:view_mode'
      });
    });
  }

  if (ctrl.dom.btnBlindViewSplit) {
    ctrl.dom.btnBlindViewSplit.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.setViewMode('split');
      }
      updateBlindViewBtns(ctrl.dom.btnBlindViewSplit);
      ctrl.app.showToast('Đang bật chế độ Xem Kép: Camera AI + Radar.');
      ctrl._speakBlind('Đã bật chế độ xem kép', {
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: 'blind:view_mode'
      });
    });
  }

  if (ctrl.dom.blindTrackingCanvas && ctrl.app.mobilityAssistant) {
    ctrl.app.mobilityAssistant.setTrackingCanvas(ctrl.dom.blindTrackingCanvas);
  }

  if (ctrl.dom.btnBlindDayMode) {
    ctrl.dom.btnBlindDayMode.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.setMode(MobilityMode.DAY_VISION);
      }
      ctrl.dom.btnBlindDayMode.classList.add('active');
      ctrl.dom.btnBlindNightMode.classList.remove('active');
      if (ctrl.dom.blindVisionStatusBadge) {
        ctrl.dom.blindVisionStatusBadge.innerHTML = `<span style="width:6px; height:6px; border-radius:50%; background:var(--primary-cyan); display:inline-block;"></span> <span>Chế độ: Ban ngày (RGB + Edge)</span>`;
      }
    });
  }

  if (ctrl.dom.btnBlindNightMode) {
    ctrl.dom.btnBlindNightMode.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.setMode(MobilityMode.NIGHT_VISION);
      }
      ctrl.dom.btnBlindNightMode.classList.add('active');
      ctrl.dom.btnBlindDayMode.classList.remove('active');
      if (ctrl.dom.blindVisionStatusBadge) {
        ctrl.dom.blindVisionStatusBadge.innerHTML = `<span style="width:6px; height:6px; border-radius:50%; background:var(--accent-green); display:inline-block;"></span> <span>Chế độ: Ban đêm (NoIR IR 850nm)</span>`;
      }
    });
  }
}

function bindSafetyAndLessonControls(ctrl) {
  if (ctrl.dom.btnBlindSosAlarm) {
    ctrl.dom.btnBlindSosAlarm.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.triggerEmergencySos();
      }
      ctrl.app.showToast('🚨 ĐÃ PHÁT CÒI SOS VÀ TÍN HIỆU CẦU CỨU!');
    });
  }

  if (ctrl.dom.btnSpeakEnvironment) {
    ctrl.dom.btnSpeakEnvironment.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.readEnvironmentSummary();
      }
    });
  }

  if (ctrl.dom.btnBlindThreeZoneScan) {
    ctrl.dom.btnBlindThreeZoneScan.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant && typeof ctrl.app.mobilityAssistant.announceThreeZoneScan === 'function') {
        const summary = ctrl.app.mobilityAssistant.announceThreeZoneScan();
        if (summary && typeof ctrl.app.showToast === 'function') {
          ctrl.app.showToast(`🧭 ${summary}`);
        }
      }
    });
  }

  if (ctrl.dom.btnTriggerHapticPulse) {
    ctrl.dom.btnTriggerHapticPulse.addEventListener('click', () => {
      const ok = HapticFeedback.trigger('emergency');
      ctrl.app.showToast(ok ? 'Đang phát nhịp rung xúc giác cảnh báo...' : 'Thiết bị không hỗ trợ bộ rung Haptic.');
    });
  }

  if (ctrl.dom.btnToggleHighContrast) {
    ctrl.dom.btnToggleHighContrast.addEventListener('click', () => {
      document.body.classList.toggle('high-contrast');
      const isHc = document.body.classList.contains('high-contrast');
      ctrl.app.showToast(isHc ? 'Đã bật Chế độ Tương phản cao AAA' : 'Đã tắt Tương phản cao');
    });
  }

  // Audio Sign lessons in Blind workspace
  if (ctrl.dom.btnNextBlindLesson2) {
    ctrl.dom.btnNextBlindLesson2.addEventListener('click', () => {
      if (ctrl.app.audioDescription) {
        const nextIdx = (ctrl.app.audioDescription.currentLessonIndex + 1) % 5;
        const lesson = ctrl.app.audioDescription.startLesson(nextIdx);
        if (lesson) {
          if (ctrl.dom.blindLessonTitle2) ctrl.dom.blindLessonTitle2.textContent = lesson.title;
          if (ctrl.dom.blindLessonInstruction2) ctrl.dom.blindLessonInstruction2.textContent = lesson.instruction;
          ctrl.app.showToast(`Bắt đầu: ${lesson.title}`);
        }
      }
    });
  }

  if (ctrl.dom.btnSpeakLesson2) {
    ctrl.dom.btnSpeakLesson2.addEventListener('click', () => {
      if (ctrl.app.audioDescription) {
        const lesson = ctrl.app.audioDescription.getCurrentLesson();
        if (lesson) {
          ctrl._speakBlind(`${lesson.title}. ${lesson.instruction}`, {
            priority: SpeechPriority.SYSTEM_FEEDBACK,
            categoryKey: `blind:lesson:${lesson.id}`
          });
        }
      }
    });
  }

  if (ctrl.dom.btnNextBlindLesson) {
    ctrl.dom.btnNextBlindLesson.addEventListener('click', () => {
      if (ctrl.dom.btnNextBlindLesson2) ctrl.dom.btnNextBlindLesson2.click();
    });
  }
  if (ctrl.dom.btnSpeakLesson) {
    ctrl.dom.btnSpeakLesson.addEventListener('click', () => {
      if (ctrl.dom.btnSpeakLesson2) ctrl.dom.btnSpeakLesson2.click();
    });
  }
  if (ctrl.dom.btnTestHaptic) {
    ctrl.dom.btnTestHaptic.addEventListener('click', () => {
      if (ctrl.dom.btnTriggerHapticPulse) ctrl.dom.btnTriggerHapticPulse.click();
    });
  }

  if (ctrl.dom.cameraVideo && ctrl.app.mobilityAssistant) {
    ctrl.app.mobilityAssistant.setVideoSource(ctrl.dom.cameraVideo);
  }
}

function bindObjectFinderControls(ctrl) {
  // Voice Object Finder: Tìm đồ vật bằng giọng nói
  if (ctrl.dom.btnStartFindObject) {
    ctrl.dom.btnStartFindObject.addEventListener('click', () => {
      const query = ctrl.dom.inputTargetObject?.value.trim() || 'chai nước';
      if (ctrl.app.mobilityAssistant) {
        const res = ctrl.app.mobilityAssistant.startFinding(query);
        if (!res || res.supported !== false) {
          ctrl.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.OBJECT_FINDING, query, {
            geminiLiveActive: false
          });
        }
      }
      ctrl.updateActiveModulesBar();
      if (ctrl.dom.btnStopFindObject) ctrl.dom.btnStopFindObject.style.display = 'inline-block';
      if (ctrl.dom.btnStartFindObject) ctrl.dom.btnStartFindObject.style.display = 'none';
    });
  }

  if (ctrl.dom.btnStopFindObject) {
    ctrl.dom.btnStopFindObject.addEventListener('click', () => {
      if (ctrl.app.mobilityAssistant) {
        ctrl.app.mobilityAssistant.stopFinding();
        if (!ctrl._isGeminiLiveActive()) {
          ctrl.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.NORMAL, '', {
            geminiLiveActive: false
          });
        }
      }
      ctrl.updateActiveModulesBar();
      if (ctrl.dom.btnStopFindObject) ctrl.dom.btnStopFindObject.style.display = 'none';
      if (ctrl.dom.btnStartFindObject) ctrl.dom.btnStartFindObject.style.display = 'inline-block';
    });
  }

  if (ctrl.dom.inputTargetObject) {
    ctrl.dom.inputTargetObject.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (ctrl.dom.btnStartFindObject) ctrl.dom.btnStartFindObject.click();
      }
    });
  }

  document.querySelectorAll('.finder-quick-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.name;
      if (ctrl.dom.inputTargetObject) ctrl.dom.inputTargetObject.value = name;
      if (ctrl.app.mobilityAssistant) {
        const res = ctrl.app.mobilityAssistant.startFinding(name);
        if (!res || res.supported !== false) {
          ctrl.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.OBJECT_FINDING, name, {
            geminiLiveActive: false
          });
        }
      }
      ctrl.updateActiveModulesBar();
      if (ctrl.dom.btnStopFindObject) ctrl.dom.btnStopFindObject.style.display = 'inline-block';
      if (ctrl.dom.btnStartFindObject) ctrl.dom.btnStartFindObject.style.display = 'none';
    });
  });
}

export function initBlindWorkspace(ctrl) {
  bindEnvironmentControls(ctrl);
  bindViewAndVisionControls(ctrl);
  bindSafetyAndLessonControls(ctrl);
  bindObjectFinderControls(ctrl);

  if (ctrl.app.mobilityAssistant && typeof ctrl.app.mobilityAssistant.setStatusChangeListener === 'function') {
    ctrl.app.mobilityAssistant.setStatusChangeListener(() => {
      ctrl.updateActiveModulesBar();
    });
  }
  ctrl.updateActiveModulesBar();

  ctrl._initGeminiLivePanel();
}
