/**
 * GeminiLiveVoiceFlow — Điều phối luồng hội thoại tìm đồ bằng giọng nói:
 *   1. IDLE -> ASKING_TARGET -> đọc TTS "Bạn muốn tìm gì?"
 *   2. LISTENING_TARGET -> tự mở SpeechRecognition (vi-VN) nghe yêu cầu
 *   3. Nếu là lệnh dừng ("thấy rồi", "dừng lại", "tắt", "xong rồi"...) -> stopFlow() về IDLE
 *   4. Ngược lại -> lưu targetObject -> SEARCHING -> gọi onTargetReady(targetObject)
 */

export const VoiceFlowState = Object.freeze({
  IDLE: 'idle',
  ASKING_TARGET: 'asking_target',
  LISTENING_TARGET: 'listening_target',
  SEARCHING: 'searching',
  STOPPED: 'stopped'
});

export const PROMPT_ASK_TARGET = 'Bạn muốn tìm gì?';

export const STOP_KEYWORDS = Object.freeze([
  'thấy rồi',
  'dừng lại',
  'tắt',
  'xong rồi',
  'kết thúc',
  'ngừng lại',
  'hủy tìm'
]);

const NORMALIZED_PHRASE_STOPS = Object.freeze([
  'thay roi',
  'dung lai',
  'xong roi',
  'ket thuc',
  'ngung lai',
  'huy tim',
  'thoi dung',
  'tat di',
  'tat tim'
]);

