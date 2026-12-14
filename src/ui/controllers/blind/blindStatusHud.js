/**
 * Blind Mode Status HUD, Speech Queue Dispatch & ESP32 IP Sync
 */

import { FOCUS_MODES } from '../../../blind/environmentProfiles.js';
import { SpeechPriority } from '../../../blind/speechQueue.js';
import {
  ESP32_IP_STORAGE_KEY,
  DEFAULT_ESP32_IP
} from '../../../camera/cameraManager.js';

export function speakBlind(
  ctrl,
  text,
  { priority = SpeechPriority.SYSTEM_FEEDBACK, categoryKey = 'blind:ui', force = false } = {}
) {
  if (!text) return false;
  const queue = ctrl.app.blindSpeechQueue || ctrl.app.mobilityAssistant?.speechQueue;
  if (queue && typeof queue.speak === 'function') {
    return queue.speak(text, { priority, categoryKey, force });
  }
  return false;
}

export function updateActiveModulesBar(ctrl) {
  const focusState = ctrl.app.mobilityAssistant?.getFocusState?.();
  if (!focusState) return;

  const badgeEl = ctrl.dom.blindFocusModeBadge;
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

  const listEl = ctrl.dom.blindActiveDetectorsList;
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

  const voiceBadge = ctrl.dom.blindVoiceSyncBadge;
  if (voiceBadge) {
    voiceBadge.textContent = '🔊 1 giọng Tiếng Việt đồng nhất';
    voiceBadge.dataset.externalVoice = focusState.geminiLiveActive ? 'true' : 'false';
    const lockedVoice = ctrl.app.tts?.getLockedVoiceName?.();
    if (lockedVoice) {
      voiceBadge.title = focusState.geminiLiveActive
        ? `Giọng TTS khóa: ${lockedVoice} (đang nhường Gemini Live)`
        : `Giọng TTS khóa: ${lockedVoice}`;
    }
  }

  const powerBadge = ctrl.dom.blindPowerSaveBadge;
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

export function syncEsp32IpInput(ctrl) {
  const input = ctrl.dom.inputBlindEsp32Ip;
  if (!input) return;
  if (ctrl.app.cameraMgr && typeof ctrl.app.cameraMgr.getEsp32Ip === 'function') {
    input.value = ctrl.app.cameraMgr.getEsp32Ip();
    return;
  }
  try {
    const saved = localStorage.getItem(ESP32_IP_STORAGE_KEY);
    input.value = saved && saved.trim() ? saved.trim() : DEFAULT_ESP32_IP;
  } catch {
    input.value = DEFAULT_ESP32_IP;
  }
}
