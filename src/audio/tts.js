/**
 * Text-to-Speech (TTS) Engine: Phát âm thanh Tiếng Việt chuẩn bản địa
 * Loại bỏ chế độ Tiếng Anh, ưu tiên các giọng đọc tự nhiên (Microsoft HoaiMy/NamMinh Natural, Google Tiếng Việt)
 * Tối ưu hóa ngữ điệu, cao độ và tốc độ phát âm tròn vành rõ chữ tiếng Việt.
 */

import { setSpeechActive, audioContextManager } from './audioContextManager.js';
import { isAllowedLocalHardwareHost } from '../utils/securitySanitizer.js';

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

function _isPrivateOrLocalHost(host) {
  return isAllowedLocalHardwareHost(host);
}

function _buildHardwareBridgeBaseUrl(host) {
  if (!isAllowedLocalHardwareHost(host)) return null;
  const trimmed = String(host).trim();
  if (trimmed === '::1' || trimmed === '[::1]') return 'http://[::1]:5000';
  if (/^\[::1\]:\d+$/.test(trimmed)) return `http://${trimmed}`;
  if (trimmed.includes(':')) return `http://${trimmed}`;
  return `http://${trimmed}:5000`;
}

function _extractLocalHost(rawValue) {
  if (typeof rawValue !== 'string') return null;
  const trimmed = rawValue.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  let rest = trimmed.replace(/^(?:ws|wss|http|https):\/\//i, '');
  const slashIdx = rest.indexOf('/');
  if (slashIdx !== -1) rest = rest.slice(0, slashIdx);
  const colonIdx = rest.indexOf(':');
  const host = colonIdx !== -1 ? rest.slice(0, colonIdx) : rest;
  return _isPrivateOrLocalHost(host) ? host : null;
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

function _safeGetItem(key) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function _safeSetItem(key, value) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    localStorage.setItem(key, String(value));
  } catch {}
}

export class TextToSpeechEngine {
  constructor() {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.rate = 0.95; // Tốc độ 0.95x giúp phát âm tiếng Việt tròn vành, không bị nuốt dấu
    this.pitch = 1.0;
    const savedVol = _safeGetItem(TTS_VOLUME_STORAGE_KEY);
    const parsedVol = savedVol !== null ? parseFloat(savedVol) : NaN;
    this.volume = Number.isFinite(parsedVol) ? Math.max(0.0, Math.min(1.0, parsedVol)) : DEFAULT_TTS_VOLUME;
    this.isMuted = false;
    this.muteComputerSpeaker = false; // Mặc định phát loa máy tính/điện thoại; chỉ tắt nếu người dùng bật muteComputerSpeaker + ESP32 bridge đã kết nối
    this.currentLang = 'vi';
    this.currentVoice = null;
    this.lockedVoiceURI = null;
    this.lockedVoiceName = null;
    this.availableVoices = [];
    this.isUnlocked = false;
    this.audioFallback = null;
    this.isSpeaking = false;
    this.lastSpokenText = null;
    this.lastSpokenTimestamp = 0;
    this.duplicateCooldownMs = 3500;
    this._chimeCtx = null;
    this._deferredSpeakTimer = null;
    this._watchdogTimer = null;
    this._nativeEndTimer = null;
    this._usingAndroidNativeTts = false;
    this._esp32WsTextSender = null;
    this._voiceListeners = new Set();
    this._unlockBound = false;

    if (this.synth) {
      this._loadVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this._loadVoices();
      } else if (typeof this.synth.addEventListener === 'function') {
        try {
          this.synth.addEventListener('voiceschanged', () => this._loadVoices());
        } catch {}
      }
    }

