/**
 * Chức năng duy nhất: Phản chiếu trực tiếp (Live Landmark Mirror) 21 điểm landmark bàn tay MediaPipe lên cánh tay 3D của avatar bằng Quaternion SLERP, áp dụng đầy đủ cả wrist.x và wrist.z cùng gập ngón tay giải phẫu.
 * Đầu vào: Dữ liệu landmark `{ leftHand, rightHand, mirrored }`, đối tượng cánh tay (`arm`), phía (`'left' | 'right'`) và các callback tư thế nghỉ/ràng buộc.
 * Đầu ra: Các hàm `mapLandmarkInputToLivePose(input)` và `applyLiveHandToRig(arm, side, live, hooks)`.
 * Phụ thuộc: `three`, `../landmarkAvatarMapper.js`, `./biomechanicalConstraints.js`.
 */

import * as THREE from 'three';
import { mapHandsToAvatar, FINGER_ORDER } from '../landmarkAvatarMapper.js';
import { getForearmTwist, setForearmTwist } from './biomechanicalConstraints.js';

const _qCurr = new THREE.Quaternion();
const _qTgt = new THREE.Quaternion();
const _eTmp = new THREE.Euler(0, 0, 0, 'XYZ');

const FINGER_RATIOS = [1.05, 1.15, 0.78];
const THUMB_RATIOS = [1.05, 0.85, 0.72];

function _slerpEulerTarget(bone, tx, ty, tz, blend) {
  if (!bone || !bone.rotation || !bone.quaternion) return;
  _qCurr.setFromEuler(bone.rotation).normalize();
  _eTmp.set(tx || 0, ty || 0, tz || 0, 'XYZ');
  _qTgt.setFromEuler(_eTmp).normalize();
  _qCurr.slerp(_qTgt, blend);
  bone.quaternion.copy(_qCurr);
}

/**
 * Chuyển đổi gói landmark MediaPipe (21 khớp mỗi tay) sang góc mục tiêu cho tay trái & tay phải của avatar 3D.
 * @param {null | {leftHand?: Array, rightHand?: Array, mirrored?: boolean}} input
 */
export function mapLandmarkInputToLivePose(input) {
  if (!input) {
    return { left: null, right: null };
  }
  return mapHandsToAvatar(
    { left: input.leftHand, right: input.rightHand },
    { mirror: Boolean(input.mirrored) }
  );
}

/**
 * Trộn tư thế live (landmark thật) vào rig với hệ số blend 0.55 bằng Quaternion SLERP (vai + cổ tay cả X & Z) để chống rung và giữ an toàn giải phẫu.
 */
export function applyLiveHandToRig(arm, side, live, { resetArmFn, enforceConstraintsFn }) {
  if (!arm) return;
  if (!live) {
    if (typeof resetArmFn === 'function') resetArmFn(side);
    return;
  }
  const blend = 0.55;
  const lerp = (current, target) => current + (target - current) * blend;
  const dir = side === 'left' ? -1 : 1;

  _slerpEulerTarget(arm.group, live.shoulder.x, live.shoulder.y, live.shoulder.z, blend);

  arm.elbowGroup.rotation.x = lerp(arm.elbowGroup.rotation.x, live.elbow.x);
  arm.elbowGroup.rotation.z = 0;

  if (typeof live.forearmTwistY === 'number' && Number.isFinite(live.forearmTwistY)) {
    setForearmTwist(arm, lerp(getForearmTwist(arm), live.forearmTwistY));
  } else if (typeof live.elbow?.y === 'number' && Number.isFinite(live.elbow.y)) {
    setForearmTwist(arm, lerp(getForearmTwist(arm), live.elbow.y));
  }

  // Áp dụng đầy đủ cả wrist.x, wrist.y và wrist.z (khắc phục lỗi bỏ rơi wrist.x trước đây)
  _slerpEulerTarget(
    arm.wristGroup,
    Number.isFinite(live.wrist?.x) ? live.wrist.x : 0,
    Number.isFinite(live.wrist?.y) ? live.wrist.y : 0,
    Number.isFinite(live.wrist?.z) ? live.wrist.z : 0,
    blend
  );

  arm.fingers.forEach((finger, idx) => {
    const rawCurl = live.fingers[FINGER_ORDER[idx]];
    if (typeof rawCurl !== 'number' || !Number.isFinite(rawCurl)) return;
    const curl = Math.max(0, Math.min(1.45, rawCurl));
    const isThumb = finger.name === 'thumb' || idx === 0;
    const ratios = isThumb ? THUMB_RATIOS : FINGER_RATIOS;
    finger.phalanxes.forEach((seg, si) => {
      const targetX = -curl * (ratios[si] ?? 0.78);
      seg.rotation.x = lerp(seg.rotation.x, targetX);
      if (isThumb && si === 0) {
        seg.rotation.y = lerp(seg.rotation.y, dir * -curl * 0.16);
        seg.rotation.z = lerp(seg.rotation.z, dir * -curl * 0.30);
      }
    });
  });

  if (typeof enforceConstraintsFn === 'function') {
    enforceConstraintsFn(arm, dir);
  }
}
