/**
 * Facial Action Units (FAU / FACS) Extractor for VSL Non-Manual Markers
 * 
 * Trích xuất 10 chỉ số Action Units (FACS) và 3 góc Euler của đầu từ MediaPipe FaceMesh (468/478 mốc).
 * Phục vụ nhận diện Ngữ pháp Phi thủ thế (Non-Manual Grammatical Markers) trong Ngôn ngữ Ký hiệu Việt Nam:
 * - AU1: Inner Brow Raiser (Nâng lông mày trong)
 * - AU2: Outer Brow Raiser (Nâng lông mày ngoài)
 * - AU4: Brow Lowerer / Corrugator (Cau mày / Kéo 2 đầu lông mày lại gần)
 * - AU5_L / AU5_R: Upper Lid Raiser (Mở to mi mắt trái / phải)
 * - AU12_L / AU12_R: Lip Corner Puller (Kéo khóe miệng sang bên - cười)
 * - AU15_L / AU15_R: Lip Corner Depressor (Cụp khóe miệng xuống - bĩu môi / biểu cảm phủ định)
 * - AU25: Lips Part / Jaw Drop (Hạ hàm / mở miệng)
 * - Head Euler: Pitch, Yaw, Roll
 * 
 * Thiết kế Zero-GC: Tái sử dụng Float32Array scratchpad, không sinh rác trong hot-path 60 FPS.
 * Chuẩn hóa tỷ lệ: Toàn bộ khoảng cách được chia cho Khoảng cách Đồng tử liên mắt (Inter-Pupillary Distance - IPD).
 */

export const FAU_VECTOR_DIM = 14;

export const FAU_INDICES = {
  AU1_INNER_BROW_RAISE: 0,
  AU2_OUTER_BROW_RAISE: 1,
  AU4_BROW_LOWERER: 2,
  AU5_LID_OPEN_LEFT: 3,
  AU5_LID_OPEN_RIGHT: 4,
  AU12_SMILE_LEFT: 5,
  AU12_SMILE_RIGHT: 6,
  AU15_FROWN_LEFT: 7,
  AU15_FROWN_RIGHT: 8,
  AU25_JAW_OPEN: 9,
  HEAD_PITCH: 10,
  HEAD_YAW: 11,
  HEAD_ROLL: 12,
  IPD: 13
};

// Scratchpad tiền cấp phát cho hot-path (Zero-GC)
const _defaultFauVector = new Float32Array(FAU_VECTOR_DIM);

/**
 * Trích xuất vector Facial Action Units từ MediaPipe FaceMesh 3D landmarks
 * @param {Array<{x: number, y: number, z: number}>} landmarks - Mảng 468 mốc FaceMesh
 * @param {Float32Array} [outVector] - Vector đầu ra tùy chọn để Zero-GC
 * @returns {Float32Array} Vector 14 chiều chứa các chỉ số AU và góc đầu
 */
