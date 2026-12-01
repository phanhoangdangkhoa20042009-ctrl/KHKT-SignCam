/**
 * Scale Invariant Normalization for Hand Landmarks
 * Chuẩn hóa tỷ lệ bàn tay (khuôn tay lớn/nhỏ, khoảng cách camera) về chuẩn đơn vị
 * Tham khảo: "Skeleton-Based Data Augmentation for Sign Language Recognition" (MDPI)
 *          "Signer-independent sign language recognition with feature normalization" (TUBITAK)
 */

import { dist3D } from '../features/geometry.js';

/**
 * Ước tính palm scale từ 2 điểm mốc: cổ tay (0) và middle MCP (9)
 * Đây là thước đo chuẩn cho kích thước bàn tay trong MediaPipe
 */
export function estimatePalmScale(landmarks) {
  if (!landmarks || landmarks.length < 10) return 0.1;

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];

  return dist3D(wrist, middleMcp) || 0.1;
}

/**
 * Ước tính scale từ pose landmarks (vai, khuỷu) cho toàn thân
 * Dùng khi cần normalize cả pose + hand cùng lúc
 */
export function estimateBodyScale(poseLandmarks) {
  if (!poseLandmarks || poseLandmarks.length < 17) return 1.0;

  const leftShoulder = poseLandmarks[11];
  const rightShoulder = poseLandmarks[12];

  if (!leftShoulder || !rightShoulder) return 1.0;

  const shoulderDist = dist3D(leftShoulder, rightShoulder);
  return shoulderDist || 1.0;
}
/**
 * Chuẩn hóa một frame đặc trưng (đã extract features) về unit scale
 * Áp dụng cho frame 162-dim từ extractPovFrameVector
 * @param {Float32Array|Array<number>} frame162 - Frame 162 chiều
 * @param {number} palmScale - Palm scale ước tính từ landmarks thô
 * @returns {Float32Array} Frame đã normalize scale
 */
export function scaleFrameToUnitPalm(frame162, palmScale) {
  if (!frame162 || frame162.length !== 162) {
    return new Float32Array(162).fill(0);
  }

  if (!palmScale || palmScale < 1e-6) palmScale = 1.0;

  const scaled = new Float32Array(162);
  const invScale = 1.0 / palmScale;

  // Frame structure (from povFeatures.js):
  // [leftArm(10), rightArm(10), leftHand(69), rightHand(69), interHand(4)]
  // Hand features (69 dims each): 21*3 coords + 5 tip dists + 1 presence
  // Arm features (10 dims each): presence, wristX, wristY, armMotionX, armMotionY, elbowX, elbowY, shoulderX, shoulderY, armLength
  // Inter-hand (4 dims): deltaX, deltaY, deltaZ, distance

  // Chỉ scale các thành phần không gian (coordinates, distances, lengths)
  // KHÔNG scale: presence flags (indices 0, 10, 88, 157), angles (unitless)

  // Left arm (indices 0-9): scale wrist coords, arm coords, arm length
  scaled[0] = frame162[0]; // presence
  scaled[1] = frame162[1] * invScale; // wristX
  scaled[2] = frame162[2] * invScale; // wristY
  scaled[3] = frame162[3] * invScale; // armMotionX
  scaled[4] = frame162[4] * invScale; // armMotionY
  scaled[5] = frame162[5] * invScale; // elbowX
  scaled[6] = frame162[6] * invScale; // elbowY
  scaled[7] = frame162[7] * invScale; // shoulderX
  scaled[8] = frame162[8] * invScale; // shoulderY
  scaled[9] = frame162[9] * invScale; // armLength

  // Right arm (indices 10-19)
  scaled[10] = frame162[10]; // presence
  scaled[11] = frame162[11] * invScale; // wristX
  scaled[12] = frame162[12] * invScale; // wristY
  scaled[13] = frame162[13] * invScale; // armMotionX
  scaled[14] = frame162[14] * invScale; // armMotionY
  scaled[15] = frame162[15] * invScale; // elbowX
  scaled[16] = frame162[16] * invScale; // elbowY
  scaled[17] = frame162[17] * invScale; // shoulderX
  scaled[18] = frame162[18] * invScale; // shoulderY
  scaled[19] = frame162[19] * invScale; // armLength

  // Left hand (indices 20-88): 69 dims - ĐÃ NORMALIZE trong handFeatures.js
  for (let i = 20; i <= 88; i++) {
    scaled[i] = frame162[i];
  }

  // Right hand (indices 89-157): same structure
  for (let i = 89; i <= 157; i++) {
    scaled[i] = frame162[i];
  }

  // Inter-hand (indices 158-161): deltaX, deltaY, deltaZ, distance
  scaled[158] = frame162[158] * invScale;
  scaled[159] = frame162[159] * invScale;
  scaled[160] = frame162[160] * invScale;
  scaled[161] = frame162[161] * invScale;

  return scaled;
}

