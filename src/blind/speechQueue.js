/**
 * BlindSpeechQueue — Bộ điều phối giọng nói duy nhất (Single Speech Queue) cho chế độ Khiếm thị.
 * Hợp nhất toàn bộ lời gọi đọc từ:
 *   MobilityAssistant, ObstacleAvoidanceSystem, CrosswalkNavigator,
 *   LightweightSignageReader, VoiceObjectFinder, AudioDescriptionEngine.
 * Đảm bảo:
 *   1. Không bao giờ phát 2 giọng đọc đè lên nhau.
 *   2. Có cooldown chống lặp cùng câu và khoảng nghỉ tối thiểu giữa các thông báo thường.
 *   3. Thông báo khẩn cấp (critical / priority / force) được ưu tiên ngắt câu thường ngay lập tức.
 */

import { BlindVoiceGovernor, SpeechPriority } from './speech/voiceGovernor.js';

export { SpeechPriority };

export class BlindSpeechQueue {
  constructor(underlyingSpeaker, options = {}) {
    this.speaker = underlyingSpeaker;
    this.duplicateCooldownMs = options.duplicateCooldownMs ?? 3500;
    this.minIntervalMs = options.minIntervalMs ?? 1400;
    this.criticalCooldownMs = options.criticalCooldownMs ?? 1000;

    this.governor = options.governor instanceof BlindVoiceGovernor
      ? options.governor
      : new BlindVoiceGovernor({
          focusMode: options.focusMode,
          externalVoiceActive: options.externalVoiceActive,
          duplicateCooldownMs: this.duplicateCooldownMs,
          emergencyDuplicateCooldownMs: this.criticalCooldownMs,
          normalCategoryCooldownMs: options.normalCategoryCooldownMs,
          emergencyCategoryCooldownMs: options.emergencyCategoryCooldownMs,
          budgetWindowMs: options.budgetWindowMs,
          maxNormalPer10s: options.maxNormalPer10s,
          similarityThreshold: options.similarityThreshold
        });

    this.lastText = '';
    this.lastSpokenAt = 0;
    this.pendingNormal = null;
    this._drainTimer = null;
  }

  setFocusMode(mode) {
    const resolved = this.governor.setFocusMode(mode);
    if (
      resolved === 'object_finding' &&
      this.pendingNormal &&
      this.pendingNormal.priority <= SpeechPriority.OBSTACLE_WARNING
    ) {
      this._clearDrainTimer();
      this.pendingNormal = null;
    }
    return resolved;
  }

  setExternalVoiceActive(active) {
    const isActive = this.governor.setExternalVoiceActive(active);
    if (isActive) {
      this._clearDrainTimer();
      this.pendingNormal = null;
      if (this.speaker && typeof this.speaker.stop === 'function') {
        try {
          this.speaker.stop();
        } catch {}
      }
    }
    return isActive;
  }

  getStats() {
    return {
      ...this.governor.getStats(),
      hasPendingNormal: Boolean(this.pendingNormal),
      lastText: this.lastText,
      lastSpokenAt: this.lastSpokenAt
    };
  }

  _parseSpeakOptions(langOrOptions, force) {
    const isOpts = Boolean(langOrOptions && typeof langOrOptions === 'object');
    const explicitForce = Boolean(force || (isOpts && langOrOptions.force));
    const rawPriority = isOpts ? langOrOptions.priority : undefined;

    let priority;
    if (typeof rawPriority === 'number' && Number.isFinite(rawPriority)) {
      priority = Math.max(SpeechPriority.SCENE_INFO, Math.min(SpeechPriority.EMERGENCY, rawPriority));
    } else if (explicitForce || rawPriority === true) {
      priority = SpeechPriority.EMERGENCY;
    } else {
      priority = SpeechPriority.OBSTACLE_WARNING;
    }

    const dispatchForce = Boolean(explicitForce || rawPriority === true || priority >= SpeechPriority.EMERGENCY);
    const categoryKey = (isOpts && typeof langOrOptions.categoryKey === 'string')
      ? langOrOptions.categoryKey
      : '';
    const prosody = (isOpts && langOrOptions.prosody !== undefined) ? langOrOptions.prosody : undefined;

    return { priority, categoryKey, dispatchForce, prosody };
  }

