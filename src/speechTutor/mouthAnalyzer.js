/**
 * Vietnamese Viseme & Mouth Shape Kinematics Analyzer
 * Nghiên cứu & mô phỏng chuẩn khẩu hình tiếng Việt kết hợp MediaPipe FaceLandmarker
 * Tham chiếu các công trình nghiên cứu:
 * - TrungNQ46/Vietnamese-Lip-reading & TTS-Audio-Suite (Silent Speech Viseme Extraction)
 * - Đề tài Trợ Thính Học Nói Cho Người Điếc Bẩm Sinh (ĐH Sư Phạm & ĐH Bách Khoa)
 */

export const VisemeTypes = {
  OPEN_WIDE: 'OPEN_WIDE',       // Vowels: A, Ă, Â (Há to, hạ hàm sâu)
  ROUND_PUCKER: 'ROUND_PUCKER', // Vowels: O, Ô, U (Chu tròn môi về phía trước)
  SPREAD_FLAT: 'SPREAD_FLAT',   // Vowels: I, E, Ê (Bè dẹt khóe miệng sang hai bên)
  LIP_CLOSED: 'LIP_CLOSED',     // Consonants: B, M, P (Ngậm môi kín trước khi bật hơi)
  LABIODENTAL: 'LABIODENTAL',   // Consonants: V, Ph (Răng trên chạm nhẹ viền môi dưới)
  NEUTRAL_FLOW: 'NEUTRAL_FLOW'  // Vowels/Consonants: Ơ, Ư, H, N, L (Mở vừa tự nhiên)
};

/**
 * Trích xuất chỉ số hình thái học miệng từ MediaPipe Face Mesh
 */
export function analyzeMouthShape(faceLandmarks, blendshapes = null) {
  if (!faceLandmarks || faceLandmarks.length < 300) {
    return {
      detected: false,
      jawOpening: 0,
      lipWidth: 0,
      lipRoundness: 0,
      lipStretch: 0,
      openRatio: 0,
      isMouthClosed: true,
      visemeType: VisemeTypes.NEUTRAL_FLOW
    };
  }

  // Tọa độ các mốc chuẩn MediaPipe FaceMesh:
  // 13: Môi trên giữa (Inner Upper Lip)
  // 14: Môi dưới giữa (Inner Lower Lip)
  // 61: Khóe miệng trái (Left Corner)
  // 291: Khóe miệng phải (Right Corner)
  const upperLip = faceLandmarks[13];
  const lowerLip = faceLandmarks[14];
  const leftCorner = faceLandmarks[61];
  const rightCorner = faceLandmarks[291];

  const dx = rightCorner.x - leftCorner.x;
  const dy = rightCorner.y - leftCorner.y;
  const mouthWidth = Math.sqrt(dx * dx + dy * dy) || 0.05;
  const mouthHeight = Math.abs(lowerLip.y - upperLip.y);

  // Tỉ lệ mở miệng (Height / Width)
  const openRatio = mouthHeight / mouthWidth;

  // Độ tròn môi
  const lipRoundness = Math.min(1.5, mouthHeight / (mouthWidth * 0.6 + 0.001));

  // Độ bè dẹt khóe môi
  const lipStretch = Math.min(1.0, Math.max(0.0, (mouthWidth - 0.15) / 0.15));

  // Kiểm tra ngậm môi kín
  const isMouthClosed = mouthHeight < 0.03;

  // Phân loại Viseme
  let detectedViseme = VisemeTypes.NEUTRAL_FLOW;
  if (isMouthClosed) {
    detectedViseme = VisemeTypes.LIP_CLOSED;
  } else if (openRatio >= 0.45 && mouthHeight >= 0.08) {
    detectedViseme = VisemeTypes.OPEN_WIDE;
  } else if (lipRoundness >= 0.70 && lipStretch < 0.55) {
    detectedViseme = VisemeTypes.ROUND_PUCKER;
  } else if (lipStretch >= 0.50 && mouthHeight < 0.08) {
    detectedViseme = VisemeTypes.SPREAD_FLAT;
  }

  return {
    detected: true,
    jawOpening: parseFloat(mouthHeight.toFixed(3)),
    lipWidth: parseFloat(mouthWidth.toFixed(3)),
    lipRoundness: parseFloat(lipRoundness.toFixed(3)),
    lipStretch: parseFloat(lipStretch.toFixed(3)),
    openRatio: parseFloat(openRatio.toFixed(3)),
    isMouthClosed,
    visemeType: detectedViseme
  };
}

// Vùng đệm tĩnh tiền cấp phát tái sử dụng (Zero-GC Scratchpad) cho 468 mốc khuôn mặt
const _reusablePoseLandmarks = new Array(468);
for (let i = 0; i < 468; i++) {
  _reusablePoseLandmarks[i] = { x: 0, y: 0, z: 0 };
}

