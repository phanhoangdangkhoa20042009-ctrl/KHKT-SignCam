/**
 * Default Baseline Dataset: Tập dữ liệu mẫu cử chỉ chuẩn hóa sẵn cho SignCam
 * - Đảm bảo ứng dụng nhận diện và dịch được ngay sau khi cài đặt mà không bắt người dùng phải tự ghi mẫu trước.
 * - Chuẩn hóa sẵn 35 timesteps x 162 chiều.
 * - Đầy đủ 29 chữ cái ngón tay (Fingerspelling) + 64 cử chỉ đàm thoại, y tế, sinh hoạt, cảm xúc, số đếm.
 * - Đạt quy mô 140+ mẫu chuẩn hóa với tăng cường tốc độ (Augmentation 2x: Original + Fast).
 * - Được gán nhãn cụm (cluster) phục vụ thuật toán phân cấp Hierarchical DTW.
 */

import { HandShapeClusters } from '../recognition/clusters/handShapeCluster.js';
import { resampleSequence } from '../recognition/resampler.js';
import { extractPovFrameVector } from '../recognition/features/povFeatures.js';
import { povToObserverFrameVector162 } from '../recognition/features/viewpointTransform.js';
import { SIGN_AVATAR_POSES } from './signLibrary.js';

export const TIME_STEPS = 35;
export const FEATURE_DIM = 162;

function _buildHandLandmarks(wx, wy, tips, mirrorX = false) {
  const palmScale = 0.09;
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0 };

  const sign = mirrorX ? -1 : 1;
  // 5 ngón: [baseDx, baseDy, dirX, dirY] theo hệ tọa độ MediaPipe chuẩn
  const specs = [
    [-0.28, -0.22, -0.50, -0.86], // Thumb (1..4)
    [-0.25, -0.92, -0.10, -0.99], // Index (5..8)
    [0.00,  -1.00,  0.00, -1.00], // Middle (9..12)
    [0.24,  -0.94,  0.08, -0.99], // Ring (13..16)
    [0.46,  -0.84,  0.18, -0.98], // Pinky (17..20)
  ];

  for (let f = 0; f < 5; f++) {
    const [bx, by, dx, dy] = specs[f];
    const tipRatio = tips[f] || 1.2;
    const mcpDist = Math.hypot(bx, by);
    const mcpX = wx + sign * bx * palmScale;
    const mcpY = wy + by * palmScale;
    const isCurled = tipRatio < 1.05;

    for (let k = 0; k < 4; k++) {
      const idx = 1 + f * 4 + k;
      if (k === 0) {
        pts[idx] = { x: mcpX, y: mcpY, z: 0 };
      } else if (isCurled) {
        const frac = k / 3;
        const targetDist = (mcpDist * (1 - frac) + tipRatio * frac) * palmScale;
        const angle = Math.atan2(by, sign * bx);
        pts[idx] = {
          x: wx + Math.cos(angle) * targetDist * (1 - 0.15 * frac),
          y: wy + Math.sin(angle) * targetDist * (1 - 0.15 * frac),
          z: -0.02 * frac
        };
      } else {
        const frac = k / 3;
        const reach = Math.max(0.15, tipRatio - mcpDist) * palmScale;
        pts[idx] = {
          x: mcpX + sign * dx * reach * frac,
          y: mcpY + dy * reach * frac,
          z: 0
        };
      }
    }
  }
  return pts;
}

/**
 * Tạo vector 162 chiều tổng hợp cho một trạng thái cử chỉ bằng chính extractPovFrameVector
 * trên bộ xương bàn tay 21 điểm chuẩn MediaPipe (đồng nhất 100% với camera thật).
 */
export function createSyntheticFrame({
  isRight = true,
  isLeft = false,
  handShape = 'OPEN_PALM',
  customTips = null,
  wristX = 0.5,
  wristY = 0.6,
  armMotionX = 0,
  armMotionY = 0,
}) {
  let tips = [1.3, 1.6, 1.7, 1.5, 1.4]; // OPEN_PALM default
  if (customTips && customTips.length === 5) {
    tips = customTips;
  } else if (handShape === 'FIST') {
    tips = [1.1, 0.85, 0.85, 0.85, 0.85];
  } else if (handShape === 'INDEX_POINT') {
    tips = [0.9, 1.65, 0.85, 0.85, 0.85];
  } else if (handShape === 'PINCH_TOUCH') {
    tips = [0.95, 1.0, 1.1, 1.1, 1.1];
  } else if (handShape === 'V_SHAPE') {
    tips = [0.9, 1.6, 1.65, 0.85, 0.85];
  } else if (handShape === 'SPECIAL_GESTURE') {
    tips = [1.4, 0.85, 0.85, 0.85, 1.5];
  }

  const rightHand = isRight ? _buildHandLandmarks(wristX, wristY, tips, false) : null;
  const leftHand = isLeft ? _buildHandLandmarks(1 - wristX, wristY, tips, true) : null;
  const frame = extractPovFrameVector(leftHand, rightHand, { isWebcamMode: true });

  return Array.from(frame);
}

/**
 * 29 Chữ Cái Ngón Tay Tiếng Việt (VSL Fingerspelling)
 */
