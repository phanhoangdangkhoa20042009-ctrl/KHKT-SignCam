/**
 * Hand Shape Cluster Classifier
 * Tầng phân loại phân cấp (Hierarchical Clustering) cho hệ thống nhận diện cử chỉ:
 * - Phân nhóm các cử chỉ VSL theo hình dáng bàn tay chủ đạo (Hand Shape) và số lượng tay.
 * - Cho phép lọc nhanh không gian tìm kiếm từ 200 mẫu xuống còn 10-15 mẫu ứng viên trước khi chạy DTW.
 * - Giảm tải tính toán hơn 90%, đưa độ trễ so khớp xuống dưới 3-5ms.
 */

import { dist3D } from '../features/geometry.js';

export const HandShapeClusters = {
  OPEN_PALM: 'OPEN_PALM',          // Xòe bàn tay: Xin chào, Tạm biệt, Dừng lại, OK (3 ngón)...
  FIST: 'FIST',                    // Nắm tay: Đồng ý (Thumbs up), Không đồng ý, Cố lên, Xin lỗi...
  INDEX_POINT: 'INDEX_POINT',      // Chỉ ngón trỏ: Bạn tên gì, Chú ý, Tôi, Bạn...
  PINCH_TOUCH: 'PINCH_TOUCH',      // Chụm ngón / phẳng: Cảm ơn, Ăn cơm, Uống nước...
  V_SHAPE: 'V_SHAPE',              // Chữ V (2 ngón): Chiến thắng, Hòa bình, Nhìn...
  TWO_HANDED: 'TWO_HANDED',        // Hai tay phối hợp: Bác sĩ, Bệnh viện, Gia đình, Cứu tôi...
  SPECIAL_GESTURE: 'SPECIAL'       // Cử chỉ đặc biệt: I Love You, Call Me...
};

/**
 * Phân loại cụm hình dáng bàn tay từ 21 mốc MediaPipe
 * @param {Array} handPoints - 21 mốc của bàn tay
 * @param {boolean} hasTwoHands - Có cả 2 bàn tay tham gia cử chỉ hay không
 * @returns {string} Mã cụm HandShapeClusters
 */
export function classifyHandPointsShape(handPoints, hasTwoHands = false) {
  if (hasTwoHands) {
    return HandShapeClusters.TWO_HANDED;
  }

  if (!handPoints || handPoints.length < 21) {
    return HandShapeClusters.OPEN_PALM;
  }

  const wrist = handPoints[0];
  const middleMcp = handPoints[9];
  const palmScale = dist3D(wrist, middleMcp) || 0.1;

  const thumbTipDist = dist3D(handPoints[4], wrist) / palmScale;
  const indexTipDist = dist3D(handPoints[8], wrist) / palmScale;
  const middleTipDist = dist3D(handPoints[12], wrist) / palmScale;
  const ringTipDist = dist3D(handPoints[16], wrist) / palmScale;
  const pinkyTipDist = dist3D(handPoints[20], wrist) / palmScale;

  // Khoảng cách giữa các đầu ngón
  const thumbIndexDist = dist3D(handPoints[4], handPoints[8]) / palmScale;
  const indexMiddleDist = dist3D(handPoints[8], handPoints[12]) / palmScale;

  // 1. Kiểm tra cử chỉ đặc biệt (Special): I Love You (ngón cái, trỏ, út mở; giữa, áp út gập)
  if (thumbTipDist > 1.0 && indexTipDist > 1.1 && pinkyTipDist > 1.0 && middleTipDist < 1.0 && ringTipDist < 1.0) {
    return HandShapeClusters.SPECIAL_GESTURE;
  }
  // Call me: ngón cái và út mở, 3 ngón giữa gập
  if (thumbTipDist > 1.0 && pinkyTipDist > 1.0 && indexTipDist < 1.0 && middleTipDist < 1.0 && ringTipDist < 1.0) {
    return HandShapeClusters.SPECIAL_GESTURE;
  }

  // 2. Chữ V (V_SHAPE): Ngón trỏ và ngón giữa duỗi thẳng, ngón áp út và út gập
  if (indexTipDist > 1.1 && middleTipDist > 1.1 && ringTipDist < 1.05 && pinkyTipDist < 1.05 && indexMiddleDist > 0.25) {
    return HandShapeClusters.V_SHAPE;
  }

  // 3. Chỉ ngón trỏ (INDEX_POINT): Chỉ có ngón trỏ duỗi
  if (indexTipDist > 1.15 && middleTipDist < 1.05 && ringTipDist < 1.05 && pinkyTipDist < 1.05) {
    return HandShapeClusters.INDEX_POINT;
  }

  // 4. Nắm tay (FIST) hoặc Thumbs Up: 4 ngón chính đều gập sát lòng bàn tay
  if (indexTipDist < 1.1 && middleTipDist < 1.1 && ringTipDist < 1.1 && pinkyTipDist < 1.1) {
    return HandShapeClusters.FIST;
  }

  // 5. Chụm ngón (PINCH_TOUCH): Ngón cái chạm ngón trỏ hoặc các ngón khép sát
  if (thumbIndexDist < 0.45 && (middleTipDist < 1.2 || ringTipDist < 1.2)) {
    return HandShapeClusters.PINCH_TOUCH;
  }

  // 6. Mặc định là xòe bàn tay (OPEN_PALM)
  return HandShapeClusters.OPEN_PALM;
}