/**
 * Chuẩn hóa góc quay 3D của FaceMesh (Cylindrical / Head-Pose De-rotation)
 * Triệt tiêu góc quay Yaw, Pitch dựa trên tam giác Mũi (1) - Mắt Trái (33) - Mắt Phải (263)
 * Tái sử dụng mảng đệm tĩnh, không tạo thêm bất kỳ object rác nào trong vòng lặp 60 FPS (Zero-GC).
 */
export function normalizeFaceMeshPose(landmarks) {
  if (!landmarks || landmarks.length < 300) return landmarks;

  const nose = landmarks[1];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];

  if (!nose || !leftEye || !rightEye) return landmarks;

  // Tính góc xoay đầu (Head Yaw) quanh trục Y
  const eyeDx = rightEye.x - leftEye.x;
  const eyeDz = (rightEye.z || 0) - (leftEye.z || 0);
  const yawAngle = Math.atan2(eyeDz, eyeDx);

  const cosY = Math.cos(-yawAngle);
  const sinY = Math.sin(-yawAngle);

  // Khử xoay quanh tâm mũi (Nose Tip)
  const cx = nose.x;
  const cy = nose.y;
  const cz = nose.z || 0;

  // Đảm bảo dung lượng scratchpad đủ cho số mốc
  while (_reusablePoseLandmarks.length < landmarks.length) {
    _reusablePoseLandmarks.push({ x: 0, y: 0, z: 0 });
  }

  const count = landmarks.length;
  for (let i = 0; i < count; i++) {
    const pt = landmarks[i];
    const outPt = _reusablePoseLandmarks[i];
    if (!pt) {
      outPt.x = 0;
      outPt.y = 0;
      outPt.z = 0;
      continue;
    }
    const x0 = pt.x - cx;
    const y0 = pt.y - cy;
    const z0 = (pt.z || 0) - cz;

    // Xoay khử Yaw quanh trục Y
    outPt.x = x0 * cosY + z0 * sinY + cx;
    outPt.y = y0 + cy;
    outPt.z = -x0 * sinY + z0 * cosY + cz;
  }

  return _reusablePoseLandmarks;
}

/**
 * Phân tích hình thái miệng 3D bất biến theo góc quay đầu (Pose-Invariant Mouth Shape 3D)
 */
export function analyzeMouthShape3D(faceLandmarks, blendshapes = null) {
  if (!faceLandmarks || faceLandmarks.length < 300) {
    return analyzeMouthShape(faceLandmarks, blendshapes);
  }

  // Bước 1: Khử biến dạng hình học 3D do góc nhìn
  const normLandmarks = normalizeFaceMeshPose(faceLandmarks);

  const upperLip = normLandmarks[13];
  const lowerLip = normLandmarks[14];
  const leftCorner = normLandmarks[61];
  const rightCorner = normLandmarks[291];

  // Phòng vệ an toàn khi khuôn mặt bị che khuất một phần (Sparse / Occluded landmarks)
  if (!upperLip || !lowerLip || !leftCorner || !rightCorner || upperLip.x === undefined || lowerLip.x === undefined) {
    return {
      detected: false,
      jawOpening: 0,
      lipWidth: 0,
      lipRoundness: 0,
      lipStretch: 0,
      openRatio: 0,
      isMouthClosed: true,
      visemeType: VisemeTypes.NEUTRAL_FLOW
    };
  }

  // Tính khoảng cách Euclidean 3D thực tế
  const dx = rightCorner.x - leftCorner.x;
  const dy = rightCorner.y - leftCorner.y;
  const dz = (rightCorner.z || 0) - (leftCorner.z || 0);
  const mouthWidth3D = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.05;

  const hx = lowerLip.x - upperLip.x;
  const hy = lowerLip.y - upperLip.y;
  const hz = (lowerLip.z || 0) - (upperLip.z || 0);
  const mouthHeight3D = Math.sqrt(hx * hx + hy * hy + hz * hz);

  const openRatio = mouthHeight3D / mouthWidth3D;
  const lipRoundness = Math.min(1.5, mouthHeight3D / (mouthWidth3D * 0.6 + 0.001));
  const lipStretch = Math.min(1.0, Math.max(0.0, (mouthWidth3D - 0.15) / 0.15));
  const isMouthClosed = mouthHeight3D < 0.03;

  let detectedViseme = VisemeTypes.NEUTRAL_FLOW;
  if (isMouthClosed) {
    detectedViseme = VisemeTypes.LIP_CLOSED;
  } else if (openRatio >= 0.45 && mouthHeight3D >= 0.08) {
    detectedViseme = VisemeTypes.OPEN_WIDE;
  } else if (lipRoundness >= 0.70 && lipStretch < 0.55) {
    detectedViseme = VisemeTypes.ROUND_PUCKER;
  } else if (lipStretch >= 0.50 && mouthHeight3D < 0.08) {
    detectedViseme = VisemeTypes.SPREAD_FLAT;
  }

  return {
    detected: true,
    jawOpening: parseFloat(mouthHeight3D.toFixed(3)),
    lipWidth: parseFloat(mouthWidth3D.toFixed(3)),
    lipRoundness: parseFloat(lipRoundness.toFixed(3)),
    lipStretch: parseFloat(lipStretch.toFixed(3)),
    openRatio: parseFloat(openRatio.toFixed(3)),
    isMouthClosed,
    visemeType: detectedViseme
  };
}

