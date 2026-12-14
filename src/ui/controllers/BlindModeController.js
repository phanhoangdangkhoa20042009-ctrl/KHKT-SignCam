/**
 * BlindModeController - Quản lý không gian làm việc Dẫn đường Khiếm thị & Radar Sonar 180°
 * Bao gồm: Camera AI Tracking, Radar Sonar 180°, Voice Object Finder, Rung Haptic & Báo động SOS
 */

import { MobilityMode } from '../../blind/mobilityAssistant.js';
import {
  BLIND_ENV_STORAGE_KEY,
  DEFAULT_BLIND_ENVIRONMENT,
  ENVIRONMENT_PROFILES,
  FOCUS_MODES,
  parseBlindEnvironmentCommand
} from '../../blind/environmentProfiles.js';
import { SpeechPriority } from '../../blind/speechQueue.js';
import { HapticFeedback } from '../../blind/hapticFeedback.js';
import {
  VoiceFlowState,
  PROMPT_ASK_TARGET,
  isStopCommand,
  GEMINI_API_KEY_STORAGE_KEY,
  saveGeminiApiKey
} from '../../blind/gemini-live/index.js';
import { DEFAULT_OFFLINE_FALLBACK_MESSAGE_VI } from '../../app/blind/geminiLiveBridge.js';

const SESSION_GEMINI_BYOK_KEY = 'signcam_gemini_byok_session';
const IDLE_GEMINI_LIVE_BTN_LABEL = '🔍 Tìm Đồ Thông Minh';
const FATAL_GEMINI_ERROR_PATTERN =
  /AQ\.|VERTEX_EXPRESS|429|1011|1008|offline|proxy|token|missing_api_key|rate_limited|quota|timeout|Không thể kết nối|Chưa có Gemini API Key/i;
import {
  ESP32_IP_STORAGE_KEY,
  DEFAULT_ESP32_IP,
  normalizeEsp32WsUrl
} from '../../camera/cameraManager.js';

