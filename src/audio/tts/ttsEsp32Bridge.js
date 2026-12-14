/**
 * Local ESP32 & Hardware Bridge Transport Helpers for TextToSpeechEngine
 */

import { isAllowedLocalHardwareHost } from '../../utils/securitySanitizer.js';
import {
  DEFAULT_ESP32_IP,
  ESP32_BRIDGE_OPTIN_KEY,
  ESP32_DISPLAY_MAX_CHARS,
  ESP32_IP_STORAGE_KEY,
  buildHardwareBridgeBaseUrl,
  extractLocalHost,
  getEsp32WsTextSender,
  isPrivateOrLocalHost,
  safeGetItem,
  sanitizeEsp32DisplayText
} from './ttsConfig.js';

export function getActiveEsp32WsSender(engine, overrideSender = null) {
  if (typeof overrideSender === 'function') return overrideSender;
  if (typeof engine._esp32WsTextSender === 'function') return engine._esp32WsTextSender;
  const sharedSender = getEsp32WsTextSender();
  if (typeof sharedSender === 'function') return sharedSender;
  if (typeof window !== 'undefined' && typeof window.__signcamSendEsp32WsText === 'function') {
    return window.__signcamSendEsp32WsText;
  }
  if (typeof globalThis !== 'undefined' && typeof globalThis.__signcamSendEsp32WsText === 'function') {
    return globalThis.__signcamSendEsp32WsText;
  }
  return null;
}

export function isHardwareBridgeOptedIn() {
  return safeGetItem(ESP32_BRIDGE_OPTIN_KEY) === 'true';
}

export function canUseLocalHardwareBridge(engine) {
  if (typeof window === 'undefined') return false;
  // ZERO Mixed Content trên HTTPS web (chỉ cho phép khi Android APK bật MIXED_CONTENT_ALWAYS_ALLOW)
  // và KHÔNG tự poll http://127.0.0.1:5000 hoặc http://192.168.4.1 khi chưa opt-in.
  if (engine._isHttpsContext() && !engine._isAndroidMixedContentAllowed()) {
    return false;
  }
  return engine._isHardwareBridgeOptedIn();
}

export function resolveEsp32Ip(overrideIp = null) {
  if (overrideIp !== null && overrideIp !== undefined && String(overrideIp).trim() !== '') {
    return extractLocalHost(String(overrideIp));
  }
  const savedIp = safeGetItem(ESP32_IP_STORAGE_KEY);
  const extracted = extractLocalHost(savedIp);
  return extracted || DEFAULT_ESP32_IP;
}

export function resolveHardwareBridgeHost() {
  const saved = safeGetItem('signcam_hardware_host');
  if (saved && saved.trim()) {
    const candidate = saved.trim();
    return isAllowedLocalHardwareHost(candidate) ? candidate : null;
  }
  if (typeof window !== 'undefined' && window.location && window.location.protocol === 'http:') {
    const h = (window.location.hostname || '').trim();
    if (h && isAllowedLocalHardwareHost(h)) {
      return h;
    }
  }
  return '127.0.0.1';
}

export function syncHardwareBridgeVolume(engine, clamped) {
  if (!engine._canUseLocalHardwareBridge()) return;
  const baseUrl = buildHardwareBridgeBaseUrl(engine._resolveHardwareBridgeHost());
  if (baseUrl) {
    fetch(`${baseUrl}/volume?val=${Math.round(clamped * 100)}`).catch(() => {});
  }
}

