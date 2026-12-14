/**
 * Blind Mode Gemini Live Runtime Handlers (Focus Mode, Fallback Offline, Status/Transcript/Error)
 */

import { FOCUS_MODES } from '../../../blind/environmentProfiles.js';
import { SpeechPriority } from '../../../blind/speechQueue.js';
import {
  VoiceFlowState,
  PROMPT_ASK_TARGET
} from '../../../blind/gemini-live/index.js';
import {
  IDLE_GEMINI_LIVE_BTN_LABEL,
  FATAL_GEMINI_ERROR_PATTERN
} from './blindVoiceTrigger.js';

export function handleGeminiLiveFallbackOffline(
  ctrl,
  { reason = 'unavailable', targetObject = '', messageVi = '' } = {}
) {
  const now = Date.now();
  const resolvedTarget = String(
    targetObject ||
    ctrl.app.geminiLiveFinder?.getState?.()?.targetObject ||
    ctrl._lastGeminiRequestedTarget ||
    ''
  ).trim();
  const signature = `${String(reason || 'unavailable').toLowerCase()}|${resolvedTarget.toLowerCase()}`;

  if (now - ctrl._lastFallbackHandledAt < 1500 && ctrl._lastFallbackSignature === signature) {
    return { fellBack: false, deduplicated: true, reason, targetObject: resolvedTarget };
  }
  ctrl._lastFallbackHandledAt = now;
  ctrl._lastFallbackSignature = signature;
  ctrl._lastGeminiRequestedTarget = '';

  const notice = ctrl._formatOfflineFallbackMessage(reason, messageVi);

  // 1. Khôi phục ngay lập tức kênh giọng nói ngoại tuyến & bộ phát hiện vật cản trước khi đọc TTS
  if (ctrl.app.blindSpeechQueue && typeof ctrl.app.blindSpeechQueue.setExternalVoiceActive === 'function') {
    ctrl.app.blindSpeechQueue.setExternalVoiceActive(false);
  }
  if (
    ctrl.app.mobilityAssistant?.speechQueue &&
    typeof ctrl.app.mobilityAssistant.speechQueue.setExternalVoiceActive === 'function'
  ) {
    ctrl.app.mobilityAssistant.speechQueue.setExternalVoiceActive(false);
  }
  if (ctrl.app.mobilityAssistant && typeof ctrl.app.mobilityAssistant.setFocusMode === 'function') {
    ctrl.app.mobilityAssistant.setFocusMode(FOCUS_MODES.NORMAL, '', {
      geminiLiveActive: false
    });
  }

  // 2. Đặt lại nút & trạng thái UI Gemini Live về nhàn rỗi
  ctrl._resetGeminiLiveButtonIdle();

  // 3. Tự động chuyển giao vật cần tìm sang bộ tìm đồ ngoại tuyến TRƯỚC khi đọc thông báo tổng hợp
  //    để tránh VoiceObjectFinder.startSearch() ngắt câu thông báo ngoại tuyến bằng force: true
  let findingResult = null;
  let offlineFindingStarted = false;
  if (resolvedTarget && ctrl.app.mobilityAssistant) {
    if (ctrl.dom.inputTargetObject) {
      ctrl.dom.inputTargetObject.value = resolvedTarget;
    }
    if (typeof ctrl.app.mobilityAssistant.startFinding === 'function') {
      findingResult = ctrl.app.mobilityAssistant.startFinding(resolvedTarget);
      offlineFindingStarted = Boolean(!findingResult || findingResult.supported !== false);
      if (offlineFindingStarted) {
        ctrl.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.OBJECT_FINDING, resolvedTarget, {
          geminiLiveActive: false
        });
        if (ctrl.dom.btnStopFindObject) ctrl.dom.btnStopFindObject.style.display = 'inline-block';
        if (ctrl.dom.btnStartFindObject) ctrl.dom.btnStartFindObject.style.display = 'none';
      } else {
        ctrl.app.mobilityAssistant.setFocusMode?.(FOCUS_MODES.NORMAL, '', {
          geminiLiveActive: false
        });
      }
    }
  }

  const combinedNotice = offlineFindingStarted && resolvedTarget
    ? `${notice} Đang chuyển sang tìm ${resolvedTarget} bằng camera cục bộ.`
    : notice;

  ctrl._lastFallbackStatusText = combinedNotice;
  ctrl._lastFallbackStatusAt = now;
  if (ctrl.dom.blindGeminiLiveStatus) {
    ctrl.dom.blindGeminiLiveStatus.textContent = combinedNotice;
  }
  if (typeof ctrl.app.showToast === 'function') {
    ctrl.app.showToast(`🛡️ ${combinedNotice}`);
  }

  // 4. Đọc 1 câu thông báo chuyển sang ngoại tuyến trọn vẹn không bị cắt ngang qua BlindSpeechQueue
  ctrl._speakBlind(combinedNotice, {
    priority: SpeechPriority.SYSTEM_FEEDBACK,
    categoryKey: 'blind:gemini_offline_fallback',
    force: true
  });

  ctrl.updateActiveModulesBar();

  return {
    fellBack: true,
    reason,
    targetObject: resolvedTarget,
    messageVi: combinedNotice,
    offlineFindingStarted,
    findingResult
  };
}

