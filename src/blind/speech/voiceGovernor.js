/**
 * BlindVoiceGovernor — Bộ điều phối ưu tiên & chống spam giọng nói cho chế độ Khiếm thị.
 *
 * Bảo đảm:
 *   1. Chế độ Tập Trung Tìm Đồ ('object_finding') tự động chặn tiếng nền SCENE_INFO & OBSTACLE_WARNING,
 *      chỉ giữ lại SYSTEM_FEEDBACK, FIND_OBJECT và EMERGENCY.
 *   2. Đồng bộ với Gemini Live Audio: khi giọng ngoài đang phát (externalVoiceActive = true),
 *      im lặng mọi TTS cục bộ mức < EMERGENCY để không bao giờ 2 giọng đè lên nhau.
 *   3. Chống spam theo danh mục (categoryKey), chuẩn hóa văn bản chống lặp câu tương đồng,
 *      và giới hạn ngân sách thông báo thường (maxNormalPer10s = 2).
 */

export const SpeechPriority = Object.freeze({
  SCENE_INFO: 0,
  OBSTACLE_WARNING: 1,
  SYSTEM_FEEDBACK: 2,
  FIND_OBJECT: 3,
  EMERGENCY: 4
});

/**
 * Chuẩn hóa văn bản tiếng Việt để so khớp tương đồng (bỏ dấu câu, khoảng trắng thừa, chữ thường).
 */
