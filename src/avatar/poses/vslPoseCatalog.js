/**
 * Chức năng duy nhất: Điều phối trung tâm toàn bộ danh mục 100+ cử chỉ VSL 3D và 36 ký tự đánh vần ngón tay từ 5 mô-đun chủ đề, đặt lại tay trái/cổ tay sạch trước khi vẽ và áp ràng buộc sinh cơ học sau khi áp tư thế.
 * Đầu vào: Mã cử chỉ (`poseKey`), thời gian hoạt ảnh (`t`), thời lượng chu kỳ (`animDuration`) và các tham chiếu/hook của rig avatar.
 * Đầu ra: Hàm `applyVslSignPose(poseKey, t, options)`.
 * Phụ thuộc: `./greetingsPoses.js`, `./dailyNeedsPoses.js`, `./medicalSosPoses.js`, `./fingerspellingPoses.js`, `./corpusPoses.js`.
 */

import { applyGreetingsPose } from './greetingsPoses.js';
import { applyDailyNeedsPose } from './dailyNeedsPoses.js';
import { applyMedicalSosPose } from './medicalSosPoses.js';
import { applyFingerspellingPose } from './fingerspellingPoses.js';
import { applyCorpusPose } from './corpusPoses.js';

const TOPIC_POSE_HANDLERS = [
  applyGreetingsPose,
  applyDailyNeedsPose,
  applyMedicalSosPose,
  applyFingerspellingPose,
  applyCorpusPose
];

/**
 * Đặt góc xoay sấp/ngửa cẳng tay (forearm pronation/supination quanh trục cục bộ Y).
 * Hỗ trợ cả rig mới có `forearmTwistGroup` lẫn mock rig cũ fallback sang `elbowGroup.rotation.y`.
 * @param {object} arm
 * @param {number} [twistY=0]
 */
export function setForearmTwist(arm, twistY = 0) {
  if (!arm) return;
  const val = Number.isFinite(twistY) ? twistY : 0;
  if (arm.forearmTwistGroup) {
    arm.forearmTwistGroup.rotation.set(0, val, 0);
    if (arm.elbowGroup) {
      arm.elbowGroup.rotation.y = 0;
      arm.elbowGroup.rotation.z = 0;
    }
  } else if (arm.elbowGroup) {
    arm.elbowGroup.rotation.y = val;
    arm.elbowGroup.rotation.z = 0;
  }
}

/**
 * Bộ chuyển động VSL chuẩn hóa 100+ cử chỉ với không gian ký hiệu phía trước ngực.
 * Nếu poseKey không thuộc danh mục hỗ trợ, đưa về tư thế nghỉ chuẩn (không vẫy chào sai).
 */
export function applyVslSignPose(
  poseKey,
  t,
  {
    animDuration,
    rArm,
    lArm,
    headGroup,
    curlFinger,
    resetLeftArm,
    resetToRestPose,
    enforceArmConstraints
  }
) {
  if (!rArm || !lArm) return;

  const safeDur = Number.isFinite(animDuration) && animDuration > 0 ? animDuration : 2.0;
  const safeT = Number.isFinite(t) ? t : 0;
  const phase = ((safeT % safeDur) + safeDur) % safeDur / safeDur;
  const wave = Math.sin(phase * Math.PI * 2);
  const waveAbs = Math.abs(wave);

  // Tư thế mặc định thả lỏng tự nhiên của tay trái và xóa xoay cổ tay/cẳng tay cũ (tránh rò rỉ từ pose trước)
  resetLeftArm();
  rArm.wristGroup.rotation.set(0, 0, 0);
  setForearmTwist(rArm, 0);
  setForearmTwist(lArm, 0);
  if (headGroup) headGroup.rotation.set(0, 0, 0);

  const ctx = { rArm, lArm, headGroup, phase, wave, waveAbs, curlFinger, setForearmTwist };
  let matched = false;
  for (const handler of TOPIC_POSE_HANDLERS) {
    if (handler(poseKey, ctx)) {
      matched = true;
      break;
    }
  }

  // Mặc định: pose lạ -> tư thế nghỉ, không vẫy chào sai như đúng cử chỉ
  if (!matched) {
    resetToRestPose();
  }

  // Ràng buộc giải phẫu & không gian ký hiệu phía trước thân (z > 0.14, elbow.x < 0, elbow.z === 0)
  if (rArm.elbowGroup) rArm.elbowGroup.rotation.z = 0;
  if (lArm.elbowGroup) lArm.elbowGroup.rotation.z = 0;
  enforceArmConstraints(rArm, 1);
  enforceArmConstraints(lArm, -1);
}
