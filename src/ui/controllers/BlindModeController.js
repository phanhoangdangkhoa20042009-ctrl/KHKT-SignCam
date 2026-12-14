/**
 * BlindModeController - Quản lý không gian làm việc Dẫn đường Khiếm thị & Radar Sonar 180°
 * Bao gồm: Camera AI Tracking, Radar Sonar 180°, Voice Object Finder, Rung Haptic & Báo động SOS
 *
 * Façade mỏng ủy quyền sang các submodule trong `src/ui/controllers/blind/*.js`
 * nhằm bảo toàn 100% public exports và toàn bộ phương thức prototype (kể cả `_`-prefixed).
 */

import { SpeechPriority } from '../../blind/speechQueue.js';
import {
  parseGeminiLiveVoiceTrigger,
  formatOfflineFallbackMessage
} from './blind/blindVoiceTrigger.js';
import {
  speakBlind,
  updateActiveModulesBar,
  syncEsp32IpInput
} from './blind/blindStatusHud.js';
import { initBlindWorkspace } from './blind/blindWorkspaceBindings.js';
import {
  isGeminiLiveActive,
  readSessionGeminiApiKey,
  writeSessionGeminiApiKey,
  getEffectiveGeminiApiKey,
  bindGeminiLiveFallback,
  resetGeminiLiveButtonIdle,
  resetGeminiTranscript,
  startGeminiLiveSession,
  initGeminiLivePanel
} from './blind/blindGeminiLivePanel.js';
import {
  handleGeminiLiveFallbackOffline,
  handleGeminiLiveStateChange,
  handleGeminiLiveStatusText,
  handleGeminiLiveTranscript,
  handleGeminiLiveError
} from './blind/blindGeminiLiveHandlers.js';

export { parseGeminiLiveVoiceTrigger };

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
    initBlindWorkspace(this);
  }

  _speakBlind(text, { priority = SpeechPriority.SYSTEM_FEEDBACK, categoryKey = 'blind:ui', force = false } = {}) {
    return speakBlind(this, text, { priority, categoryKey, force });
  }

  updateActiveModulesBar() {
    updateActiveModulesBar(this);
  }

  _isGeminiLiveActive() {
    return isGeminiLiveActive(this);
  }

  _readSessionGeminiApiKey() {
    return readSessionGeminiApiKey(this);
  }

  _writeSessionGeminiApiKey(key) {
    return writeSessionGeminiApiKey(this, key);
  }

  _getEffectiveGeminiApiKey() {
    return getEffectiveGeminiApiKey(this);
  }

  _bindGeminiLiveFallback(finder) {
    bindGeminiLiveFallback(this, finder);
  }

  _formatOfflineFallbackMessage(reason = '', customMessageVi = '') {
    return formatOfflineFallbackMessage(reason, customMessageVi);
  }

  _resetGeminiLiveButtonIdle() {
    resetGeminiLiveButtonIdle(this);
  }

  async _startGeminiLiveSession({ directTarget = '' } = {}) {
    return startGeminiLiveSession(this, { directTarget });
  }

  syncEsp32IpInput() {
    syncEsp32IpInput(this);
  }

  _resetGeminiTranscript() {
    resetGeminiTranscript(this);
  }

  _initGeminiLivePanel() {
    initGeminiLivePanel(this);
  }

  async startGeminiLiveFromVoice(directTarget = '') {
    await this._startGeminiLiveSession({
      directTarget: typeof directTarget === 'string' ? directTarget.trim() : ''
    });
  }

  handleGeminiLiveFallbackOffline({ reason = 'unavailable', targetObject = '', messageVi = '' } = {}) {
    return handleGeminiLiveFallbackOffline(this, { reason, targetObject, messageVi });
  }

  handleGeminiLiveStateChange(nextState) {
    handleGeminiLiveStateChange(this, nextState);
  }

  handleGeminiLiveStatusText(text) {
    handleGeminiLiveStatusText(this, text);
  }

  handleGeminiLiveTranscript(text) {
    handleGeminiLiveTranscript(this, text);
  }

  handleGeminiLiveError(err) {
    handleGeminiLiveError(this, err);
  }
}