export function normalizeSpeechText(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(normalizedText) {
  if (!normalizedText) return new Set();
  return new Set(normalizedText.split(' ').filter(Boolean));
}

function computeTokenJaccard(tokensA, tokensB) {
  if (!tokensA.size || !tokensB.size) return 0;
  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export class BlindVoiceGovernor {
  constructor(options = {}) {
    this.focusMode = options.focusMode === 'object_finding' ? 'object_finding' : 'normal';
    this.externalVoiceActive = Boolean(options.externalVoiceActive);

    this.normalCategoryCooldownMs = options.normalCategoryCooldownMs ?? 4500;
    this.emergencyCategoryCooldownMs = options.emergencyCategoryCooldownMs ?? 1200;
    this.duplicateCooldownMs = options.duplicateCooldownMs ?? 3500;
    this.emergencyDuplicateCooldownMs = options.emergencyDuplicateCooldownMs ?? 1000;
    this.budgetWindowMs = options.budgetWindowMs ?? 10000;
    this.maxNormalPer10s = options.maxNormalPer10s ?? 2;
    this.similarityThreshold = options.similarityThreshold ?? 0.85;

    this.categoryLastSpoken = new Map();
    this.recentUtterances = [];
    this.normalTimestamps = [];

    this.stats = {
      allowed: 0,
      blocked: 0,
      blockedByFocusMode: 0,
      blockedByExternalVoice: 0,
      blockedByCategoryCooldown: 0,
      blockedByDuplicate: 0,
      blockedByBudget: 0
    };
  }

  setFocusMode(mode) {
    this.focusMode = mode === 'object_finding' ? 'object_finding' : 'normal';
    return this.focusMode;
  }

  getFocusMode() {
    return this.focusMode;
  }

  setExternalVoiceActive(active) {
    this.externalVoiceActive = Boolean(active);
    return this.externalVoiceActive;
  }

  isExternalVoiceActive() {
    return this.externalVoiceActive;
  }

  evaluate({
    text,
    priority = SpeechPriority.OBSTACLE_WARNING,
    categoryKey = '',
    now = Date.now(),
    commit = true
  } = {}) {
    const normalizedKey = normalizeSpeechText(text);
    if (!normalizedKey) {
      return { allowed: false, reason: 'empty_text', normalizedKey: '' };
    }

    const resolvedPriority = (typeof priority === 'number' && Number.isFinite(priority))
      ? Math.max(SpeechPriority.SCENE_INFO, Math.min(SpeechPriority.EMERGENCY, priority))
      : SpeechPriority.OBSTACLE_WARNING;

    const isEmergency = resolvedPriority >= SpeechPriority.EMERGENCY;
    const isNormalTier = resolvedPriority <= SpeechPriority.OBSTACLE_WARNING;

    // 1. Đồng bộ Gemini Live Audio: chặn toàn bộ TTS cục bộ < EMERGENCY khi giọng ngoài đang phát
    if (this.externalVoiceActive && !isEmergency) {
      return this._reject('external_voice_active', 'blockedByExternalVoice', normalizedKey);
    }

    // 2. Chế độ Tập Trung Tìm Đồ: chặn SCENE_INFO (0) và OBSTACLE_WARNING (1)
    if (this.focusMode === 'object_finding' && isNormalTier) {
      return this._reject('focus_mode_suppressed', 'blockedByFocusMode', normalizedKey);
    }

    // 3. Cooldown theo danh mục sự kiện (categoryKey)
    const catKey = typeof categoryKey === 'string' ? categoryKey.trim() : '';
    if (catKey) {
      const cooldown = isEmergency ? this.emergencyCategoryCooldownMs : this.normalCategoryCooldownMs;
      const lastCatAt = this.categoryLastSpoken.get(catKey);
      if (lastCatAt !== undefined && (now - lastCatAt) < cooldown) {
        return this._reject('category_cooldown', 'blockedByCategoryCooldown', normalizedKey);
      }
    }

    // 4. Chống lặp văn bản chuẩn hóa & câu gần giống hệt nhau
    const maxHistoryWindow = Math.max(this.duplicateCooldownMs, this.emergencyDuplicateCooldownMs) * 2;
    this.recentUtterances = this.recentUtterances.filter((entry) => (now - entry.timestamp) < maxHistoryWindow);

    const dupCooldown = isEmergency ? this.emergencyDuplicateCooldownMs : this.duplicateCooldownMs;
    const tokens = tokenize(normalizedKey);

    for (let i = this.recentUtterances.length - 1; i >= 0; i -= 1) {
      const entry = this.recentUtterances[i];
      if ((now - entry.timestamp) >= dupCooldown) continue;

      if (entry.normalizedKey === normalizedKey) {
        return this._reject('duplicate_text', 'blockedByDuplicate', normalizedKey);
      }

      if (!isEmergency && tokens.size >= 4 && entry.tokens.size >= 4) {
        if (computeTokenJaccard(tokens, entry.tokens) >= this.similarityThreshold) {
          return this._reject('similar_text', 'blockedByDuplicate', normalizedKey);
        }
      }
    }

    // 5. Ngân sách câu tối đa cho thông báo mức thường (maxNormalPer10s = 2)
    if (isNormalTier) {
      this.normalTimestamps = this.normalTimestamps.filter((ts) => (now - ts) < this.budgetWindowMs);
      if (this.normalTimestamps.length >= this.maxNormalPer10s) {
        return this._reject('budget_exceeded', 'blockedByBudget', normalizedKey);
      }
    }

    if (commit) {
      this.stats.allowed += 1;
      if (catKey) {
        this.categoryLastSpoken.set(catKey, now);
      }
      this.recentUtterances.push({
        normalizedKey,
        tokens,
        timestamp: now,
        priority: resolvedPriority
      });
      if (this.recentUtterances.length > 50) {
        this.recentUtterances.shift();
      }
      if (isNormalTier) {
        this.normalTimestamps.push(now);
      }
    }

    return { allowed: true, reason: 'allowed', normalizedKey };
  }

  _reject(reason, statField, normalizedKey) {
    this.stats.blocked += 1;
    if (statField && Object.prototype.hasOwnProperty.call(this.stats, statField)) {
      this.stats[statField] += 1;
    }
    return { allowed: false, reason, normalizedKey };
  }

  getStats(now = Date.now()) {
    this.normalTimestamps = this.normalTimestamps.filter((ts) => (now - ts) < this.budgetWindowMs);
    return {
      focusMode: this.focusMode,
      externalVoiceActive: this.externalVoiceActive,
      ...this.stats,
      recentNormalCount: this.normalTimestamps.length
    };
  }

  reset() {
    this.categoryLastSpoken.clear();
    this.recentUtterances = [];
    this.normalTimestamps = [];
    this.stats = {
      allowed: 0,
      blocked: 0,
      blockedByFocusMode: 0,
      blockedByExternalVoice: 0,
      blockedByCategoryCooldown: 0,
      blockedByDuplicate: 0,
      blockedByBudget: 0
    };
  }
}