export function handleGeminiLiveStateChange(ctrl, nextState) {
  const btn = ctrl.dom.btnBlindGeminiLive;
  const statusEl = ctrl.dom.blindGeminiLiveStatus;
  const normalizedState = typeof nextState === 'string' ? nextState.toLowerCase() : '';
  const idleNorm = String(VoiceFlowState.IDLE || 'idle').toLowerCase();
  const stoppedNorm = String(VoiceFlowState.STOPPED || 'stopped').toLowerCase();
  const isRunning = Boolean(
    normalizedState &&
    normalizedState !== idleNorm &&
    normalizedState !== stoppedNorm
  );
  const target = ctrl.app.geminiLiveFinder?.getState()?.targetObject || '';

  if (isRunning) {
    ctrl._hasStartedGeminiLive = true;
    ctrl._lastFallbackStatusText = '';
  }

  if (ctrl.app.mobilityAssistant && typeof ctrl.app.mobilityAssistant.setFocusMode === 'function') {
    if (normalizedState === VoiceFlowState.SEARCHING) {
      ctrl.app.mobilityAssistant.setFocusMode(FOCUS_MODES.OBJECT_FINDING, target, {
        geminiLiveActive: true
      });
    } else if (
      normalizedState === VoiceFlowState.ASKING_TARGET ||
      normalizedState === VoiceFlowState.LISTENING_TARGET
    ) {
      ctrl.app.mobilityAssistant.setFocusMode(FOCUS_MODES.OBJECT_FINDING, target, {
        geminiLiveActive: false
      });
    } else if (ctrl.app.mobilityAssistant.objectFinder?.isSearching) {
      ctrl.app.mobilityAssistant.setFocusMode(
        FOCUS_MODES.OBJECT_FINDING,
        ctrl.app.mobilityAssistant.objectFinder.targetQuery || '',
        { geminiLiveActive: false }
      );
    } else {
      ctrl.app.mobilityAssistant.setFocusMode(FOCUS_MODES.NORMAL, '', {
        geminiLiveActive: false
      });
    }
  }
  ctrl.updateActiveModulesBar();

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
  } else if (ctrl._lastFallbackStatusText && Date.now() - ctrl._lastFallbackStatusAt < 2000) {
    statusEl.textContent = ctrl._lastFallbackStatusText;
  } else {
    statusEl.textContent = ctrl._hasStartedGeminiLive ? 'Đã dừng' : 'Sẵn sàng (Chế độ Opt-in · Mặc định tắt)';
  }
}

export function handleGeminiLiveStatusText(ctrl, text) {
  if (!text || !ctrl.dom.blindGeminiLiveStatus) return;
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
    ctrl.dom.blindGeminiLiveStatus.textContent = clean;
    return;
  }
  const st = ctrl.app.geminiLiveFinder?.getState?.();
  if (st && String(st.state || '').toLowerCase() === VoiceFlowState.SEARCHING && st.targetObject) {
    ctrl.dom.blindGeminiLiveStatus.textContent = `Đang tìm: ${st.targetObject}`;
  }
}

export function handleGeminiLiveTranscript(ctrl, text) {
  if (!text || !ctrl.dom.blindGeminiLiveTranscript) return;
  const clean = String(text).trim();
  if (!clean) return;
  ctrl._geminiTranscriptLines.push(clean);
  if (ctrl._geminiTranscriptLines.length > 6) {
    ctrl._geminiTranscriptLines = ctrl._geminiTranscriptLines.slice(-6);
  }
  ctrl.dom.blindGeminiLiveTranscript.textContent = ctrl._geminiTranscriptLines.join('\n');
  ctrl.dom.blindGeminiLiveTranscript.scrollTop = ctrl.dom.blindGeminiLiveTranscript.scrollHeight;
}

export function handleGeminiLiveError(ctrl, err) {
  const message = err instanceof Error ? err.message : String(err || 'Lỗi Gemini Live');
  const code = err && typeof err === 'object' && typeof err.code === 'string' ? err.code : '';
  const finder = ctrl.app.geminiLiveFinder;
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
    ctrl.handleGeminiLiveFallbackOffline({
      reason: code || message,
      targetObject: st?.targetObject || ctrl._lastGeminiRequestedTarget || ''
    });
    return;
  }

  if (typeof ctrl.app.showToast === 'function') {
    ctrl.app.showToast(`⚠️ ${message}`);
  }
  if (ctrl.dom.blindGeminiLiveStatus && !isConnected) {
    const stateNorm = String(st?.state || '').toLowerCase();
    if (stateNorm === String(VoiceFlowState.IDLE || 'idle').toLowerCase()) {
      if (!ctrl._lastFallbackStatusText || Date.now() - ctrl._lastFallbackStatusAt >= 2000) {
        ctrl.dom.blindGeminiLiveStatus.textContent = message;
      }
    }
  }
}
