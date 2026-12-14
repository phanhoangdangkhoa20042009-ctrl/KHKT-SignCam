/**
 * Landmark Avatar Mapper — Chuyển 21 landmark MediaPipe thành góc xoay avatar 3D.
 *
 * Dùng cho "Robot Avatar" (chế độ POV · Avatar): avatar 3D bám theo tay thật
 * của người dùng thay vì chỉ phát ký hiệu dựng sẵn.
 *
 * Toạ độ MediaPipe: x ∈ [0,1] (0 = trái khung hình), y ∈ [0,1] (0 = trên khung hình).
 * Ánh xạ là heuristic (không phải IK chuẩn xác) nhưng ổn định, không rung,
 * và tận dụng bộ One-Euro đã lọc ở tầng HandEngine.
 */

import { KalidokitSolver } from './humanoid/kalidokitSolver.js';

/** Thứ tự ngón tay trong rig 3D (khớp với threeAvatarRenderer._createArm) */
export const FINGER_ORDER = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/** Vị trí vai avatar trong khung chuẩn hoá 0..1 (x sang phải, y xuống) */
const AVATAR_SHOULDER = {
  left: { x: 0.40, y: 0.30 },
  right: { x: 0.60, y: 0.30 }
};

const MAX_ELEVATION = 1.45;
const MAX_LATERAL = 0.55;
const NOMINAL_REACH = 0.45;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Độ cong 5 ngón (0 = xòe thẳng, ~1.2 = nắm chặt) — dùng chung solver Kalidokit */
export function solveFingerCurls(landmarks) {
  return KalidokitSolver.solveHandFingers(landmarks);
}

/**
 * Ánh xạ 1 bàn tay MediaPipe → góc xoay vai/khuỷu/cổ tay + độ cong ngón.
 * @param {Array<{x:number,y:number,z?:number}>} landmarks 21 điểm MediaPipe
 * @param {{side?: 'left'|'right', mirror?: boolean}} options
 * @returns {null | {side, shoulder, elbow, wrist, fingers, reach, palmLength}}
 */
export function mapHandToArmPose(landmarks, options = {}) {
  if (!landmarks || landmarks.length < 21) return null;

  const side = options.side === 'left' ? 'left' : 'right';
  const mirror = Boolean(options.mirror);

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];

  // Camera selfie bị mirror: đảo trục x để avatar bám đúng tay trái/phải
  const hx = mirror ? 1 - wrist.x : wrist.x;
  const hy = wrist.y;

  const shoulderAnchor = AVATAR_SHOULDER[side];
  const dx = hx - shoulderAnchor.x;
  const dy = hy - shoulderAnchor.y;
  const reach = Math.hypot(dx, dy);

  // Tay cao hơn vai → nâng cánh tay lên (trục X âm đưa tay về phía trước +Z)
  // Giới hạn shoulder.x ∈ [-1.65, -0.15] để cánh tay luôn hướng ra trước ngực, không gập ra sau
  const elevation = clamp(-dy * 2.4, -0.75, MAX_ELEVATION);
  const shoulderX = clamp(-elevation, -1.65, -0.15);
  // Lệch ngang so với vai
  const lateral = clamp(dx * 2.2, -1, 1) * MAX_LATERAL;
  // Tay sát người → khuỷu co nhiều hơn; trong Three.js trục X âm (elbow.x < 0) gập cẳng tay về phía trước (+Z)
  const reachRatio = clamp(reach / NOMINAL_REACH, 0, 1);
  const elbow = -clamp(0.45 + (1 - reachRatio) * 1.05, 0.30, 1.90);

  // Quy ước: cánh tay phải lệch phải -> z âm; cánh tay trái lệch trái -> z dương (đối xứng)
  return {
    side,
    shoulder: { x: shoulderX, y: clamp(lateral * 0.18, -0.25, 0.25), z: -lateral },
    elbow: { x: elbow, y: 0, z: 0 },
    wrist: { x: clamp(-0.14 - (1 - reachRatio) * 0.12, -0.75, 0.75), y: 0, z: clamp(-lateral * 0.35, -0.55, 0.55) },
    fingers: solveFingerCurls(landmarks),
    reach,
    palmLength: Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y)
  };
}

/**
 * Ánh xạ cả 2 bàn tay.
 * @returns {{left: object|null, right: object|null}}
 */
export function mapHandsToAvatar(landmarks = {}, options = {}) {
  return {
    left: landmarks.left ? mapHandToArmPose(landmarks.left, { side: 'left', mirror: options.mirror }) : null,
    right: landmarks.right ? mapHandToArmPose(landmarks.right, { side: 'right', mirror: options.mirror }) : null
  };
}