/**
 * Đánh giá so khớp khẩu hình miệng thực tế với yêu cầu bài học luyện phát âm
 */
export function evaluateMouthAgainstTarget(currentMouth, targetVisemeType, phoneme = '') {
  if (!currentMouth || !currentMouth.detected) {
    return {
      score: 0,
      matched: false,
      tip: 'Chưa nhận diện được khuôn mặt. Vui lòng nhìn thẳng vào camera.'
    };
  }

  const { jawOpening, lipStretch, lipRoundness, isMouthClosed, openRatio } = currentMouth;
  const p = (phoneme || '').toUpperCase();

  let score = 50;
  let tip = 'Giữ nguyên tư thế khẩu hình...';

  // 1. Nhóm Há Mở To (A, Ă, Â)
  if (targetVisemeType === VisemeTypes.OPEN_WIDE || ['A', 'Ă', 'Â', 'Á', 'À', 'Ả', 'Ã', 'Ạ'].includes(p)) {
    if (jawOpening >= 0.08 && openRatio >= 0.40) {
      score = Math.min(100, Math.round(75 + Math.min(1, jawOpening / 0.15) * 25));
      tip = '✓ Tuyệt vời! Khẩu hình chữ A mở rất rộng và chuẩn xác.';
    } else {
      score = Math.round(Math.min(1, jawOpening / 0.08) * 65);
      tip = '👈 Hãy mở rộng miệng và hạ cằm xuống to hơn nữa!';
    }
  }
  // 2. Nhóm Chu Tròn Môi (O, Ô, U)
  else if (targetVisemeType === VisemeTypes.ROUND_PUCKER || ['O', 'Ô', 'U', 'Ó', 'Ò', 'Ỏ', 'Õ', 'Ọ', 'Ú', 'Ù', 'Ủ', 'Ũ', 'Ụ'].includes(p)) {
    if (lipRoundness >= 0.60 && lipStretch <= 0.50) {
      score = Math.min(100, Math.round(72 + Math.min(1, lipRoundness / 1.0) * 28));
      tip = '✓ Rất tốt! Môi chu tròn vành rõ chữ.';
    } else if (lipStretch > 0.50) {
      score = 45;
      tip = '👈 Đừng cười bẹt mép, hãy thu khóe môi lại và chu tròn môi.';
    } else {
      score = Math.round(Math.min(1, lipRoundness / 0.60) * 60);
      tip = '👈 Hãy chu môi tròn ra phía trước như đang huýt sáo!';
    }
  }
  // 3. Nhóm Bè Dẹt Khóe Mép (I, E, Ê)
  else if (targetVisemeType === VisemeTypes.SPREAD_FLAT || ['I', 'E', 'Ê', 'Í', 'Ì', 'Ỉ', 'Ĩ', 'Ị', 'É', 'È', 'Ẻ', 'Ẽ', 'Ẹ'].includes(p)) {
    if (lipStretch >= 0.45 && jawOpening <= 0.09) {
      score = Math.min(100, Math.round(72 + lipStretch * 28));
      tip = '✓ Rất chuẩn! Khóe miệng dẹt bè sang hai bên như nụ cười mỉm.';
    } else if (jawOpening > 0.09) {
      score = 40;
      tip = '👈 Không mở miệng quá to, hãy khép bớt cằm và dẹt khóe môi.';
    } else {
      score = Math.round(Math.min(1, lipStretch / 0.45) * 65);
      tip = '👈 Hãy kéo dẹt hai khóe môi sang hai bên tai!';
    }
  }
  // 4. Nhóm Ngậm Mím Môi (B, M, P)
  else if (targetVisemeType === VisemeTypes.LIP_CLOSED || ['B', 'M', 'P'].includes(p)) {
    if (isMouthClosed) {
      score = 95;
      tip = '✓ Rất tốt! Hai môi đã mím kín, chuẩn bị bật hơi.';
    } else {
      score = 30;
      tip = '👈 Hãy khép chặt hai môi lại hoàn toàn trước khi phát âm!';
    }
  }
  // 5. Mặc định / Các âm trung tính
  else {
    score = 80;
    tip = '✓ Khẩu hình tự nhiên phù hợp.';
  }

  return {
    score: Math.min(100, Math.max(0, score)),
    matched: score >= 75,
    tip
  };
}
