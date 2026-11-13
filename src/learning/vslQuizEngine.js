/**
 * VslQuizEngine: Hệ thống AI Interactive Quiz & Learning Progress Tracker
 * Kế thừa và chuẩn hóa từ dự án VSL Learning Platform (hanguyenai/vsl-platform)
 * - Đưa ra các thử thách thực hành ký hiệu VSL
 * - Quan sát cử chỉ người dùng qua webcam và chấm điểm thời gian thực
 * - Hướng dẫn phản hồi cử chỉ (sửa góc ngón tay, độ cao ngực...)
 * - Lưu trữ tiến độ bài học, điểm số và huy hiệu thành tích vào LocalStorage
 */

import { CED_VSL_VOCABULARY } from '../data/cedVocabulary.js';

export const QUIZ_QUESTIONS = [
  {
    id: 'quiz_1',
    title: 'Câu 1: Ký hiệu "Xin Chào"',
    prompt: 'Hãy thực hiện cử chỉ Xin Chào trước camera để gửi lời chào thân thiện.',
    expectedToken: 'chao',
    expectedVi: 'Xin chào',
    hint: 'Mở rộng lòng bàn tay phải, đưa lên ngang thái dương và vẫy nhẹ hướng về trước.',
    difficulty: 'Dễ'
  },
  {
    id: 'quiz_2',
    title: 'Câu 2: Ký hiệu "Đồng Ý / Like"',
    prompt: 'Hãy thể hiện sự đồng ý hoặc tán thành bằng ký hiệu VSL chuẩn.',
    expectedToken: 'dong_y',
    expectedVi: 'Đồng ý / Thích',
    hint: 'Nắm chặt bàn tay phải và giơ ngón tay cái thẳng đứng hướng lên trời.',
    difficulty: 'Dễ'
  },
  {
    id: 'quiz_3',
    title: 'Câu 3: Ký hiệu "Cảm Ơn"',
    prompt: 'Hãy thực hiện động tác cảm ơn chân thành bằng thủ ngữ.',
    expectedToken: 'cam_on',
    expectedVi: 'Cảm ơn',
    hint: 'Bàn tay phải mở phẳng chạm nhẹ vào cằm hoặc môi dưới, sau đó đưa ra phía trước kèm nụ cười.',
    difficulty: 'Trung bình'
  },
  {
    id: 'quiz_4',
    title: 'Câu 4: Ký hiệu "Cứu Tôi / Cấp Cứu"',
    prompt: 'Tình huống khẩn cấp: Hãy phát tín hiệu yêu cầu trợ giúp y tế khẩn cấp.',
    expectedToken: 'cuu',
    expectedVi: 'Cứu tôi với / Cấp cứu',
    hint: 'Hai bàn tay bắt chéo hoặc đưa cao vẫy dứt khoát thể hiện sự cần giúp đỡ ngay.',
    difficulty: 'Quan trọng'
  },
  {
    id: 'quiz_5',
    title: 'Câu 5: Ký hiệu "Khám Bệnh / Sức Khỏe"',
    prompt: 'Hãy làm ký hiệu kiểm tra sức khỏe và khám bệnh chuẩn y tế CED.',
    expectedToken: 'kham_benh',
    expectedVi: 'Khám bệnh',
    hint: 'Bàn tay phải mở phẳng đặt lên ngực trái, gật đầu nhẹ thể hiện kiểm tra sức khỏe.',
    difficulty: 'Nâng cao'
  }
];

export class VslQuizEngine {
  constructor(options = {}) {
    this.questions = options.questions || QUIZ_QUESTIONS;
    this.currentIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.history = [];
    this.isCompleted = false;
    this.holdFrames = 0;
    this.requiredHoldFrames = 4; // Cần giữ đúng 4 frames liên tiếp để xác nhận vượt qua
    this.onStateChange = options.onStateChange || null;
    this._loadProgress();
  }

  getCurrentQuestion() {
    if (this.currentIndex >= this.questions.length) return null;
    return this.questions[this.currentIndex];
  }

  getProgress() {
    return {
      current: this.currentIndex + 1,
      total: this.questions.length,
      percentage: Math.round(((this.currentIndex) / this.questions.length) * 100),
      score: this.score,
      streak: this.streak,
      isCompleted: this.isCompleted
    };
  }