export function extractFacialActionUnits(landmarks, outVector = null) {
  const vec = outVector || _defaultFauVector;
  vec.fill(0);

  if (!landmarks || landmarks.length < 300) {
    return vec;
  }

  // Tọa độ các mốc chuẩn MediaPipe FaceMesh:
  // Mắt trái: 33 (khóe ngoài), 133 (khóe trong), 159 (mi trên), 145 (mi dưới)
  // Mắt phải: 263 (khóe ngoài), 362 (khóe trong), 386 (mi trên), 374 (mi dưới)
  // Lông mày trái: 55 (đầu trong), 70 (đuôi ngoài), 107 (giữa)
  // Lông mày phải: 285 (đầu trong), 300 (đuôi ngoài), 336 (giữa)
  // Sống mũi / Glabella: 168 (giữa 2 lông mày), 1 (đỉnh mũi), 10 (trán trên), 152 (cằm)
  // Môi: 13 (môi trên giữa), 14 (môi dưới giữa), 61 (khóe trái), 291 (khóe phải)

  const leftEyeOuter = landmarks[33];
  const leftEyeInner = landmarks[133];
  const rightEyeOuter = landmarks[263];
  const rightEyeInner = landmarks[362];

  if (!leftEyeOuter || !leftEyeInner || !rightEyeOuter || !rightEyeInner) {
    return vec;
  }

  // Tâm mắt trái & tâm mắt phải
  const leftEyeCenterX = (leftEyeOuter.x + leftEyeInner.x) * 0.5;
  const leftEyeCenterY = (leftEyeOuter.y + leftEyeInner.y) * 0.5;
  const leftEyeCenterZ = ((leftEyeOuter.z || 0) + (leftEyeInner.z || 0)) * 0.5;

  const rightEyeCenterX = (rightEyeOuter.x + rightEyeInner.x) * 0.5;
  const rightEyeCenterY = (rightEyeOuter.y + rightEyeInner.y) * 0.5;
  const rightEyeCenterZ = ((rightEyeOuter.z || 0) + (rightEyeInner.z || 0)) * 0.5;

  // 1. Khoảng cách Đồng tử liên mắt (IPD) - Thước đo tỷ lệ chuẩn hóa bất biến theo khoảng cách
  const ipdDx = rightEyeCenterX - leftEyeCenterX;
  const ipdDy = rightEyeCenterY - leftEyeCenterY;
  const ipdDz = rightEyeCenterZ - leftEyeCenterZ;
  const ipd = Math.hypot(ipdDx, ipdDy, ipdDz) || 0.15;
  vec[FAU_INDICES.IPD] = ipd;

  // 2. Góc đầu (Head Euler Angles 3D): Yaw, Pitch, Roll
  // Yaw (trục Y - quay trái/phải): Tính từ vector giữa 2 mắt trên mặt phẳng X-Z
  const headYaw = Math.atan2(ipdDz, ipdDx);
  vec[FAU_INDICES.HEAD_YAW] = headYaw;

  // Roll (trục Z - nghiêng trái/phải): Tính từ vector giữa 2 mắt trên mặt phẳng X-Y
  const headRoll = Math.atan2(ipdDy, ipdDx);
  vec[FAU_INDICES.HEAD_ROLL] = headRoll;

  // Pitch (trục X - ngửa/cúi đầu): Tính từ trán (10) tới cằm (152) trên mặt phẳng Y-Z
  const forehead = landmarks[10];
  const chin = landmarks[152];
  if (forehead && chin) {
    const pitchDy = chin.y - forehead.y;
    const pitchDz = (chin.z || 0) - (forehead.z || 0);
    const headPitch = Math.atan2(pitchDz, pitchDy);
    vec[FAU_INDICES.HEAD_PITCH] = headPitch;
  }

  // Chiều cao trung bình đường chân trời của mắt (Eye horizontal line)
  const eyeLineY = (leftEyeCenterY + rightEyeCenterY) * 0.5;

  // 3. AU1: Inner Brow Raiser (Độ nâng đầu trong lông mày so với đường mắt)
  const leftInnerBrow = landmarks[55];
  const rightInnerBrow = landmarks[285];
  if (leftInnerBrow && rightInnerBrow) {
    // Trong hệ tọa độ hình ảnh, Y hướng xuống (nhỏ hơn = cao hơn)
    const leftInnerElev = (eyeLineY - leftInnerBrow.y) / ipd;
    const rightInnerElev = (eyeLineY - rightInnerBrow.y) / ipd;
    // Điểm chuẩn bình thường ~ 0.28. Nâng mày sẽ tăng lên > 0.35
    const innerBrowElev = (leftInnerElev + rightInnerElev) * 0.5;
    // Chuẩn hóa thành chỉ số kích hoạt [0 -> 1]
    vec[FAU_INDICES.AU1_INNER_BROW_RAISE] = Math.max(0, Math.min(1, (innerBrowElev - 0.24) / 0.18));
  }

  // 4. AU2: Outer Brow Raiser (Độ nâng đuôi ngoài lông mày)
  const leftOuterBrow = landmarks[70];
  const rightOuterBrow = landmarks[300];
  if (leftOuterBrow && rightOuterBrow) {
    const leftOuterElev = (eyeLineY - leftOuterBrow.y) / ipd;
    const rightOuterElev = (eyeLineY - rightOuterBrow.y) / ipd;
    const outerBrowElev = (leftOuterElev + rightOuterElev) * 0.5;
    vec[FAU_INDICES.AU2_OUTER_BROW_RAISE] = Math.max(0, Math.min(1, (outerBrowElev - 0.16) / 0.18));
  }

  // 5. AU4: Brow Lowerer / Corrugator (Cau mày / thu hẹp khoảng cách 2 đầu lông mày)
  if (leftInnerBrow && rightInnerBrow) {
    const browDx = rightInnerBrow.x - leftInnerBrow.x;
    const browDy = rightInnerBrow.y - leftInnerBrow.y;
    const browDist = Math.hypot(browDx, browDy) / ipd;
    // Trạng thái thả lỏng: browDist ~ 0.35 - 0.40. Khi cau mày (furrow): browDist giảm về < 0.26
    vec[FAU_INDICES.AU4_BROW_LOWERER] = Math.max(0, Math.min(1, (0.34 - browDist) / 0.14));
  }

  // 6. AU5: Palpebral Fissure / Eye Aperture (Mở to mi mắt / Trợn mắt)
  const leftUpperLid = landmarks[159];
  const leftLowerLid = landmarks[145];
  if (leftUpperLid && leftLowerLid) {
    const eyeH = Math.hypot(leftUpperLid.x - leftLowerLid.x, leftUpperLid.y - leftLowerLid.y) / ipd;
    // Bình thường ~ 0.13. Mở to > 0.18, nheo mắt < 0.08
    vec[FAU_INDICES.AU5_LID_OPEN_LEFT] = Math.max(0, Math.min(1, (eyeH - 0.08) / 0.12));
  }

  const rightUpperLid = landmarks[386];
  const rightLowerLid = landmarks[374];
  if (rightUpperLid && rightLowerLid) {
    const eyeH = Math.hypot(rightUpperLid.x - rightLowerLid.x, rightUpperLid.y - rightLowerLid.y) / ipd;
    vec[FAU_INDICES.AU5_LID_OPEN_RIGHT] = Math.max(0, Math.min(1, (eyeH - 0.08) / 0.12));
  }

  // 7. Khóe miệng: 61 (trái), 291 (phải), Môi trên (13), Môi dưới (14)
  const leftCorner = landmarks[61];
  const rightCorner = landmarks[291];
  const upperLip = landmarks[13];
  const lowerLip = landmarks[14];

  if (leftCorner && rightCorner && upperLip && lowerLip) {
    const mouthCenterY = (upperLip.y + lowerLip.y) * 0.5;

    // AU12: Lip Corner Puller (Kéo khóe miệng sang ngang / lên trên - Smile)
    const mouthWidth = Math.hypot(rightCorner.x - leftCorner.x, rightCorner.y - leftCorner.y) / ipd;
    // Bình thường mouthWidth ~ 0.52 - 0.56. Cười kéo bè rộng > 0.65
    const smileIntensity = Math.max(0, Math.min(1, (mouthWidth - 0.54) / 0.18));
    vec[FAU_INDICES.AU12_SMILE_LEFT] = smileIntensity;
    vec[FAU_INDICES.AU12_SMILE_RIGHT] = smileIntensity;

    // AU15: Lip Corner Depressor (Cụp khóe miệng thấp hơn đường môi - Frown / Bĩu môi / Phủ định)
    // Nếu khóe miệng nằm thấp hơn tâm môi (Y lớn hơn trong trục ảnh Y hướng xuống)
    const leftDrop = (leftCorner.y - mouthCenterY) / ipd;
    const rightDrop = (rightCorner.y - mouthCenterY) / ipd;
    vec[FAU_INDICES.AU15_FROWN_LEFT] = Math.max(0, Math.min(1, (leftDrop - 0.02) / 0.08));
    vec[FAU_INDICES.AU15_FROWN_RIGHT] = Math.max(0, Math.min(1, (rightDrop - 0.02) / 0.08));

    // AU25: Jaw Open / Lips Part (Hạ hàm mở môi)
    const mouthHeight = Math.abs(lowerLip.y - upperLip.y) / ipd;
    vec[FAU_INDICES.AU25_JAW_OPEN] = Math.max(0, Math.min(1, (mouthHeight - 0.03) / 0.22));
  }

  return vec;
}