export const FINGERSPELLING_DEFINITIONS = [
  { label: 'letter_a', title: 'Chữ A', spokenVi: 'A', cluster: HandShapeClusters.FIST, customTips: [1.3, 0.85, 0.85, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_aw', title: 'Chữ Ă', spokenVi: 'Á', cluster: HandShapeClusters.FIST, customTips: [1.3, 0.85, 0.85, 0.85, 0.85], wristY: 0.45, traj: (p) => ({ dy: Math.sin(p * Math.PI * 2) * 0.04 }) },
  { label: 'letter_aa', title: 'Chữ Â', spokenVi: 'Ớ', cluster: HandShapeClusters.FIST, customTips: [1.3, 0.85, 0.85, 0.85, 0.85], wristY: 0.45, traj: (p) => ({ dy: -Math.abs(Math.sin(p * Math.PI * 2)) * 0.05 }) },
  { label: 'letter_b', title: 'Chữ B', spokenVi: 'Bê', cluster: HandShapeClusters.OPEN_PALM, customTips: [0.9, 1.6, 1.65, 1.6, 1.5], wristY: 0.45 },
  { label: 'letter_c', title: 'Chữ C', spokenVi: 'Xê', cluster: HandShapeClusters.PINCH_TOUCH, customTips: [1.1, 1.15, 1.15, 1.15, 1.1], wristY: 0.45 },
  { label: 'letter_d', title: 'Chữ D', spokenVi: 'Dê', cluster: HandShapeClusters.INDEX_POINT, customTips: [0.9, 1.65, 0.88, 0.88, 0.88], wristY: 0.45 },
  { label: 'letter_dd', title: 'Chữ Đ', spokenVi: 'Đê', cluster: HandShapeClusters.INDEX_POINT, customTips: [0.9, 1.65, 0.88, 0.88, 0.88], wristY: 0.45, traj: (p) => ({ dx: Math.sin(p * Math.PI * 4) * 0.06 }) },
  { label: 'letter_e', title: 'Chữ E', spokenVi: 'E', cluster: HandShapeClusters.FIST, customTips: [0.9, 0.95, 0.95, 0.95, 0.95], wristY: 0.45 },
  { label: 'letter_ee', title: 'Chữ Ê', spokenVi: 'Ê', cluster: HandShapeClusters.FIST, customTips: [0.9, 0.95, 0.95, 0.95, 0.95], wristY: 0.45, traj: (p) => ({ dy: -Math.abs(Math.sin(p * Math.PI * 2)) * 0.05 }) },
  { label: 'letter_g', title: 'Chữ G', spokenVi: 'Gờ', cluster: HandShapeClusters.PINCH_TOUCH, customTips: [1.3, 1.4, 0.85, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_h', title: 'Chữ H', spokenVi: 'Hát', cluster: HandShapeClusters.V_SHAPE, customTips: [0.9, 1.5, 1.5, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_i', title: 'Chữ I', spokenVi: 'I ngắn', cluster: HandShapeClusters.SPECIAL_GESTURE, customTips: [0.9, 0.85, 0.85, 0.85, 1.55], wristY: 0.45 },
  { label: 'letter_k', title: 'Chữ K', spokenVi: 'Ca', cluster: HandShapeClusters.V_SHAPE, customTips: [1.2, 1.65, 1.4, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_l', title: 'Chữ L', spokenVi: 'E-lờ', cluster: HandShapeClusters.INDEX_POINT, customTips: [1.4, 1.65, 0.85, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_m', title: 'Chữ M', spokenVi: 'Em-mờ', cluster: HandShapeClusters.FIST, customTips: [0.95, 0.95, 0.95, 0.95, 0.85], wristY: 0.45 },
  { label: 'letter_n', title: 'Chữ N', spokenVi: 'En-nờ', cluster: HandShapeClusters.FIST, customTips: [0.95, 0.95, 0.95, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_o', title: 'Chữ O', spokenVi: 'O', cluster: HandShapeClusters.PINCH_TOUCH, customTips: [1.0, 1.05, 1.05, 1.05, 1.0], wristY: 0.45 },
  { label: 'letter_ow', title: 'Chữ Ô', spokenVi: 'Ô', cluster: HandShapeClusters.PINCH_TOUCH, customTips: [1.0, 1.05, 1.05, 1.05, 1.0], wristY: 0.45, traj: (p) => ({ dy: -Math.abs(Math.sin(p * Math.PI * 2)) * 0.05 }) },
  { label: 'letter_oo', title: 'Chữ Ơ', spokenVi: 'Ơ', cluster: HandShapeClusters.PINCH_TOUCH, customTips: [1.0, 1.05, 1.05, 1.05, 1.0], wristY: 0.45, traj: (p) => ({ dx: Math.sin(p * Math.PI) * 0.05 }) },
  { label: 'letter_p', title: 'Chữ P', spokenVi: 'Pê', cluster: HandShapeClusters.V_SHAPE, customTips: [1.1, 1.5, 1.3, 0.85, 0.85], wristY: 0.52 },
  { label: 'letter_q', title: 'Chữ Q', spokenVi: 'Quy', cluster: HandShapeClusters.PINCH_TOUCH, customTips: [1.2, 1.3, 0.85, 0.85, 0.85], wristY: 0.52 },
  { label: 'letter_r', title: 'Chữ R', spokenVi: 'E-rờ', cluster: HandShapeClusters.V_SHAPE, customTips: [0.9, 1.6, 1.6, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_s', title: 'Chữ S', spokenVi: 'Ét-xì', cluster: HandShapeClusters.FIST, customTips: [1.15, 0.85, 0.85, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_t', title: 'Chữ T', spokenVi: 'Tê', cluster: HandShapeClusters.FIST, customTips: [1.1, 0.95, 0.85, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_u', title: 'Chữ U', spokenVi: 'U', cluster: HandShapeClusters.V_SHAPE, customTips: [0.9, 1.65, 1.65, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_uw', title: 'Chữ Ư', spokenVi: 'Ư', cluster: HandShapeClusters.V_SHAPE, customTips: [0.9, 1.65, 1.65, 0.85, 0.85], wristY: 0.45, traj: (p) => ({ dx: Math.sin(p * Math.PI) * 0.05 }) },
  { label: 'letter_v', title: 'Chữ V', spokenVi: 'Vê', cluster: HandShapeClusters.V_SHAPE, customTips: [0.9, 1.65, 1.65, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_x', title: 'Chữ X', spokenVi: 'Ích', cluster: HandShapeClusters.INDEX_POINT, customTips: [0.9, 1.25, 0.85, 0.85, 0.85], wristY: 0.45 },
  { label: 'letter_y', title: 'Chữ Y', spokenVi: 'I dài', cluster: HandShapeClusters.SPECIAL_GESTURE, customTips: [1.4, 0.85, 0.85, 0.85, 1.5], wristY: 0.45 }
];

/**
 * 64 Cử chỉ VSL Giao tiếp, Y tế, Sinh hoạt, Cảm xúc, Số đếm
 */
export const VOCABULARY_DEFINITIONS = [
  // 1. Giao tiếp & Đại từ
  { label: 'chao_ban', title: 'Xin chào', spokenVi: 'Xin chào bạn', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.55, wristY: 0.45, traj: (p) => ({ dx: Math.sin(p * Math.PI * 4) * 0.15, dy: -Math.sin(p * Math.PI) * 0.08 }) },
  { label: 'cam_on', title: 'Cảm ơn', spokenVi: 'Cảm ơn bạn rất nhiều', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.5, wristY: 0.38, traj: (p) => ({ dy: p * 0.16 }) },
  { label: 'xin_loi', title: 'Xin lỗi', spokenVi: 'Tôi xin lỗi bạn', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.5, wristY: 0.55, traj: (p) => ({ dx: Math.cos(p * Math.PI * 2) * 0.08, dy: Math.sin(p * Math.PI * 2) * 0.08 }) },
  { label: 'tam_biet', title: 'Tạm biệt', spokenVi: 'Tạm biệt, hẹn gặp lại nhé', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.6, wristY: 0.42, traj: (p) => ({ dy: Math.sin(p * Math.PI * 6) * 0.06 }) },
  { label: 'khoe_khong', title: 'Bạn khỏe không?', spokenVi: 'Hôm nay bạn có khỏe không?', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.6, wristY: 0.50, traj: (p) => ({ dx: -p * 0.1, dy: -p * 0.05 }) },
  { label: 'ten_gi', title: 'Bạn tên gì?', spokenVi: 'Xin hỏi bạn tên là gì?', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.52, wristY: 0.48, traj: (p) => ({ dx: p * 0.05 }) },
  { label: 'rat_vui', title: 'Rất vui được gặp', spokenVi: 'Rất vui được gặp bạn', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.52, traj: (p) => ({ dy: -p * 0.08 }) },
  { label: 'toi', title: 'Tôi', spokenVi: 'Tôi', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.50, wristY: 0.58, traj: (p) => ({ dx: 0, dy: Math.sin(p * Math.PI * 2) * 0.02 }) },
  { label: 'ban', title: 'Bạn', spokenVi: 'Bạn', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.50, wristY: 0.50, traj: (p) => ({ dy: p * 0.05 }) },
  { label: 'chung_toi', title: 'Chúng tôi', spokenVi: 'Chúng tôi', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.55, traj: (p) => ({ dx: Math.sin(p * Math.PI) * 0.18 }) },
  { label: 'gap_lai', title: 'Gặp lại', spokenVi: 'Hẹn gặp lại', cluster: HandShapeClusters.V_SHAPE, handShape: 'V_SHAPE', wristX: 0.50, wristY: 0.46, traj: (p) => ({ dy: p * 0.06 }) },
  { label: 'bao_nhieu_tuoi', title: 'Bao nhiêu tuổi?', spokenVi: 'Bạn bao nhiêu tuổi?', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.35, traj: (p) => ({ dy: Math.sin(p * Math.PI * 6) * 0.04 }) },

  // 2. Nhu cầu & Sinh hoạt
  { label: 'can_nuoc', title: 'Muốn uống nước', spokenVi: 'Tôi muốn uống nước', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.5, wristY: 0.38, traj: (p) => ({ dy: -Math.max(0, Math.sin(p * Math.PI * 3) * 0.08) }) },
  { label: 'doi_bung', title: 'Đói bụng / Ăn cơm', spokenVi: 'Tôi bị đói bụng, muốn ăn cơm', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.5, wristY: 0.65, traj: (p) => ({ dy: Math.sin(p * Math.PI * 4) * 0.05 }) },
  { label: 've_sinh', title: 'Đi vệ sinh', spokenVi: 'Làm ơn cho tôi hỏi nhà vệ sinh ở đâu?', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.5, wristY: 0.52, traj: (p) => ({ dx: Math.sin(p * Math.PI * 5) * 0.05 }) },
  { label: 'nghi_ngoi', title: 'Muốn nghỉ ngơi', spokenVi: 'Tôi muốn nghỉ ngơi', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.48, wristY: 0.40, traj: (p) => ({ dy: Math.sin(p * Math.PI * 2) * 0.03 }) },
  { label: 'nong_qua', title: 'Trời nóng quá', spokenVi: 'Trời nóng quá', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.52, wristY: 0.25, traj: (p) => ({ dx: Math.sin(p * Math.PI * 3) * 0.08 }) },
  { label: 'lanh_qua', title: 'Trời lạnh quá', spokenVi: 'Trời lạnh quá', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.50, wristY: 0.55, traj: (p) => ({ dx: Math.sin(p * Math.PI * 8) * 0.03 }) },
  { label: 'di_ngu', title: 'Đi ngủ', spokenVi: 'Tôi đi ngủ', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.45, wristY: 0.32, traj: (p) => ({ dy: p * 0.04 }) },
  { label: 'tam_rua', title: 'Tắm rửa', spokenVi: 'Tôi muốn đi tắm', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.50, wristY: 0.54, traj: (p) => ({ dy: Math.sin(p * Math.PI * 4) * 0.06 }) },
  { label: 'an_com', title: 'Ăn cơm', spokenVi: 'Ăn cơm', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.50, wristY: 0.36, traj: (p) => ({ dy: Math.sin(p * Math.PI * 4) * 0.05 }) },
  { label: 'uong_nuoc', title: 'Uống nước', spokenVi: 'Uống nước', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.50, wristY: 0.37, traj: (p) => ({ dy: -Math.max(0, Math.sin(p * Math.PI * 3) * 0.06) }) },

  // 3. Cấp thiết & Y tế
  { label: 'giup_do', title: 'Cần giúp đỡ', spokenVi: 'Làm ơn giúp tôi với, tôi cần giúp đỡ', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.50, wristY: 0.50, traj: (p) => ({ dy: -p * 0.1 }) },
  { label: 'bi_dau', title: 'Bị đau / Mệt', spokenVi: 'Tôi cảm thấy bị đau', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.50, wristY: 0.55, traj: (p) => ({ dx: Math.sin(p * Math.PI * 4) * 0.04 }) },
  { label: 'uong_thuoc', title: 'Cần uống thuốc', spokenVi: 'Tôi cần uống thuốc', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.50, wristY: 0.36, traj: (p) => ({ dy: -p * 0.08 }) },
  { label: 'cap_cuu', title: 'Gọi cấp cứu', spokenVi: 'Làm ơn hãy gọi xe cấp cứu giúp tôi ngay', cluster: HandShapeClusters.V_SHAPE, handShape: 'V_SHAPE', wristX: 0.50, wristY: 0.55, traj: (p) => ({ dy: Math.sin(p * Math.PI * 4) * 0.04 }) },
  { label: 'lac_duong', title: 'Bị lạc đường', spokenVi: 'Tôi bị lạc đường, xin hãy chỉ đường giúp tôi', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.50, traj: (p) => ({ dx: Math.sin(p * Math.PI * 3) * 0.1 }) },
  { label: 'khau_trang', title: 'Đeo khẩu trang', spokenVi: 'Hãy nhớ đeo khẩu trang', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.50, wristY: 0.28, traj: (p) => ({ dx: p * 0.08 }) },
  { label: 'rua_tay', title: 'Rửa tay xà phòng', spokenVi: 'Tôi đang rửa tay sạch sẽ', cluster: HandShapeClusters.TWO_HANDED, isLeft: true, isRight: true, handShape: 'OPEN_PALM', wristX: 0.55, wristY: 0.55, traj: (p) => ({ dx: Math.sin(p * Math.PI * 5) * 0.06 }) },
  { label: 'bi_sot', title: 'Bị sốt cao', spokenVi: 'Tôi bị sốt nóng ở đầu', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.22, traj: (p) => ({ dy: Math.sin(p * Math.PI * 2) * 0.02 }) },
  { label: 'bi_ho', title: 'Bị ho', spokenVi: 'Tôi bị ho nhiều ở cổ họng', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.50, wristY: 0.35, traj: (p) => ({ dx: Math.sin(p * Math.PI * 4) * 0.04 }) },
  { label: 'kham_benh', title: 'Khám bệnh', spokenVi: 'Tôi muốn đi khám bệnh', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.50, traj: (p) => ({ dx: p * 0.08 }) },
  { label: 'dau_nguc', title: 'Đau tức ngực', spokenVi: 'Tôi bị đau tức ngực khó thở', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.50, wristY: 0.54, traj: (p) => ({ dy: Math.sin(p * Math.PI * 3) * 0.03 }) },
  { label: 'kho_tho', title: 'Khó thở', spokenVi: 'Tôi bị khó thở', cluster: HandShapeClusters.TWO_HANDED, isLeft: true, isRight: true, handShape: 'OPEN_PALM', wristX: 0.55, wristY: 0.52, traj: (p) => ({ dy: Math.sin(p * Math.PI * 3) * 0.06 }) },
  { label: 'bac_si', title: 'Bác sĩ', spokenVi: 'Tôi cần gặp bác sĩ', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.50, wristY: 0.52, traj: (p) => ({ dy: Math.sin(p * Math.PI * 2) * 0.03 }) },
  { label: 'benh_vien', title: 'Bệnh viện', spokenVi: 'Xin chở tôi đến bệnh viện', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.50, wristY: 0.45, traj: (p) => ({ dy: p * 0.05 }) },

  // 4. Cảm xúc & Ý chí
  { label: 'dong_y', title: 'Đồng ý', spokenVi: 'Tôi đồng ý', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.55, wristY: 0.50, traj: (p) => ({ dy: Math.sin(p * Math.PI * 3) * 0.05 }) },
  { label: 'khong_dong_y', title: 'Không đồng ý', spokenVi: 'Tôi không đồng ý', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.55, wristY: 0.55, traj: (p) => ({ dy: -Math.sin(p * Math.PI * 3) * 0.05 }) },
  { label: 'tuyet_voi', title: 'Tuyệt vời / OK', spokenVi: 'Tuyệt vời, rất tốt', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.52, wristY: 0.45, traj: (p) => ({ dy: Math.sin(p * Math.PI * 2) * 0.03 }) },
  { label: 'yeu_thuong', title: 'Tôi yêu bạn', spokenVi: 'Tôi yêu quý bạn rất nhiều', cluster: HandShapeClusters.SPECIAL_GESTURE, handShape: 'SPECIAL_GESTURE', wristX: 0.50, wristY: 0.46, traj: (p) => ({ dy: Math.sin(p * Math.PI * 2) * 0.03 }) },
  { label: 'chien_thang', title: 'Chiến thắng', spokenVi: 'Chiến thắng và hòa bình', cluster: HandShapeClusters.V_SHAPE, handShape: 'V_SHAPE', wristX: 0.50, wristY: 0.42, traj: (p) => ({ dy: Math.sin(p * Math.PI * 3) * 0.04 }) },
  { label: 'goi_cho_toi', title: 'Hãy gọi cho tôi', spokenVi: 'Hãy gọi điện thoại cho tôi nhé', cluster: HandShapeClusters.SPECIAL_GESTURE, handShape: 'SPECIAL_GESTURE', wristX: 0.50, wristY: 0.35, traj: (p) => ({ dx: Math.sin(p * Math.PI * 3) * 0.04 }) },
  { label: 'chu_y', title: 'Xin chú ý', spokenVi: 'Xin mọi người hãy chú ý', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.50, wristY: 0.38, traj: (p) => ({ dy: -p * 0.06 }) },
  { label: 'vui_ve', title: 'Vui vẻ', spokenVi: 'Tôi cảm thấy rất vui vẻ', cluster: HandShapeClusters.TWO_HANDED, isLeft: true, isRight: true, handShape: 'OPEN_PALM', wristX: 0.55, wristY: 0.48, traj: (p) => ({ dy: -Math.sin(p * Math.PI * 4) * 0.06 }) },
  { label: 'buon_ba', title: 'Buồn bã', spokenVi: 'Tôi cảm thấy rất buồn', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.40, traj: (p) => ({ dy: p * 0.20 }) },
  { label: 'met_moi', title: 'Mệt mỏi', spokenVi: 'Tôi đang rất mệt mỏi', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.50, traj: (p) => ({ dy: p * 0.18 }) },

  // 5. Mua sắm & Xã hội
  { label: 'bao_nhieu_tien', title: 'Bao nhiêu tiền?', spokenVi: 'Xin hỏi món này giá bao nhiêu tiền?', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.52, wristY: 0.52, traj: (p) => ({ dx: Math.sin(p * Math.PI * 5) * 0.03 }) },
  { label: 'mua_cai_nay', title: 'Mua cái này', spokenVi: 'Tôi muốn mua món đồ này', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.50, traj: (p) => ({ dy: p * 0.08 }) },
  { label: 'viet_ra_giay', title: 'Viết ra giấy giúp tôi', spokenVi: 'Làm ơn viết ra giấy giúp tôi nhé', cluster: HandShapeClusters.TWO_HANDED, isLeft: true, isRight: true, handShape: 'INDEX_POINT', wristX: 0.55, wristY: 0.52, traj: (p) => ({ dx: Math.sin(p * Math.PI * 4) * 0.06 }) },
  { label: 'noi_cham', title: 'Nói chậm lại', spokenVi: 'Làm ơn hãy nói chậm lại một chút', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.48, traj: (p) => ({ dy: p * 0.16 }) },
  { label: 'o_dau', title: 'Ở đâu?', spokenVi: 'Xin hỏi ở đâu?', cluster: HandShapeClusters.OPEN_PALM, handShape: 'OPEN_PALM', wristX: 0.50, wristY: 0.52, traj: (p) => ({ dx: Math.sin(p * Math.PI * 3) * 0.08 }) },
  { label: 'cam_on_nhieu', title: 'Cảm ơn nhiều', spokenVi: 'Cảm ơn bạn rất nhiều', cluster: HandShapeClusters.TWO_HANDED, isLeft: true, isRight: true, handShape: 'OPEN_PALM', wristX: 0.55, wristY: 0.45, traj: (p) => ({ dy: p * 0.12 }) },

  // 6. Số đếm
  { label: 'so_0', title: 'Số 0', spokenVi: 'Không', cluster: HandShapeClusters.PINCH_TOUCH, handShape: 'PINCH_TOUCH', wristX: 0.50, wristY: 0.45 },
  { label: 'so_1', title: 'Số 1', spokenVi: 'Một', cluster: HandShapeClusters.INDEX_POINT, handShape: 'INDEX_POINT', wristX: 0.50, wristY: 0.45 },
  { label: 'so_2', title: 'Số 2', spokenVi: 'Hai', cluster: HandShapeClusters.V_SHAPE, handShape: 'V_SHAPE', wristX: 0.50, wristY: 0.45 },
  { label: 'so_3', title: 'Số 3', spokenVi: 'Ba', cluster: HandShapeClusters.OPEN_PALM, customTips: [0.9, 1.6, 1.6, 1.6, 0.85], wristX: 0.50, wristY: 0.45 },
  { label: 'so_4', title: 'Số 4', spokenVi: 'Bốn', cluster: HandShapeClusters.OPEN_PALM, customTips: [0.9, 1.6, 1.6, 1.6, 1.6], wristX: 0.50, wristY: 0.45 },
  { label: 'so_5', title: 'Số 5', spokenVi: 'Năm', cluster: HandShapeClusters.OPEN_PALM, customTips: [1.4, 1.6, 1.6, 1.6, 1.6], wristX: 0.50, wristY: 0.45 },
  { label: 'so_6', title: 'Số 6', spokenVi: 'Sáu', cluster: HandShapeClusters.SPECIAL_GESTURE, customTips: [1.4, 0.85, 0.85, 0.85, 1.5], wristX: 0.50, wristY: 0.45 },
  { label: 'so_7', title: 'Số 7', spokenVi: 'Bảy', cluster: HandShapeClusters.INDEX_POINT, customTips: [1.4, 1.6, 0.85, 0.85, 0.85], wristX: 0.50, wristY: 0.45 },
  { label: 'so_8', title: 'Số 8', spokenVi: 'Tám', cluster: HandShapeClusters.V_SHAPE, customTips: [1.4, 1.6, 1.6, 0.85, 0.85], wristX: 0.50, wristY: 0.45 },
  { label: 'so_9', title: 'Số 9', spokenVi: 'Chín', cluster: HandShapeClusters.INDEX_POINT, customTips: [0.9, 1.25, 0.85, 0.85, 0.85], wristX: 0.50, wristY: 0.45 },
  { label: 'so_10', title: 'Số 10', spokenVi: 'Mười', cluster: HandShapeClusters.FIST, handShape: 'FIST', wristX: 0.50, wristY: 0.45, traj: (p) => ({ dx: Math.sin(p * Math.PI * 4) * 0.05 }) },

  // 7. Khẩn cấp
  { label: 'cuu_toi', title: 'Cứu tôi với (Khẩn cấp)', spokenVi: 'Làm ơn hãy cứu tôi với, tôi đang cần giúp đỡ', cluster: HandShapeClusters.TWO_HANDED, isLeft: true, isRight: true, handShape: 'OPEN_PALM', wristX: 0.65, wristY: 0.32, traj: (p) => ({ dy: Math.sin(p * Math.PI * 4) * 0.1 }) }
];

/**
 * Map HandShapes từ signLibrary.js sang customTips (5 ngón) dùng trong createSyntheticFrame
 */
const HAND_SHAPE_TO_TIPS = {
  REST: [1.3, 1.6, 1.7, 1.5, 1.4],        // OPEN_PALM
  OPEN: [1.3, 1.6, 1.7, 1.5, 1.4],        // OPEN_PALM
  FIST: [1.1, 0.85, 0.85, 0.85, 0.85],    // FIST
  THUMB_UP: [1.3, 0.85, 0.85, 0.85, 0.85], // ngón cái đứng
  POINTING: [0.9, 1.65, 0.85, 0.85, 0.85], // chỉ trỏ
  OK: [0.95, 1.0, 1.1, 1.1, 1.1],         // PINCH_TOUCH
  PEACE: [0.9, 1.6, 1.65, 0.85, 0.85],    // V_SHAPE
  CUP: [1.1, 1.15, 1.15, 1.15, 1.1],      // khum tay
  FLAT: [1.3, 1.6, 1.7, 1.5, 1.4],        // OPEN_PALM
  WAVE: [1.3, 1.6, 1.7, 1.5, 1.4],        // OPEN_PALM
  PALM_UP: [1.3, 1.6, 1.7, 1.5, 1.4],     // OPEN_PALM
  ILY: [1.4, 0.85, 0.85, 0.85, 1.5],      // SPECIAL_GESTURE (I-L-Y)
};

/**
 * Chuyển đổi mảng frames từ SIGN_AVATAR_POSES thành chuỗi 35 timesteps x 162 chiều
 * đồng nhất với createSyntheticFrame (MediaPipe 21 landmarks x 2 tay).
 * @param {Array} frames - mảng { lHand, rHand, duration } từ signLibrary
 * @returns {Array<Array<number>>} sequence 35x162
 */
export function avatarPoseFramesToSequence(frames) {
  if (!Array.isArray(frames) || frames.length === 0) return [];
  const TIME_STEPS = 35;
  const sequence = [];
  const totalDuration = frames.reduce((sum, f) => sum + (f.duration || 400), 0);
  for (let t = 0; t < TIME_STEPS; t++) {
    const p = t / (TIME_STEPS - 1);
    const timeMs = p * totalDuration;
    // Tìm frame hiện tại theo accumulated duration
    let acc = 0;
    let curFrame = frames[0];
    for (const f of frames) {
      acc += f.duration || 400;
      if (timeMs <= acc) { curFrame = f; break; }
    }
    const lh = curFrame.lHand || { x: -0.3, y: 0.45, shape: 'REST', angle: 0 };
    const rh = curFrame.rHand || { x: 0.3, y: -0.15, shape: 'REST', angle: 0 };
    const ltips = HAND_SHAPE_TO_TIPS[lh.shape] || [1.3, 1.6, 1.7, 1.5, 1.4];
    const rtips = HAND_SHAPE_TO_TIPS[rh.shape] || [1.3, 1.6, 1.7, 1.5, 1.4];
    // Quy đổi tọa độ avatar [-0.5..0.5] sang không gian MediaPipe [0..1] và dựng đủ 21 khớp tay
    const lActive = lh.shape && lh.shape !== 'REST';
    const rActive = rh.shape && rh.shape !== 'REST';
    const lx = 0.5 + (lh.x ?? -0.3) * 0.5 + (lh.angle || 0) * 0.03;
    const ly = 0.5 + (lh.y ?? 0.45) * 0.5;
    const rx = 0.5 + (rh.x ?? 0.3) * 0.5 + (rh.angle || 0) * 0.03;
    const ry = 0.5 + (rh.y ?? -0.15) * 0.5;
    const leftHand = lActive ? _buildHandLandmarks(lx, ly, ltips, true) : null;
    const rightHand = (rActive || !lActive) ? _buildHandLandmarks(rx, ry, rtips, false) : null;
    const frame = extractPovFrameVector(leftHand, rightHand, { isWebcamMode: true });
    sequence.push(Array.from(frame));
  }
  return sequence;
}

/**
 * Chuyển đổi một mẫu bài giảng Robot VSL từ `public/models/lesson_templates.json`
 * sang chuỗi 35 timesteps x 162 chiều (POV hoặc Observer) để nhận diện DTW đồng bộ 1-1 với bài Robot dạy.
 * @param {Object} entry - { poseKey, twoHanded, targetCurls, trajectory }
 * @param {'pov'|'observer'} [mode='pov']
 * @returns {Array<Array<number>>} sequence 35x162
 */
export function lessonTemplateToSequence(entry, mode = 'pov') {
  if (!entry || typeof entry !== 'object') return [];
  const traj = Array.isArray(entry.trajectory) ? entry.trajectory : [];
  const fallbackCurls = Array.isArray(entry.targetCurls) && entry.targetCurls.length >= 5
    ? entry.targetCurls
    : [0.25, 0.25, 0.25, 0.25, 0.25];

  const outSequence = [];
  const trajLen = traj.length;
  for (let t = 0; t < TIME_STEPS; t++) {
    const p = t / (TIME_STEPS - 1);
    const srcIdx = trajLen > 1 ? Math.min(trajLen - 1, Math.round(p * (trajLen - 1))) : 0;
    const pt = trajLen > 0 && Array.isArray(traj[srcIdx]) ? traj[srcIdx] : [0, 0, 0, ...fallbackCurls];

    const dx = Number.isFinite(pt[0]) ? pt[0] : 0;
    const dy = Number.isFinite(pt[1]) ? pt[1] : 0;
    const c0 = Number.isFinite(pt[3]) ? pt[3] : fallbackCurls[0];
    const c1 = Number.isFinite(pt[4]) ? pt[4] : fallbackCurls[1];
    const c2 = Number.isFinite(pt[5]) ? pt[5] : fallbackCurls[2];
    const c3 = Number.isFinite(pt[6]) ? pt[6] : fallbackCurls[3];
    const c4 = Number.isFinite(pt[7]) ? pt[7] : fallbackCurls[4];

    const tips = [
      1.35 - Math.max(0, Math.min(1, c0)) * 0.45,
      1.65 - Math.max(0, Math.min(1, c1)) * 0.80,
      1.70 - Math.max(0, Math.min(1, c2)) * 0.85,
      1.55 - Math.max(0, Math.min(1, c3)) * 0.70,
      1.45 - Math.max(0, Math.min(1, c4)) * 0.60,
    ];

    const wx = Math.max(0.18, Math.min(0.82, 0.5 + dx * 0.12));
    const wy = Math.max(0.18, Math.min(0.85, 0.55 - dy * 0.12));
    const rightHand = _buildHandLandmarks(wx, wy, tips, false);
    const leftHand = entry.twoHanded ? _buildHandLandmarks(1 - wx, wy, tips, true) : null;
    const frame = mode === 'observer'
      ? povToObserverFrameVector162(leftHand, rightHand)
      : extractPovFrameVector(leftHand, rightHand, { isWebcamMode: true });
    outSequence.push(Array.from(frame));
  }

  return outSequence;
}

/**
 * Định nghĩa các ký hiệu từ Robot Avatar VSL (signLibrary.js)
 * để tích hợp vào hệ thống nhận diện camera (POV/Observer).
 */
export const AVATAR_POSE_DEFINITIONS = Object.entries(SIGN_AVATAR_POSES).map(([key, pose]) => {
  const seq = avatarPoseFramesToSequence(pose.frames || []);
  return {
    label: key,
    title: pose.name || key,
    spokenVi: pose.name || key,
    cluster: HandShapeClusters.OPEN_PALM,
    handShape: (pose.frames && pose.frames[0] && pose.frames[0].rHand && pose.frames[0].rHand.shape) || 'OPEN_PALM',
    wristX: 0.5,
    wristY: 0.5,
    sequence: seq.length > 0 ? seq : null,
    isAvatarPose: true,
  };
});

/**
 * Tổng hợp toàn bộ định nghĩa từ vựng (baseline + robot avatar poses)
 */
export const ALL_GESTURE_DEFINITIONS = [
  ...VOCABULARY_DEFINITIONS,
  ...FINGERSPELLING_DEFINITIONS,
  ...AVATAR_POSE_DEFINITIONS
];

const DEFINITIONS_MAP = new Map(ALL_GESTURE_DEFINITIONS.map(d => [d.label, d]));

/**
 * Sinh tập chuỗi mẫu chuẩn 35 bước cho một cử chỉ
 */
export function generateGestureSequence(gestureOrDef) {
  const def = typeof gestureOrDef === 'string'
    ? (DEFINITIONS_MAP.get(gestureOrDef) || { label: gestureOrDef, handShape: 'OPEN_PALM', wristX: 0.5, wristY: 0.5 })
    : gestureOrDef;

  const sequence = [];
  const baseWristX = def.wristX !== undefined ? def.wristX : 0.5;
  const baseWristY = def.wristY !== undefined ? def.wristY : 0.5;

  for (let t = 0; t < TIME_STEPS; t++) {
    const p = t / (TIME_STEPS - 1);
    let dx = 0;
    let dy = 0;

    if (typeof def.traj === 'function') {
      const offset = def.traj(p);
      dx = offset.dx || 0;
      dy = offset.dy || 0;
    }

    const frame = createSyntheticFrame({
      isRight: def.isRight !== false,
      isLeft: Boolean(def.isLeft),
      handShape: def.handShape || 'OPEN_PALM',
      customTips: def.customTips || null,
      wristX: baseWristX + dx,
      wristY: baseWristY + dy,
      armMotionX: dx,
      armMotionY: dy,
      progress: p
    });

    sequence.push(frame);
  }

  return sequence;
}

/**
 * Tạo biến thể thực tế (rotation, scale, temporal) từ chuỗi gốc
 * Dựa trên: "Skeleton-Based Data Augmentation for Sign Language Recognition" (MDPI)
 * @param {Array<Array<number>>} baseSeq - Chuỗi gốc 35x162
 * @param {Object} options - { nVariants: number, rotationDeg: number, scaleRange: [min,max], temporalWarp: number }
 * @returns {Array<Array<Array<number>>>} Mảng các chuỗi biến thể
 */
export function generateRealisticVariants(baseSeq, options = {}) {
  const {
    nVariants = 5,
    rotationDeg = 30,      // ±30 độ
    scaleRange = [0.8, 1.2], // ±20%
    temporalWarp = 0.3     // ±30% tốc độ
  } = options;

  if (!baseSeq || baseSeq.length === 0) return [];

  const variants = [];
  const seqLen = baseSeq.length;
  const featDim = baseSeq[0].length;

  for (let v = 0; v < nVariants; v++) {
    // Random parameters per variant
    const rotZ = (Math.random() - 0.5) * 2 * (rotationDeg * Math.PI / 180); // radians
    const scale = scaleRange[0] + Math.random() * (scaleRange[1] - scaleRange[0]);
    const warpFactor = 1 + (Math.random() - 0.5) * 2 * temporalWarp; // 0.7 to 1.3

    // 1. Rotation: apply to arm/hand coordinates in the 162-dim frame
    // Frame structure: leftArm(10), rightArm(10), leftHand(69), rightHand(69), interHand(4)
    // Hand features: 21 points * 3 = 63 coords (indices 20-82 for left, 89-151 for right)
    const rotatedSeq = baseSeq.map(frame => {
      const newFrame = [...frame];
      const cosR = Math.cos(rotZ);
      const sinR = Math.sin(rotZ);

      // Rotate left hand coordinates (indices 20-82: 21 points * 3)
      for (let i = 20; i <= 82; i += 3) {
        if (i + 1 < featDim) {
          const x = frame[i];
          const y = frame[i + 1];
          newFrame[i] = x * cosR - y * sinR;
          newFrame[i + 1] = x * sinR + y * cosR;
        }
      }
      // Rotate right hand coordinates (indices 89-151: 21 points * 3)
      for (let i = 89; i <= 151; i += 3) {
        if (i + 1 < featDim) {
          const x = frame[i];
          const y = frame[i + 1];
          newFrame[i] = x * cosR - y * sinR;
          newFrame[i + 1] = x * sinR + y * cosR;
        }
      }
      // Rotate arm coordinates (leftArm: 1-2, 5-6; rightArm: 11-12, 15-16)
      // wristX, wristY
      [[1, 2], [5, 6], [11, 12], [15, 16]].forEach(([ix, iy]) => {
        if (ix < featDim && iy < featDim) {
          const x = frame[ix];
          const y = frame[iy];
          newFrame[ix] = x * cosR - y * sinR;
          newFrame[iy] = x * sinR + y * cosR;
        }
      });
      // Inter-hand deltaX, deltaY (158, 159)
      if (158 < featDim && 159 < featDim) {
        const x = frame[158];
        const y = frame[159];
        newFrame[158] = x * cosR - y * sinR;
        newFrame[159] = x * sinR + y * cosR;
      }

      return newFrame;
    });

    // 2. Scale: multiply spatial coordinates by scale factor
    const scaledSeq = rotatedSeq.map(frame => {
      const newFrame = [...frame];
      // Scale arm/hand/inter spatial coords (not presence flags, not angles)
      // Indices to scale: arm coords (1,2,5,6,11,12,15,16), hand coords (20-82, 89-151), inter (158-161)
      const spatialIndices = [
        1, 2, 5, 6, 11, 12, 15, 16,  // arm coords
        ...Array.from({ length: 63 }, (_, i) => 20 + i),  // left hand 21*3
        ...Array.from({ length: 63 }, (_, i) => 89 + i),  // right hand 21*3
        158, 159, 160, 161  // inter-hand
      ];
      spatialIndices.forEach(i => {
        if (i < featDim && ![0, 10, 20+63, 89+63, 88, 157].includes(i)) { // skip presence flags
          newFrame[i] = frame[i] * scale;
        }
      });
      return newFrame;
    });

    // 3. Temporal warp: resample sequence to different speed
    const warpedSeq = resampleSequence(scaledSeq, 
      scaledSeq.map((_, i) => i * warpFactor), 
      TIME_STEPS
    );

    variants.push(warpedSeq);
  }

  return variants;
}

/**
 * Trả về danh sách mẫu cơ sở chuẩn hóa mặc định (Đầy đủ 140+ mẫu + variants)
 */
export function getBaselineDataset(targetMode = 'pov') {
  const samples = [];

  ALL_GESTURE_DEFINITIONS.forEach((def, index) => {
    const seq = def.sequence || generateGestureSequence(def);
    const baseId = `baseline_${targetMode}_${def.label}_${index + 1}`;

    // 1. Mẫu gốc
    samples.push({
      id: `${baseId}_orig`,
      label: def.label,
      title: def.title,
      spokenVi: def.spokenVi,
      spokenEn: def.spokenEn || def.spokenVi,
      cluster: def.cluster || HandShapeClusters.OPEN_PALM,
      tag: 'original',
      sequence: seq
    });

    // 2. Variants thực tế (rotation ±30°, scale ±20%, temporal ±30%)
    const variants = generateRealisticVariants(seq, { nVariants: 3 });
    variants.forEach((varSeq, vIdx) => {
      samples.push({
        id: `${baseId}_var${vIdx + 1}`,
        label: def.label,
        title: def.title,
        spokenVi: def.spokenVi,
        spokenEn: def.spokenEn || def.spokenVi,
        cluster: def.cluster || HandShapeClusters.OPEN_PALM,
        tag: 'variant',
        sequence: varSeq
      });
    });

    // 3. Mẫu biến thiên tốc độ (+15% nhanh) - legacy
    const fastSeq = seq.filter((_, i) => i % 6 !== 0);
    while (fastSeq.length < TIME_STEPS) {
      fastSeq.push([...fastSeq[fastSeq.length - 1]]);
    }
    samples.push({
      id: `${baseId}_fast`,
      label: def.label,
      title: def.title,
      spokenVi: def.spokenVi,
      spokenEn: def.spokenEn || def.spokenVi,
      cluster: def.cluster || HandShapeClusters.OPEN_PALM,
      tag: 'fast',
      sequence: fastSeq.slice(0, TIME_STEPS)
    });
  });

  return samples;
}