function normalizeViVoiceText(text) {
  if (typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Nhận diện lệnh giọng nói kích hoạt hoặc dừng Tìm Đồ Thông Minh (Gemini Live).
 * @param {string} transcript
 * @returns {{ action: 'start', directTarget: string } | { action: 'stop' } | null}
 */
export function parseGeminiLiveVoiceTrigger(transcript) {
  if (typeof transcript !== 'string') return null;
  const raw = transcript.trim();
  if (!raw) return null;

  if (isStopCommand(raw)) {
    return { action: 'stop' };
  }

  const accentMatch = raw.match(/(?:^|\s)(?:bật\s+)?tìm\s+(?:đồ\s+thông\s+minh|đồ\s+vật|đồ|vật)(?:\s+(.+))?$/i);
  if (accentMatch) {
    const directTarget = (accentMatch[1] || '').trim();
    return { action: 'start', directTarget };
  }

  const norm = normalizeViVoiceText(raw);
  const normMatch = norm.match(/(?:^|\s)(?:bat\s+)?tim\s+(?:do\s+thong\s+minh|do\s+vat|do|vat)(?:\s+(.+))?$/);
  if (normMatch) {
    const directTarget = (normMatch[1] || '').trim();
    return { action: 'start', directTarget };
  }

  return null;
}

export class BlindModeController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
    this._hasStartedGeminiLive = false;
    this._geminiTranscriptLines = [];
    this._geminiLiveBound = false;
    this._sessionGeminiApiKey = '';
    this._lastGeminiRequestedTarget = '';
    this._lastFallbackHandledAt = 0;
    this._lastFallbackSignature = '';
    this._lastFallbackStatusText = '';
    this._lastFallbackStatusAt = 0;
    this._boundFallbackFinders = new WeakSet();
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
      this.updateActiveModulesBar();
      if (!silent) {
        this.app.showToast('Đã chuyển môi trường: ' + profile.labelVi + '.');
        this._speakBlind('Đã chuyển: ' + profile.labelVi, {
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
            if (envId) {
              applyBlindEnv(envId);
              return;
            }
            const liveTrigger = parseGeminiLiveVoiceTrigger(transcript);
            if (liveTrigger) {
              if (liveTrigger.action === 'stop') {
                if (this._isGeminiLiveActive()) {
                  this.app.geminiLiveFinder.stop();
                  this.app.showToast('⏹ Đã dừng Tìm Đồ Thông Minh.');
                }
              } else if (liveTrigger.action === 'start') {
                void this.startGeminiLiveFromVoice(liveTrigger.directTarget);
              }
              return;
            }
            this.app.showToast('Không nhận ra lệnh. Hãy nói: ngoài đường, trong nhà, nơi công cộng, chỉ nguy hiểm, hoặc tìm đồ.');
            this._speakBlind('Không nhận ra lệnh', {
              priority: SpeechPriority.SYSTEM_FEEDBACK,
              categoryKey: 'blind:voice_cmd_unknown'
            });
          };
          rec.onerror = () => { this.app.showToast('Không nhận diện được giọng nói. Vui lòng thử lại!'); };
          rec.start();
          this.app.showToast('🎤 Đang nghe lệnh... Hãy nói ngoài đường, trong nhà, nơi công cộng, chỉ nguy hiểm, hoặc "tìm đồ".');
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
        this._speakBlind('Đã bật Camera nhận diện vật thể trực tiếp', {
          priority: SpeechPriority.SYSTEM_FEEDBACK,
          categoryKey: 'blind:view_mode'
        });
      });
    }

    if (this.dom.btnBlindViewRadar) {
      this.dom.btnBlindViewRadar.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.setViewMode('radar');
        }
        updateBlindViewBtns(this.dom.btnBlindViewRadar);
        this.app.showToast('Đang bật Radar Sonar 180° quét mặt đường.');
        this._speakBlind('Đã bật Radar quét một trăm tám mươi độ', {
          priority: SpeechPriority.SYSTEM_FEEDBACK,
          categoryKey: 'blind:view_mode'
        });
      });
    }

    if (this.dom.btnBlindViewSplit) {
      this.dom.btnBlindViewSplit.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.setViewMode('split');
        }
        updateBlindViewBtns(this.dom.btnBlindViewSplit);
        this.app.showToast('Đang bật chế độ Xem Kép: Camera AI + Radar.');
        this._speakBlind('Đã bật chế độ xem kép', {
          priority: SpeechPriority.SYSTEM_FEEDBACK,
          categoryKey: 'blind:view_mode'
        });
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

    if (this.dom.btnBlindThreeZoneScan) {
      this.dom.btnBlindThreeZoneScan.addEventListener('click', () => {
        if (this.app.mobilityAssistant && typeof this.app.mobilityAssistant.announceThreeZoneScan === 'function') {
          const summary = this.app.mobilityAssistant.announceThreeZoneScan();
          if (summary && typeof this.app.showToast === 'function') {
            this.app.showToast(`🧭 ${summary}`);
          }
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
        if (this.app.audioDescription) {
          const lesson = this.app.audioDescription.getCurrentLesson();
          if (lesson) {
            this._speakBlind(`${lesson.title}. ${lesson.instruction}`, {
              priority: SpeechPriority.SYSTEM_FEEDBACK,
              categoryKey: `blind:lesson:${lesson.id}`
            });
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
          const res = this.app.mobilityAssistant.startFinding(query);
          if (!res || res.supported !== false) {
            this.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.OBJECT_FINDING, query, {
              geminiLiveActive: false
            });
          }
        }
        this.updateActiveModulesBar();
        if (this.dom.btnStopFindObject) this.dom.btnStopFindObject.style.display = 'inline-block';
        if (this.dom.btnStartFindObject) this.dom.btnStartFindObject.style.display = 'none';
      });
    }

    if (this.dom.btnStopFindObject) {
      this.dom.btnStopFindObject.addEventListener('click', () => {
        if (this.app.mobilityAssistant) {
          this.app.mobilityAssistant.stopFinding();
          if (!this._isGeminiLiveActive()) {
            this.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.NORMAL, '', {
              geminiLiveActive: false
            });
          }
        }
        this.updateActiveModulesBar();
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
          const res = this.app.mobilityAssistant.startFinding(name);
          if (!res || res.supported !== false) {
            this.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.OBJECT_FINDING, name, {
              geminiLiveActive: false
            });
          }
        }
        this.updateActiveModulesBar();
        if (this.dom.btnStopFindObject) this.dom.btnStopFindObject.style.display = 'inline-block';
        if (this.dom.btnStartFindObject) this.dom.btnStartFindObject.style.display = 'none';
      });
    });

    if (this.app.mobilityAssistant && typeof this.app.mobilityAssistant.setStatusChangeListener === 'function') {
      this.app.mobilityAssistant.setStatusChangeListener(() => {
        this.updateActiveModulesBar();
      });
    }
    this.updateActiveModulesBar();

    this._initGeminiLivePanel();
  }

  _speakBlind(text, { priority = SpeechPriority.SYSTEM_FEEDBACK, categoryKey = 'blind:ui', force = false } = {}) {
    if (!text) return false;
    const queue = this.app.blindSpeechQueue || this.app.mobilityAssistant?.speechQueue;
    if (queue && typeof queue.speak === 'function') {
      return queue.speak(text, { priority, categoryKey, force });
    }
    return false;
  }

  updateActiveModulesBar() {
    const focusState = this.app.mobilityAssistant?.getFocusState?.();
    if (!focusState) return;

    const badgeEl = this.dom.blindFocusModeBadge;
    if (badgeEl) {
      const isFinding = Boolean(focusState.isObjectFinding);
      badgeEl.textContent = isFinding
        ? '🎯 Tập trung Tìm Đồ · Đã tắt spam nền'
        : '🧭 Dẫn đường bình thường';
      badgeEl.dataset.focusMode = focusState.mode || FOCUS_MODES.NORMAL;
      badgeEl.className = `blind-status-pill ${isFinding ? 'pill-warning' : 'pill-info'}`;
      if (badgeEl.style) {
        badgeEl.style.background = '';
        badgeEl.style.borderColor = '';
        badgeEl.style.color = '';
      }
    }

    const listEl = this.dom.blindActiveDetectorsList;
    if (listEl && typeof document !== 'undefined') {
      const modules = focusState.modules || {};
      const chips = [
        { key: 'objectDetector', label: 'Vật cản' },
        { key: 'crosswalk', label: 'Qua đường' },
        { key: 'signage', label: 'Biển báo' },
        { key: 'opticalExpansion', label: 'Chống lao tới' },
        { key: 'objectFinder', label: 'Tìm đồ' }
      ];
      listEl.textContent = '';
      for (const item of chips) {
        const enabled = Boolean(modules[item.key]);
        const chip = document.createElement('span');
        chip.setAttribute('role', 'listitem');
        chip.dataset.detector = item.key;
        chip.dataset.enabled = enabled ? 'true' : 'false';
        chip.setAttribute('aria-label', `${item.label}: ${enabled ? 'Đang bật' : 'Đã tắt'}`);
        chip.textContent = `${enabled ? '●' : '○'} ${item.label}: ${enabled ? 'BẬT' : 'TẮT'}`;
        chip.className = `blind-detector-chip ${enabled ? 'is-enabled' : 'is-disabled'}`;
        listEl.appendChild(chip);
      }
    }

    const voiceBadge = this.dom.blindVoiceSyncBadge;
    if (voiceBadge) {
      voiceBadge.textContent = '🔊 1 giọng Tiếng Việt đồng nhất';
      voiceBadge.dataset.externalVoice = focusState.geminiLiveActive ? 'true' : 'false';
      const lockedVoice = this.app.tts?.getLockedVoiceName?.();
      if (lockedVoice) {
        voiceBadge.title = focusState.geminiLiveActive
          ? `Giọng TTS khóa: ${lockedVoice} (đang nhường Gemini Live)`
          : `Giọng TTS khóa: ${lockedVoice}`;
      }
    }

    const powerBadge = this.dom.blindPowerSaveBadge;
    if (powerBadge) {
      const saving = Boolean(focusState.isPowerSaving);
      powerBadge.textContent = saving ? '⚡ Tiết kiệm pin (Đứng yên)' : '⚡ Quét chủ động';
      powerBadge.dataset.powerSaving = saving ? 'true' : 'false';
      powerBadge.className = `blind-status-pill ${saving ? 'pill-success' : 'pill-info'}`;
      if (powerBadge.style) {
        powerBadge.style.background = '';
        powerBadge.style.borderColor = '';
        powerBadge.style.color = '';
      }
    }
  }

  _isGeminiLiveActive() {
    const finder = this.app.geminiLiveFinder;
    if (!finder || typeof finder.getState !== 'function') return false;
    const current = finder.getState();
    const stateNorm = String(current?.state || '').toLowerCase();
    const idleNorm = String(VoiceFlowState.IDLE || 'idle').toLowerCase();
    const stoppedNorm = String(VoiceFlowState.STOPPED || 'stopped').toLowerCase();
    return Boolean(current && ((stateNorm && stateNorm !== idleNorm && stateNorm !== stoppedNorm) || current.isConnected));
  }

  _readSessionGeminiApiKey() {
    if (this._sessionGeminiApiKey) return this._sessionGeminiApiKey;
    try {
      const store = globalThis.sessionStorage;
      if (store && typeof store.getItem === 'function') {
        const val = store.getItem(SESSION_GEMINI_BYOK_KEY);
        if (typeof val === 'string' && val.trim()) {
          this._sessionGeminiApiKey = val.trim();
          return this._sessionGeminiApiKey;
        }
      }
    } catch {
      // Ignore sessionStorage privacy restrictions
    }
    return '';
  }

  _writeSessionGeminiApiKey(key) {
    const clean = typeof key === 'string' ? key.trim() : '';
    this._sessionGeminiApiKey = clean;
    try {
      const store = globalThis.sessionStorage;
      if (store) {
        if (!clean && typeof store.removeItem === 'function') {
          store.removeItem(SESSION_GEMINI_BYOK_KEY);
        } else if (clean && typeof store.setItem === 'function') {
          store.setItem(SESSION_GEMINI_BYOK_KEY, clean);
        }
      }
    } catch {
      // Ignore sessionStorage privacy restrictions
    }
    try {
      if (globalThis.localStorage && typeof globalThis.localStorage.removeItem === 'function') {
        globalThis.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
      }
    } catch {
      // Ignore localStorage privacy restrictions
    }
    if (typeof saveGeminiApiKey === 'function') {
      try {
        saveGeminiApiKey(clean);
      } catch {}
    }
    return clean;
  }

  _getEffectiveGeminiApiKey() {
    const inputVal = this.dom.inputBlindGeminiApiKey?.value?.trim() || '';
    if (inputVal) return inputVal;
    return this._readSessionGeminiApiKey();
  }

  _bindGeminiLiveFallback(finder) {
    if (!finder || typeof finder !== 'object') return;
    if (this._boundFallbackFinders.has(finder)) return;
    this._boundFallbackFinders.add(finder);

    const prevHandler = typeof finder.onFallbackOffline === 'function' ? finder.onFallbackOffline : null;
    const wrapped = (payload) => {
      if (prevHandler) {
        try {
          prevHandler(payload);
        } catch {}
      }
      this.handleGeminiLiveFallbackOffline(payload);
    };

    if (typeof finder.setFallbackOfflineHandler === 'function') {
      finder.setFallbackOfflineHandler(wrapped);
      return;
    }
    if (typeof finder.setOnFallbackOffline === 'function') {
      finder.setOnFallbackOffline(wrapped);
      return;
    }

    finder.onFallbackOffline = wrapped;
  }

  _formatOfflineFallbackMessage(reason = '', customMessageVi = '') {
    if (typeof customMessageVi === 'string' && customMessageVi.trim()) {
      return customMessageVi.trim();
    }
    const normReason = String(reason || '').toLowerCase();
    if (normReason.includes('vertex_express') || normReason.includes('aq.')) {
      return 'Khóa Vertex AI Express (AQ.) không hỗ trợ Gemini Live. Đang chuyển sang dẫn đường ngoại tuyến bằng Sonar và phát hiện vật cản.';
    }
    if (
      normReason.includes('rate_limited') ||
      normReason.includes('quota') ||
      normReason.includes('429') ||
      normReason.includes('1011')
    ) {
      return 'Dẫn đường đám mây tạm quá tải hoặc hết lượt, đang chuyển sang dẫn đường ngoại tuyến bằng Sonar và phát hiện vật cản.';
    }
    if (normReason === 'offline' || normReason.includes('network')) {
      return 'Thiết bị đang ngoại tuyến, đang chuyển sang dẫn đường cục bộ bằng Sonar và phát hiện vật cản.';
    }
    return DEFAULT_OFFLINE_FALLBACK_MESSAGE_VI;
  }

  _resetGeminiLiveButtonIdle() {
    const btn = this.dom.btnBlindGeminiLive;
    if (!btn) return;
    btn.textContent = IDLE_GEMINI_LIVE_BTN_LABEL;
    btn.setAttribute('aria-pressed', 'false');
    btn.classList.remove('active');
    if (btn.style) {
      btn.style.background = '';
    }
  }

  async _startGeminiLiveSession({ directTarget = '' } = {}) {
    const finder = this.app.geminiLiveFinder;
    if (!finder || typeof finder.start !== 'function') {
      return { started: false, error: 'finder_unavailable' };
    }

    this._bindGeminiLiveFallback(finder);

    const cleanTarget = typeof directTarget === 'string' ? directTarget.trim() : '';
    const apiKey = this._getEffectiveGeminiApiKey();

    if (apiKey && /^AQ\./i.test(apiKey)) {
      this.handleGeminiLiveFallbackOffline({
        reason: 'vertex_express_unsupported',
        targetObject: cleanTarget
      });
      return { started: false, error: 'vertex_express_unsupported' };
    }

    this._lastGeminiRequestedTarget = cleanTarget;
    this._lastFallbackStatusText = '';
    this._resetGeminiTranscript();

    const startParams = {};
    if (apiKey) startParams.apiKey = apiKey;
    if (cleanTarget) startParams.directTarget = cleanTarget;

    let res;
    try {
      res = await finder.start(startParams);
    } catch (err) {
      this.handleGeminiLiveFallbackOffline({
        reason: err?.code || 'connect_failed',
        targetObject: cleanTarget,
        messageVi: err?.messageVi || ''
      });
      return { started: false, error: err?.code || 'connect_failed' };
    }

    if (res && res.started === false && !res.stopped) {
      this.handleGeminiLiveFallbackOffline({
        reason: res.error || res.code || 'connect_failed',
        targetObject: res.targetObject || cleanTarget,
        messageVi: res.messageVi || ''
      });
      return res;
    }

    const st = typeof finder.getState === 'function' ? finder.getState() : null;
    const stateNorm = String(st?.state || '').toLowerCase();
    if (
      cleanTarget &&
      !res?.stopped &&
      st &&
      stateNorm === String(VoiceFlowState.IDLE || 'idle').toLowerCase() &&
      !st.isConnected
    ) {
      this.handleGeminiLiveFallbackOffline({
        reason: res?.error || res?.code || 'connect_failed',
        targetObject: st.targetObject || cleanTarget,
        messageVi: res?.messageVi || ''
      });
    }

    return res;
  }

  syncEsp32IpInput() {
    const input = this.dom.inputBlindEsp32Ip;
    if (!input) return;
    if (this.app.cameraMgr && typeof this.app.cameraMgr.getEsp32Ip === 'function') {
      input.value = this.app.cameraMgr.getEsp32Ip();
      return;
    }
    try {
      const saved = localStorage.getItem(ESP32_IP_STORAGE_KEY);
      input.value = saved && saved.trim() ? saved.trim() : DEFAULT_ESP32_IP;
    } catch {
      input.value = DEFAULT_ESP32_IP;
    }
  }

  _resetGeminiTranscript() {
    this._geminiTranscriptLines = [];
    if (this.dom.blindGeminiLiveTranscript) {
      this.dom.blindGeminiLiveTranscript.textContent = 'Đang chờ phản hồi hội thoại...';
    }
  }

  _initGeminiLivePanel() {
    if (this._geminiLiveBound) return;
    this._geminiLiveBound = true;

    this.syncEsp32IpInput();
    this._bindGeminiLiveFallback(this.app.geminiLiveFinder);

    // Xóa mọi raw API key cũ còn sót lại trong localStorage (không pre-fill vào ô nhập)
    try {
      if (globalThis.localStorage && typeof globalThis.localStorage.removeItem === 'function') {
        globalThis.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
      }
    } catch {}

    const saveEsp32Ip = () => {
      const raw = this.dom.inputBlindEsp32Ip?.value?.trim() || '';
      let wsUrl = null;
      if (this.app.cameraMgr && typeof this.app.cameraMgr.setEsp32Ip === 'function') {
        wsUrl = this.app.cameraMgr.setEsp32Ip(raw);
      } else {
        wsUrl = normalizeEsp32WsUrl(raw);
        if (wsUrl) {
          try { localStorage.setItem(ESP32_IP_STORAGE_KEY, raw); } catch {}
        }
      }

      if (!wsUrl) {
        this.app.showToast('⚠️ Địa chỉ IP ESP32 không hợp lệ. Ví dụ: 192.168.4.1 hoặc 192.168.43.105');
        return;
      }

      this.syncEsp32IpInput();
      if (this.dom.espWsInput) {
        this.dom.espWsInput.value = wsUrl;
      }
      this.app.showToast(`✅ Đã lưu IP ESP32 Hotspot: ${wsUrl}`);
    };

    if (this.dom.btnBlindSaveEsp32Ip) {
      this.dom.btnBlindSaveEsp32Ip.addEventListener('click', saveEsp32Ip);
    }
    if (this.dom.inputBlindEsp32Ip) {
      this.dom.inputBlindEsp32Ip.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveEsp32Ip();
        }
      });
    }

    const saveApiKey = () => {
      const raw = this.dom.inputBlindGeminiApiKey?.value?.trim() || '';
      if (raw && /^AQ\./i.test(raw)) {
        this.app.showToast('⚠️ Key Vertex AI Express (AQ.) không hỗ trợ Gemini Live. Hãy dùng AI Studio Key (AIza...) hoặc để trống để dùng Proxy.');
        return;
      }
      const saved = this._writeSessionGeminiApiKey(raw);
      if (!saved) {
        this.app.showToast('Đã xóa Gemini API Key của phiên hiện tại (mặc định sẽ dùng Proxy).');
      } else {
        this.app.showToast('✅ Đã áp dụng Gemini API Key cho phiên hiện tại (không lưu localStorage).');
      }
    };

    if (this.dom.btnBlindSaveGeminiApiKey) {
      this.dom.btnBlindSaveGeminiApiKey.addEventListener('click', saveApiKey);
    }
    if (this.dom.inputBlindGeminiApiKey) {
      this.dom.inputBlindGeminiApiKey.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveApiKey();
        }
      });
    }

    if (this.dom.btnBlindGeminiLive) {
      this.dom.btnBlindGeminiLive.addEventListener('click', async () => {
        const finder = this.app.geminiLiveFinder;
        if (!finder) return;

        if (this._isGeminiLiveActive()) {
          finder.stop();
          this.app.showToast('⏹ Đã dừng Tìm Đồ Thông Minh (Gemini Live).');
          return;
        }

        await this._startGeminiLiveSession();
      });
    }

    const submitManualTarget = async () => {
      const finder = this.app.geminiLiveFinder;
      if (!finder) return;

      const text = this.dom.inputBlindLiveTarget?.value?.trim() || '';
      if (!text) {
        this.app.showToast('Vui lòng nhập tên vật cần tìm (VD: chìa khóa, chai nước).');
        this.dom.inputBlindLiveTarget?.focus();
        return;
      }

      const current = finder.getState();
      const currentStateNorm = String(current?.state || '').toLowerCase();
      const isActive = Boolean(current && (
        currentStateNorm === VoiceFlowState.ASKING_TARGET ||
        currentStateNorm === VoiceFlowState.LISTENING_TARGET ||
        currentStateNorm === VoiceFlowState.SEARCHING
      ));

      if (isActive) {
        this._lastGeminiRequestedTarget = text;
        const res = await finder.submitTarget(text);
        if (res && res.accepted && this.dom.inputBlindLiveTarget) {
          this.dom.inputBlindLiveTarget.value = '';
        }
        return;
      }

      if (isStopCommand(text)) {
        this.app.showToast('Phiên Tìm Đồ Thông Minh hiện đang tắt.');
        if (this.dom.inputBlindLiveTarget) this.dom.inputBlindLiveTarget.value = '';
        return;
      }

      const res = await this._startGeminiLiveSession({ directTarget: text });
      if (res && res.started && this.dom.inputBlindLiveTarget) {
        this.dom.inputBlindLiveTarget.value = '';
      }
    };

    if (this.dom.btnBlindLiveTargetSubmit) {
      this.dom.btnBlindLiveTargetSubmit.addEventListener('click', () => {
        void submitManualTarget();
      });
    }
    if (this.dom.inputBlindLiveTarget) {
      this.dom.inputBlindLiveTarget.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void submitManualTarget();
        }
      });
    }
  }

  async startGeminiLiveFromVoice(directTarget = '') {
    await this._startGeminiLiveSession({
      directTarget: typeof directTarget === 'string' ? directTarget.trim() : ''
    });
  }

  handleGeminiLiveFallbackOffline({ reason = 'unavailable', targetObject = '', messageVi = '' } = {}) {
    const now = Date.now();
    const resolvedTarget = String(
      targetObject ||
      this.app.geminiLiveFinder?.getState?.()?.targetObject ||
      this._lastGeminiRequestedTarget ||
      ''
    ).trim();
    const signature = `${String(reason || 'unavailable').toLowerCase()}|${resolvedTarget.toLowerCase()}`;

    if (now - this._lastFallbackHandledAt < 1500 && this._lastFallbackSignature === signature) {
      return { fellBack: false, deduplicated: true, reason, targetObject: resolvedTarget };
    }
    this._lastFallbackHandledAt = now;
    this._lastFallbackSignature = signature;
    this._lastGeminiRequestedTarget = '';

    const notice = this._formatOfflineFallbackMessage(reason, messageVi);

    // 1. Khôi phục ngay lập tức kênh giọng nói ngoại tuyến & bộ phát hiện vật cản trước khi đọc TTS
    if (this.app.blindSpeechQueue && typeof this.app.blindSpeechQueue.setExternalVoiceActive === 'function') {
      this.app.blindSpeechQueue.setExternalVoiceActive(false);
    }
    if (
      this.app.mobilityAssistant?.speechQueue &&
      typeof this.app.mobilityAssistant.speechQueue.setExternalVoiceActive === 'function'
    ) {
      this.app.mobilityAssistant.speechQueue.setExternalVoiceActive(false);
    }
    if (this.app.mobilityAssistant && typeof this.app.mobilityAssistant.setFocusMode === 'function') {
      this.app.mobilityAssistant.setFocusMode(FOCUS_MODES.NORMAL, '', {
        geminiLiveActive: false
      });
    }

    // 2. Đặt lại nút & trạng thái UI Gemini Live về nhàn rỗi
    this._resetGeminiLiveButtonIdle();

    // 3. Tự động chuyển giao vật cần tìm sang bộ tìm đồ ngoại tuyến TRƯỚC khi đọc thông báo tổng hợp
    //    để tránh VoiceObjectFinder.startSearch() ngắt câu thông báo ngoại tuyến bằng force: true
    let findingResult = null;
    let offlineFindingStarted = false;
    if (resolvedTarget && this.app.mobilityAssistant) {
      if (this.dom.inputTargetObject) {
        this.dom.inputTargetObject.value = resolvedTarget;
      }
      if (typeof this.app.mobilityAssistant.startFinding === 'function') {
        findingResult = this.app.mobilityAssistant.startFinding(resolvedTarget);
        offlineFindingStarted = Boolean(!findingResult || findingResult.supported !== false);
        if (offlineFindingStarted) {
          this.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.OBJECT_FINDING, resolvedTarget, {
            geminiLiveActive: false
          });
          if (this.dom.btnStopFindObject) this.dom.btnStopFindObject.style.display = 'inline-block';
          if (this.dom.btnStartFindObject) this.dom.btnStartFindObject.style.display = 'none';
        } else {
          this.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.NORMAL, '', {
            geminiLiveActive: false
          });
        }
      }
    }

    const combinedNotice = offlineFindingStarted && resolvedTarget
      ? `${notice} Đang chuyển sang tìm ${resolvedTarget} bằng camera cục bộ.`
      : notice;

    this._lastFallbackStatusText = combinedNotice;
    this._lastFallbackStatusAt = now;
    if (this.dom.blindGeminiLiveStatus) {
      this.dom.blindGeminiLiveStatus.textContent = combinedNotice;
    }
    if (typeof this.app.showToast === 'function') {
      this.app.showToast(`🛡️ ${combinedNotice}`);
    }

    // 4. Đọc 1 câu thông báo chuyển sang ngoại tuyến trọn vẹn không bị cắt ngang qua BlindSpeechQueue
    this._speakBlind(combinedNotice, {
      priority: SpeechPriority.SYSTEM_FEEDBACK,
      categoryKey: 'blind:gemini_offline_fallback',
      force: true
    });

    this.updateActiveModulesBar();

    return {
      fellBack: true,
      reason,
      targetObject: resolvedTarget,
      messageVi: combinedNotice,
      offlineFindingStarted,
      findingResult
    };
  }

  handleGeminiLiveStateChange(nextState) {
    const btn = this.dom.btnBlindGeminiLive;
    const statusEl = this.dom.blindGeminiLiveStatus;
    const normalizedState = typeof nextState === 'string' ? nextState.toLowerCase() : '';
    const idleNorm = String(VoiceFlowState.IDLE || 'idle').toLowerCase();
    const stoppedNorm = String(VoiceFlowState.STOPPED || 'stopped').toLowerCase();
    const isRunning = Boolean(
      normalizedState &&
      normalizedState !== idleNorm &&
      normalizedState !== stoppedNorm
    );
    const target = this.app.geminiLiveFinder?.getState()?.targetObject || '';

    if (isRunning) {
      this._hasStartedGeminiLive = true;
      this._lastFallbackStatusText = '';
    }

    if (this.app.mobilityAssistant && typeof this.app.mobilityAssistant.setFocusMode === 'function') {
      if (normalizedState === VoiceFlowState.SEARCHING) {
        this.app.mobilityAssistant.setFocusMode(FOCUS_MODES.OBJECT_FINDING, target, {
          geminiLiveActive: true
        });
      } else if (
        normalizedState === VoiceFlowState.ASKING_TARGET ||
        normalizedState === VoiceFlowState.LISTENING_TARGET
      ) {
        this.app.mobilityAssistant.setFocusMode(FOCUS_MODES.OBJECT_FINDING, target, {
          geminiLiveActive: false
        });
      } else if (this.app.mobilityAssistant.objectFinder?.isSearching) {
        this.app.mobilityAssistant.setFocusMode(
          FOCUS_MODES.OBJECT_FINDING,
          this.app.mobilityAssistant.objectFinder.targetQuery || '',
          { geminiLiveActive: false }
        );
      } else {
        this.app.mobilityAssistant.setFocusMode(FOCUS_MODES.NORMAL, '', {
          geminiLiveActive: false
        });
      }
    }
    this.updateActiveModulesBar();

    if (btn) {
      btn.textContent = isRunning ? '⏹ Dừng Tìm Đồ' : IDLE_GEMINI_LIVE_BTN_LABEL;
      btn.setAttribute('aria-pressed', isRunning ? 'true' : 'false');
      btn.classList.toggle('active', isRunning);
      if (btn.style) {
        btn.style.background = isRunning ? 'linear-gradient(135deg, #ef4444, #f43f5e)' : '';
      }
    }

    if (!statusEl) return;

    if (normalizedState === VoiceFlowState.ASKING_TARGET) {
      statusEl.textContent = PROMPT_ASK_TARGET;
    } else if (normalizedState === VoiceFlowState.LISTENING_TARGET) {
      statusEl.textContent = 'Đang nghe yêu cầu...';
    } else if (normalizedState === VoiceFlowState.SEARCHING) {
      statusEl.textContent = target ? `Đang tìm: ${target}` : 'Đang tìm...';
    } else if (this._lastFallbackStatusText && Date.now() - this._lastFallbackStatusAt < 2000) {
      statusEl.textContent = this._lastFallbackStatusText;
    } else {
      statusEl.textContent = this._hasStartedGeminiLive ? 'Đã dừng' : 'Sẵn sàng (Chế độ Opt-in · Mặc định tắt)';
    }
  }

  handleGeminiLiveStatusText(text) {
    if (!text || !this.dom.blindGeminiLiveStatus) return;
    const clean = String(text).trim();
    if (!clean) return;
    if (
      clean.startsWith('Chưa có Gemini API Key') ||
      clean.startsWith('Không thể kết nối Gemini Live') ||
      clean.startsWith('Không kết nối được') ||
      clean.startsWith('Khóa Vertex AI Express') ||
      clean.startsWith('Vertex AI Express') ||
      clean.startsWith('Thiết bị đang ngoại tuyến') ||
      clean.startsWith('Gemini Live tạm hết') ||
      clean.startsWith('Phiên Gemini Live bị máy chủ từ chối') ||
      clean.startsWith('Mất kết nối dẫn đường đám mây')
    ) {
      this.dom.blindGeminiLiveStatus.textContent = clean;
      return;
    }
    const st = this.app.geminiLiveFinder?.getState?.();
    if (st && String(st.state || '').toLowerCase() === VoiceFlowState.SEARCHING && st.targetObject) {
      this.dom.blindGeminiLiveStatus.textContent = `Đang tìm: ${st.targetObject}`;
    }
  }

  handleGeminiLiveTranscript(text) {
    if (!text || !this.dom.blindGeminiLiveTranscript) return;
    const clean = String(text).trim();
    if (!clean) return;
    this._geminiTranscriptLines.push(clean);
    if (this._geminiTranscriptLines.length > 6) {
      this._geminiTranscriptLines = this._geminiTranscriptLines.slice(-6);
    }
    this.dom.blindGeminiLiveTranscript.textContent = this._geminiTranscriptLines.join('\n');
    this.dom.blindGeminiLiveTranscript.scrollTop = this.dom.blindGeminiLiveTranscript.scrollHeight;
  }

  handleGeminiLiveError(err) {
    const message = err instanceof Error ? err.message : String(err || 'Lỗi Gemini Live');
    const code = err && typeof err === 'object' && typeof err.code === 'string' ? err.code : '';
    const finder = this.app.geminiLiveFinder;
    const st = finder?.getState?.();
    const isConnected = Boolean(st?.isConnected);
    const hasNativeFallbackHook = Boolean(
      finder && (typeof finder.setFallbackOfflineHandler === 'function' || typeof finder.onFallbackOffline === 'function')
    );
    const isFatal = Boolean(
      code && FATAL_GEMINI_ERROR_PATTERN.test(code)
    ) || FATAL_GEMINI_ERROR_PATTERN.test(message);

    // Nếu finder cũ/mock không có hook onFallbackOffline thì chủ động fallback từ onError
    if (isFatal && !isConnected && !hasNativeFallbackHook) {
      this.handleGeminiLiveFallbackOffline({
        reason: code || message,
        targetObject: st?.targetObject || this._lastGeminiRequestedTarget || ''
      });
      return;
    }

    if (typeof this.app.showToast === 'function') {
      this.app.showToast(`⚠️ ${message}`);
    }
    if (this.dom.blindGeminiLiveStatus && !isConnected) {
      const stateNorm = String(st?.state || '').toLowerCase();
      if (stateNorm === String(VoiceFlowState.IDLE || 'idle').toLowerCase()) {
        if (!this._lastFallbackStatusText || Date.now() - this._lastFallbackStatusAt >= 2000) {
          this.dom.blindGeminiLiveStatus.textContent = message;
        }
      }
    }
  }
}
