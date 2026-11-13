/**
 * AI Gesture Matcher & Scorer (Bộ Chấm Điểm Cử Chỉ Học Viên Thời Gian Thực)
 * So sánh 21 mốc bàn tay MediaPipe của học viên với cấu hình cử chỉ chuẩn của bài học.
 * Tự động tính tỷ lệ mở ngón tay, góc xoay cổ tay và chấm điểm từ 0 đến 100%.
 */

import { HapticFeedback } from '@/domains/blind-assist/hapticFeedback.js';

export class GestureEvaluator {
  constructor() {
    this.consecutivePassFrames = 0;
    this.requiredPassFrames = 18; // ~0.6 giây ở 30-60 FPS
    this.hasCelebrated = false;
    this.lastCelebratedLessonId = null;
    this.onScoreUpdate = null;
    this.onSuccess = null;
    // Phase 2: lich su chuyen dong gan day de cham cac cu chi dong (CHIN_FORWARD, FINGER_FLAP, LIFT_HELP) bang chuyen dong that, khong cham bang 1 frame tinh.
    this._motionHistory = [];
  }

  resetLesson(lessonId) {
    this.consecutivePassFrames = 0;
    this.hasCelebrated = false;
    this.lastCelebratedLessonId = lessonId;
    this._motionHistory = [];
  }

  /**
   * Phase 3 - May trang thai huong dan dat tay tung buoc (Hand Placement Guide).
   * 3 buoc: 1 dua tay vao khung -> 2 giu yen de khoa landmark -> 3 bat dau lam cu chi.
   * @param {Array|null} landmarks - 21 moc MediaPipe cua ban tay (co the null/khong du).
   * @param {boolean} isLocked - tay da duoc khoa landmark (on dinh) hay chua.
   * @returns {{ step: number, text: string, key: string }}
   */
  getPlacementStep(landmarks, isLocked = false) {
    if (!landmarks || landmarks.length < 21) {
      return {
        step: 1,
        key: 'bring_hand',
        text: 'Bước 1: Đưa bàn tay vào khung hình camera, giữ ngang ngực hướng về ống kính.'
      };
    }
    if (!isLocked) {
      return {
        step: 2,
        key: 'hold_still',
        text: 'Bước 2: Giữ yên bàn tay để hệ thống khóa lại vị trí ngón tay...'
      };
    }
    return {
      step: 3,
      key: 'start_sign',
      text: 'Bước 3: Bắt đầu thực hiện cử chỉ theo mẫu của robot.'
    };
  }

