/**
 * Speech-to-Text (STT) Engine: Nhận diện giọng nói của người đối diện
 * Giúp người câm điếc bẩm sinh đọc được lời nói của người đối diện qua chữ lớn
 * và kích hoạt Avatar làm ký hiệu mô phỏng.
 */

export class SpeechToTextEngine {
  constructor(onResult = () => {}, onError = () => {}) {
    this.onResult = onResult;
    this.onError = onError;
    this.recognition = null;
    this.isListening = false;
    this.lang = 'vi-VN';

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.isSupported = Boolean(SpeechRec);
    this._unsupportedNotified = false;
    if (SpeechRec) {
      this.recognition = new SpeechRec();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = this.lang;

      this.recognition.onresult = (event) => {
        let interimText = '';
        let finalText = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalText += event.results[i][0].transcript;
          } else {
            interimText += event.results[i][0].transcript;
          }
        }

        if (finalText.trim() || interimText.trim()) {
          this.onResult({
            final: finalText.trim(),
            interim: interimText.trim(),
            isFinal: Boolean(finalText.trim())
          });
        }
      };

      this.recognition.onerror = (ev) => {
        this.onError(ev.error);
      };

      this.recognition.onend = () => {
        // Tự động khởi động lại nếu đang ở trạng thái listening
        if (this.isListening) {
          try {
            this.recognition.start();
          } catch {}
        }
      };
    }
  }

  setLanguage(lang = 'vi') {
    this.lang = lang.startsWith('vi') ? 'vi-VN' : 'en-US';
    if (this.recognition) {
      this.recognition.lang = this.lang;
    }
  }

  start() {
    if (!this.recognition) {
      if (!this._unsupportedNotified) { this._unsupportedNotified = true; try { this.onError('not-supported'); } catch {} }
      return;
    }
    if (this.isListening) return;
    this.isListening = true;
    try {
      this.recognition.start();
    } catch {}
  }

  stop() {
    this.isListening = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {}
    }
  }
}