  /**
   * Chuẩn hóa chữ ký speak(text, langOrOptions, force) từ mọi module khiếm thị.
   * Tương thích 100% chữ ký cũ (priority boolean / force / 'vi') và hỗ trợ SpeechPriority (0..4) + categoryKey.
   */
  speak(text, langOrOptions, force) {
    if (!text || !this.speaker || typeof this.speaker.speak !== 'function') return false;
    const clean = String(text).trim();
    if (!clean) return false;

    const { priority, categoryKey, dispatchForce, prosody } = this._parseSpeakOptions(langOrOptions, force);
    const now = Date.now();
    const isImmediateTier = priority >= SpeechPriority.SYSTEM_FEEDBACK || dispatchForce;

    if (isImmediateTier) {
      const decision = this.governor.evaluate({
        text: clean,
        priority,
        categoryKey,
        now,
        commit: true
      });
      if (!decision.allowed) return false;

      this._clearDrainTimer();
      this.pendingNormal = null;
      return this._dispatch(clean, dispatchForce, prosody, now);
    }

    const isBusy = Boolean(this.speaker.isSpeaking) || (now - this.lastSpokenAt) < this.minIntervalMs;
    if (isBusy) {
      const dryRun = this.governor.evaluate({
        text: clean,
        priority,
        categoryKey,
        now,
        commit: false
      });
      if (!dryRun.allowed) return false;

      // Giữ tối đa 1 thông báo thường mới nhất trong hàng đợi (tránh dồn ứ hàng loạt câu cũ)
      this.pendingNormal = { text: clean, priority, categoryKey, dispatchForce, prosody, queuedAt: now };
      this._scheduleDrain();
      return false;
    }

    const decision = this.governor.evaluate({
      text: clean,
      priority,
      categoryKey,
      now,
      commit: true
    });
    if (!decision.allowed) return false;

    return this._dispatch(clean, dispatchForce, prosody, now);
  }

  _dispatch(text, dispatchForce, prosody, now) {
    this.lastText = text;
    this.lastSpokenAt = now;
    try {
      if (prosody !== undefined) {
        this.speaker.speak(text, 'vi', Boolean(dispatchForce), prosody);
      } else {
        this.speaker.speak(text, 'vi', Boolean(dispatchForce));
      }
      return true;
    } catch {
      return false;
    }
  }

  _scheduleDrain() {
    if (this._drainTimer) return;
    const waitMs = Math.max(250, this.minIntervalMs - (Date.now() - this.lastSpokenAt));
    this._drainTimer = setTimeout(() => {
      this._drainTimer = null;
      if (!this.pendingNormal) return;
      const item = this.pendingNormal;
      this.pendingNormal = null;

      const now = Date.now();
      // Bỏ qua thông báo đã quá cũ (> 4s)
      if ((now - item.queuedAt) > 4000) return;
      if (this.speaker && this.speaker.isSpeaking) {
        this.pendingNormal = item;
        this._scheduleDrain();
        return;
      }
      const decision = this.governor.evaluate({
        text: item.text,
        priority: item.priority,
        categoryKey: item.categoryKey,
        now,
        commit: true
      });
      if (!decision.allowed) return;
      this._dispatch(item.text, item.dispatchForce, item.prosody, now);
    }, waitMs);
  }

  _clearDrainTimer() {
    if (this._drainTimer) {
      clearTimeout(this._drainTimer);
      this._drainTimer = null;
    }
  }

  stop() {
    this._clearDrainTimer();
    this.pendingNormal = null;
    if (this.speaker && typeof this.speaker.stop === 'function') {
      this.speaker.stop();
    }
  }
}
