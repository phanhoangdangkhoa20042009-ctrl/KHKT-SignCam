import { describe, it, expect, beforeEach } from 'vitest';
import { CED_VSL_VOCABULARY } from '@/data/cedVocabulary.js';
import { VslQuizEngine } from '@/learning/vslQuizEngine.js';

describe('CED Vocabulary & VSL Quiz Engine (Kế thừa từ VieSign-Web & VSL-Platform)', () => {
  it('từ điển CED phải chứa đầy đủ các danh mục Y tế và Giao tiếp thiết yếu', () => {
    expect(CED_VSL_VOCABULARY.length).toBeGreaterThanOrEqual(8);
    const hasMedical = CED_VSL_VOCABULARY.some(item => item.category.includes('Y tế') || item.category.includes('Cấp cứu'));
    expect(hasMedical).toBe(true);

    // Mỗi mục phải có đầy đủ thuộc tính chuẩn hóa
    CED_VSL_VOCABULARY.forEach(item => {
      expect(item.id).toBeDefined();
      expect(item.vi).toBeDefined();
      expect(item.instruction).toBeDefined();
      expect(item.desc).toBeDefined();
    });
  });

  describe('VslQuizEngine', () => {
    let quiz;

    beforeEach(() => {
      quiz = new VslQuizEngine();
      quiz.restartQuiz();
    });

    it('phải nạp câu hỏi đầu tiên thành công', () => {
      const q = quiz.getCurrentQuestion();
      expect(q).not.toBeNull();
      expect(q.expectedToken).toBe('chao');
    });

    it('phải yêu cầu giữ đủ số khung hình (holdFrames) mới hoàn thành câu hỏi', () => {
      // Khung hình 1: đúng cử chỉ nhưng chưa đủ holdFrames
      const step1 = quiz.evaluateGesture('chao', 0.85);
      expect(step1.status).toBe('HOLDING');
      expect(quiz.score).toBe(0);

      // Khung hình 2, 3
      quiz.evaluateGesture('chao', 0.85);
      quiz.evaluateGesture('chao', 0.85);

      // Khung hình 4: hoàn tất!
      const step4 = quiz.evaluateGesture('chao', 0.85);
      expect(step4.status).toBe('CORRECT');
      expect(quiz.score).toBe(20);
      expect(quiz.streak).toBe(1);
    });

    it('phải thông báo khi cử chỉ không trùng khớp với đề bài', () => {
      const wrongStep = quiz.evaluateGesture('tam_biet', 0.85);
      expect(wrongStep.status).toBe('TRYING');
      expect(wrongStep.isCorrect).toBe(false);
      expect(quiz.score).toBe(0);
    });
  });
});
