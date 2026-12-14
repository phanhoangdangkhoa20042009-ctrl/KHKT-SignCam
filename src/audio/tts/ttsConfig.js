/**
 * TTS Configuration, Storage Helpers, Host Validation & Text Sanitization
 */

import { isAllowedLocalHardwareHost } from '../../utils/securitySanitizer.js';

export const DEFAULT_TTS_VOLUME = 0.85;
export const TTS_VOLUME_STORAGE_KEY = 'signcam_speaker_volume';
export const TTS_ONLINE_FALLBACK_KEY = 'signcam_tts_online_fallback';
export const ESP32_BRIDGE_OPTIN_KEY = 'signcam_esp32_bridge_optin';
export const ESP32_IP_STORAGE_KEY = 'signcam_esp32_ip';
export const DEFAULT_ESP32_IP = '192.168.4.1';
export const ESP32_DISPLAY_MAX_CHARS = 48;
export const TTS_MAX_INPUT_CHARS = 500;

let _sharedEsp32WsTextSender = null;

/**
 * Register or clear the shared ESP32 WebSocket port 81 text sender (`(msg: string) => boolean | void`).
 * Used by `TextToSpeechEngine.updateEsp32Display()` to push UTF-8 Vietnamese `disp:<text>` over WS.
 */
export function setEsp32WsTextSender(senderFn) {
  _sharedEsp32WsTextSender = typeof senderFn === 'function' ? senderFn : null;
}

export function getEsp32WsTextSender() {
  return _sharedEsp32WsTextSender;
}

export function isPrivateOrLocalHost(host) {
  return isAllowedLocalHardwareHost(host);
}

export function buildHardwareBridgeBaseUrl(host) {
  if (!isAllowedLocalHardwareHost(host)) return null;
  const trimmed = String(host).trim();
  if (trimmed === '::1' || trimmed === '[::1]') return 'http://[::1]:5000';
  if (/^\[::1\]:\d+$/.test(trimmed)) return `http://${trimmed}`;
  if (trimmed.includes(':')) return `http://${trimmed}`;
  return `http://${trimmed}:5000`;
}

export function extractLocalHost(rawValue) {
  if (typeof rawValue !== 'string') return null;
  const trimmed = rawValue.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  let rest = trimmed.replace(/^(?:ws|wss|http|https):\/\//i, '');
  const slashIdx = rest.indexOf('/');
  if (slashIdx !== -1) rest = rest.slice(0, slashIdx);
  const colonIdx = rest.indexOf(':');
  const host = colonIdx !== -1 ? rest.slice(0, colonIdx) : rest;
  return isPrivateOrLocalHost(host) ? host : null;
}

/**
 * Sanitize display text for ESP32 TFT (`vietnamese_font.h` — 134 UTF-8 Vietnamese glyphs).
 * Preserves Vietnamese diacritics (NFC), strips control chars/newlines only, clamps safely to <= maxChars.
 */
export function sanitizeEsp32DisplayText(text, maxChars = ESP32_DISPLAY_MAX_CHARS) {
  if (text === null || text === undefined) return '';
  const limit = Math.max(1, Math.min(128, Math.floor(Number(maxChars) || ESP32_DISPLAY_MAX_CHARS)));
  const cleaned = String(text)
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return Array.from(cleaned).slice(0, limit).join('');
}

/**
 * Chuẩn hóa văn bản tiếng Việt để phát âm chuẩn, không bị dính chữ hay đọc sai ký tự,
 * đồng thời làm sạch ký tự điều khiển & thẻ HTML để chống injection trước khi đưa vào TTS.
 */
export function normalizeVietnameseText(text) {
  if (text === null || text === undefined) return '';
  const cleaned = String(text)
    .normalize('NFC')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\(\)\[\]\{\}]/g, '')
    .replace(/\b115\b/g, 'một một năm')
    .replace(/\b113\b/g, 'một một ba')
    .replace(/\b114\b/g, 'một một bốn');
  if (!cleaned) return '';
  return Array.from(cleaned).slice(0, TTS_MAX_INPUT_CHARS).join('');
}

export function safeGetItem(key) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key, value) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    localStorage.setItem(key, String(value));
  } catch {}
}

export function isHttpsContext() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.location && window.location.protocol === 'https:');
}

export function isAndroidMixedContentAllowed() {
  try {
    const bridge =
      (typeof window !== 'undefined' && window.SignCamAndroidBridge) ||
      (typeof globalThis !== 'undefined' && globalThis.SignCamAndroidBridge) ||
      null;
    return Boolean(
      bridge &&
      typeof bridge.isAndroidMixedContentAllowed === 'function' &&
      bridge.isAndroidMixedContentAllowed()
    );
  } catch {
    return false;
  }
}

export function getAndroidNativeTts() {
  try {
    const nativeTts =
      (typeof globalThis !== 'undefined' && globalThis.SignCamAndroidTTS) ||
      (typeof window !== 'undefined' && window.SignCamAndroidTTS) ||
      null;
    if (
      nativeTts &&
      typeof nativeTts.isAvailable === 'function' &&
      nativeTts.isAvailable() &&
      typeof nativeTts.speak === 'function'
    ) {
      return nativeTts;
    }
    return null;
  } catch {
    return null;
  }
}