export function updateEsp32Display(engine, text, options = {}) {
  const cleanText = sanitizeEsp32DisplayText(text, options?.maxLength ?? ESP32_DISPLAY_MAX_CHARS);
  if (!cleanText) return false;

  // 1. Ưu tiên gửi trực tiếp `disp:<UTF-8 tiếng Việt có dấu>` qua WebSocket port 81 đang kết nối
  const wsSender = engine._getActiveEsp32WsSender(options?.wsSendText);
  if (wsSender) {
    try {
      const sent = wsSender(`disp:${cleanText}`);
      if (sent !== false) return true;
    } catch {}
  }

  // 2. Fallback HTTP cục bộ (chỉ chạy khi không bị chặn Mixed Content & đã opt-in cầu nối local)
  if (!engine._canUseLocalHardwareBridge()) return false;

  try {
    const esp32Ip = engine._resolveEsp32Ip(options?.esp32Ip);
    if (!esp32Ip || !isPrivateOrLocalHost(esp32Ip)) return false;

    // Giữ nguyên dấu tiếng Việt UTF-8 cho vietnamese_font.h (134 glyph) & firmware urlDecodeToBuf()
    const encoded = encodeURIComponent(cleanText);
    const fetchOpts =
      typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? { signal: AbortSignal.timeout(600) }
        : undefined;

    // Gửi thẳng ESP32 HTTP /display (IP đã cấu hình trong localStorage hoặc mặc định 192.168.4.1)
    if (fetchOpts) {
      fetch(`http://${esp32Ip}/display?text=${encoded}`, fetchOpts).catch(() => {});
    } else {
      fetch(`http://${esp32Ip}/display?text=${encoded}`).catch(() => {});
    }

    // Hỗ trợ tương thích ngược Hardware Bridge nội bộ (cổng 5000) nếu không chọn directOnly
    if (!options?.directOnly) {
      const baseUrl = buildHardwareBridgeBaseUrl(engine._resolveHardwareBridgeHost());
      if (baseUrl) {
        fetch(`${baseUrl}/display?text=${encoded}`).catch(() => {});
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function streamPcmToEsp32(engine, text) {
  if (!text || !engine._canUseLocalHardwareBridge()) return false;
  const baseUrl = buildHardwareBridgeBaseUrl(engine._resolveHardwareBridgeHost());
  if (!baseUrl) return false;
  try {
    const clean = engine._normalizeVietnameseText(text);
    if (!clean) return false;
    const encoded = encodeURIComponent(clean.slice(0, 150));

    // Đi qua Python Bridge proxy tai local de tranh triet de loi CORS cua trinh duyet
    const url = `${baseUrl}/tts_proxy?text=${encoded}`;

    const res = await fetch(url);
    if (!res.ok) {
      // Fallback: yeu cau Python Bridge tu phat truc tiep xuong ESP32
      fetch(`${baseUrl}/speak?text=${encoded}`).catch(() => {});
      return false;
    }
    const arrayBuf = await res.arrayBuffer();

    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) {
      fetch(`${baseUrl}/speak?text=${encoded}`).catch(() => {});
      return false;
    }
    const audioCtx = new AudioCtxClass();
    let rendered;
    try {
      const decoded = await audioCtx.decodeAudioData(arrayBuf);

      const targetRate = 16000;
      const offlineCtx = new OfflineAudioContext(1, Math.ceil(decoded.duration * targetRate), targetRate);
      const source = offlineCtx.createBufferSource();
      source.buffer = decoded;
      source.connect(offlineCtx.destination);
      source.start(0);
      rendered = await offlineCtx.startRendering();
    } finally {
      if (typeof audioCtx.close === 'function') {
        Promise.resolve(audioCtx.close()).catch(() => {});
      }
    }

    const floatSamples = rendered.getChannelData(0);
    const pcm16 = new Int16Array(floatSamples.length);
    const volScale = (engine.volume !== undefined ? engine.volume : 1.0);
    for (let i = 0; i < floatSamples.length; i++) {
      let s = floatSamples[i] * 0.90 * volScale; // Biên độ chuẩn 0.90 kết hợp độ lớn âm lượng loa MAX98357A
      pcm16[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    }

    await fetch(`${baseUrl}/play_pcm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: pcm16.buffer
    });
    return true;
  } catch (e) {
    if (engine._canUseLocalHardwareBridge()) {
      try {
        const fallbackBaseUrl = buildHardwareBridgeBaseUrl(engine._resolveHardwareBridgeHost());
        if (fallbackBaseUrl) {
          const clean = engine._normalizeVietnameseText(text);
          const volParam = (engine.volume !== undefined ? engine.volume : 1.0);
          fetch(`${fallbackBaseUrl}/speak?text=${encodeURIComponent(clean.slice(0, 150))}&vol=${volParam}`).catch(() => {});
        }
      } catch (_) {}
    }
    return false;
  }
}
