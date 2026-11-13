/**
 * AI Pronunciation Scorer - Chấm Điểm Phát Âm Tiếng Việt
 * So sánh đồng thời khẩu hình miệng (Mouth Kinematics) và cao độ âm thanh F0 (YIN Pitch Detector)
 * Chấm điểm trên thang 100 và đưa ra lời khuyên sửa phát âm thời gian thực.
 */

// Bảng tiêu chuẩn phát âm nguyên âm tiếng Việt (Đầy đủ 11 nguyên âm đơn + 3 nguyên âm đôi)
export const VOWEL_BENCHMARKS = {
  'A': {
    name: 'Nguyên âm A',
    targetRatio: [0.35, 0.70],
    targetRoundness: [0.40, 0.75],
    minPitchHz: 100,
    maxPitchHz: 320,
    instruction: 'Mở rộng miệng tự nhiên theo chiều dọc, thả lỏng môi.'
  },
  'Ă': {
    name: 'Nguyên âm Ă',
    targetRatio: [0.30, 0.65],
    targetRoundness: [0.40, 0.70],
    minPitchHz: 120,
    maxPitchHz: 350,
    instruction: 'Há miệng nhanh, ngắt âm dứt khoát.'
  },
  'Â': {
    name: 'Nguyên âm Â',
    targetRatio: [0.20, 0.45],
    targetRoundness: [0.35, 0.65],
    minPitchHz: 110,
    maxPitchHz: 330,
    instruction: 'Miệng mở vừa phải, âm phát gọn ở họng.'
  },
  'O': {
    name: 'Nguyên âm O',
    targetRatio: [0.25, 0.50],
    targetRoundness: [0.70, 1.20],
    minPitchHz: 100,
    maxPitchHz: 300,
    instruction: 'Tròn môi, chúm môi lại thành hình tròn rõ rệt.'
  },
  'Ô': {
    name: 'Nguyên âm Ô',
    targetRatio: [0.20, 0.45],
    targetRoundness: [0.75, 1.25],
    minPitchHz: 100,
    maxPitchHz: 310,
    instruction: 'Chúm tròn môi vừa phải, lưỡi hạ thấp.'
  },
  'Ơ': {
    name: 'Nguyên âm Ơ',
    targetRatio: [0.22, 0.42],
    targetRoundness: [0.30, 0.60],
    minPitchHz: 110,
    maxPitchHz: 320,
    instruction: 'Môi mở tự nhiên không tròn, thả lỏng hàm.'
  },
  'U': {
    name: 'Nguyên âm U',
    targetRatio: [0.12, 0.35],
    targetRoundness: [0.80, 1.35],
    minPitchHz: 110,
    maxPitchHz: 320,
    instruction: 'Thu hẹp khóe miệng tối đa, đưa môi về phía trước.'
  },
  'Ư': {
    name: 'Nguyên âm Ư',
    targetRatio: [0.10, 0.28],
    targetRoundness: [0.20, 0.45],
    minPitchHz: 130,
    maxPitchHz: 350,
    instruction: 'Nhe răng nhẹ, kéo khóe môi sang hai bên, không chúm môi.'
  },
  'E': {
    name: 'Nguyên âm E',
    targetRatio: [0.18, 0.38],
    targetRoundness: [0.25, 0.55],
    minPitchHz: 120,
    maxPitchHz: 340,
    instruction: 'Miệng mở vừa phải, kéo khóe môi hơi dẹt sang hai bên.'
  },
  'Ê': {
    name: 'Nguyên âm Ê',
    targetRatio: [0.15, 0.32],
    targetRoundness: [0.20, 0.45],
    minPitchHz: 130,
    maxPitchHz: 350,
    instruction: 'Kéo khóe miệng dẹt sang hai bên, lưỡi đưa về trước.'
  },
  'I': {
    name: 'Nguyên âm I / Y',
    targetRatio: [0.08, 0.22],
    targetRoundness: [0.15, 0.40],
    minPitchHz: 140,
    maxPitchHz: 360,
    instruction: 'Kéo căng hai khóe môi sang hai bên như đang cười nhẹ, hàm gần khép.'
  },
  'IA': {
    name: 'Nguyên âm đôi IA / YÊ',
    targetRatio: [0.12, 0.45],
    targetRoundness: [0.20, 0.60],
    minPitchHz: 130,
    maxPitchHz: 360,
    instruction: 'Chuyển mượt từ khẩu hình I (dẹt môi) sang A (há rộng).'
  },
  'UA': {
    name: 'Nguyên âm đôi UA',
    targetRatio: [0.15, 0.50],
    targetRoundness: [0.45, 1.10],
    minPitchHz: 110,
    maxPitchHz: 330,
    instruction: 'Chuyển mượt từ khẩu hình U (tròn môi) sang A (há rộng).'
  },
  'ƯA': {
    name: 'Nguyên âm đôi ƯA',
    targetRatio: [0.12, 0.48],
    targetRoundness: [0.25, 0.65],
    minPitchHz: 120,
    maxPitchHz: 340,
    instruction: 'Chuyển mượt từ khẩu hình Ư (dẹt môi) sang A (há rộng).'
  }
};

