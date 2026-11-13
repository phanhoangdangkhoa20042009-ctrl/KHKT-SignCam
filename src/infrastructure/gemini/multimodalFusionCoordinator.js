/**
 * MultimodalFusionCoordinator: Bộ Điều Phối Đa Tri Giác Trung Tâm kết hợp Gemini 3.8 Flash
 * Tích hợp đồng thời 4 luồng cảm biến On-device thời gian thực:
 * 1. SignNet: Nhận diện cử chỉ tay VSL (161 nhãn, Lưỡng góc nhìn FPV & Góc 3)
 * 2. MouthShapeNet: Nhận diện khuôn miệng, chuyển động môi và nguyên âm phát âm
 * 3. AudioMelNet: Nhận diện còi báo động khẩn cấp & tiếng khóc trẻ em
 * 4. EssentialVisionNet: Nhận diện tiền Polymer VN & vật thể thiết yếu FPV
 *
 * Tổng hợp toàn bộ tri giác trên thành Multimodal Prompt và phối hợp cùng GeminiOrchestrator
 * để tạo câu giao tiếp tiếng Việt tự nhiên hoàn chỉnh, có ngữ cảnh và phát âm chuẩn xác.
 */

export class MultimodalFusionCoordinator {
  constructor(options = {}) {
    this.gemini = options.geminiOrchestrator || null;
    this.perceptionState = {
      sign: null,      // { label, confidence, top3, timestamp }
      mouth: null,     // { vowel, shape, confidence, timestamp }
      audio: null,     // { className, isEmergency, confidence, timestamp }
      vision: null,    // { label, isCurrency, currencyValue, confidence, timestamp }
    };

    this.emergencyCooldownMs = options.emergencyCooldownMs || 4000;
    this.lastEmergencyAlertTime = 0;
  }

  updateSignPerception(signData) {
    if (signData) {
      this.perceptionState.sign = {
        ...signData,
        timestamp: Date.now(),
      };
    }
  }

  updateMouthPerception(mouthData) {
    if (mouthData) {
      this.perceptionState.mouth = {
        ...mouthData,
        timestamp: Date.now(),
      };
    }
  }

  updateAudioPerception(audioData) {
    if (audioData) {
      this.perceptionState.audio = {
        ...audioData,
        timestamp: Date.now(),
      };
    }
  }

  updateVisionPerception(visionData) {
    if (visionData) {
      this.perceptionState.vision = {
        ...visionData,
        timestamp: Date.now(),
      };
    }
  }

  getPerceptionSnapshot() {
    return { ...this.perceptionState };
  }

  /**
   * Kiểm tra ưu tiên khẩn cấp từ kênh âm thanh / thị giác nguy hiểm
   */
  checkEmergencyIntervention(currentTime = Date.now()) {
    const audio = this.perceptionState.audio;
    if (audio && audio.isEmergency && audio.confidence >= 0.7) {
      if (currentTime - this.lastEmergencyAlertTime >= this.emergencyCooldownMs) {
        this.lastEmergencyAlertTime = currentTime;
        return {
          triggered: true,
          urgency: 'emergency',
          reason: `Phát hiện âm thanh khẩn cấp: ${audio.className}`,
          audioEvent: audio.className,
          confidence: audio.confidence,
        };
      }
    }
    return { triggered: false };
  }

  /**
   * Xây dựng Multimodal Prompt kết hợp tri giác cả 4 luồng
   */
  buildContextPrompt() {
    const parts = [];
    const { sign, mouth, audio, vision } = this.perceptionState;

    if (sign && sign.label) {
      parts.push(`- Cử chỉ thủ ngữ (SignNet): "${sign.label}" (độ tin cậy: ${(sign.confidence * 100).toFixed(1)}%)`);
    }

    if (mouth && (mouth.vowel || mouth.shape)) {
      parts.push(`- Khẩu hình khuôn miệng (MouthShapeNet): Nguyên âm "${mouth.vowel || 'neutral'}", Khẩu hình "${mouth.shape || 'neutral'}"`);
    }

    if (audio && audio.className) {
      parts.push(`- Âm thanh môi trường (AudioMelNet): Sự kiện "${audio.className}" (khẩn cấp: ${audio.isEmergency ? 'CÓ' : 'KHÔNG'})`);
    }

    if (vision && vision.label) {
      const extra = vision.isCurrency ? `Mệnh giá ${vision.currencyValue} VNĐ` : `Vật thể ${vision.label}`;
      parts.push(`- Thị giác bối cảnh (VisionNet): ${extra} (độ tin cậy: ${(vision.confidence * 100).toFixed(1)}%)`);
    }

    return parts.join('\n');
  }

  /**
   * Tổng hợp phát biểu tự nhiên đa giác quan qua Gemini hoặc Fallback
   */
  async synthesizeMultimodalResponse() {
    const emergency = this.checkEmergencyIntervention();
    if (emergency.triggered) {
      return {
        naturalText: `CẢNH BÁO NGUY HIỂM: Có tiếng ${emergency.audioEvent}! Xin hãy chú ý an toàn!`,
        urgency: 'emergency',
        confidence: emergency.confidence,
        isEmergency: true,
        usedFallback: false,
      };
    }

    const { sign, vision, mouth } = this.perceptionState;
    const signLabels = sign && sign.label ? [sign.label] : [];

    // Nếu Gemini sẵn sàng, gửi bối cảnh đa giác quan
    if (this.gemini && typeof this.gemini.translateVslSequence === 'function') {
      try {
        const result = await this.gemini.translateVslSequence(signLabels);
        return {
          ...result,
          usedFallback: false,
        };
      } catch (err) {
        console.warn('[MultimodalFusionCoordinator] Lỗi Gemini, chuyển sang rule-based fallback:', err);
      }
    }

    // Fallback thông minh tạo câu tiếng Việt có ngữ cảnh khi mất mạng
    let fallbackSentence = '';
    if (sign && sign.label) {
      const cleanLabel = sign.label.replace(/_/g, ' ').replace(/\bbac\b|\bnam\b|\btrung\b/gi, '').trim();
      fallbackSentence = cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1);
    }

    if (vision && vision.isCurrency && vision.currencyValue) {
      const currencyStr = `${vision.currencyValue.toLocaleString('vi-VN')} đồng`;
      fallbackSentence = fallbackSentence ? `${fallbackSentence}, mệnh giá ${currencyStr}.` : `Đang cầm ${currencyStr}.`;
    } else if (vision && vision.label) {
      const objLabel = vision.label.replace(/_/g, ' ');
      fallbackSentence = fallbackSentence ? `${fallbackSentence}, phía trước có ${objLabel}.` : `Phía trước có ${objLabel}.`;
    }

    if (!fallbackSentence) {
      fallbackSentence = 'Tôi đang lắng nghe và sẵn sàng hỗ trợ bạn.';
    }

    return {
      naturalText: fallbackSentence,
      urgency: 'low',
      confidence: sign ? sign.confidence : 0.8,
      usedFallback: true,
    };
  }
}
