/**
 * Blind Mode Gemini Live Panel Bindings, BYOK Session Key & Session Start Bridge
 */

import {
  VoiceFlowState,
  isStopCommand,
  GEMINI_API_KEY_STORAGE_KEY,
  saveGeminiApiKey
} from '../../../blind/gemini-live/index.js';
import {
  ESP32_IP_STORAGE_KEY,
  normalizeEsp32WsUrl
} from '../../../camera/cameraManager.js';
import {
  SESSION_GEMINI_BYOK_KEY,
  IDLE_GEMINI_LIVE_BTN_LABEL
} from './blindVoiceTrigger.js';

export function isGeminiLiveActive(ctrl) {
  const finder = ctrl.app.geminiLiveFinder;
  if (!finder || typeof finder.getState !== 'function') return false;
  const current = finder.getState();
  const stateNorm = String(current?.state || '').toLowerCase();
  const idleNorm = String(VoiceFlowState.IDLE || 'idle').toLowerCase();
  const stoppedNorm = String(VoiceFlowState.STOPPED || 'stopped').toLowerCase();
  return Boolean(current && ((stateNorm && stateNorm !== idleNorm && stateNorm !== stoppedNorm) || current.isConnected));
}

export function readSessionGeminiApiKey(ctrl) {
  if (ctrl._sessionGeminiApiKey) return ctrl._sessionGeminiApiKey;
  try {
    const store = globalThis.sessionStorage;
    if (store && typeof store.getItem === 'function') {
      const val = store.getItem(SESSION_GEMINI_BYOK_KEY);
      if (typeof val === 'string' && val.trim()) {
        ctrl._sessionGeminiApiKey = val.trim();
        return ctrl._sessionGeminiApiKey;
      }
    }
  } catch {
    // Ignore sessionStorage privacy restrictions
  }
  return '';
}