export class PronunciationScorer {
  /**
   * Chấm điểm phát âm dựa trên khẩu hình và âm thanh
   */
  static evaluate(vowelKey, mouthData, audioData) {
    const target = VOWEL_BENCHMARKS[vowelKey] || VOWEL_BENCHMARKS['A'];
    if (!mouthData || !mouthData.detected) {
      return {
        score: 0,
        mouthScore: 0,
        pitchScore: 0,
        feedback: 'Hãy hướng camera vào gương mặt để nhận diện khẩu hình',
        status: 'no_face'
      };
    }

    const { openRatio, lipRoundness } = mouthData;
    const { pitchHz = 0, volumeDb = -60 } = audioData || {};

    // 1. Chấm điểm khẩu hình miệng (50 điểm)
    let mouthScore = 0;
    let mouthAdvice = '';

    const [minRatio, maxRatio] = target.targetRatio;
    const [minRound, maxRound] = target.targetRoundness;

    // Đánh giá độ mở miệng
    if (openRatio < minRatio) {
      mouthScore += 15;
      mouthAdvice = 'Cần mở miệng to hơn một chút.';
    } else if (openRatio > maxRatio) {
      mouthScore += 15;
      mouthAdvice = 'Miệng đang mở quá rộng, hãy khép bớt lại.';
    } else {
      mouthScore += 25; // Chuẩn độ mở
    }

    // Đánh giá độ tròn môi
    if (lipRoundness < minRound) {
      mouthScore += 10;
      mouthAdvice += ' Hãy chúm môi tròn hơn.';
    } else if (lipRoundness > maxRound) {
      mouthScore += 10;
      mouthAdvice += ' Thả lỏng môi sang hai bên.';
    } else {
      mouthScore += 25; // Chuẩn độ tròn
    }

    // 2. Chấm điểm âm thanh & cao độ (50 điểm)
    let pitchScore = 0;
    let voiceAdvice = '';

    const hasVoice = volumeDb > -45 && pitchHz > 60;
    if (!hasVoice) {
      pitchScore = 10;
      voiceAdvice = 'Hãy phát âm to và rõ ràng hơn vào micro.';
    } else {
      if (pitchHz >= target.minPitchHz && pitchHz <= target.maxPitchHz) {
        pitchScore = 50; // Cao độ hoàn hảo
      } else if (pitchHz < target.minPitchHz) {
        pitchScore = 35;
        voiceAdvice = 'Giọng hơi trầm, thử nâng cao độ giọng lên.';
      } else {
        pitchScore = 35;
        voiceAdvice = 'Giọng hơi cao, hãy thả lỏng dây thanh quản.';
      }
    }

    const totalScore = Math.min(100, Math.round(mouthScore + pitchScore));

    let overallFeedback = 'Xuất sắc! Khẩu hình và âm thanh rất chuẩn.';
    let status = 'excellent';
    if (totalScore < 60) {
      overallFeedback = mouthAdvice || voiceAdvice || 'Cần điều chỉnh thêm.';
      status = 'needs_work';
    } else if (totalScore < 85) {
      overallFeedback = mouthAdvice || voiceAdvice || 'Khá tốt! Cố gắng giữ nhịp.';
      status = 'good';
    }

    return {
      score: totalScore,
      mouthScore,
      pitchScore,
      pitchHz: Math.round(pitchHz),
      volumeDb: Math.round(volumeDb),
      feedback: overallFeedback,
      status,
      benchmark: target
    };
  }
}

/**
 * 6 Thanh điệu tiếng Việt chuẩn hóa (Ý tưởng 22)
 * Normalized Pitch Contours relative to onset pitch F0 = 1.0
 */
