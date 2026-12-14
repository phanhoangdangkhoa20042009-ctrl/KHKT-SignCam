/**
 * Chức năng duy nhất: Nội suy biên độ sinh học 3 pha (Preparation -> Stroke -> Retraction) và quỹ đạo đa khung hình (Multi-Keyframe) hiệu chuẩn theo corpus 33 video người ký hiệu VSL thật.
 * Đầu vào: Cánh tay phải (`rightArm`), mã cử chỉ (`poseKey`), thời gian hoạt ảnh (`t`) và thời lượng từ (`duration`).
 * Đầu ra: Hàm `applyMultiKeyframeMotion(rightArm, poseKey, t, duration)` cùng hằng số `HUMAN_ENVELOPE`, `MULTI_KEYFRAMES`.
 * Phụ thuộc: Không có phụ thuộc ngoài (thuần toán học JS).
 */

/** Biên độ Sinh học 3 pha dịu nhẹ & đồng pha (Preparation -> Stroke -> Retraction), không đẩy vai đập biên clamp */
export const HUMAN_ENVELOPE = [
  { t: 0.00, envSh: 0.08, envEl: 0.05 },
  { t: 0.25, envSh: -0.06, envEl: -0.04 },
  { t: 0.50, envSh: -0.05, envEl: -0.03 },
  { t: 0.75, envSh: -0.06, envEl: -0.04 },
  { t: 1.00, envSh: 0.08, envEl: 0.05 }
];

