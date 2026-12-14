/**
 * Text-to-Speech (TTS) Engine: Phát âm thanh Tiếng Việt chuẩn bản địa
 * Loại bỏ chế độ Tiếng Anh, ưu tiên các giọng đọc tự nhiên (Microsoft HoaiMy/NamMinh Natural, Google Tiếng Việt)
 * Tối ưu hóa ngữ điệu, cao độ và tốc độ phát âm tròn vành rõ chữ tiếng Việt.
 */

import { setSpeechActive } from './audioContextManager.js';
import {
  DEFAULT_TTS_VOLUME,
  TTS_VOLUME_STORAGE_KEY,
  TTS_ONLINE_FALLBACK_KEY,
  ESP32_BRIDGE_OPTIN_KEY,
  ESP32_IP_STORAGE_KEY,
  DEFAULT_ESP32_IP,
  ESP32_DISPLAY_MAX_CHARS,
  TTS_MAX_INPUT_CHARS,
  setEsp32WsTextSender,
  getEsp32WsTextSender,
  sanitizeEsp32DisplayText,
  normalizeVietnameseText,
  safeGetItem,
  safeSetItem,
  isHttpsContext,
  isAndroidMixedContentAllowed,
  getAndroidNativeTts
} from './tts/ttsConfig.js';
import {
  isVietnameseVoice,
  getVietnameseVoices,
  selectBestVietnameseVoice,
  resolveLockedVietnameseVoice,
  getLockedVoiceName,
  getVoiceStatus,
  getCurrentVoiceInfo,
  setVoiceByUri
} from './tts/ttsVoiceResolver.js';
import {
  getActiveEsp32WsSender,
  isHardwareBridgeOptedIn,
  canUseLocalHardwareBridge,
  resolveEsp32Ip,
  resolveHardwareBridgeHost,
  syncHardwareBridgeVolume,
  updateEsp32Display,
  streamPcmToEsp32
} from './tts/ttsEsp32Bridge.js';
import {
  bindAutoUnlockListeners,
  ensureChimeContext,
  playFeedbackChime,
  unlockAudioAndSynth
} from './tts/ttsAudioChime.js';
import {
  speakLocally,
  dispatchUtterance,
  playOptInOnlineVietnamese,
  fallbackOnlyIfRealVietnamese,
  speakViaAndroidNative,
  stopPlaybackOnly
} from './tts/ttsPlaybackBackends.js';

export {
  DEFAULT_TTS_VOLUME,
  TTS_VOLUME_STORAGE_KEY,
  TTS_ONLINE_FALLBACK_KEY,
  ESP32_BRIDGE_OPTIN_KEY,
  ESP32_IP_STORAGE_KEY,
  DEFAULT_ESP32_IP,
  ESP32_DISPLAY_MAX_CHARS,
  TTS_MAX_INPUT_CHARS,
  setEsp32WsTextSender,
  getEsp32WsTextSender,
  sanitizeEsp32DisplayText
};

export class TextToSpeechEngine {
  constructor() {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.rate = 0.95; // Tốc độ 0.95x giúp phát âm tiếng Việt tròn vành, không bị nuốt dấu
    this.pitch = 1.0;
    const savedVol = safeGetItem(TTS_VOLUME_STORAGE_KEY);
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

  _bindAutoUnlockListeners() { bindAutoUnlockListeners(this); }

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

  _isVietnameseVoice(v) { return isVietnameseVoice(v); }
  getVietnameseVoices() { return getVietnameseVoices(this); }
  getVoicesForLang(lang = 'vi') { return this.getVietnameseVoices(); }
  _selectBestVietnameseVoice() { return selectBestVietnameseVoice(this); }
  _resolveLockedVietnameseVoice() { return resolveLockedVietnameseVoice(this); }
  getLockedVoiceName() { return getLockedVoiceName(this); }
  hasVietnameseVoice() { return this.getVietnameseVoices().length > 0; }
  isOnlineFallbackEnabled() { return safeGetItem(TTS_ONLINE_FALLBACK_KEY) === 'true'; }

  setOnlineFallbackEnabled(enabled) {
    const next = Boolean(enabled);
    safeSetItem(TTS_ONLINE_FALLBACK_KEY, next ? 'true' : 'false');
    this._notifyVoiceListeners();
    return next;
  }

  getVoiceStatus() { return getVoiceStatus(this); }
  getCurrentVoiceInfo() { return getCurrentVoiceInfo(this); }

  setLanguage(lang = 'vi') {
    this.currentLang = 'vi';
    this._selectBestVietnameseVoice();
  }

  setVoice(voiceUri) { setVoiceByUri(this, voiceUri); }
  setRate(rate) { this.rate = Math.max(0.6, Math.min(1.5, Number(rate) || 0.95)); }

  _isHttpsContext() { return isHttpsContext(); }
  _isAndroidMixedContentAllowed() { return isAndroidMixedContentAllowed(); }
  _getAndroidNativeTts() { return getAndroidNativeTts(); }

  setEsp32WsTextSender(senderFn) {
    this._esp32WsTextSender = typeof senderFn === 'function' ? senderFn : null;
  }

  _getActiveEsp32WsSender(overrideSender = null) { return getActiveEsp32WsSender(this, overrideSender); }
  _isHardwareBridgeOptedIn() { return isHardwareBridgeOptedIn(); }
  _canUseLocalHardwareBridge() { return canUseLocalHardwareBridge(this); }
  _resolveEsp32Ip(overrideIp = null) { return resolveEsp32Ip(overrideIp); }
  _resolveHardwareBridgeHost() { return resolveHardwareBridgeHost(); }

  setVolume(vol) {
    const v = Number(vol);
    const clamped = isNaN(v) ? DEFAULT_TTS_VOLUME : Math.max(0.0, Math.min(1.0, v));
    this.volume = clamped;
    try {
      safeSetItem(TTS_VOLUME_STORAGE_KEY, clamped.toString());
      syncHardwareBridgeVolume(this, clamped);
    } catch (_) {}
  }

  _ensureChimeContext() { return ensureChimeContext(this); }
  _playFeedbackChime() { return playFeedbackChime(this); }
  unlock(opts = { silentUtterance: true }) { unlockAudioAndSynth(this, opts); }
  _normalizeVietnameseText(text) { return normalizeVietnameseText(text); }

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
    return speakLocally(this, cleanText, mySeq, prosody);
  }

  _dispatchUtterance(cleanText, lockedVoice, mySeq, prosody = null) {
    return dispatchUtterance(this, cleanText, lockedVoice, mySeq, prosody);
  }

  _playOptInOnlineVietnamese(shortText, mySeq, prosody = null) {
    return playOptInOnlineVietnamese(this, shortText, mySeq, prosody);
  }

  /**
   * Giữ method tương thích ngược nhưng chỉ dùng Web Speech API cục bộ (strict local-only).
   */
  _speakWithAudioStream(text) {
    this._fallbackOnlyIfRealVietnamese(text);
  }

  _fallbackOnlyIfRealVietnamese(text) {
    fallbackOnlyIfRealVietnamese(this, text);
  }

  _speakViaAndroidNative(cleanText, mySeq, prosody = null) {
    return speakViaAndroidNative(this, cleanText, mySeq, prosody);
  }

  updateEsp32Display(text, options = {}) {
    return updateEsp32Display(this, text, options);
  }

  async _streamPcmToEsp32(text) {
    return streamPcmToEsp32(this, text);
  }

  _stopPlaybackOnly() {
    stopPlaybackOnly(this);
  }

  stop() {
    this._speakSeq = (this._speakSeq || 0) + 1;
    this._stopPlaybackOnly();
  }
}
