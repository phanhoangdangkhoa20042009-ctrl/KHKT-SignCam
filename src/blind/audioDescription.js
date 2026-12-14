/**
 * Audio Description & Blind Tutor System
 * Hỗ trợ người khiếm thị:
 * 1. "Đọc" cử chỉ đối diện bằng giọng nói miêu tả chi tiết (Audio Description).
 * 2. Gia sư âm thanh hướng dẫn người mù từng bước tự tập làm thủ ngữ chính xác.
 */

import { HapticFeedback } from './hapticFeedback.js';
import { SpeechPriority } from './speechQueue.js';

// Danh sách bài học thủ ngữ bằng âm thanh dành riêng cho người khiếm thị
export const BLIND_LESSONS = [
  {
    id: 'lesson_like',
    title: 'Ký hiệu Thích (Like)',
    instruction: 'Hãy đưa bàn tay phải về phía trước ngực. Nắm chặt 4 ngón tay lại và giơ thẳng đứng ngón tay cái hướng lên trời.',
    targetGesture: 'like',
    hintAudio: 'Hãy nhớ nắm 4 ngón còn lại thật gọn gàng, chỉ giơ ngón cái lên.'
  },
  {
    id: 'lesson_ok',
    title: 'Ký hiệu Đồng Ý (OK)',
    instruction: 'Đưa bàn tay lên, chạm đầu ngón tay cái vào đầu ngón tay trỏ để tạo thành một vòng tròn nhỏ. Ba ngón còn lại xòe thẳng lên trên.',
    targetGesture: 'ok',
    hintAudio: 'Hãy khép ngón cái và ngón trỏ chạm vào nhau thành hình tròn.'
  },
  {
    id: 'lesson_peace',
    title: 'Ký hiệu Bình An / Chiến Thắng (Peace)',
    instruction: 'Nắm ngón cái, ngón đeo nhẫn và ngón út lại. Xòe ngón trỏ và ngón giữa thành hình chữ V.',
    targetGesture: 'peace',
    hintAudio: 'Chỉ xòe 2 ngón tay trỏ và ngón giữa.'
  },
  {
    id: 'lesson_love',
    title: 'Ký hiệu Tôi Yêu Bạn (I Love You)',
    instruction: 'Giơ bàn tay ra trước, xòe ngón cái, ngón trỏ và ngón út. Gập ngón giữa và ngón đeo nhẫn lại vào lòng bàn tay.',
    targetGesture: 'i_love_you',
    hintAudio: 'Ngón cái, ngón trỏ và ngón út cùng xòe ra tạo thành biểu tượng I Love You.'
  },
  {
    id: 'lesson_cuu',
    title: 'Ký hiệu Cứu Tôi (Help / SOS)',
    instruction: 'Xòe cả 5 ngón tay của một bàn tay, sau đó nắm chặt lại thành nắm đấm và vung nhẹ lên xuống trước ngực để cầu cứu.',
    targetGesture: 'cuu',
    hintAudio: 'Cử chỉ vung tay báo hiệu khẩn cấp.'
  }
];

export class AudioDescriptionEngine {
  constructor(ttsSpeaker, options = {}) {
    this.speaker = ttsSpeaker;
    this.detectorScheduler = options.detectorScheduler || null;
    this.currentLessonIndex = 0;
    this.isLessonActive = false;
  }

  setDetectorScheduler(scheduler) {
    this.detectorScheduler = scheduler || null;
  }

  /**
   * Đọc miêu tả cử chỉ đối diện cho người khiếm thị nghe
   */
  describeOppositeGesture(gestureName, fullSentence = null, timestamp = Date.now()) {
    if (
      this.detectorScheduler &&
      typeof this.detectorScheduler.shouldRunDetector === 'function' &&
      !this.detectorScheduler.shouldRunDetector('audioDescription', timestamp)
    ) {
      return false;
    }

    const textToSpeak = fullSentence
      ? `Người đối diện ra hiệu: ${fullSentence}`
      : `Người đối diện vừa làm ký hiệu: ${gestureName}`;

    // Kích hoạt rung xúc giác trên máy
    HapticFeedback.triggerForGesture(gestureName);

    // Phát giọng nói miêu tả qua BlindSpeechQueue với mức SCENE_INFO
    if (this.speaker && typeof this.speaker.speak === 'function') {
      return this.speaker.speak(textToSpeak, {
        priority: SpeechPriority.SCENE_INFO,
        categoryKey: `audio_desc:gesture:${gestureName || 'unknown'}`,
        lang: 'vi-VN'
      });
    }
    return false;
  }

  /**
   * Bắt đầu bài học thủ ngữ bằng âm thanh cho người khiếm thị
   */
  startLesson(index = 0) {
    this.currentLessonIndex = index;
    this.isLessonActive = true;
    const lesson = BLIND_LESSONS[this.currentLessonIndex];
    if (!lesson) return null;

    const message = `Bắt đầu bài học: ${lesson.title}. Hướng dẫn: ${lesson.instruction}`;
    if (this.speaker && typeof this.speaker.speak === 'function') {
      this.speaker.speak(message, {
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: `audio_desc:lesson:${lesson.id}`,
        lang: 'vi-VN'
      });
    }
    return lesson;
  }

  /**
   * Đọc lại hướng dẫn bài học hiện tại qua hàng đợi giọng nói duy nhất
   */
  speakCurrentLesson() {
    const lesson = this.getCurrentLesson();
    if (!lesson) return false;
    if (this.speaker && typeof this.speaker.speak === 'function') {
      return this.speaker.speak(`${lesson.title}. ${lesson.instruction}`, {
        priority: SpeechPriority.SYSTEM_FEEDBACK,
        categoryKey: `audio_desc:lesson_repeat:${lesson.id}`,
        lang: 'vi-VN'
      });
    }
    return false;
  }

  /**
   * Kiểm tra xem người dùng làm đúng ký hiệu chưa
   */
  evaluateUserHand(detectedGesture) {
    if (!this.isLessonActive) return false;
    const lesson = BLIND_LESSONS[this.currentLessonIndex];
    if (!lesson) return false;

    if (detectedGesture && detectedGesture.toLowerCase() === lesson.targetGesture.toLowerCase()) {
      // Làm đúng!
      HapticFeedback.trigger('success');
      const congrats = `Rất chính xác! Bạn đã hoàn thành xuất sắc ký hiệu ${lesson.title}.`;
      if (this.speaker && typeof this.speaker.speak === 'function') {
        this.speaker.speak(congrats, {
          priority: SpeechPriority.SYSTEM_FEEDBACK,
          categoryKey: `audio_desc:lesson_done:${lesson.id}`,
          lang: 'vi-VN'
        });
      }
      return true;
    }
    return false;
  }

  getCurrentLesson() {
    return BLIND_LESSONS[this.currentLessonIndex] || null;
  }
}