export function writeSessionGeminiApiKey(ctrl, key) {
  const clean = typeof key === 'string' ? key.trim() : '';
  ctrl._sessionGeminiApiKey = clean;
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

export function getEffectiveGeminiApiKey(ctrl) {
  const inputVal = ctrl.dom.inputBlindGeminiApiKey?.value?.trim() || '';
  if (inputVal) return inputVal;
  return ctrl._readSessionGeminiApiKey();
}

export function bindGeminiLiveFallback(ctrl, finder) {
  if (!finder || typeof finder !== 'object') return;
  if (ctrl._boundFallbackFinders.has(finder)) return;
  ctrl._boundFallbackFinders.add(finder);

  const prevHandler = typeof finder.onFallbackOffline === 'function' ? finder.onFallbackOffline : null;
  const wrapped = (payload) => {
    if (prevHandler) {
      try {
        prevHandler(payload);
      } catch {}
    }
    ctrl.handleGeminiLiveFallbackOffline(payload);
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

export function resetGeminiLiveButtonIdle(ctrl) {
  const btn = ctrl.dom.btnBlindGeminiLive;
  if (!btn) return;
  btn.textContent = IDLE_GEMINI_LIVE_BTN_LABEL;
  btn.setAttribute('aria-pressed', 'false');
  btn.classList.remove('active');
  if (btn.style) {
    btn.style.background = '';
  }
}

export function resetGeminiTranscript(ctrl) {
  ctrl._geminiTranscriptLines = [];
  if (ctrl.dom.blindGeminiLiveTranscript) {
    ctrl.dom.blindGeminiLiveTranscript.textContent = 'Đang chờ phản hồi hội thoại...';
  }
}

export async function startGeminiLiveSession(ctrl, { directTarget = '' } = {}) {
  const finder = ctrl.app.geminiLiveFinder;
  if (!finder || typeof finder.start !== 'function') {
    return { started: false, error: 'finder_unavailable' };
  }

  ctrl._bindGeminiLiveFallback(finder);

  const cleanTarget = typeof directTarget === 'string' ? directTarget.trim() : '';
  const apiKey = ctrl._getEffectiveGeminiApiKey();

  if (apiKey && /^AQ\./i.test(apiKey)) {
    ctrl.handleGeminiLiveFallbackOffline({
      reason: 'vertex_express_unsupported',
      targetObject: cleanTarget
    });
    return { started: false, error: 'vertex_express_unsupported' };
  }

  ctrl._lastGeminiRequestedTarget = cleanTarget;
  ctrl._lastFallbackStatusText = '';
  ctrl._resetGeminiTranscript();

  const startParams = {};
  if (apiKey) startParams.apiKey = apiKey;
  if (cleanTarget) startParams.directTarget = cleanTarget;

  let res;
  try {
    res = await finder.start(startParams);
  } catch (err) {
    ctrl.handleGeminiLiveFallbackOffline({
      reason: err?.code || 'connect_failed',
      targetObject: cleanTarget,
      messageVi: err?.messageVi || ''
    });
    return { started: false, error: err?.code || 'connect_failed' };
  }

  if (res && res.started === false && !res.stopped) {
    ctrl.handleGeminiLiveFallbackOffline({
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
    ctrl.handleGeminiLiveFallbackOffline({
      reason: res?.error || res?.code || 'connect_failed',
      targetObject: st.targetObject || cleanTarget,
      messageVi: res?.messageVi || ''
    });
  }

  return res;
}

export function initGeminiLivePanel(ctrl) {
  if (ctrl._geminiLiveBound) return;
  ctrl._geminiLiveBound = true;

  ctrl.syncEsp32IpInput();
  ctrl._bindGeminiLiveFallback(ctrl.app.geminiLiveFinder);

  // Xóa mọi raw API key cũ còn sót lại trong localStorage (không pre-fill vào ô nhập)
  try {
    if (globalThis.localStorage && typeof globalThis.localStorage.removeItem === 'function') {
      globalThis.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    }
  } catch {}

  const saveEsp32Ip = () => {
    const raw = ctrl.dom.inputBlindEsp32Ip?.value?.trim() || '';
    let wsUrl = null;
    if (ctrl.app.cameraMgr && typeof ctrl.app.cameraMgr.setEsp32Ip === 'function') {
      wsUrl = ctrl.app.cameraMgr.setEsp32Ip(raw);
    } else {
      wsUrl = normalizeEsp32WsUrl(raw);
      if (wsUrl) {
        try { localStorage.setItem(ESP32_IP_STORAGE_KEY, raw); } catch {}
      }
    }

    if (!wsUrl) {
      ctrl.app.showToast('⚠️ Địa chỉ IP ESP32 không hợp lệ. Ví dụ: 192.168.4.1 hoặc 192.168.43.105');
      return;
    }

    ctrl.syncEsp32IpInput();
    if (ctrl.dom.espWsInput) {
      ctrl.dom.espWsInput.value = wsUrl;
    }
    ctrl.app.showToast(`✅ Đã lưu IP ESP32 Hotspot: ${wsUrl}`);
  };

  if (ctrl.dom.btnBlindSaveEsp32Ip) {
    ctrl.dom.btnBlindSaveEsp32Ip.addEventListener('click', saveEsp32Ip);
  }
  if (ctrl.dom.inputBlindEsp32Ip) {
    ctrl.dom.inputBlindEsp32Ip.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveEsp32Ip();
      }
    });
  }

  const saveApiKey = () => {
    const raw = ctrl.dom.inputBlindGeminiApiKey?.value?.trim() || '';
    if (raw && /^AQ\./i.test(raw)) {
      ctrl.app.showToast('⚠️ Key Vertex AI Express (AQ.) không hỗ trợ Gemini Live. Hãy dùng AI Studio Key (AIza...) hoặc để trống để dùng Proxy.');
      return;
    }
    const saved = ctrl._writeSessionGeminiApiKey(raw);
    if (!saved) {
      ctrl.app.showToast('Đã xóa Gemini API Key của phiên hiện tại (mặc định sẽ dùng Proxy).');
    } else {
      ctrl.app.showToast('✅ Đã áp dụng Gemini API Key cho phiên hiện tại (không lưu localStorage).');
    }
  };

  if (ctrl.dom.btnBlindSaveGeminiApiKey) {
    ctrl.dom.btnBlindSaveGeminiApiKey.addEventListener('click', saveApiKey);
  }
  if (ctrl.dom.inputBlindGeminiApiKey) {
    ctrl.dom.inputBlindGeminiApiKey.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveApiKey();
      }
    });
  }

  if (ctrl.dom.btnBlindGeminiLive) {
    ctrl.dom.btnBlindGeminiLive.addEventListener('click', async () => {
      const finder = ctrl.app.geminiLiveFinder;
      if (!finder) return;

      if (ctrl._isGeminiLiveActive()) {
        finder.stop();
        ctrl.app.showToast('⏹ Đã dừng Tìm Đồ Thông Minh (Gemini Live).');
        return;
      }

      await ctrl._startGeminiLiveSession();
    });
  }

  const submitManualTarget = async () => {
    const finder = ctrl.app.geminiLiveFinder;
    if (!finder) return;

    const text = ctrl.dom.inputBlindLiveTarget?.value?.trim() || '';
    if (!text) {
      ctrl.app.showToast('Vui lòng nhập tên vật cần tìm (VD: chìa khóa, chai nước).');
      ctrl.dom.inputBlindLiveTarget?.focus();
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
      ctrl._lastGeminiRequestedTarget = text;
      const res = await finder.submitTarget(text);
      if (res && res.accepted && ctrl.dom.inputBlindLiveTarget) {
        ctrl.dom.inputBlindLiveTarget.value = '';
      }
      return;
    }

    if (isStopCommand(text)) {
      ctrl.app.showToast('Phiên Tìm Đồ Thông Minh hiện đang tắt.');
      if (ctrl.dom.inputBlindLiveTarget) ctrl.dom.inputBlindLiveTarget.value = '';
      return;
    }

    const res = await ctrl._startGeminiLiveSession({ directTarget: text });
    if (res && res.started && ctrl.dom.inputBlindLiveTarget) {
      ctrl.dom.inputBlindLiveTarget.value = '';
    }
  };

  if (ctrl.dom.btnBlindLiveTargetSubmit) {
    ctrl.dom.btnBlindLiveTargetSubmit.addEventListener('click', () => {
      void submitManualTarget();
    });
  }
  if (ctrl.dom.inputBlindLiveTarget) {
    ctrl.dom.inputBlindLiveTarget.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void submitManualTarget();
      }
    });
  }
}