/**
 * Phân loại cụm từ một khung vector đặc trưng (162 chiều)
 * @param {Array<number>} featureVector - Vector đặc trưng 162 chiều
 * @returns {string} Mã cụm HandShapeClusters
 */
export function classifyFeatureVectorShape(featureVector) {
  if (!featureVector || featureVector.length < 162) {
    return HandShapeClusters.OPEN_PALM;
  }

  // Kiểm tra cờ hiện diện 2 tay
  const hasLeftHand = featureVector[88] > 0.5;   // Cờ hiện diện tay trái
  const hasRightHand = featureVector[157] > 0.5; // Cờ hiện diện tay phải
  if (hasLeftHand && hasRightHand) {
    return HandShapeClusters.TWO_HANDED;
  }

  // Lấy các khoảng cách ngón tay của bàn tay hoạt động
  // Hand features: 63 relative coords + 5 tip distances (thumb, index, middle, ring, pinky) + 1 presence
  const offset = hasRightHand ? 89 : 20; // 20: Left hand start, 89: Right hand start
  const tipOffset = offset + 63;

  const thumbDist = featureVector[tipOffset] || 1.0;
  const indexDist = featureVector[tipOffset + 1] || 1.0;
  const middleDist = featureVector[tipOffset + 2] || 1.0;
  const ringDist = featureVector[tipOffset + 3] || 1.0;
  const pinkyDist = featureVector[tipOffset + 4] || 1.0;

  // I Love You / Call Me
  if (thumbDist > 1.0 && pinkyDist > 1.0 && middleDist < 1.0 && ringDist < 1.0) {
    return HandShapeClusters.SPECIAL_GESTURE;
  }

  // Chữ V
  if (indexDist > 1.1 && middleDist > 1.1 && ringDist < 1.05 && pinkyDist < 1.05) {
    return HandShapeClusters.V_SHAPE;
  }

  // Chỉ ngón trỏ
  if (indexDist > 1.15 && middleDist < 1.05 && ringDist < 1.05 && pinkyDist < 1.05) {
    return HandShapeClusters.INDEX_POINT;
  }

  // Nắm tay
  if (indexDist < 1.1 && middleDist < 1.1 && ringDist < 1.1 && pinkyDist < 1.1) {
    return HandShapeClusters.FIST;
  }

  // Chụm ngón
  if (middleDist < 1.25 && ringDist < 1.25) {
    return HandShapeClusters.PINCH_TOUCH;
  }

  return HandShapeClusters.OPEN_PALM;
}

/**
 * Trích xuất cụm chủ đạo từ một chuỗi chuỗi cử chỉ thời gian (Sequence: 35 frames)
 * @param {Array<Array<number>>} sequence - Chuỗi 35 timesteps
 * @returns {string} Cụm chủ đạo của cử chỉ
 */
export function getSequenceCluster(sequence) {
  if (!sequence || sequence.length === 0) return HandShapeClusters.OPEN_PALM;

  // Lấy mẫu tại khung hình đầu (t=2), khung giữa (t=17) và khung gần cuối (t=30)
  const fStart = sequence[Math.min(2, sequence.length - 1)];
  const fMid = sequence[Math.floor(sequence.length / 2)];

  // Nếu trong quá trình có cả 2 tay tham gia, gán cụm TWO_HANDED
  if (fStart[88] > 0.5 && fStart[157] > 0.5) return HandShapeClusters.TWO_HANDED;
  if (fMid[88] > 0.5 && fMid[157] > 0.5) return HandShapeClusters.TWO_HANDED;

  // Ưu tiên hình dáng tại điểm bắt đầu hoặc điểm giữa có năng lượng rõ nét
  const clusterStart = classifyFeatureVectorShape(fStart);
  if (clusterStart !== HandShapeClusters.OPEN_PALM) {
    return clusterStart;
  }

  return classifyFeatureVectorShape(fMid);
}