    this._bindAutoUnlockListeners();
  }

  _bindAutoUnlockListeners() {
    if (this._unlockBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
      return;
    }
    this._unlockBound = true;
    const events = ['pointerdown', 'click', 'keydown'];
    const onFirstGesture = () => {
      this.unlock({ silentUtterance: true });
      for (const evt of events) {
        try {
          document.removeEventListener(evt, onFirstGesture);
        } catch {}
      }
    };
    for (const evt of events) {
      try {
        document.addEventListener(evt, onFirstGesture, { passive: true });
      } catch {}
    }
  }

  onVoicesChange(listener) {
    if (typeof listener !== 'function') return () => {};
    this._voiceListeners.add(listener);
    return () => this._voiceListeners.delete(listener);
  }

  _notifyVoiceListeners() {
    const status = this.getVoiceStatus();
    for (const fn of this._voiceListeners) {
      try {
        fn(status);
      } catch {}
    }
  }

  _loadVoices() {
    if (!this.synth) return;
    const raw = this.synth.getVoices() || [];
    this.availableVoices = raw;
    this._selectBestVietnameseVoice();
    this._notifyVoiceListeners();
  }

  _isVietnameseVoice(v) {
    if (!v) return false;
    const l = (v.lang || '').toLowerCase().replace('_', '-').trim();
    const n = (v.name || '').toLowerCase();

    // 1. Kiểm tra mã ngôn ngữ chuẩn (vi, vi-vn, vie)
    if (l === 'vi' || l.startsWith('vi-') || l === 'vie') return true;

    // 2. Nếu voice đã khai báo rõ lang KHÔNG phải Tiếng Việt (vd: Microsoft Maisie en-GB, Microsoft Mai ja-JP)
    //    -> TUYỆT ĐỐI không khớp nhầm bằng name heuristics!
    if (l) return false;

    // 3. Chỉ dùng name heuristics khi trình duyệt không cung cấp thuộc tính lang
    if (n.includes('vietnam') || n.includes('vietnamese') || n.includes('tiếng việt')) return true;
    if (n.includes('hoaimy') || n.includes('hoài my')) return true;
    if (n.includes('namminh') || n.includes('nam minh')) return true;
    if (/\bmicrosoft\s+an\b/i.test(n) || /\b(linh|mai)\b/i.test(n)) return true;

    return false;
  }

  getVietnameseVoices() {
    if (!this.availableVoices.length && this.synth) {
      this.availableVoices = this.synth.getVoices() || [];
    }
    const viVoices = this.availableVoices.filter(v => this._isVietnameseVoice(v));
    
    // Sắp xếp ưu tiên chất lượng giọng đọc:
    // 1. Microsoft HoaiMy / NamMinh Online (Natural) - Giọng truyền cảm người thật đỉnh cao
    // 2. Google Tiếng Việt (Android / Chrome)
    // 3. Apple Linh / Mai
    // 4. Microsoft An hoặc giọng cục bộ
    viVoices.sort((a, b) => {
      const getScore = (v) => {
        const n = (v.name || '').toLowerCase();
        if (n.includes('hoaimy') || n.includes('hoài my')) return 11;
        if (n.includes('natural') || n.includes('namminh') || n.includes('nam minh')) return 10;
        if (n.includes('google')) return 8;
        if (n.includes('linh') || n.includes('mai')) return 6;
        if (n.includes('microsoft')) return 4;
        return 2;
      };
      return getScore(b) - getScore(a);
    });

    return viVoices;
  }

  getVoicesForLang(lang = 'vi') {
    return this.getVietnameseVoices();
  }

  _selectBestVietnameseVoice() {
    const list = this.getVietnameseVoices();

    // Khóa cứng duy nhất 1 giọng Tiếng Việt trong suốt phiên để không đổi giọng đột ngột khi onvoiceschanged bắn lại
    if (this.lockedVoiceURI) {
      const locked = list.find(v => (v.voiceURI || v.name) === this.lockedVoiceURI);
      if (locked) {
        this.currentVoice = locked;
        this.lockedVoiceName = locked.name || this.lockedVoiceURI;
        return locked;
      }
      if (this.currentVoice && (this.currentVoice.voiceURI || this.currentVoice.name) === this.lockedVoiceURI) {
        return this.currentVoice;
      }
    }

    if (list.length > 0) {
      const best = list[0];
      this.currentVoice = best;
      this.lockedVoiceURI = best.voiceURI || best.name || null;
      this.lockedVoiceName = best.name || this.lockedVoiceURI;
      return best;
    }

    if (!this.lockedVoiceURI) {
      this.currentVoice = null;
    }
    return this.currentVoice;
  }

  _resolveLockedVietnameseVoice() {
    if (this.synth) {
      const raw = this.synth.getVoices() || [];
      if (raw.length > 0) {
        this.availableVoices = raw;
      }
    }
    return this._selectBestVietnameseVoice();
  }

  getLockedVoiceName() {
    if (!this.lockedVoiceURI) {
      this._resolveLockedVietnameseVoice();
    }
    if (this.lockedVoiceName) return this.lockedVoiceName;
    if (this.currentVoice && this.currentVoice.name) return this.currentVoice.name;
    return this.lockedVoiceURI || null;
  }

  hasVietnameseVoice() {
    return this.getVietnameseVoices().length > 0;
  }

  isOnlineFallbackEnabled() {
    return _safeGetItem(TTS_ONLINE_FALLBACK_KEY) === 'true';
  }

  setOnlineFallbackEnabled(enabled) {
    const next = Boolean(enabled);
    _safeSetItem(TTS_ONLINE_FALLBACK_KEY, next ? 'true' : 'false');
    this._notifyVoiceListeners();
    return next;
  }

  getVoiceStatus() {
    if (this.synth && typeof this.synth.getVoices === 'function') {
      const fresh = this.synth.getVoices() || [];
      if (fresh.length > 0) {
        this.availableVoices = fresh;
        this._selectBestVietnameseVoice();
      }
    }
    const viVoices = this.getVietnameseVoices();
    const nativeAndroidTtsAvailable = Boolean(this._getAndroidNativeTts());
    const hasVietnameseVoice = viVoices.length > 0 || nativeAndroidTtsAvailable;
    const voiceName = viVoices.length > 0
      ? (this.currentVoice?.name || viVoices[0]?.name || this.lockedVoiceName || null)
      : (nativeAndroidTtsAvailable ? 'Android Native TTS (vi-VN)' : null);

    return {
      hasVietnameseVoice,
      voiceName,
      totalVoices: this.availableVoices.length,
      isUnlocked: Boolean(this.isUnlocked),
      onlineFallbackEnabled: this.isOnlineFallbackEnabled(),
      nativeAndroidTtsAvailable,
      volume: this.volume,
      isMuted: Boolean(this.isMuted)
    };
  }

  getCurrentVoiceInfo() {
    if (!this.currentVoice) return { name: 'Mặc định hệ thống (vi-VN)', isNatural: false };
    const n = this.currentVoice.name;
    const isNatural = n.toLowerCase().includes('natural') || n.toLowerCase().includes('google');
    return { name: n, isNatural };
  }

  setLanguage(lang = 'vi') {
    this.currentLang = 'vi';
    this._selectBestVietnameseVoice();
  }

  setVoice(voiceUri) {
    const v = this.availableVoices.find(item => item.voiceURI === voiceUri || item.name === voiceUri);
    if (v) {
      this.currentVoice = v;
      this.lockedVoiceURI = v.voiceURI || v.name || null;
      this.lockedVoiceName = v.name || this.lockedVoiceURI;
    }
  }

  setRate(rate) {
    this.rate = Math.max(0.6, Math.min(1.5, Number(rate) || 0.95));
  }

  _isHttpsContext() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.location && window.location.protocol === 'https:');
  }

  _isAndroidMixedContentAllowed() {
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

  _getAndroidNativeTts() {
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

  setEsp32WsTextSender(senderFn) {
    this._esp32WsTextSender = typeof senderFn === 'function' ? senderFn : null;
  }

  _getActiveEsp32WsSender(overrideSender = null) {
    if (typeof overrideSender === 'function') return overrideSender;
    if (typeof this._esp32WsTextSender === 'function') return this._esp32WsTextSender;
    if (typeof _sharedEsp32WsTextSender === 'function') return _sharedEsp32WsTextSender;
    if (typeof window !== 'undefined' && typeof window.__signcamSendEsp32WsText === 'function') {
      return window.__signcamSendEsp32WsText;
    }
    if (typeof globalThis !== 'undefined' && typeof globalThis.__signcamSendEsp32WsText === 'function') {
      return globalThis.__signcamSendEsp32WsText;
    }
    return null;
  }

  _isHardwareBridgeOptedIn() {
    return _safeGetItem(ESP32_BRIDGE_OPTIN_KEY) === 'true';
  }

  _canUseLocalHardwareBridge() {
    if (typeof window === 'undefined') return false;
    // ZERO Mixed Content trên HTTPS web (chỉ cho phép khi Android APK bật MIXED_CONTENT_ALWAYS_ALLOW)
    // và KHÔNG tự poll http://127.0.0.1:5000 hoặc http://192.168.4.1 khi chưa opt-in.
    if (this._isHttpsContext() && !this._isAndroidMixedContentAllowed()) {
      return false;
    }
    return this._isHardwareBridgeOptedIn();
  }

  _resolveEsp32Ip(overrideIp = null) {
    if (overrideIp !== null && overrideIp !== undefined && String(overrideIp).trim() !== '') {
      return _extractLocalHost(String(overrideIp));
    }
    const savedIp = _safeGetItem(ESP32_IP_STORAGE_KEY);
    const extracted = _extractLocalHost(savedIp);
    return extracted || DEFAULT_ESP32_IP;
  }

  _resolveHardwareBridgeHost() {
    const saved = _safeGetItem('signcam_hardware_host');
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

  setVolume(vol) {
    const v = Number(vol);
    const clamped = isNaN(v) ? DEFAULT_TTS_VOLUME : Math.max(0.0, Math.min(1.0, v));
    this.volume = clamped;
    try {
      _safeSetItem(TTS_VOLUME_STORAGE_KEY, clamped.toString());
      if (this._canUseLocalHardwareBridge()) {
        const baseUrl = _buildHardwareBridgeBaseUrl(this._resolveHardwareBridgeHost());
        if (baseUrl) {
          fetch(`${baseUrl}/volume?val=${Math.round(clamped * 100)}`).catch(() => {});
        }
      }
    } catch (_) {}
  }

  _ensureChimeContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) return null;
    if (!this._chimeCtx) {
      try {
        this._chimeCtx = new AudioCtxClass();
      } catch {
        return null;
      }
    }
    if (this._chimeCtx && this._chimeCtx.state === 'suspended' && typeof this._chimeCtx.resume === 'function') {
      try {
        this._chimeCtx.resume().catch?.(() => {});
      } catch {}
    }
    return this._chimeCtx;
  }

  _playFeedbackChime() {
    if (this.isMuted || this.volume <= 0) return false;
    const ctx = this._ensureChimeContext();
    if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
      return false;
    }
    try {
      const now = ctx.currentTime || 0;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      }
      const peak = Math.max(0.03, Math.min(0.28, this.volume * 0.25));
      gain.gain.setValueAtTime(0.0001, now);
      if (typeof gain.gain.linearRampToValueAtTime === 'function') {
        gain.gain.linearRampToValueAtTime(peak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      } else {
        gain.gain.value = peak;
      }
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
      return true;
    } catch {
      return false;
    }
  }

  unlock({ silentUtterance = true } = {}) {
    try {
      if (audioContextManager && typeof audioContextManager.unlock === 'function') {
        void audioContextManager.unlock();
      }
      this._ensureChimeContext();

      if (this.synth) {
        if (this.synth.paused && typeof this.synth.resume === 'function') {
          try {
            this.synth.resume();
          } catch {}
        }
        if (
          silentUtterance &&
          !this.isUnlocked &&
          !this.synth.speaking &&
          !this.synth.pending &&
          typeof SpeechSynthesisUtterance !== 'undefined'
        ) {
          const silent = new SpeechSynthesisUtterance('');
          silent.volume = 0;
          this.synth.speak(silent);
        }
      }
      this.isUnlocked = true;
    } catch {
      this.isUnlocked = true;
    }
  }

  /**
   * Chuẩn hóa văn bản tiếng Việt để phát âm chuẩn, không bị dính chữ hay đọc sai ký tự,
   * đồng thời làm sạch ký tự điều khiển & thẻ HTML để chống injection trước khi đưa vào TTS.
   */
  _normalizeVietnameseText(text) {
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

  /**
   * Phát âm thanh Tiếng Việt chuẩn mực:
   * - Gọi window.speechSynthesis.speak() ĐỒNG BỘ trong đúng tick user-gesture (KHÔNG await ESP32 trước khi phát!)
   * - Tránh lỗi Chromium nuốt tiếng khi gọi cancel() lúc idle hoặc khi hàng đợi bị paused
   * - Nếu máy thiếu voice vi-VN: phát chime nhẹ + hỗ trợ tùy chọn dự phòng Online (opt-in, mặc định TẮT)
   */
  speak(text, langOrOptions = 'vi', force = false, prosody = null) {
    const isOptsObj = langOrOptions && typeof langOrOptions === 'object';
    const isForced = Boolean(force || (isOptsObj && (langOrOptions.force || langOrOptions.priority)));
    if ((!isForced && this.isMuted) || !text) return Promise.resolve(false);

    const cleanText = this._normalizeVietnameseText(text);
    if (!cleanText) return Promise.resolve(false);

    // Chống spam lặp cùng một câu trong thời gian ngắn (trừ khi có cờ force)
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isForced && this.lastSpokenText === cleanText && (now - this.lastSpokenTimestamp) < this.duplicateCooldownMs) {
      return Promise.resolve(false);
    }
    this.lastSpokenText = cleanText;
    this.lastSpokenTimestamp = now;

    this._speakSeq = (this._speakSeq || 0) + 1;
    const mySeq = this._speakSeq;

    // Mở khóa AudioContext + resume synth đồng bộ (không xếp thêm utterance rỗng gây xung đột với câu thật)
    this.unlock({ silentUtterance: false });

    const canBridge = this._canUseLocalHardwareBridge();

    // 1. Gửi text lên màn TFT ST7735 qua WS port 81 (nếu đang mở) hoặc HTTP local bridge khi opt-in
    if (canBridge || this._getActiveEsp32WsSender()) {
      this.updateEsp32Display(cleanText);
    }

    // 2. Chỉ bỏ qua loa máy tính nếu muteComputerSpeaker=true VÀ cầu nối ESP32 thực sự đang bật
    if (this.muteComputerSpeaker && canBridge) {
      this._stopPlaybackOnly();
      return this._streamPcmToEsp32(cleanText).then((esp32Success) => {
        if (mySeq !== this._speakSeq) return false;
        if (esp32Success) {
          this.isSpeaking = true;
          setSpeechActive(true);
          setTimeout(() => {
            if (mySeq === this._speakSeq) {
              this.isSpeaking = false;
              setSpeechActive(false);
            }
          }, 1500);
          return true;
        }
        // ESP32 không phản hồi -> fallback phát loa máy tính để không bị im lặng
        return this._speakLocally(cleanText, mySeq, prosody);
      });
    }

    // 3. Mặc định: phát loa máy tính ĐỒNG BỘ trong cùng tick user-gesture; stream ESP32 chạy song song fire-and-forget
    if (canBridge) {
      void this._streamPcmToEsp32(cleanText).catch(() => false);
    }

    const started = this._speakLocally(cleanText, mySeq, prosody);
    return Promise.resolve(started);
  }

  _speakLocally(cleanText, mySeq, prosody = null) {
    if (this._deferredSpeakTimer) {
      clearTimeout(this._deferredSpeakTimer);
      this._deferredSpeakTimer = null;
    }
    if (this._watchdogTimer) {
      clearTimeout(this._watchdogTimer);
      this._watchdogTimer = null;
    }
    if (this._nativeEndTimer) {
      clearTimeout(this._nativeEndTimer);
      this._nativeEndTimer = null;
    }

    if (this.audioFallback) {
      try {
        this.audioFallback.pause();
        this.audioFallback = null;
      } catch {}
    }

    const synthMissing = !this.synth || typeof SpeechSynthesisUtterance === 'undefined';
    const lockedVoice = this._resolveLockedVietnameseVoice();
    const hasVi = Boolean(lockedVoice || this.hasVietnameseVoice());
    const hasZeroVoices = !synthMissing && this.availableVoices.length === 0;

    // Android WebView Native TTS Fallback (D5 / Phase 6):
    // Khi speechSynthesis không tồn tại, có 0 voice, hoặc thiếu voice vi-VN trên Android APK
    if ((synthMissing || hasZeroVoices || !hasVi) && this._getAndroidNativeTts()) {
      if (this._speakViaAndroidNative(cleanText, mySeq, prosody)) {
        return true;
      }
    }

    // Nếu không có voice vi-VN cục bộ:
    if (!hasVi) {
      // Nếu người dùng đã chủ động bật tùy chọn Online Fallback (mặc định FALSE) và chuỗi ngắn
      if (this.isOnlineFallbackEnabled() && cleanText.length <= 180) {
        const playedOnline = this._playOptInOnlineVietnamese(cleanText, mySeq, prosody);
        if (playedOnline) return true;
      }
      // Luôn phát chime phản hồi nhẹ để click/nhận diện không bao giờ im lặng hoàn toàn
      this._playFeedbackChime();
    }

    if (synthMissing) {
      return false;
    }

    // Bảo vệ lỗi Chromium: chỉ gọi cancel() khi thực sự đang speaking hoặc pending
    const wasBusy = Boolean(this.synth.speaking || this.synth.pending);
    if (this.synth.paused && typeof this.synth.resume === 'function') {
      try {
        this.synth.resume();
      } catch {}
    }

    if (wasBusy) {
      try {
        this.synth.cancel();
      } catch {}
      // Chromium có thể nuốt utterance nếu speak() gọi ngay cùng tick sau cancel() -> chờ 25ms
      this._deferredSpeakTimer = setTimeout(() => {
        this._deferredSpeakTimer = null;
        if (mySeq !== this._speakSeq) return;
        this._dispatchUtterance(cleanText, lockedVoice, mySeq, prosody);
      }, 25);
      return true;
    }

    // Đang rảnh -> gọi speak() ĐỒNG BỘ ngay trong tick user-gesture!
    return this._dispatchUtterance(cleanText, lockedVoice, mySeq, prosody);
  }

  _dispatchUtterance(cleanText, lockedVoice, mySeq, prosody = null) {
    if (!this.synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      if (lockedVoice) {
        utterance.voice = lockedVoice;
      }
      utterance.lang = 'vi-VN';
      utterance.rate = (prosody && prosody.rate) ? prosody.rate : this.rate;
      utterance.pitch = (prosody && prosody.pitch) ? prosody.pitch : this.pitch;
      utterance.volume = this.volume;

      let startedFlag = false;

      utterance.onstart = (event) => {
        startedFlag = true;
        if (this._watchdogTimer) {
          clearTimeout(this._watchdogTimer);
          this._watchdogTimer = null;
        }
        this.isSpeaking = true;
        setSpeechActive(true);
        if (prosody && typeof prosody.onStart === 'function') {
          try { prosody.onStart(event); } catch {}
        }
      };
      if (prosody && typeof prosody.onBoundary === 'function') {
        utterance.onboundary = (event) => {
          try { prosody.onBoundary(event); } catch {}
        };
      }
      utterance.onend = (event) => {
        if (this._watchdogTimer) {
          clearTimeout(this._watchdogTimer);
          this._watchdogTimer = null;
        }
        this.isSpeaking = false;
        setSpeechActive(false);
        if (prosody && typeof prosody.onEnd === 'function') {
          try { prosody.onEnd(event); } catch {}
        }
      };
      utterance.onerror = (event) => {
        if (this._watchdogTimer) {
          clearTimeout(this._watchdogTimer);
          this._watchdogTimer = null;
        }
        this.isSpeaking = false;
        setSpeechActive(false);
        if (prosody && typeof prosody.onError === 'function') {
          try { prosody.onError(event); } catch {}
        }
      };

      if (this.synth.paused && typeof this.synth.resume === 'function') {
        try { this.synth.resume(); } catch {}
      }
      this.synth.speak(utterance);

      // Watchdog 350ms:
      // 1. Trên Android WebView nếu speechSynthesis không bắn onstart trong 350ms -> chuyển sang SignCamAndroidTTS
      // 2. Trên Chromium desktop nếu hàng đợi bị paused -> gọi resume()
      this._watchdogTimer = setTimeout(() => {
        this._watchdogTimer = null;
        if (mySeq !== this._speakSeq || startedFlag) return;
        if (this._getAndroidNativeTts()) {
          try {
            if (this.synth && typeof this.synth.cancel === 'function') {
              this.synth.cancel();
            }
          } catch {}
          if (this._speakViaAndroidNative(cleanText, mySeq, prosody)) {
            return;
          }
        }
        if (this.synth && this.synth.paused && typeof this.synth.resume === 'function') {
          try { this.synth.resume(); } catch {}
        }
      }, 350);

      return true;
    } catch (err) {
      console.warn('Web Speech API local playback error:', err);
      this.isSpeaking = false;
      setSpeechActive(false);
      if (prosody && typeof prosody.onError === 'function') {
        try { prosody.onError(err); } catch {}
      }
      return false;
    }
  }

  /**
   * Tùy chọn dự phòng giọng Tiếng Việt trực tuyến — CHỈ chạy khi người dùng CHỦ ĐỘNG BẬT (opt-in, mặc định FALSE).
   * Tuyệt đối chỉ gửi chuỗi văn bản ngắn (<= 180 ký tự), không bao giờ gửi camera/micro/landmark.
   */
  _playOptInOnlineVietnamese(shortText, mySeq, prosody = null) {
    if (!this.isOnlineFallbackEnabled() || typeof Audio === 'undefined' || !shortText) {
      return false;
    }
    const safeText = shortText.slice(0, 180);
    try {
      const encoded = encodeURIComponent(safeText);
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`;
      const audio = new Audio(url);
      audio.volume = this.volume;
      this.audioFallback = audio;

      audio.onplay = (ev) => {
        this.isSpeaking = true;
        setSpeechActive(true);
        if (prosody && typeof prosody.onStart === 'function') {
          try { prosody.onStart(ev); } catch {}
        }
      };
      audio.onended = (ev) => {
        if (this.audioFallback === audio) this.audioFallback = null;
        this.isSpeaking = false;
        setSpeechActive(false);
        if (prosody && typeof prosody.onEnd === 'function') {
          try { prosody.onEnd(ev); } catch {}
        }
      };
      audio.onerror = () => {
        if (this.audioFallback === audio) this.audioFallback = null;
        this.isSpeaking = false;
        setSpeechActive(false);
        if (mySeq === this._speakSeq) {
          this._playFeedbackChime();
          this._dispatchUtterance(safeText, this._resolveLockedVietnameseVoice(), mySeq, prosody);
        }
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (this.audioFallback === audio) this.audioFallback = null;
          if (mySeq === this._speakSeq) {
            this._playFeedbackChime();
            this._dispatchUtterance(safeText, this._resolveLockedVietnameseVoice(), mySeq, prosody);
          }
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Giữ method tương thích ngược nhưng chỉ dùng Web Speech API cục bộ (strict local-only).
   */
  _speakWithAudioStream(text) {
    this._fallbackOnlyIfRealVietnamese(text);
  }

  /**
   * Chỉ gọi Web Speech API cục bộ trên thiết bị (không gửi dữ liệu ra máy chủ ngoài).
   */
  _fallbackOnlyIfRealVietnamese(text) {
    if (!this.synth || !text) return;
    const lockedVoice = this._resolveLockedVietnameseVoice();
    try {
      const fallbackUtterance = new SpeechSynthesisUtterance(text);
      if (lockedVoice) {
        fallbackUtterance.voice = lockedVoice;
      }
      fallbackUtterance.lang = 'vi-VN';
      fallbackUtterance.rate = this.rate;
      fallbackUtterance.volume = this.volume;
      fallbackUtterance.onstart = () => {
        this.isSpeaking = true;
        setSpeechActive(true);
      };
      fallbackUtterance.onend = () => {
        this.isSpeaking = false;
        setSpeechActive(false);
      };
      fallbackUtterance.onerror = () => {
        this.isSpeaking = false;
        setSpeechActive(false);
      };
      this.synth.speak(fallbackUtterance);
    } catch {}
  }

  /**
   * Phát tiếng Việt cục bộ qua cầu nối Android Native TextToSpeech (`window.SignCamAndroidTTS`).
   * Đầu vào `cleanText` đã được làm sạch trước đó trong `_normalizeVietnameseText`.
   */
  _speakViaAndroidNative(cleanText, mySeq, prosody = null) {
    const nativeTts = this._getAndroidNativeTts();
    if (!nativeTts || !cleanText) return false;

    const rawRate = Number(prosody && prosody.rate !== undefined ? prosody.rate : this.rate);
    const rawPitch = Number(prosody && prosody.pitch !== undefined ? prosody.pitch : this.pitch);
    const safeRate = Number.isFinite(rawRate) ? Math.max(0.5, Math.min(2.0, rawRate)) : 0.95;
    const safePitch = Number.isFinite(rawPitch) ? Math.max(0.5, Math.min(2.0, rawPitch)) : 1.0;

    try {
      const ok = nativeTts.speak(cleanText, safeRate, safePitch);
      if (ok === false) return false;

      this._usingAndroidNativeTts = true;
      this.isSpeaking = true;
      setSpeechActive(true);
      if (prosody && typeof prosody.onStart === 'function') {
        try { prosody.onStart({ native: true }); } catch {}
      }

      if (this._nativeEndTimer) {
        clearTimeout(this._nativeEndTimer);
      }
      const estimatedMs = Math.max(800, Math.min(12000, Math.round((cleanText.length * 85) / safeRate)));
      this._nativeEndTimer = setTimeout(() => {
        this._nativeEndTimer = null;
        if (mySeq !== this._speakSeq) return;
        const stillSpeaking = typeof nativeTts.isSpeaking === 'function'
          ? Boolean(nativeTts.isSpeaking())
          : false;
        if (!stillSpeaking) {
          this._usingAndroidNativeTts = false;
          this.isSpeaking = false;
          setSpeechActive(false);
          if (prosody && typeof prosody.onEnd === 'function') {
            try { prosody.onEnd({ native: true }); } catch {}
          }
        }
      }, estimatedMs);

      return true;
    } catch {
      return false;
    }
  }

  updateEsp32Display(text, options = {}) {
    const cleanText = sanitizeEsp32DisplayText(text, options?.maxLength ?? ESP32_DISPLAY_MAX_CHARS);
    if (!cleanText) return false;

    // 1. Ưu tiên gửi trực tiếp `disp:<UTF-8 tiếng Việt có dấu>` qua WebSocket port 81 đang kết nối
    const wsSender = this._getActiveEsp32WsSender(options?.wsSendText);
    if (wsSender) {
      try {
        const sent = wsSender(`disp:${cleanText}`);
        if (sent !== false) return true;
      } catch {}
    }

    // 2. Fallback HTTP cục bộ (chỉ chạy khi không bị chặn Mixed Content & đã opt-in cầu nối local)
    if (!this._canUseLocalHardwareBridge()) return false;

    try {
      const esp32Ip = this._resolveEsp32Ip(options?.esp32Ip);
      if (!esp32Ip || !_isPrivateOrLocalHost(esp32Ip)) return false;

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
        const baseUrl = _buildHardwareBridgeBaseUrl(this._resolveHardwareBridgeHost());
        if (baseUrl) {
          fetch(`${baseUrl}/display?text=${encoded}`).catch(() => {});
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  async _streamPcmToEsp32(text) {
    if (!text || !this._canUseLocalHardwareBridge()) return false;
    const baseUrl = _buildHardwareBridgeBaseUrl(this._resolveHardwareBridgeHost());
    if (!baseUrl) return false;
    try {
      const clean = this._normalizeVietnameseText(text);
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
      const volScale = (this.volume !== undefined ? this.volume : 1.0);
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
      if (this._canUseLocalHardwareBridge()) {
        try {
          const fallbackBaseUrl = _buildHardwareBridgeBaseUrl(this._resolveHardwareBridgeHost());
          if (fallbackBaseUrl) {
            const clean = this._normalizeVietnameseText(text);
            const volParam = (this.volume !== undefined ? this.volume : 1.0);
            fetch(`${fallbackBaseUrl}/speak?text=${encodeURIComponent(clean.slice(0, 150))}&vol=${volParam}`).catch(() => {});
          }
        } catch (_) {}
      }
      return false;
    }
  }

  _stopPlaybackOnly() {
    if (this._deferredSpeakTimer) {
      clearTimeout(this._deferredSpeakTimer);
      this._deferredSpeakTimer = null;
    }
    if (this._watchdogTimer) {
      clearTimeout(this._watchdogTimer);
      this._watchdogTimer = null;
    }
    if (this._nativeEndTimer) {
      clearTimeout(this._nativeEndTimer);
      this._nativeEndTimer = null;
    }
    this.isSpeaking = false;
    setSpeechActive(false);
    if (this.synth && (this.synth.speaking || this.synth.pending)) {
      try {
        this.synth.cancel();
      } catch {}
    }
    try {
      const rawNativeTts =
        (typeof globalThis !== 'undefined' && globalThis.SignCamAndroidTTS) ||
        (typeof window !== 'undefined' && window.SignCamAndroidTTS) ||
        null;
      if (rawNativeTts && typeof rawNativeTts.stop === 'function') {
        rawNativeTts.stop();
      }
    } catch {}
    this._usingAndroidNativeTts = false;
    if (this.audioFallback) {
      try {
        this.audioFallback.pause();
        this.audioFallback = null;
      } catch {}
    }
  }

  stop() {
    this._speakSeq = (this._speakSeq || 0) + 1;
    this._stopPlaybackOnly();
  }
}