  /**
   * Đánh giá bàn tay học viên với bài học hiện tại
   * @param {Array} landmarks - 21 mốc MediaPipe của bàn tay
   * @param {Object} lesson - Bài học từ signCurriculum.js
   * @returns {Object} { score: number, isPassed: boolean, feedback: string, breakdown: Object }
   */
  evaluate(landmarks, lesson) {
    if (!landmarks || landmarks.length < 21) {
      this.consecutivePassFrames = 0;
      return {
        score: 0,
        isPassed: false,
        feedback: 'Hãy đưa bàn tay vào khung hình camera...',
        breakdown: { fingerMatch: 0, wristMatch: 0, motionMatch: 0 }
      };
    }

    const wrist = landmarks[0];
    const middleMcp = landmarks[9];
    // Chuẩn hóa kích thước lòng bàn tay độc lập khoảng cách camera
    const palmScale = Math.hypot(wrist.x - middleMcp.x, wrist.y - middleMcp.y) || 0.1;

    // Khoảng cách từ cổ tay tới 5 đầu ngón tay (ngón cái=4, trỏ=8, giữa=12, áp út=16, út=20)
    const thumbTipDist = Math.hypot(landmarks[4].x - wrist.x, landmarks[4].y - wrist.y) / palmScale;
    const indexTipDist = Math.hypot(landmarks[8].x - wrist.x, landmarks[8].y - wrist.y) / palmScale;
    const middleTipDist = Math.hypot(landmarks[12].x - wrist.x, landmarks[12].y - wrist.y) / palmScale;
    const ringTipDist = Math.hypot(landmarks[16].x - wrist.x, landmarks[16].y - wrist.y) / palmScale;
    const pinkyTipDist = Math.hypot(landmarks[20].x - wrist.x, landmarks[20].y - wrist.y) / palmScale;

    // Khoảng cách giữa đầu ngón cái và đầu ngón trỏ
    const thumbIndexDist = Math.hypot(landmarks[4].x - landmarks[8].x, landmarks[4].y - landmarks[8].y) / palmScale;
    // Khoảng cách giữa ngón trỏ và ngón giữa
    const indexMiddleDist = Math.hypot(landmarks[8].x - landmarks[12].x, landmarks[8].y - landmarks[12].y) / palmScale;

    // Phase 2: ghi mau chuyen dong (toi da 45 frame gan nhat) cho cac case dong
    this._motionHistory.push({ wristY: wrist.y, palmScale, indexTipDist, middleTipDist, ringTipDist, pinkyTipDist });
    if (this._motionHistory.length > 45) this._motionHistory.shift();

    let score = 0;
    let feedback = 'Đang thực hiện...';
    let fingerMatch = 70;
    let wristMatch = 80;
    let motionMatch = 75;

    const ruleType = lesson?.targetRule?.type || 'GENERIC';

    switch (ruleType) {
      case 'THUMB_UP': {
        // Nắm 4 ngón, dựng ngón cái
        const thumbUp = landmarks[4].y < landmarks[3].y;
        const othersCurled = indexTipDist < 1.05 && middleTipDist < 1.05 && ringTipDist < 1.05 && pinkyTipDist < 1.05;

        let points = 20;
        if (thumbUp) points += 40;
        if (othersCurled) points += 35;
        if (thumbTipDist > 1.2) points += 5;

        score = points;
        fingerMatch = othersCurled ? 95 : 60;
        wristMatch = thumbUp ? 90 : 50;

        if (!thumbUp) feedback = 'Hãy dựng thẳng đứng ngón tay cái hướng lên trên.';
        else if (!othersCurled) feedback = 'Nắm chặt 4 ngón tay còn lại vào lòng bàn tay.';
        else feedback = '✓ Rất tốt! Cử chỉ Thumbs-Up hoàn hảo.';
        break;
      }

      case 'OK_CIRCLE': {
        // Ngón cái chạm ngón trỏ tạo thành vòng tròn, 3 ngón xòe
        const isCircle = thumbIndexDist < 0.38;
        const othersExtended = middleTipDist > 1.15 && ringTipDist > 1.05 && pinkyTipDist > 0.95;

        let points = 15;
        if (isCircle) points += 45;
        if (othersExtended) points += 40;

        score = points;
        fingerMatch = isCircle ? 92 : 55;
        wristMatch = othersExtended ? 88 : 60;

        if (!isCircle) feedback = 'Chạm đầu ngón cái vào đầu ngón trỏ để tạo thành hình tròn.';
        else if (!othersExtended) feedback = 'Xòe thẳng 3 ngón tay (giữa, áp út, út) lên trên.';
        else feedback = '✓ Xuất sắc! Ký hiệu OK rất chuẩn xác.';
        break;
      }

      case 'ILY_GESTURE': {
        // Xòe ngón cái, ngón trỏ và ngón út; gập ngón giữa và ngón áp út
        const thumbExt = thumbTipDist > 1.05;
        const indexExt = indexTipDist > 1.15;
        const pinkyExt = pinkyTipDist > 1.05;
        const middleFolded = middleTipDist < 1.0;
        const ringFolded = ringTipDist < 1.0;

        let points = 10;
        if (thumbExt) points += 20;
        if (indexExt) points += 25;
        if (pinkyExt) points += 25;
        if (middleFolded && ringFolded) points += 20;

        score = points;
        fingerMatch = (thumbExt && indexExt && pinkyExt) ? 94 : 65;
        wristMatch = (middleFolded && ringFolded) ? 90 : 55;

        if (!pinkyExt) feedback = 'Hãy xòe thẳng ngón út lên.';
        else if (!middleFolded || !ringFolded) feedback = 'Gập ngón giữa và ngón áp út sát vào lòng bàn tay.';
        else feedback = '✓ Tuyệt vời! Biểu tượng Tôi Yêu Bạn (ILY) rất đẹp.';
        break;
      }

      case 'OPEN_WAVE': {
        // Xòe bàn tay vẫy chào
        const allOpen = indexTipDist > 1.1 && middleTipDist > 1.15 && ringTipDist > 1.1 && pinkyTipDist > 0.95;
        const extendedCount = [indexTipDist > 1.1, middleTipDist > 1.15, ringTipDist > 1.1, pinkyTipDist > 0.95].filter(Boolean).length;
        // Phase 2: sai thi diem ti le so ngon xoe, toi da 55 - khong con san 65
        score = allOpen ? 90 : Math.min(55, 15 + extendedCount * 10);
        fingerMatch = allOpen ? 92 : 60;
        if (!allOpen) feedback = 'Xòe cả 5 ngón tay tự nhiên ngang ngực.';
        else feedback = '✓ Tốt lắm! Bàn tay xòe vẫy chào đúng chuẩn.';
        break;
      }

      case 'C_SHAPE_MOUTH': {
        // Hình chữ C khum tay
        const isCurved = thumbTipDist > 0.8 && thumbTipDist < 1.4 && indexTipDist > 0.9 && indexTipDist < 1.4;
        score = isCurved ? 88 : 35;
        if (!isCurved) feedback = 'Uốn cong các ngón tay tạo hình chữ C như cầm cốc.';
        else feedback = '✓ Động tác cầm cốc uống nước chính xác.';
        break;
      }

      case 'CHIN_FORWARD': {
        // Cu chi dong o cam: chi dat khi tay tien ve phia camera (palmScale tang >=12% trong cua so lich su). Tay tinh/nam dam thi toi da 55.
        const histC = this._motionHistory;
        let growth = 0;
        if (histC.length >= 10) {
          const firstC = histC[Math.max(0, histC.length - 30)];
          if (firstC && firstC.palmScale > 0) growth = (palmScale / firstC.palmScale) - 1;
        }
        const movedForward = growth >= 0.12;
        score = movedForward ? 88 : Math.max(15, Math.min(55, Math.round(30 + growth * 150)));
        fingerMatch = movedForward ? 85 : 40;
        motionMatch = movedForward ? 88 : 30;
        feedback = movedForward ? '✓ Tốt! Tay đã đưa về phía trước đúng động tác.' : 'Hãy đưa bàn tay từ gần cằm hướng về phía trước (về phía camera), giữ nguyên hình tay.';
        break;
      }

      case 'FINGER_FLAP': {
        // Cu chi vay ngon: chi dat khi dau ngon tro+giua dao dong that (bien do >=0.3). Nam dam tinh thi bien do ~0, toi da 50.
        const histF = this._motionHistory;
        let range = 0;
        if (histF.length >= 10) {
          const idxVals = histF.map(h => h.indexTipDist);
          const midVals = histF.map(h => h.middleTipDist);
          range = (Math.max(...idxVals) - Math.min(...idxVals)) + (Math.max(...midVals) - Math.min(...midVals));
        }
        const flapping = range >= 0.3;
        score = flapping ? 86 : Math.max(15, Math.min(50, Math.round(20 + range * 60)));
        fingerMatch = flapping ? 86 : 38;
        motionMatch = flapping ? 88 : 28;
        feedback = flapping ? '✓ Tốt! Động tác vẫy ngón tay rõ ràng.' : 'Hãy vẫy/lật các ngón tay liên tục, giữ cổ tay tương đối yên.';
        break;
      }

      case 'LIFT_HELP': {
        // Nang tay cau cuu: chi dat khi co tay nang len >=0.08 (toa do anh) va ban tay mo. Nam dam tinh khong dat.
        const histL = this._motionHistory;
        let lift = 0;
        if (histL.length >= 10) {
          const firstL = histL[Math.max(0, histL.length - 30)];
          if (firstL) lift = firstL.wristY - wrist.y;
        }
        const openHand = indexTipDist > 1.1 && middleTipDist > 1.15 && pinkyTipDist > 0.95;
        const lifted = lift >= 0.08 && openHand;
        score = lifted ? 87 : Math.max(15, Math.min(55, Math.round(25 + Math.max(0, lift) * 200)));
        fingerMatch = openHand ? 80 : 40;
        motionMatch = lifted ? 86 : 30;
        feedback = lifted ? '✓ Tốt! Tay đã nâng lên đúng tư thế cầu cứu.' : 'Hãy xòe bàn tay và nâng cao lên trên để ra hiệu cầu cứu.';
        break;
      }

      default: {
        // Phase 2 honesty: type chua co rule da kiem chung thi KHONG tu cho diem dat.
        score = 35;
        fingerMatch = 35;
        wristMatch = 35;
        motionMatch = 35;
        feedback = 'Hệ thống chưa có bộ quy tắc đã kiểm chứng cho cử chỉ này — chưa xác nhận đạt.';
        break;
      }
    }

    score = Math.min(100, Math.max(0, Math.round(score)));

    // Kiểm tra ngưỡng đạt của bài học
    const passThreshold = lesson?.targetRule?.minScore || 80;
    const isCurrentlyPassing = score >= passThreshold;

    if (isCurrentlyPassing) {
      this.consecutivePassFrames++;
      if (this.consecutivePassFrames >= this.requiredPassFrames && !this.hasCelebrated) {
        this.hasCelebrated = true;
        HapticFeedback.trigger('success');
        if (this.onSuccess) {
          this.onSuccess(lesson, score);
        }
      }
    } else {
      // Phase 2: frame khong dat thi reset dem tu dau, khong tru dan de lach nguong
      this.consecutivePassFrames = 0;
    }

    const result = {
      score,
      isPassed: score >= passThreshold,
      feedback,
      consecutiveCount: this.consecutivePassFrames,
      breakdown: { fingerMatch, wristMatch, motionMatch }
    };

    if (this.onScoreUpdate) {
      this.onScoreUpdate(result);
    }

    return result;
  }
}