/** Bảng quỹ đạo Multi-Keyframe đặc trưng cho các cử chỉ VSL cốt lõi */
export const MULTI_KEYFRAMES = {
  chao_ban: [
    { t: 0.0, rsx: 0.02, rsy: -0.05, rex: 0.02, rwx: 0.0, rwy: -0.10 },
    { t: 0.35, rsx: -0.04, rsy: 0.10, rex: -0.04, rwx: 0.06, rwy: 0.18 },
    { t: 0.70, rsx: -0.03, rsy: -0.08, rex: -0.05, rwx: -0.04, rwy: -0.18 },
    { t: 1.0, rsx: 0.02, rsy: -0.05, rex: 0.02, rwx: 0.0, rwy: -0.10 }
  ],
  tam_biet: [
    { t: 0.0, rsx: 0.0, rsy: -0.04, rex: 0.0, rwx: 0.0, rwy: 0.14 },
    { t: 0.5, rsx: -0.04, rsy: 0.08, rex: -0.04, rwx: 0.08, rwy: -0.16 },
    { t: 1.0, rsx: 0.0, rsy: -0.04, rex: 0.0, rwx: 0.0, rwy: 0.14 }
  ],
  cam_on: [
    { t: 0.0, rsx: -0.06, rsy: 0.08, rex: -0.08, rwx: 0.08, rwy: 0.0 },
    { t: 0.55, rsx: 0.04, rsy: -0.04, rex: 0.06, rwx: -0.10, rwy: 0.0 },
    { t: 1.0, rsx: 0.02, rsy: -0.02, rex: 0.03, rwx: -0.06, rwy: 0.0 }
  ],
  xin_loi: [
    { t: 0.0, rsx: 0.0, rsy: 0.06, rex: -0.03, rwx: 0.0, rwy: 0.0 },
    { t: 0.33, rsx: -0.05, rsy: 0.12, rex: -0.06, rwx: 0.05, rwy: 0.06 },
    { t: 0.66, rsx: -0.05, rsy: -0.04, rex: -0.03, rwx: -0.05, rwy: -0.06 },
    { t: 1.0, rsx: 0.0, rsy: 0.06, rex: -0.03, rwx: 0.0, rwy: 0.0 }
  ],
  doi_bung: [
    { t: 0.0, rsx: 0.0, rsy: 0.02, rex: 0.0, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.03, rsy: 0.10, rex: -0.04, rwx: 0.04, rwy: 0.0 },
    { t: 1.0, rsx: 0.0, rsy: 0.02, rex: 0.0, rwx: 0.0, rwy: 0.0 }
  ],
  an: [
    { t: 0.0, rsx: 0.02, rsy: -0.02, rex: 0.03, rwx: 0.04, rwy: 0.0 },
    { t: 0.5, rsx: -0.04, rsy: 0.08, rex: -0.05, rwx: -0.06, rwy: 0.0 },
    { t: 1.0, rsx: 0.02, rsy: -0.02, rex: 0.03, rwx: 0.04, rwy: 0.0 }
  ],
  uong_nuoc: [
    { t: 0.0, rsx: 0.02, rsy: 0.04, rex: 0.04, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.06, rsy: -0.06, rex: -0.08, rwx: -0.14, rwy: 0.0 },
    { t: 1.0, rsx: 0.02, rsy: 0.04, rex: 0.04, rwx: 0.0, rwy: 0.0 }
  ],
  can_nuoc: [
    { t: 0.0, rsx: 0.0, rsy: 0.0, rex: 0.03, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.08, rsy: 0.06, rex: -0.10, rwx: -0.10, rwy: 0.0 },
    { t: 1.0, rsx: 0.0, rsy: 0.0, rex: 0.03, rwx: 0.0, rwy: 0.0 }
  ],
  khong_dong_y: [
    { t: 0.0, rsx: -0.03, rsy: -0.10, rex: -0.03, rwx: 0.0, rwy: -0.12 },
    { t: 0.5, rsx: -0.03, rsy: 0.12, rex: -0.03, rwx: 0.0, rwy: 0.12 },
    { t: 1.0, rsx: -0.03, rsy: -0.10, rex: -0.03, rwx: 0.0, rwy: -0.12 }
  ],
  khoe_khong: [
    { t: 0.0, rsx: 0.0, rsy: -0.02, rex: 0.0, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.04, rsy: 0.08, rex: -0.04, rwx: 0.06, rwy: 0.08 },
    { t: 1.0, rsx: 0.0, rsy: -0.02, rex: 0.0, rwx: 0.0, rwy: 0.0 }
  ],
  doi_dien: [
    { t: 0.0, rsx: 0.0, rsy: -0.04, rex: 0.0, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.03, rsy: 0.08, rex: -0.04, rwx: 0.04, rwy: 0.06 },
    { t: 1.0, rsx: 0.0, rsy: -0.04, rex: 0.0, rwx: 0.0, rwy: 0.0 }
  ],
  mua_dong: [
    { t: 0.0, rsx: 0.0, rsy: -0.03, rex: 0.0, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.03, rsy: 0.06, rex: -0.03, rwx: 0.02, rwy: 0.04 },
    { t: 1.0, rsx: 0.0, rsy: -0.03, rex: 0.0, rwx: 0.0, rwy: 0.0 }
  ],
  them: [
    { t: 0.0, rsx: 0.0, rsy: 0.0, rex: 0.0, rwx: 0.02, rwy: 0.0 },
    { t: 0.5, rsx: -0.04, rsy: 0.06, rex: -0.04, rwx: -0.05, rwy: 0.0 },
    { t: 1.0, rsx: 0.0, rsy: 0.0, rex: 0.0, rwx: 0.02, rwy: 0.0 }
  ],
  gia_dinh: [
    { t: 0.0, rsx: 0.0, rsy: -0.06, rex: 0.0, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.03, rsy: 0.08, rex: -0.03, rwx: 0.04, rwy: 0.06 },
    { t: 1.0, rsx: 0.0, rsy: -0.06, rex: 0.0, rwx: 0.0, rwy: 0.0 }
  ],
  o_dau: [
    { t: 0.0, rsx: 0.0, rsy: -0.05, rex: 0.0, rwx: 0.0, rwy: -0.08 },
    { t: 0.5, rsx: -0.03, rsy: 0.08, rex: -0.03, rwx: 0.04, rwy: 0.08 },
    { t: 1.0, rsx: 0.0, rsy: -0.05, rex: 0.0, rwx: 0.0, rwy: -0.08 }
  ],
  mat_troi: [
    { t: 0.0, rsx: 0.0, rsy: -0.05, rex: 0.0, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.04, rsy: 0.08, rex: -0.03, rwx: 0.05, rwy: 0.08 },
    { t: 1.0, rsx: 0.0, rsy: -0.05, rex: 0.0, rwx: 0.0, rwy: 0.0 }
  ],
  may_troi: [
    { t: 0.0, rsx: 0.0, rsy: -0.06, rex: 0.0, rwx: 0.0, rwy: 0.0 },
    { t: 0.5, rsx: -0.03, rsy: 0.08, rex: -0.03, rwx: 0.04, rwy: 0.06 },
    { t: 1.0, rsx: 0.0, rsy: -0.06, rex: 0.0, rwx: 0.0, rwy: 0.0 }
  ]
};

