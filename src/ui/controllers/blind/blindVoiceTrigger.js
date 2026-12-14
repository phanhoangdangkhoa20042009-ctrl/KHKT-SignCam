/**
 * Blind Mode Voice Trigger & Offline Fallback Formatting Helpers
 * Leaf module (zero imports from other blind controller submodules).
 */

import { isStopCommand } from '../../../blind/gemini-live/index.js';
import { DEFAULT_OFFLINE_FALLBACK_MESSAGE_VI } from '../../../app/blind/geminiLiveBridge.js';

export const SESSION_GEMINI_BYOK_KEY = 'signcam_gemini_byok_session';
export const IDLE_GEMINI_LIVE_BTN_LABEL = '🔍 Tìm Đồ Thông Minh';
export const FATAL_GEMINI_ERROR_PATTERN =
  /AQ\.|VERTEX_EXPRESS|429|1011|1008|offline|proxy|token|missing_api_key|rate_limited|quota|timeout|Không thể kết nối|Chưa có Gemini API Key/i;

export function normalizeViVoiceText(text) {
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

export function formatOfflineFallbackMessage(reason = '', customMessageVi = '') {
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