/**
 * Chuẩn hóa toàn bộ chuỗi sequence (35 frames) về unit scale
 * @param {Array<Float32Array|Array<number>>} sequence162 - 35 frames
 * @param {number} palmScale - Palm scale ước tính (hoặc trung bình của chuỗi)
 * @returns {Array<Float32Array>} Chuỗi đã normalize
 */
export function scaleSequenceToUnitPalm(sequence162, palmScale) {
  if (!sequence162 || sequence162.length === 0) return sequence162;

  return sequence162.map(frame => scaleFrameToUnitPalm(frame, palmScale));
}

/**
 * Tự động ước tính palm scale trung bình từ chuỗi landmarks thô
 * @param {Array<Array<Object>>} landmarkSequence - Mảng các frame landmarks (21 points each)
 * @returns {number} Palm scale trung bình
 */
export function estimateAveragePalmScale(landmarkSequence) {
  if (!landmarkSequence || landmarkSequence.length === 0) return 0.1;

  let sum = 0;
  let count = 0;

  for (const frame of landmarkSequence) {
    if (frame && frame.rightHand && frame.rightHand.length >= 10) {
      sum += estimatePalmScale(frame.rightHand);
      count++;
    }
    if (frame && frame.leftHand && frame.leftHand.length >= 10) {
      sum += estimatePalmScale(frame.leftHand);
      count++;
    }
  }

  return count > 0 ? sum / count : 0.1;
}

/**
 * Normalize landmarks thô về unit scale TRƯỚC khi extract features
 * Dùng cho pipeline mới: normalize landmarks -> extract features
 * @param {Object} params - { leftHand: [], rightHand: [], pose: [] }
 * @returns {Object} landmarks đã scale normalize
 */
export function normalizeLandmarksScale({ leftHand, rightHand, pose }) {
  const result = { leftHand: null, rightHand: null, pose: null };

  const rightScale = rightHand ? estimatePalmScale(rightHand) : 0.1;
  const leftScale = leftHand ? estimatePalmScale(leftHand) : 0.1;
  const scale = rightHand ? rightScale : leftScale;

  if (leftHand && leftHand.length >= 21) {
    const wrist = leftHand[0];
    result.leftHand = leftHand.map(pt => ({
      x: (pt.x - wrist.x) / scale,
      y: (pt.y - wrist.y) / scale,
      z: ((pt.z || 0) - (wrist.z || 0)) / scale
    }));
  }

  if (rightHand && rightHand.length >= 21) {
    const wrist = rightHand[0];
    result.rightHand = rightHand.map(pt => ({
      x: (pt.x - wrist.x) / scale,
      y: (pt.y - wrist.y) / scale,
      z: ((pt.z || 0) - (wrist.z || 0)) / scale
    }));
  }

  if (pose && pose.length >= 17) {
    const bodyScale = estimateBodyScale(pose);
    result.pose = pose.map(pt => pt ? {
      x: pt.x / bodyScale,
      y: pt.y / bodyScale,
      z: (pt.z || 0) / bodyScale,
      visibility: pt.visibility
    } : null);
  }

  result._scaleUsed = scale;

  return result;
}