export const VIETNAMESE_TONES = {
  ngang: {
    key: 'ngang',
    name: 'Thanh Ngang',
    symbol: '—',
    contour: [1.0, 1.0, 1.0, 1.0, 1.0],
    description: 'Giữ đều cao độ ngang bằng, không lên không xuống.',
    example: 'Ba, đi, ăn, cơm'
  },
  huyen: {
    key: 'huyen',
    name: 'Thanh Huyền',
    symbol: '`',
    contour: [1.0, 0.95, 0.90, 0.85, 0.80],
    description: 'Hạ nhẹ giọng xuống dần từ đầu đến cuối.',
    example: 'Bà, về, nhìn, lòng'
  },
  sac: {
    key: 'sac',
    name: 'Thanh Sắc',
    symbol: '´',
    contour: [1.0, 1.08, 1.18, 1.28, 1.36],
    description: 'Nâng giọng cao dần lên rõ rệt.',
    example: 'Bá, có, thấy, khát'
  },
  hoi: {
    key: 'hoi',
    name: 'Thanh Hỏi',
    symbol: '?',
    contour: [1.0, 0.88, 0.82, 0.95, 1.10],
    description: 'Hạ giọng xuống trầm rồi bật nhẹ lên cao.',
    example: 'Bả, khỏe, mở, hỏi'
  },
  nga: {
    key: 'nga',
    name: 'Thanh Ngã',
    symbol: '~',
    contour: [1.05, 1.15, 1.06, 1.26, 1.40],
    description: 'Lên cao, nghẹn nhẹ ở cổ họng rồi vút lên tiếp.',
    example: 'Bã, đã, nghĩ, sữa'
  },
  nang: {
    key: 'nang',
    name: 'Thanh Nặng',
    symbol: '.',
    contour: [0.98, 0.85, 0.75, 0.70, 0.65],
    description: 'Nhấn mạnh xuống giọng trầm và ngắt dứt khoát.',
    example: 'Bạ, mẹ, vẹt, mệt'
  }
};

export class ToneScorer {
  /**
   * Chấm điểm quỹ đạo cao độ (Pitch Trajectory) so với 6 thanh điệu tiếng Việt
   * @param {Array<number>} pitchSequence - Chuỗi F0 ghi nhận theo thời gian (Hz)
   * @param {string} targetToneKey - 'ngang' | 'huyen' | 'sac' | 'hoi' | 'nga' | 'nang'
   * @param {number} basePitch - Tần số cơ sở của người nói (mặc định ~180Hz)
   */
  static scoreToneTrajectory(pitchSequence = [], targetToneKey = 'ngang', basePitch = 180) {
    const tone = VIETNAMESE_TONES[targetToneKey] || VIETNAMESE_TONES.ngang;
    const validPitches = pitchSequence.filter(p => typeof p === 'number' && p > 50 && p < 650);

    if (validPitches.length < 3) {
      return {
        score: 0,
        status: 'no_voice',
        toneName: tone.name,
        targetContour: tone.contour,
        detectedContour: [],
        advice: 'Chưa thu đủ âm thanh giọng nói. Hãy phát âm to và kéo dài hơn một chút.'
      };
    }

    // Nội suy chuỗi cao độ về 5 điểm phân đoạn đồng đều
    const K = tone.contour.length;
    const resampled = [];
    for (let k = 0; k < K; k++) {
      const idx = Math.min(validPitches.length - 1, Math.round((k / (K - 1)) * (validPitches.length - 1)));
      resampled.push(validPitches[idx]);
    }

    // Chuẩn hóa theo âm khởi đầu onset F0
    const onsetF0 = resampled[0] || basePitch;
    const userContour = resampled.map(p => Number((p / onsetF0).toFixed(3)));

    // 1. Tính sai số tuyệt đối trung bình so với đường cong mẫu
    let totalDiff = 0;
    for (let i = 0; i < K; i++) {
      totalDiff += Math.abs(userContour[i] - tone.contour[i]);
    }
    const meanDiff = totalDiff / K;

    // 2. Kiểm tra hướng dốc (Trend / Slope Alignment)
    const userDelta = userContour[K - 1] - userContour[0];
    const targetDelta = tone.contour[K - 1] - tone.contour[0];

    let trendPenalty = 0;
    // Nếu thanh điệu yêu cầu tăng mà người phát âm bị giảm (hoặc ngược lại)
    if (Math.abs(targetDelta) > 0.12) {
      if (Math.sign(userDelta) !== Math.sign(targetDelta)) {
        trendPenalty = 35; // Phạt nặng nếu đi ngược chiều thanh điệu
      }
    }

    // 3. Tính điểm cuối cùng
    const rawScore = 100 - (meanDiff * 140) - trendPenalty;
    const score = Math.max(0, Math.min(100, Math.round(rawScore)));

    let status = 'excellent';
    let advice = `Rất tốt! Bạn đã phát âm đúng ngữ điệu của ${tone.name}.`;

    if (score < 60) {
      status = 'needs_work';
      if (trendPenalty > 0) {
        advice = targetDelta > 0 
          ? `Cần nâng cao độ giọng lên về cuối từ (đang bị hạ giọng). ${tone.description}`
          : `Cần hạ thấp giọng xuống dần (đang bị lên giọng). ${tone.description}`;
      } else {
        advice = `Cao độ chưa khớp với ${tone.name}. ${tone.description}`;
      }
    } else if (score < 80) {
      status = 'good';
      advice = `Khá chuẩn! Chú ý giữ độ cong cao độ mượt mà hơn. ${tone.description}`;
    }

    return {
      score,
      status,
      toneKey: tone.key,
      toneName: tone.name,
      targetContour: tone.contour,
      detectedContour: userContour,
      advice
    };
  }
}

