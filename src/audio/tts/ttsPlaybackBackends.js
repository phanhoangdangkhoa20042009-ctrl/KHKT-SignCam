/**
 * Local Playback Backends for TextToSpeechEngine:
 * Local speech routing, Web Speech API utterance dispatch, Android Native TTS bridge,
 * opt-in online fallback, and playback teardown.
 */

import { setSpeechActive } from '../audioContextManager.js';

export function speakLocally(engine, cleanText, mySeq, prosody = null) {
  if (engine._deferredSpeakTimer) {
    clearTimeout(engine._deferredSpeakTimer);
    engine._deferredSpeakTimer = null;
  }
  if (engine._watchdogTimer) {
    clearTimeout(engine._watchdogTimer);
    engine._watchdogTimer = null;
  }
  if (engine._nativeEndTimer) {
    clearTimeout(engine._nativeEndTimer);
    engine._nativeEndTimer = null;
  }

  if (engine.audioFallback) {
    try {
      engine.audioFallback.pause();
      engine.audioFallback = null;
    } catch {}
  }

  const synthMissing = !engine.synth || typeof SpeechSynthesisUtterance === 'undefined';
  const lockedVoice = engine._resolveLockedVietnameseVoice();
  const hasVi = Boolean(lockedVoice || engine.hasVietnameseVoice());
  const hasZeroVoices = !synthMissing && engine.availableVoices.length === 0;

  // Android WebView Native TTS Fallback (D5 / Phase 6):
  // Khi speechSynthesis không tồn tại, có 0 voice, hoặc thiếu voice vi-VN trên Android APK
  if ((synthMissing || hasZeroVoices || !hasVi) && engine._getAndroidNativeTts()) {
    if (engine._speakViaAndroidNative(cleanText, mySeq, prosody)) {
      return true;
    }
  }

  // Nếu không có voice vi-VN cục bộ:
  if (!hasVi) {
    // Nếu người dùng đã chủ động bật tùy chọn Online Fallback (mặc định FALSE) và chuỗi ngắn
    if (engine.isOnlineFallbackEnabled() && cleanText.length <= 180) {
      const playedOnline = engine._playOptInOnlineVietnamese(cleanText, mySeq, prosody);
      if (playedOnline) return true;
    }
    // Luôn phát chime phản hồi nhẹ để click/nhận diện không bao giờ im lặng hoàn toàn
    engine._playFeedbackChime();
  }

  if (synthMissing) {
    return false;
  }

  // Bảo vệ lỗi Chromium: chỉ gọi cancel() khi thực sự đang speaking hoặc pending
  const wasBusy = Boolean(engine.synth.speaking || engine.synth.pending);
  if (engine.synth.paused && typeof engine.synth.resume === 'function') {
    try {
      engine.synth.resume();
    } catch {}
  }

  if (wasBusy) {
    try {
      engine.synth.cancel();
    } catch {}
    // Chromium có thể nuốt utterance nếu speak() gọi ngay cùng tick sau cancel() -> chờ 25ms
    engine._deferredSpeakTimer = setTimeout(() => {
      engine._deferredSpeakTimer = null;
      if (mySeq !== engine._speakSeq) return;
      engine._dispatchUtterance(cleanText, lockedVoice, mySeq, prosody);
    }, 25);
    return true;
  }

  // Đang rảnh -> gọi speak() ĐỒNG BỘ ngay trong tick user-gesture!
  return engine._dispatchUtterance(cleanText, lockedVoice, mySeq, prosody);
}

