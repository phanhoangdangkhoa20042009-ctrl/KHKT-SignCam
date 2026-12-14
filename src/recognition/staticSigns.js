/**
 * Static Sign Heuristic Detector: Nhận diện các ký hiệu tĩnh bằng hình học
 * Hoạt động tức thì không cần phân tích chuỗi chuyển động DTW:
 * - OK / Tuyệt vời (tuyet_voi)
 * - Đồng ý / Thumbs Up (dong_y)
 * - Không đồng ý / Thumbs Down (khong_dong_y)
 * - Tôi yêu bạn / I Love You (yeu_thuong)
 * - Chiến thắng / Victory (chien_thang)
 * - Hãy gọi cho tôi / Call Me (goi_cho_toi)
 * - Xin chú ý / Chỉ lên (chu_y)
 * Hỗ trợ nhận diện chính xác cho cả bàn tay TRÁI và bàn tay PHẢI.
 */

import { dist3D } from './features/geometry.js';

export function detectStaticSign(handPoints) {
  if (!handPoints || handPoints.length < 21) return null;

  const wrist = handPoints[0];
  const palmScale = dist3D(wrist, handPoints[9]) || 0.1;

  const thumbTipDist = dist3D(handPoints[4], wrist) / palmScale;
  const indexTipDist = dist3D(handPoints[8], wrist) / palmScale;
  const middleTipDist = dist3D(handPoints[12], wrist) / palmScale;
  const ringTipDist = dist3D(handPoints[16], wrist) / palmScale;
  const pinkyTipDist = dist3D(handPoints[20], wrist) / palmScale;

  // Khoảng cách giữa các đầu ngón
  const thumbIndexDist = dist3D(handPoints[4], handPoints[8]) / palmScale;
  const indexMiddleDist = dist3D(handPoints[8], handPoints[12]) / palmScale;

  // 0. Open Hand / Xin chào: Bàn tay giơ cao, các ngón tay hướng lên trên và xòe thẳng (tư thế vẫy chào)
  // Chuẩn hóa ngưỡng độ cao ngón tay theo palmScale để bất biến khoảng cách camera
  const isUpright = handPoints[12].y < wrist.y - 0.9 * palmScale && handPoints[8].y < wrist.y - 0.75 * palmScale;
  const isElevated = wrist.y < 0.78; // Không nằm ở đáy màn hình
  if (isUpright && isElevated && thumbTipDist > 0.95 && indexTipDist > 1.15 && middleTipDist > 1.20 && ringTipDist > 1.10 && pinkyTipDist > 0.95 && thumbIndexDist > 0.45) {
    return {
      label: 'chao_ban',
      rule: 'Open_Hand',
      alias: 'chao_ban',
      title: 'Xin chào',
      spokenVi: 'Xin chào bạn',
      spokenEn: 'Hello, nice to meet you',
      confidence: 0.93,
      icon: '👋'
    };
  }

  // 1. OK Sign / Tuyệt vời: Ngón cái và ngón trỏ chạm nhau tạo vòng tròn, 3 ngón còn lại xòe thẳng
  if (thumbIndexDist < 0.45 && middleTipDist > 1.15 && ringTipDist > 1.05 && pinkyTipDist > 0.95) {
    return {
      label: 'tuyet_voi',
      rule: 'OK',
      alias: 'OK',
      title: 'Tuyệt vời / OK',
      spokenVi: 'Tuyệt vời, rất tốt',
      spokenEn: 'Great, very good',
      confidence: 0.94,
      icon: '👌'
    };
  }

  // 2. Thumbs Up / Đồng ý: Ngón cái giơ lên cao hẳn trên nắm tay (tránh nhầm với chữ A đặt ngón cái ngang cạnh ngón trỏ)
  const isThumbHigher = handPoints[4].y < handPoints[3].y
    && handPoints[4].y < handPoints[2].y
    && handPoints[4].y < handPoints[5].y - 0.35 * palmScale;
  const areFingersFolded = indexTipDist < 1.15 && middleTipDist < 1.15 && ringTipDist < 1.15 && pinkyTipDist < 1.15;
  if (isThumbHigher && thumbTipDist > 1.05 && areFingersFolded) {
    return {
      label: 'dong_y',
      rule: 'Thumb_Up',
      alias: 'Thumb_Up',
      title: 'Đồng ý',
      spokenVi: 'Tôi đồng ý',
      spokenEn: 'I agree',
      confidence: 0.92,
      icon: '👍'
    };
  }

  // 3. Thumbs Down / Không đồng ý: Ngón cái chúc xuống dưới, 4 ngón còn lại nắm chặt
  const isThumbLower = handPoints[4].y > handPoints[3].y && handPoints[4].y > handPoints[2].y;
  if (isThumbLower && thumbTipDist > 1.05 && areFingersFolded) {
    return {
      label: 'khong_dong_y',
      rule: 'Thumb_Down',
      alias: 'Thumb_Down',
      title: 'Không đồng ý',
      spokenVi: 'Tôi không đồng ý',
      spokenEn: 'I disagree',
      confidence: 0.91,
      icon: '👎'
    };
  }

  // 4. I Love You (ILY): Ngón cái, ngón trỏ, ngón út mở; ngón giữa và ngón áp út gập
  if (thumbTipDist > 1.0 && indexTipDist > 1.15 && pinkyTipDist > 1.05 && middleTipDist < 1.05 && ringTipDist < 1.05) {
    return {
      label: 'yeu_thuong',
      rule: 'ILoveYou',
      alias: 'ILoveYou',
      title: 'Tôi yêu bạn (I Love You)',
      spokenVi: 'Tôi yêu quý các bạn rất nhiều',
      spokenEn: 'I love you so much',
      confidence: 0.93,
      icon: '🤟'
    };
  }

  // 5. Call Me: Ngón cái và ngón út mở rộng, 3 ngón giữa gập sát lòng bàn tay
  if (thumbTipDist > 1.05 && pinkyTipDist > 1.05 && indexTipDist < 1.0 && middleTipDist < 1.0 && ringTipDist < 1.0) {
    return {
      label: 'goi_cho_toi',
      rule: 'Call_Me',
      alias: 'Call_Me',
      title: 'Hãy gọi cho tôi',
      spokenVi: 'Hãy gọi điện thoại cho tôi nhé',
      spokenEn: 'Please give me a call',
      confidence: 0.91,
      icon: '🤙'
    };
  }

  // 6. Victory / Peace (Chữ V): Ngón trỏ và ngón giữa giơ thẳng xòe chữ V, các ngón còn lại gập
  if (indexTipDist > 1.15 && middleTipDist > 1.15 && ringTipDist < 1.05 && pinkyTipDist < 1.05 && indexMiddleDist > 0.28) {
    return {
      label: 'chien_thang',
      rule: 'Victory',
      alias: 'Victory',
      title: 'Chiến thắng (Chữ V)',
      spokenVi: 'Chiến thắng và hòa bình',
      spokenEn: 'Peace and victory',
      confidence: 0.92,
      icon: '✌️'
    };
  }

  // 7. Pointing Up: Chỉ có ngón trỏ giơ cao, các ngón còn lại khép
  if (indexTipDist > 1.15 && middleTipDist < 1.05 && ringTipDist < 1.05 && pinkyTipDist < 1.05 && thumbTipDist < 1.05) {
    return {
      label: 'chu_y',
      rule: 'Pointing_Up',
      alias: 'Pointing_Up',
      title: 'Xin chú ý / Chỉ lên',
      spokenVi: 'Xin mọi người hãy chú ý',
      spokenEn: 'Attention please',
      confidence: 0.90,
      icon: '☝️'
    };
  }

  return null;
}

