/**
 * Haptic Feedback Engine - Phản Hồi Rung Xúc Giác Cho Người Khiếm Thị / Khiếm Thính
 * Cho phép người mù cảm nhận và "đọc" được cử chỉ của người đối diện thông qua
 * các mẫu nhịp rung (Haptic Morse / Tactile Cadence) trên điện thoại di động.
 */

export const HAPTIC_PATTERNS = {
  // 1. Tình huống khẩn cấp / Cứu hộ: Rung dồn dập cảnh báo
  emergency: [350, 100, 350, 100, 600],

  // 2. Chào hỏi thân thiện: Nhịp đôi êm ái
  greeting: [120, 80, 120],

  // 3. Cảm ơn / Xin lỗi: 3 nhịp ngắn nhịp nhàng
  gratitude: [80, 60, 80, 60, 100],

  // 4. Y tế / Bệnh tật: Rung dài cảnh báo vừa
  medical: [220, 120, 220],

  // 5. Đồng ý (OK / Like): 1 nhịp dứt khoát
  affirmative: [160],

  // 6. Phủ định / Từ chối: 2 nhịp kéo dài
  negative: [250, 100, 250],

  // 7. Hoàn thành chính xác khi người mù tự học ký hiệu: Nhịp vui tươi
  success: [100, 50, 100, 50, 250],

  // 8. Cần điều chỉnh tay: 1 nhịp nặng
  adjust: [300],

  // 9. Ý tưởng 23: Nhận diện đúng 1 từ
  wordRecognized: [45],

  // 10. Ý tưởng 23: Câu kết thúc hoàn chỉnh
  sentenceComplete: [45, 60, 45],

  // 11. Ý tưởng 23: Cảnh báo tay sắp ra khỏi khung hình
  boundaryWarning: [160, 50, 160],

  // 12. Ý tưởng 23: Cảnh báo nguy hiểm va chạm khẩn cấp
  collisionDanger: [300, 100, 300]
};

export class HapticFeedback {
  static isSupported() {
    return typeof navigator !== 'undefined' && 'vibrate' in navigator;
  }

  /**
   * Kích hoạt nhịp rung theo mẫu tên
   */
  static trigger(patternName) {
    if (!this.isSupported()) return false;
    const pattern = HAPTIC_PATTERNS[patternName] || [100];
    try {
      navigator.vibrate(pattern);
      return true;
    } catch (e) {
      console.warn('Haptic trigger error:', e);
      return false;
    }
  }

  /**
   * Kích hoạt nhịp rung tương ứng với mã từ vựng
   */
  static triggerForGesture(gestureKey) {
    if (!gestureKey) return;
    const key = gestureKey.toLowerCase();

    if (key.includes('cuu') || key.includes('help') || key.includes('danger')) {
      return this.trigger('emergency');
    }
    if (key.includes('chao') || key.includes('hello')) {
      return this.trigger('greeting');
    }
    if (key.includes('cam_on') || key.includes('xin_loi') || key.includes('thanks')) {
      return this.trigger('gratitude');
    }
    if (key.includes('dau') || key.includes('sot') || key.includes('thuoc') || key.includes('sick')) {
      return this.trigger('medical');
    }
    if (key.includes('ok') || key.includes('like') || key.includes('yes')) {
      return this.trigger('affirmative');
    }
    if (key.includes('dislike') || key.includes('no')) {
      return this.trigger('negative');
    }

    // Mặc định: Rung nhẹ 1 nhịp 100ms
    return this.trigger('affirmative');
  }

  static triggerWordRecognized() {
    return this.trigger('wordRecognized');
  }

  static triggerSentenceComplete() {
    return this.trigger('sentenceComplete');
  }

  static triggerBoundaryWarning() {
    return this.trigger('boundaryWarning');
  }

  static triggerCollisionDanger() {
    return this.trigger('collisionDanger');
  }
}