export function dispatchUtterance(engine, cleanText, lockedVoice, mySeq, prosody = null) {
  if (!engine.synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
  try {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    if (lockedVoice) {
      utterance.voice = lockedVoice;
    }
    utterance.lang = 'vi-VN';
    utterance.rate = (prosody && prosody.rate) ? prosody.rate : engine.rate;
    utterance.pitch = (prosody && prosody.pitch) ? prosody.pitch : engine.pitch;
    utterance.volume = engine.volume;

    let startedFlag = false;

    utterance.onstart = (event) => {
      startedFlag = true;
      if (engine._watchdogTimer) {
        clearTimeout(engine._watchdogTimer);
        engine._watchdogTimer = null;
      }
      engine.isSpeaking = true;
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
      if (engine._watchdogTimer) {
        clearTimeout(engine._watchdogTimer);
        engine._watchdogTimer = null;
      }
      engine.isSpeaking = false;
      setSpeechActive(false);
      if (prosody && typeof prosody.onEnd === 'function') {
        try { prosody.onEnd(event); } catch {}
      }
    };
    utterance.onerror = (event) => {
      if (engine._watchdogTimer) {
        clearTimeout(engine._watchdogTimer);
        engine._watchdogTimer = null;
      }
      engine.isSpeaking = false;
      setSpeechActive(false);
      if (prosody && typeof prosody.onError === 'function') {
        try { prosody.onError(event); } catch {}
      }
    };

    if (engine.synth.paused && typeof engine.synth.resume === 'function') {
      try { engine.synth.resume(); } catch {}
    }
    engine.synth.speak(utterance);

    // Watchdog 350ms:
    // 1. Trên Android WebView nếu speechSynthesis không bắn onstart trong 350ms -> chuyển sang SignCamAndroidTTS
    // 2. Trên Chromium desktop nếu hàng đợi bị paused -> gọi resume()
    engine._watchdogTimer = setTimeout(() => {
      engine._watchdogTimer = null;
      if (mySeq !== engine._speakSeq || startedFlag) return;
      if (engine._getAndroidNativeTts()) {
        try {
          if (engine.synth && typeof engine.synth.cancel === 'function') {
            engine.synth.cancel();
          }
        } catch {}
        if (engine._speakViaAndroidNative(cleanText, mySeq, prosody)) {
          return;
        }
      }
      if (engine.synth && engine.synth.paused && typeof engine.synth.resume === 'function') {
        try { engine.synth.resume(); } catch {}
      }
    }, 350);

    return true;
  } catch (err) {
    console.warn('Web Speech API local playback error:', err);
    engine.isSpeaking = false;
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
export function playOptInOnlineVietnamese(engine, shortText, mySeq, prosody = null) {
  if (!engine.isOnlineFallbackEnabled() || typeof Audio === 'undefined' || !shortText) {
    return false;
  }
  const safeText = shortText.slice(0, 180);
  try {
    const encoded = encodeURIComponent(safeText);
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`;
    const audio = new Audio(url);
    audio.volume = engine.volume;
    engine.audioFallback = audio;

    audio.onplay = (ev) => {
      engine.isSpeaking = true;
      setSpeechActive(true);
      if (prosody && typeof prosody.onStart === 'function') {
        try { prosody.onStart(ev); } catch {}
      }
    };
    audio.onended = (ev) => {
      if (engine.audioFallback === audio) engine.audioFallback = null;
      engine.isSpeaking = false;
      setSpeechActive(false);
      if (prosody && typeof prosody.onEnd === 'function') {
        try { prosody.onEnd(ev); } catch {}
      }
    };
    audio.onerror = () => {
      if (engine.audioFallback === audio) engine.audioFallback = null;
      engine.isSpeaking = false;
      setSpeechActive(false);
      if (mySeq === engine._speakSeq) {
        engine._playFeedbackChime();
        engine._dispatchUtterance(safeText, engine._resolveLockedVietnameseVoice(), mySeq, prosody);
      }
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (engine.audioFallback === audio) engine.audioFallback = null;
        if (mySeq === engine._speakSeq) {
          engine._playFeedbackChime();
          engine._dispatchUtterance(safeText, engine._resolveLockedVietnameseVoice(), mySeq, prosody);
        }
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Chỉ gọi Web Speech API cục bộ trên thiết bị (không gửi dữ liệu ra máy chủ ngoài).
 */
export function fallbackOnlyIfRealVietnamese(engine, text) {
  if (!engine.synth || !text) return;
  const lockedVoice = engine._resolveLockedVietnameseVoice();
  try {
    const fallbackUtterance = new SpeechSynthesisUtterance(text);
    if (lockedVoice) {
      fallbackUtterance.voice = lockedVoice;
    }
    fallbackUtterance.lang = 'vi-VN';
    fallbackUtterance.rate = engine.rate;
    fallbackUtterance.volume = engine.volume;
    fallbackUtterance.onstart = () => {
      engine.isSpeaking = true;
      setSpeechActive(true);
    };
    fallbackUtterance.onend = () => {
      engine.isSpeaking = false;
      setSpeechActive(false);
    };
    fallbackUtterance.onerror = () => {
      engine.isSpeaking = false;
      setSpeechActive(false);
    };
    engine.synth.speak(fallbackUtterance);
  } catch {}
}

/**
 * Phát tiếng Việt cục bộ qua cầu nối Android Native TextToSpeech (`window.SignCamAndroidTTS`).
 * Đầu vào `cleanText` đã được làm sạch trước đó trong `_normalizeVietnameseText`.
 */
export function speakViaAndroidNative(engine, cleanText, mySeq, prosody = null) {
  const nativeTts = engine._getAndroidNativeTts();
  if (!nativeTts || !cleanText) return false;

  const rawRate = Number(prosody && prosody.rate !== undefined ? prosody.rate : engine.rate);
  const rawPitch = Number(prosody && prosody.pitch !== undefined ? prosody.pitch : engine.pitch);
  const safeRate = Number.isFinite(rawRate) ? Math.max(0.5, Math.min(2.0, rawRate)) : 0.95;
  const safePitch = Number.isFinite(rawPitch) ? Math.max(0.5, Math.min(2.0, rawPitch)) : 1.0;

  try {
    const ok = nativeTts.speak(cleanText, safeRate, safePitch);
    if (ok === false) return false;

    engine._usingAndroidNativeTts = true;
    engine.isSpeaking = true;
    setSpeechActive(true);
    if (prosody && typeof prosody.onStart === 'function') {
      try { prosody.onStart({ native: true }); } catch {}
    }

    if (engine._nativeEndTimer) {
      clearTimeout(engine._nativeEndTimer);
    }
    const estimatedMs = Math.max(800, Math.min(12000, Math.round((cleanText.length * 85) / safeRate)));
    engine._nativeEndTimer = setTimeout(() => {
      engine._nativeEndTimer = null;
      if (mySeq !== engine._speakSeq) return;
      const stillSpeaking = typeof nativeTts.isSpeaking === 'function'
        ? Boolean(nativeTts.isSpeaking())
        : false;
      if (!stillSpeaking) {
        engine._usingAndroidNativeTts = false;
        engine.isSpeaking = false;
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

export function stopPlaybackOnly(engine) {
  if (engine._deferredSpeakTimer) {
    clearTimeout(engine._deferredSpeakTimer);
    engine._deferredSpeakTimer = null;
  }
  if (engine._watchdogTimer) {
    clearTimeout(engine._watchdogTimer);
    engine._watchdogTimer = null;
  }
  if (engine._nativeEndTimer) {
    clearTimeout(engine._nativeEndTimer);
    engine._nativeEndTimer = null;
  }
  engine.isSpeaking = false;
  setSpeechActive(false);
  if (engine.synth && (engine.synth.speaking || engine.synth.pending)) {
    try {
      engine.synth.cancel();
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
  engine._usingAndroidNativeTts = false;
  if (engine.audioFallback) {
    try {
      engine.audioFallback.pause();
      engine.audioFallback = null;
    } catch {}
  }
}