/**
 * Task 3.3 (Ý tưởng 13): Bộ đệm chống dội đánh vần ngón tay (Fingerspelling Debounce Engine)
 * - State Stability Trigger: Giữ nguyên hình thái bàn tay >= stabilityWindowMs (mặc định 120ms) mới ghi nhận.
 * - Transition Gap: Nhận diện khoảng dịch chuyển ngón tay hoặc cử động giữa 2 ký tự trùng nhau để cho phép gõ từ có chữ cái kép.
 */
export class FingerspellingDebouncer {
  constructor(options = {}) {
    this.stabilityWindowMs = options.stabilityWindowMs || 120;
    this.duplicateCooldownMs = options.duplicateCooldownMs || 400;
    this.transitionGapThreshold = options.transitionGapThreshold || 0.08;

    this.currentCandidate = null;
    this.candidateStartTime = 0;
    this.lastEmittedLetter = null;
    this.lastEmittedTime = 0;
    this.transitionDetected = false;
  }

  process(letter, timestamp = performance.now(), handMovement = 0) {
    if (!letter) {
      this.currentCandidate = null;
      this.candidateStartTime = 0;
      this.transitionDetected = true;
      return null;
    }

    if (handMovement > this.transitionGapThreshold) {
      this.transitionDetected = true;
      this.candidateStartTime = timestamp;
      return null;
    }

    if (letter !== this.currentCandidate) {
      this.currentCandidate = letter;
      this.candidateStartTime = timestamp;
      return null;
    }

    const stableDuration = timestamp - this.candidateStartTime;
    if (stableDuration >= this.stabilityWindowMs) {
      const elapsedSinceLast = timestamp - this.lastEmittedTime;

      if (letter === this.lastEmittedLetter) {
        if (!this.transitionDetected && elapsedSinceLast < this.duplicateCooldownMs) {
          return null;
        }
      }

      this.lastEmittedLetter = letter;
      this.lastEmittedTime = timestamp;
      this.transitionDetected = false;
      this.candidateStartTime = timestamp;

      return {
        letter,
        timestamp,
        duration: stableDuration
      };
    }

    return null;
  }

  reset() {
    this.currentCandidate = null;
    this.candidateStartTime = 0;
    this.lastEmittedLetter = null;
    this.lastEmittedTime = 0;
    this.transitionDetected = false;
  }
}