const DEFAULT_KEYFRAMES = [
  { t: 0.0, rsx: 0.0, rsy: -0.02, rex: 0.0, rwx: 0.0, rwy: 0.0 },
  { t: 0.5, rsx: -0.03, rsy: 0.05, rex: -0.03, rwx: 0.03, rwy: 0.04 },
  { t: 1.0, rsx: 0.0, rsy: -0.02, rex: 0.0, rwx: 0.0, rwy: 0.0 }
];

/**
 * Cộng biên độ sinh học 3 pha dịu nhẹ (đồng pha u ∈ [0, 1] & đối xứng trên tay trái khi tay trái đang hoạt động)
 * và độ lệch quỹ đạo Multi-Keyframe vào cánh tay.
 * Lưu ý: được bỏ qua khi phát clip 3D trực tiếp từ `vslMotionLibrary` (`motionSource === 'video_3d'`).
 */
export function applyMultiKeyframeMotion(rightArm, poseKey, t, duration = 1.4, leftArm = null) {
  if (!poseKey || !rightArm) return;
  const dur = Math.max(0.25, Number(duration) || 1.4);
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;
  const u = Math.min(1, Math.max(0, (safeT % dur) / dur));
  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

  // 1. Biên độ Sinh học 3 pha (Preparation -> Active Stroke -> Retraction) dịu nhẹ & đồng pha:
  let e0 = HUMAN_ENVELOPE[0];
  let e1 = HUMAN_ENVELOPE[HUMAN_ENVELOPE.length - 1];
  for (let i = 0; i < HUMAN_ENVELOPE.length - 1; i++) {
    if (u >= HUMAN_ENVELOPE[i].t && u <= HUMAN_ENVELOPE[i + 1].t) {
      e0 = HUMAN_ENVELOPE[i];
      e1 = HUMAN_ENVELOPE[i + 1];
      break;
    }
  }
  const envA = ease((u - e0.t) / Math.max(1e-4, e1.t - e0.t));
  const envSh = e0.envSh + (e1.envSh - e0.envSh) * envA;
  const envEl = e0.envEl + (e1.envEl - e0.envEl) * envA;

  // Co giãn biên độ nhẹ theo độ nâng vai để tránh đập biên clamp và không làm cứng khuỷu tay
  const baseElevR = Math.abs(rightArm.group.rotation.x);
  const envScaleR = Math.min(0.85, Math.max(0.35, (baseElevR - 0.20) / 0.85));
  rightArm.group.rotation.x += envSh * envScaleR;
  rightArm.elbowGroup.rotation.x += envEl * envScaleR;

  // Áp dụng đối xứng lên tay trái CHỈ khi tay trái đang tham gia ký hiệu (được nâng khỏi tư thế nghỉ -0.26)
  if (leftArm && leftArm.group && leftArm.elbowGroup) {
    const baseElevL = Math.abs(leftArm.group.rotation.x);
    if (baseElevL > 0.36) {
      const envScaleL = Math.min(0.85, Math.max(0.35, (baseElevL - 0.20) / 0.85));
      leftArm.group.rotation.x += envSh * envScaleL;
      leftArm.elbowGroup.rotation.x += envEl * envScaleL;
    }
  }

  // 2. Quỹ đạo nhiều pha (Multi-Keyframe) đặc trưng từng từ vựng VSL
  const frames = MULTI_KEYFRAMES[poseKey] || DEFAULT_KEYFRAMES;

  let f0 = frames[0];
  let f1 = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (u >= frames[i].t && u <= frames[i + 1].t) {
      f0 = frames[i];
      f1 = frames[i + 1];
      break;
    }
  }
  const span = Math.max(1e-4, f1.t - f0.t);
  const localA = ease((u - f0.t) / span);
  const lerp = (a, b) => a + (b - a) * localA;

  rightArm.group.rotation.x += lerp(f0.rsx, f1.rsx);
  rightArm.group.rotation.y += lerp(f0.rsy, f1.rsy);
  rightArm.elbowGroup.rotation.x += lerp(f0.rex, f1.rex);
  if (rightArm.wristGroup && rightArm.wristGroup.rotation) {
    rightArm.wristGroup.rotation.x += lerp(f0.rwx, f1.rwx);
    rightArm.wristGroup.rotation.y += lerp(f0.rwy, f1.rwy);
  }
}