  /**
   * Đánh giá cử chỉ người dùng qua camera thời gian thực
   * @param {string} detectedToken - Token nhận diện từ pipeline AI
   * @param {number} confidence - Độ tin cậy (0 - 1.0)
   */
  evaluateGesture(detectedToken, confidence = 0.8) {
    const q = this.getCurrentQuestion();
    if (!q || this.isCompleted) {
      return { status: 'FINISHED', isCorrect: false };
    }

    const isMatch = (detectedToken === q.expectedToken) || 
                    (q.expectedToken === 'dong_y' && (detectedToken === 'like' || detectedToken === 'ok' || detectedToken === 'thumb_up')) ||
                    (q.expectedToken === 'chao' && (detectedToken === 'chao_ban'));

    if (isMatch && confidence >= 0.7) {
      this.holdFrames += 1;
      if (this.holdFrames >= this.requiredHoldFrames) {
        // Đã hoàn thành câu hỏi hiện tại!
        this.score += 20;
        this.streak += 1;
        this.history.push({
          questionId: q.id,
          passed: true,
          token: detectedToken,
          score: 20
        });
        this.holdFrames = 0;
        this.currentIndex += 1;

        if (this.currentIndex >= this.questions.length) {
          this.isCompleted = true;
          this._saveProgress();
          return {
            status: 'FINISHED',
            isCorrect: true,
            feedback: '🎉 XUẤT SẮC! BẠN ĐÃ HOÀN THÀNH TOÀN BỘ BÀI THỰC HÀNH QUIZ VSL!'
          };
        }

        this._saveProgress();
        return {
          status: 'CORRECT',
          isCorrect: true,
          feedback: `✓ CHÍNH XÁC! Bạn đã làm đúng ký hiệu "${q.expectedVi}". Chuyển sang câu tiếp theo...`
        };
      } else {
        return {
          status: 'HOLDING',
          isCorrect: true,
          progress: Math.round((this.holdFrames / this.requiredHoldFrames) * 100),
          feedback: `Giữ nguyên tư thế tay... (${this.holdFrames}/${this.requiredHoldFrames})`
        };
      }
    } else {
      this.holdFrames = Math.max(0, this.holdFrames - 1);
      return {
        status: 'TRYING',
        isCorrect: false,
        feedback: `Đang nhận diện: "${detectedToken || 'Chưa nhận diện'}" (Đề bài yêu cầu: ${q.expectedVi})`
      };
    }
  }

  skipQuestion() {
    const q = this.getCurrentQuestion();
    if (!q) return;
    this.history.push({
      questionId: q.id,
      passed: false,
      score: 0
    });
    this.holdFrames = 0;
    this.currentIndex += 1;
    this.streak = 0;
    if (this.currentIndex >= this.questions.length) {
      this.isCompleted = true;
    }
    this._saveProgress();
  }

  restartQuiz() {
    this.currentIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.history = [];
    this.isCompleted = false;
    this.holdFrames = 0;
    this._saveProgress();
  }

  _saveProgress() {
    try {
      const data = {
        score: this.score,
        currentIndex: this.currentIndex,
        isCompleted: this.isCompleted,
        lastUpdated: new Date().toISOString()
      };
      localStorage.setItem('signcam_quiz_progress', JSON.stringify(data));
      if (typeof this.onStateChange === 'function') {
        this.onStateChange(this.getProgress());
      }
    } catch {}
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem('signcam_quiz_progress');
      if (raw) {
        const data = JSON.parse(raw);
        this.score = data.score || 0;
        this.currentIndex = Math.min(this.questions.length, data.currentIndex || 0);
        this.isCompleted = !!data.isCompleted;
      }
    } catch {}
  }

  /**
   * Chấm điểm chuyển động khớp với mẫu chuẩn bằng DTW (Ý tưởng 30)
   * Score = max(0, min(100, round(100 - 15 * DTW(User, Teacher))))
   * @param {Array<Array<number>>} userSeq - Chuỗi đặc trưng cử chỉ người dùng
   * @param {Array<Array<number>>} refSeq - Chuỗi đặc trưng cử chỉ giáo viên mẫu
   * @returns {number} Điểm số từ 0 đến 100
   */
  scoreDtwMotion(userSeq = [], refSeq = []) {
    if (!userSeq.length || !refSeq.length) return 0;

    const N = userSeq.length;
    const M = refSeq.length;

    // Khoảng cách Euclide giữa 2 frame
    const distFn = (f1, f2) => {
      let d = 0;
      const dims = Math.min(f1.length, f2.length);
      for (let i = 0; i < dims; i++) {
        const diff = f1[i] - f2[i];
        d += diff * diff;
      }
      return Math.sqrt(d);
    };

    // Ma trận DTW với bộ nhớ 2 hàng tiết kiệm tài nguyên
    let prev = new Float32Array(M + 1).fill(Infinity);
    let curr = new Float32Array(M + 1).fill(Infinity);
    prev[0] = 0;

    for (let i = 1; i <= N; i++) {
      curr.fill(Infinity);
      for (let j = 1; j <= M; j++) {
        const cost = distFn(userSeq[i - 1], refSeq[j - 1]);
        const minPrev = Math.min(prev[j], curr[j - 1], prev[j - 1]);
        curr[j] = cost + minPrev;
      }
      prev.set(curr);
    }

    const totalCost = curr[M];
    const avgCost = totalCost / Math.max(N, M);
    const score = Math.max(0, Math.min(100, Math.round(100 - 60 * avgCost)));
    return score;
  }
}

