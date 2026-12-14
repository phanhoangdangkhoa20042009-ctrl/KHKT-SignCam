/**
 * Vietnamese Voice Scoring, Locking & Status Resolution for TextToSpeechEngine
 */

export function isVietnameseVoice(v) {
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

export function getVietnameseVoices(engine) {
  if (!engine.availableVoices.length && engine.synth) {
    engine.availableVoices = engine.synth.getVoices() || [];
  }
  const viVoices = engine.availableVoices.filter((v) => engine._isVietnameseVoice(v));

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

export function selectBestVietnameseVoice(engine) {
  const list = engine.getVietnameseVoices();

  // Khóa cứng duy nhất 1 giọng Tiếng Việt trong suốt phiên để không đổi giọng đột ngột khi onvoiceschanged bắn lại
  if (engine.lockedVoiceURI) {
    const locked = list.find((v) => (v.voiceURI || v.name) === engine.lockedVoiceURI);
    if (locked) {
      engine.currentVoice = locked;
      engine.lockedVoiceName = locked.name || engine.lockedVoiceURI;
      return locked;
    }
    if (engine.currentVoice && (engine.currentVoice.voiceURI || engine.currentVoice.name) === engine.lockedVoiceURI) {
      return engine.currentVoice;
    }
  }

  if (list.length > 0) {
    const best = list[0];
    engine.currentVoice = best;
    engine.lockedVoiceURI = best.voiceURI || best.name || null;
    engine.lockedVoiceName = best.name || engine.lockedVoiceURI;
    return best;
  }

  if (!engine.lockedVoiceURI) {
    engine.currentVoice = null;
  }
  return engine.currentVoice;
}

export function resolveLockedVietnameseVoice(engine) {
  if (engine.synth) {
    const raw = engine.synth.getVoices() || [];
    if (raw.length > 0) {
      engine.availableVoices = raw;
    }
  }
  return engine._selectBestVietnameseVoice();
}

export function getLockedVoiceName(engine) {
  if (!engine.lockedVoiceURI) {
    engine._resolveLockedVietnameseVoice();
  }
  if (engine.lockedVoiceName) return engine.lockedVoiceName;
  if (engine.currentVoice && engine.currentVoice.name) return engine.currentVoice.name;
  return engine.lockedVoiceURI || null;
}

export function getVoiceStatus(engine) {
  if (engine.synth && typeof engine.synth.getVoices === 'function') {
    const fresh = engine.synth.getVoices() || [];
    if (fresh.length > 0) {
      engine.availableVoices = fresh;
      engine._selectBestVietnameseVoice();
    }
  }
  const viVoices = engine.getVietnameseVoices();
  const nativeAndroidTtsAvailable = Boolean(engine._getAndroidNativeTts());
  const hasVietnameseVoice = viVoices.length > 0 || nativeAndroidTtsAvailable;
  const voiceName = viVoices.length > 0
    ? (engine.currentVoice?.name || viVoices[0]?.name || engine.lockedVoiceName || null)
    : (nativeAndroidTtsAvailable ? 'Android Native TTS (vi-VN)' : null);

  return {
    hasVietnameseVoice,
    voiceName,
    totalVoices: engine.availableVoices.length,
    isUnlocked: Boolean(engine.isUnlocked),
    onlineFallbackEnabled: engine.isOnlineFallbackEnabled(),
    nativeAndroidTtsAvailable,
    volume: engine.volume,
    isMuted: Boolean(engine.isMuted)
  };
}

export function getCurrentVoiceInfo(engine) {
  if (!engine.currentVoice) return { name: 'Mặc định hệ thống (vi-VN)', isNatural: false };
  const n = engine.currentVoice.name;
  const isNatural = n.toLowerCase().includes('natural') || n.toLowerCase().includes('google');
  return { name: n, isNatural };
}

export function setVoiceByUri(engine, voiceUri) {
  const v = engine.availableVoices.find((item) => item.voiceURI === voiceUri || item.name === voiceUri);
  if (v) {
    engine.currentVoice = v;
    engine.lockedVoiceURI = v.voiceURI || v.name || null;
    engine.lockedVoiceName = v.name || engine.lockedVoiceURI;
  }
}
