/**
 * Text-to-Speech (TTS) Engine: Phát âm thanh Tiếng Việt chuẩn bản địa
 * Loại bỏ chế độ Tiếng Anh, ưu tiên các giọng đọc tự nhiên (Microsoft HoaiMy/NamMinh Natural, Google Tiếng Việt)
 * Tối ưu hóa ngữ điệu, cao độ và tốc độ phát âm tròn vành rõ chữ tiếng Việt.
 */

import { setSpeechActive } from './audioContextManager.js';

export class TextToSpeechEngine {
  constructor() {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.rate = 0.95; // Tốc độ 0.95x giúp phát âm tiếng Việt tròn vành, không bị nuốt dấu
    this.pitch = 1.0;
    const savedVol = (typeof localStorage !== 'undefined') ? localStorage.getItem('signcam_speaker_volume') : null;
    this.volume = savedVol !== null ? Math.max(0.0, Math.min(1.0, parseFloat(savedVol))) : 0.30;
    this.isMuted = false;
    this.muteComputerSpeaker = false; // Mặc định tắt loa máy tính, ưu tiên phát qua Loa ESP32 (MAX98357A)
    this.currentLang = 'vi';
    this.currentVoice = null;
    this.availableVoices = [];
    this.isUnlocked = false;
    this.audioFallback = null;
    this.isSpeaking = false;
    this.lastSpokenText = null;
    this.lastSpokenTimestamp = 0;
    this.duplicateCooldownMs = 3500;


    if (this.synth) {
      this._loadVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this._loadVoices();
      }
    }
  }

  _loadVoices() {
    if (!this.synth) return;
    const raw = this.synth.getVoices() || [];
    this.availableVoices = raw;
    this._selectBestVietnameseVoice();
  }

  _isVietnameseVoice(v) {
    if (!v) return false;
    const l = (v.lang || '').toLowerCase().replace('_', '-');
    const n = (v.name || '').toLowerCase();
    
    // 1. Kiểm tra mã ngôn ngữ (vi, vi-vn, vie)
    if (l === 'vi' || l.startsWith('vi-') || l === 'vie') return true;

    // 2. Kiểm tra tên nhận diện giọng tiếng Việt chuẩn xác
    if (n.includes('vietnam') || n.includes('vietnamese') || n.includes('tiếng việt')) return true;
    if (n.includes('hoaimy') || n.includes('hoài my')) return true;
    if (n.includes('namminh') || n.includes('nam minh')) return true;
    if (/\bmicrosoft\s+an\b/i.test(n) || n.includes('linh') || n.includes('mai')) return true;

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
        if (n.includes('natural') || n.includes('hoaimy') || n.includes('namminh')) return 10;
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
    if (list.length > 0) {
      this.currentVoice = list[0];
    } else {
      this.currentVoice = null;
    }
  }

  hasVietnameseVoice() {
    return this.getVietnameseVoices().length > 0;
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
    const v = this.availableVoices.find(item => item.voiceURI === voiceUri);
    if (v) this.currentVoice = v;
  }

  setRate(rate) {
    this.rate = Math.max(0.6, Math.min(1.5, Number(rate) || 0.95));
  }

  setVolume(vol) {
    const v = Number(vol);
    const clamped = isNaN(v) ? 1.0 : Math.max(0.0, Math.min(1.0, v));
    this.volume = clamped;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('signcam_speaker_volume', clamped.toString());
      }
      fetch('http://127.0.0.1:5000/volume?val=' + Math.round(clamped * 100)).catch(() => {});
    } catch (_) {}
  }

  unlock() {
    if (this.isUnlocked) return;
    try {
      if (this.synth) {
        const silent = new SpeechSynthesisUtterance('');
        silent.volume = 0;
        this.synth.speak(silent);
      }
      if (typeof Audio !== 'undefined') {
        const dummyAudio = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=');
        dummyAudio.volume = 0.01;
        dummyAudio.play().then(() => {
          dummyAudio.pause();
          this.isUnlocked = true;
        }).catch(() => {});
      }
      this.isUnlocked = true;
    } catch {}
  }

  /**
   * Chuẩn hóa văn bản tiếng Việt để phát âm chuẩn, không bị dính chữ hay đọc sai ký tự
   */
  _normalizeVietnameseText(text) {
    if (!text) return '';
    return text
      .trim()
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[\(\)\[\]\{\}]/g, '')
      .replace(/\b115\b/g, 'một một năm')
      .replace(/\b113\b/g, 'một một ba')
      .replace(/\b114\b/g, 'một một bốn');
  }

  /**
   * Phát âm thanh Tiếng Việt chuẩn mực bằng kiến trúc Dual-Engine:
   * 1. Nếu hệ điều hành có sẵn voice tiếng Việt (Google Tiếng Việt, Microsoft HoaiMy Natural...) -> Dùng Web Speech API
   * 2. Nếu máy tính Windows/điện thoại KHÔNG CÓ voice tiếng Việt -> Tự động phát Audio Stream Tiếng Việt trực tuyến chuẩn 100% người thật!
   */
  async speak(text, _ignoredLang =  vi, force = false, prosody = null) {
    if ((!force && this.isMuted) || !text) return;

    const cleanText = this._normalizeVietnameseText(text);
    if (!cleanText) return;

    // Chống spam lặp cùng một câu trong thời gian ngắn (trừ khi có cờ force)
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && this.lastSpokenText === cleanText && (now - this.lastSpokenTimestamp) < this.duplicateCooldownMs) {
      return;
    }
    this.lastSpokenText = cleanText;
    this.lastSpokenTimestamp = now;

    this.unlock();
    this.stop();

    // 1. Gửi kết quả dịch lên Màn hình TFT ST7735 của ESP32-S3
    this.updateEsp32Display(cleanText);

    // 2. Kích hoạt Loa phần cứng ESP32-S3 phát âm thanh giọng nói tiếng Việt thật
    const esp32Success = await this._streamPcmToEsp32(cleanText);

    // 3. Nếu đang chọn phát qua Loa ESP32, tắt tiếng loa máy tính để tránh loa laptop kêu đè lên
    if (this.muteComputerSpeaker && esp32Success) {
      this.isSpeaking = true;
      setSpeechActive(true);
      setTimeout(() => {
        this.isSpeaking = false;
        setSpeechActive(false);
      }, 1500);
      return;
    }

    const viVoices = this.getVietnameseVoices();

    // Trường hợp 1: Có voice tiếng Việt cục bộ chất lượng cao
    if (viVoices.length > 0 && this.synth) {
      try {
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.voice = this.currentVoice || viVoices[0];
        utterance.lang = 'vi-VN';
        utterance.rate = (prosody && prosody.rate) ? prosody.rate : this.rate;
        utterance.pitch = (prosody && prosody.pitch) ? prosody.pitch : this.pitch;
        utterance.volume = this.volume;

        utterance.onstart = () => {
          this.isSpeaking = true;
          setSpeechActive(true);
        };
        utterance.onend = () => {
          this.isSpeaking = false;
          setSpeechActive(false);
        };
        utterance.onerror = () => {
          this.isSpeaking = false;
          setSpeechActive(false);
          // Nếu Web Speech API lỗi, tự động chuyển sang Audio Stream
          this._speakWithAudioStream(cleanText);
        };

        this.synth.speak(utterance);
        return;
      } catch (err) {
        console.warn('Web Speech API error, falling back to Audio Stream:', err);
      }
    }

    // Trường hợp 2: Máy tính không có gói tiếng Việt -> Dùng Audio Stream Tiếng Việt Chuẩn Bản Địa 100%
    this._speakWithAudioStream(cleanText);
  }

  /**
   * Phát âm tiếng Việt qua Audio Stream trực tuyến chuẩn phát thanh viên (hoạt động 100% trên mọi máy)
   * Sử dụng referrerPolicy = "no-referrer" để chống lỗi 404 từ dịch vụ TTS
   */
  _speakWithAudioStream(text) {
    try {
      const encoded = encodeURIComponent(text.slice(0, 200));
      const primaryUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=${encoded}`;
      const secondaryUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=gtx&tl=vi&q=${encoded}`;

      if (this.audioFallback) {
        try {
          this.audioFallback.pause();
        } catch {}
        this.audioFallback = null;
      }

      const audio = new Audio();
      audio.referrerPolicy = 'no-referrer';
      audio.src = primaryUrl;
      audio.playbackRate = this.rate;
      this.audioFallback = audio;

      audio.onplay = () => {
        this.isSpeaking = true;
        setSpeechActive(true);
      };
      audio.onended = () => {
        this.isSpeaking = false;
        setSpeechActive(false);
        this.audioFallback = null;
      };
      audio.onerror = () => {
        setSpeechActive(false);
        // Thử url dự phòng gtx
        if (audio.src !== secondaryUrl) {
          audio.src = secondaryUrl;
          audio.play().catch(() => {
            this.isSpeaking = false;
            setSpeechActive(false);
            this.audioFallback = null;
            this._fallbackOnlyIfRealVietnamese(text);
          });
          return;
        }
        this.isSpeaking = false;
        this.audioFallback = null;
        this._fallbackOnlyIfRealVietnamese(text);
      };

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(err => {
          console.warn('Audio Stream Play blocked by browser policy:', err);
          this.isSpeaking = false;
          setSpeechActive(false);
          this._fallbackOnlyIfRealVietnamese(text);
        });
      }
    } catch (e) {
      console.warn('Audio fallback error:', e);
      this.isSpeaking = false;
      setSpeechActive(false);
      this._fallbackOnlyIfRealVietnamese(text);
    }
  }

  /**
   * TUYỆT ĐỐI chỉ gọi Web Speech API nếu trên máy THỰC SỰ có voice tiếng Việt.
   * CẤM mọi trường hợp để voice tiếng Anh đọc chữ tiếng Việt gây méo tiếng, nuốt dấu!
   */
  _fallbackOnlyIfRealVietnamese(text) {
    if (!this.synth) return;
    const viVoices = this.getVietnameseVoices();
    if (viVoices.length > 0) {
      try {
        const fallbackUtterance = new SpeechSynthesisUtterance(text);
        fallbackUtterance.voice = this.currentVoice || viVoices[0];
        fallbackUtterance.lang = 'vi-VN';
        fallbackUtterance.rate = this.rate;
        this.synth.speak(fallbackUtterance);
      } catch {}
    }
  }

  updateEsp32Display(text) {
    if (!text || typeof window === 'undefined') return;
    try {
      const host = (window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
        ? window.location.hostname
        : (localStorage.getItem('signcam_hardware_host') || '127.0.0.1');

      // Chuyển sang không dấu để font ST7735 hiển thị chuẩn ASCII
      const asciiText = text.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toUpperCase();
      const encoded = encodeURIComponent(asciiText.slice(0, 36));

      // 1. Gửi qua Hardware Bridge (cổng 5000)
      fetch(`http://${host}:5000/display?text=${encoded}`).catch(() => {});
      // 2. Gửi thẳng ESP32 SoftAP (cổng 80) nếu đang kết nối trực tiếp WiFi SignCam-AI
      fetch(`http://192.168.4.1/display?text=${encoded}`, { signal: AbortSignal.timeout(600) }).catch(() => {});
    } catch (e) {}
  }

  async _streamPcmToEsp32(text) {
    if (!text || typeof window === 'undefined') return false;
    try {
      const clean = this._normalizeVietnameseText(text);
      if (!clean) return false;
      const encoded = encodeURIComponent(clean.slice(0, 150));

      const host = (window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
        ? window.location.hostname
        : (localStorage.getItem('signcam_hardware_host') || '127.0.0.1');

      // Đi qua Python Bridge proxy tai local de tranh triet de loi CORS cua trinh duyet
      const url = `http://${host}:5000/tts_proxy?text=${encoded}`;

      const res = await fetch(url);
      if (!res.ok) {
        // Fallback: yeu cau Python Bridge tu phat truc tiep xuong ESP32
        fetch(`http://${host}:5000/speak?text=${encoded}`).catch(() => {});
        return false;
      }
      const arrayBuf = await res.arrayBuffer();

      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) {
        fetch(`http://${host}:5000/speak?text=${encoded}`).catch(() => {});
        return false;
      }
      const audioCtx = new AudioCtxClass();
      const decoded = await audioCtx.decodeAudioData(arrayBuf);

      const targetRate = 16000;
      const offlineCtx = new OfflineAudioContext(1, Math.ceil(decoded.duration * targetRate), targetRate);
      const source = offlineCtx.createBufferSource();
      source.buffer = decoded;
      source.connect(offlineCtx.destination);
      source.start(0);
      const rendered = await offlineCtx.startRendering();
      audioCtx.close().catch(() => {});

      const floatSamples = rendered.getChannelData(0);
      const pcm16 = new Int16Array(floatSamples.length);
      const volScale = (this.volume !== undefined ? this.volume : 1.0);
      for (let i = 0; i < floatSamples.length; i++) {
        let s = floatSamples[i] * 0.90 * volScale; // Biên độ chuẩn 0.90 kết hợp độ lớn âm lượng loa MAX98357A
        pcm16[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
      }

      await fetch(`http://${host}:5000/play_pcm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: pcm16.buffer
      });
      return true;
    } catch (e) {
      console.warn('Lỗi stream PCM âm thanh xuống ESP32, fallback server speak:', e);
      try {
        const host = (window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
          ? window.location.hostname
          : (localStorage.getItem('signcam_hardware_host') || '127.0.0.1');
        const clean = this._normalizeVietnameseText(text);
        const volParam = (this.volume !== undefined ? this.volume : 1.0);
        fetch(`http://${host}:5000/speak?text=${encodeURIComponent(clean.slice(0, 150))}&vol=${volParam}`).catch(() => {});
      } catch (_) {}
      return false;
    }
  }

  stop() {
    this.isSpeaking = false;
    setSpeechActive(false);
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {}
    }
    if (this.audioFallback) {
      try {
        this.audioFallback.pause();
        this.audioFallback = null;
      } catch {}
    }
  }
}