export function normalizeVietnameseText(text) {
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

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Kiểm tra câu nói của người dùng có phải lệnh dừng tìm đồ hay không.
 * Tránh nhận nhầm "đôi tất" (socks) thành "tắt" (turn off).
 * @param {string} text
 * @returns {boolean}
 */
export function isStopCommand(text) {
  if (typeof text !== 'string') return false;
  const rawLower = text.toLowerCase().trim();
  if (!rawLower) return false;

  // Khớp chính xác từ "tắt" có dấu tiếng Việt để không nhầm với "tất" (đôi tất)
  if (/(^|[\s,.;!?])tắt($|[\s,.;!?])/i.test(rawLower)) {
    return true;
  }

  const norm = normalizeVietnameseText(rawLower);
  if (!norm) return false;

  // Cho phép "tat" không dấu khi là lệnh ngắn độc lập ("tat" / "tat di" / "tat tim")
  if (norm === 'tat' || norm === 'dung' || norm === 'stop') {
    return true;
  }

  for (const phrase of NORMALIZED_PHRASE_STOPS) {
    const pattern = new RegExp(`(^|\\s)${escapeRegExp(phrase)}($|\\s)`);
    if (pattern.test(norm)) return true;
  }

  return false;
}

export class GeminiLiveVoiceFlow {
  constructor(options = {}) {
    this.speak = options.speak || null;
    this.onStateChange = options.onStateChange || null;
    this.onTargetReady = options.onTargetReady || null;
    this.onStop = options.onStop || null;
    this.onTranscript = options.onTranscript || null;
    this.onError = options.onError || null;

    this._hasCustomSpeechRecognition = Object.prototype.hasOwnProperty.call(options, 'speechRecognitionImpl');
    this._speechRecognitionImpl = options.speechRecognitionImpl ?? null;
    this.lang = options.lang || 'vi-VN';
    this.speakTimeoutMs = Number.isFinite(options.speakTimeoutMs) && options.speakTimeoutMs > 0
      ? options.speakTimeoutMs
      : 4500;

    this.state = VoiceFlowState.IDLE;
    this.targetObject = '';
    this._recognition = null;
    this._runId = 0;
  }

  _setState(nextState) {
    if (this.state === nextState) return;
    this.state = nextState;
    if (typeof this.onStateChange === 'function') {
      this.onStateChange(nextState);
    }
  }

  _resolveSpeechRecognitionImpl() {
    if (this._hasCustomSpeechRecognition) return this._speechRecognitionImpl;
    return globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
  }

  _speakWithTimeout(text) {
    const timeoutMs = this.speakTimeoutMs;

    if (typeof this.speak === 'function') {
      try {
        const result = this.speak(text);
        if (result && typeof result.then === 'function') {
          return new Promise((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              resolve();
            };
            const timer = setTimeout(finish, timeoutMs);
            result.then(finish, finish);
          });
        }
      } catch {
        // Fallback smoothly if custom speak throws
      }
      return Promise.resolve();
    }

    const synth = globalThis.speechSynthesis;
    const Utterance = globalThis.SpeechSynthesisUtterance;
    if (synth && typeof synth.speak === 'function' && typeof Utterance === 'function') {
      return new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(finish, timeoutMs);
        try {
          if (typeof synth.cancel === 'function') synth.cancel();
          const utter = new Utterance(text);
          utter.lang = this.lang;
          utter.onend = finish;
          utter.onerror = finish;
          synth.speak(utter);
        } catch {
          finish();
        }
      });
    }

    return Promise.resolve();
  }

  _teardownRecognition() {
    const rec = this._recognition;
    this._recognition = null;
    if (!rec) return;

    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      if (typeof rec.abort === 'function') {
        rec.abort();
      } else if (typeof rec.stop === 'function') {
        rec.stop();
      }
    } catch {
      // Ignore already-stopped recognition errors
    }
  }

  /**
   * Bắt đầu luồng hỏi -> nghe yêu cầu -> tìm đồ.
   * @returns {Promise<boolean>}
   */
  async startFlow() {
    const runId = ++this._runId;
    this._teardownRecognition();
    this.targetObject = '';

    // Bước 1: Hỏi người dùng bằng TTS
    this._setState(VoiceFlowState.ASKING_TARGET);
    await this._speakWithTimeout(PROMPT_ASK_TARGET);

    // Nếu đã gọi stopFlow() trong lúc đang đọc TTS -> dừng sạch
    if (runId !== this._runId) return false;

    // Bước 2: Bật nhận diện giọng nói vi-VN
    this._setState(VoiceFlowState.LISTENING_TARGET);
    this._startListening(runId);
    return true;
  }

  _startListening(runId) {
    const RecognitionCtor = this._resolveSpeechRecognitionImpl();
    if (typeof RecognitionCtor !== 'function') {
      if (typeof this.onError === 'function') {
        this.onError(new Error('Trình duyệt không hỗ trợ SpeechRecognition. Bạn có thể nhập trực tiếp vật cần tìm.'));
      }
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = this.lang;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      if (runId !== this._runId) return;
      const transcript =
        event?.results?.[0]?.[0]?.transcript ??
        event?.transcript ??
        '';
      const clean = String(transcript).trim();
      if (!clean) return;

      if (typeof this.onTranscript === 'function') {
        this.onTranscript(clean);
      }
      this.submitTarget(clean);
    };

    recognition.onerror = (event) => {
      if (runId !== this._runId) return;
      if (typeof this.onError === 'function') {
        const msg = event?.error ? `Lỗi nhận diện giọng nói: ${event.error}` : 'Lỗi nhận diện giọng nói.';
        this.onError(event instanceof Error ? event : new Error(msg));
      }
    };

    recognition.onend = () => {
      if (this._recognition === recognition) {
        this._recognition = null;
      }
    };

    this._recognition = recognition;
    try {
      recognition.start();
    } catch (err) {
      this._teardownRecognition();
      if (typeof this.onError === 'function') {
        this.onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  /**
   * Nhận tên đồ vật từ giọng nói (STT) hoặc nhập tay từ UI.
   * @param {string} text
   * @returns {{ accepted: boolean, stopped?: boolean, targetObject?: string, transcript?: string, reason?: string }}
   */
  submitTarget(text) {
    const clean = typeof text === 'string' ? text.trim() : '';
    if (!clean) {
      return { accepted: false, reason: 'empty' };
    }

    this._teardownRecognition();

    if (isStopCommand(clean)) {
      this.stopFlow({ reason: 'voice_stop', transcript: clean });
      return { accepted: true, stopped: true, transcript: clean };
    }

    this.targetObject = clean;
    this._setState(VoiceFlowState.SEARCHING);
    if (typeof this.onTargetReady === 'function') {
      this.onTargetReady(this.targetObject);
    }

    return { accepted: true, stopped: false, targetObject: this.targetObject };
  }

  /**
   * Dừng luồng giọng nói, dọn sạch recognition và đưa trạng thái về IDLE.
   */
  stopFlow(meta = {}) {
    this._runId += 1;
    this._teardownRecognition();
    const wasActive = this.state !== VoiceFlowState.IDLE;
    this.targetObject = '';
    this._setState(VoiceFlowState.IDLE);

    if (wasActive && typeof this.onStop === 'function') {
      this.onStop(meta);
    }
  }

  getState() {
    return {
      state: this.state,
      targetObject: this.targetObject
    };
  }
}
