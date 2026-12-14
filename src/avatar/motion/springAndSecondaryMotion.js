/**
 * Chức năng duy nhất: Xử lý chuyển tiếp đồng cấu âm bằng Quaternion SLERP (pose snapshot/blend), giảm chấn lò xo tới hạn theo góc địa trắc (geodesic SLERP spring), hồi tư thế nghỉ mượt cuối chuỗi, biểu cảm phi thủ công NMM và chuyển động phụ hữu cơ.
 * Đầu vào: Trạng thái rig avatar (`rightArm`, `leftArm`, `headGroup`, `torsoGroup`, `chestMesh`, `leftBrow/rightBrow`, `mouthMesh`, `leftEye/rightEye`, `leftEyelid/rightEyelid`), bảng vận tốc lò xo và bước thời gian `dt`.
 * Đầu ra: Các hàm `capturePoseState`, `blendPoseState`, `dampSpring`, `springBlendPoseState`, `applyFacialNmm`, `applyOrganicSecondaryMotion`, `applyCoarticulationOrSpring`, `advanceSequenceQueue`.
 * Phụ thuộc: `three`, `./biomechanicalConstraints.js`.
 */

import * as THREE from 'three';
import { getForearmTwist, setForearmTwist } from './biomechanicalConstraints.js';

const _tmpFromQ = new THREE.Quaternion();
const _tmpTargetQ = new THREE.Quaternion();
const _tmpOutQ = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');

function _quatFromBone(bone) {
  if (!bone || !bone.rotation) return new THREE.Quaternion();
  return new THREE.Quaternion().setFromEuler(bone.rotation);
}

function _slerpBone(bone, fromQ, fallbackX, fallbackY, fallbackZ, alpha) {
  if (!bone || !bone.rotation || !bone.quaternion) return;
  if (fromQ && typeof fromQ.x === 'number') {
    _tmpFromQ.copy(fromQ).normalize();
  } else {
    _tmpEuler.set(fallbackX || 0, fallbackY || 0, fallbackZ || 0, 'XYZ');
    _tmpFromQ.setFromEuler(_tmpEuler);
  }
  _tmpTargetQ.setFromEuler(bone.rotation).normalize();
  _tmpOutQ.copy(_tmpFromQ).slerp(_tmpTargetQ, alpha);
  bone.quaternion.copy(_tmpOutQ);
}

function _springSlerpBone(key, bone, fromQ, fallbackX, fallbackY, fallbackZ, dampFn, dt, smoothTime) {
  if (!bone || !bone.rotation || !bone.quaternion) return;
  if (fromQ && typeof fromQ.x === 'number') {
    _tmpFromQ.copy(fromQ).normalize();
  } else {
    _tmpEuler.set(fallbackX || 0, fallbackY || 0, fallbackZ || 0, 'XYZ');
    _tmpFromQ.setFromEuler(_tmpEuler);
  }
  _tmpTargetQ.setFromEuler(bone.rotation).normalize();
  const absDot = Math.min(1, Math.max(0, Math.abs(_tmpFromQ.dot(_tmpTargetQ))));
  const theta = 2 * Math.acos(absDot);
  if (theta > 1e-5) {
    const remaining = dampFn(key, theta, 0, dt, smoothTime);
    const t = Math.max(0, Math.min(1, 1 - remaining / theta));
    _tmpOutQ.copy(_tmpFromQ).slerp(_tmpTargetQ, t);
    bone.quaternion.copy(_tmpOutQ);
  } else {
    dampFn(key, 0, 0, dt, smoothTime);
  }
}

/**
 * Chụp lại toàn bộ góc xoay (Quaternion + Euler + forearmTwist + 10 ngón tay + đầu) để làm điểm xuất phát chuyển tiếp SLERP mượt.
 */
export function capturePoseState(rig) {
  const snapArm = (arm) => ({
    sx: arm.group.rotation.x, sy: arm.group.rotation.y, sz: arm.group.rotation.z,
    sq: _quatFromBone(arm.group),
    ex: arm.elbowGroup.rotation.x, ey: arm.elbowGroup.rotation.y, ez: arm.elbowGroup.rotation.z,
    ftY: getForearmTwist(arm),
    wx: arm.wristGroup.rotation.x, wy: arm.wristGroup.rotation.y, wz: arm.wristGroup.rotation.z,
    wq: _quatFromBone(arm.wristGroup),
    fingers: arm.fingers.map(f => f.phalanxes.map(p => p.rotation.x)),
    thumbBaseY: arm.fingers[0]?.phalanxes?.[0]?.rotation?.y || 0,
    thumbBaseZ: arm.fingers[0]?.phalanxes?.[0]?.rotation?.z || 0
  });
  return {
    r: rig.rightArm ? snapArm(rig.rightArm) : null,
    l: rig.leftArm ? snapArm(rig.leftArm) : null,
    hx: rig.headGroup ? rig.headGroup.rotation.x : 0,
    hy: rig.headGroup ? rig.headGroup.rotation.y : 0,
    hz: rig.headGroup ? rig.headGroup.rotation.z : 0,
    hq: rig.headGroup ? _quatFromBone(rig.headGroup) : new THREE.Quaternion()
  };
}

/**
 * Nội suy Quaternion SLERP giữa tư thế cũ `prev` và tư thế đích đang nằm trên rig theo hệ số `alpha` ∈ [0, 1].
 * Loại bỏ hoàn toàn gimbal coupling và hiện tượng lật cổ tay đột ngột khi chuyển từ.
 */
export function blendPoseState(rig, prev, alpha) {
  if (!prev) return;
  const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
  const lerp = (from, to) => from + (to - from) * a;
  const blendArm = (arm, p) => {
    if (!arm || !p) return;
    _slerpBone(arm.group, p.sq, p.sx, p.sy, p.sz, a);

    // Khuỷu thuần 1-DOF gập X (elbow.z luôn = 0) + cẳng tay xoay sấp/ngửa 1-DOF Y
    arm.elbowGroup.rotation.x = lerp(p.ex, arm.elbowGroup.rotation.x);
    arm.elbowGroup.rotation.z = 0;
    const prevTwist = typeof p.ftY === 'number' ? p.ftY : (p.ey || 0);
    const targetTwist = getForearmTwist(arm);
    setForearmTwist(arm, lerp(prevTwist, targetTwist));

    _slerpBone(arm.wristGroup, p.wq, p.wx, p.wy, p.wz, a);

    arm.fingers.forEach((f, fi) => {
      const pf = p.fingers[fi];
      if (!pf) return;
      f.phalanxes.forEach((seg, si) => {
        if (typeof pf[si] === 'number') seg.rotation.x = lerp(pf[si], seg.rotation.x);
      });
      if (fi === 0 && f.phalanxes[0]) {
        if (typeof p.thumbBaseY === 'number') {
          f.phalanxes[0].rotation.y = lerp(p.thumbBaseY, f.phalanxes[0].rotation.y);
        }
        if (typeof p.thumbBaseZ === 'number') {
          f.phalanxes[0].rotation.z = lerp(p.thumbBaseZ, f.phalanxes[0].rotation.z);
        }
      }
    });
  };
  blendArm(rig.rightArm, prev.r);
  blendArm(rig.leftArm, prev.l);
  if (rig.headGroup) {
    _slerpBone(rig.headGroup, prev.hq, prev.hx, prev.hy, prev.hz, a);
  }
}

/**
 * Điều khiển biểu cảm khuôn mặt phi thủ công NMM (question / negation / affirmation / neutral).
 */
export function applyFacialNmm(rig, nmmTag, t) {
  const tag = nmmTag || 'neutral';
  const pulse = Math.sin(t * 4.2) * 0.08;
  if (tag === 'question') {
    if (rig.leftBrow) {
      rig.leftBrow.position.y = 0.107;
      rig.leftBrow.rotation.z = 0.10;
    }
    if (rig.rightBrow) {
      rig.rightBrow.position.y = 0.107;
      rig.rightBrow.rotation.z = -0.10;
    }
    if (rig.headGroup) {
      rig.headGroup.rotation.x = 0.06;
      rig.headGroup.rotation.z = 0.08;
    }
    if (rig.mouthMesh) rig.mouthMesh.scale.set(0.95, 1.18 + Math.abs(pulse), 1);
  } else if (tag === 'negation') {
    if (rig.leftBrow) {
      rig.leftBrow.position.y = 0.079;
      rig.leftBrow.rotation.z = -0.14;
    }
    if (rig.rightBrow) {
      rig.rightBrow.position.y = 0.079;
      rig.rightBrow.rotation.z = 0.14;
    }
    if (rig.headGroup) {
      rig.headGroup.rotation.y = Math.sin(t * 7.5) * 0.22;
    }
    if (rig.mouthMesh) rig.mouthMesh.scale.set(0.84, 0.82, 1);
  } else if (tag === 'affirmation') {
    if (rig.leftBrow) {
      rig.leftBrow.position.y = 0.095;
      rig.leftBrow.rotation.z = 0.04;
    }
    if (rig.rightBrow) {
      rig.rightBrow.position.y = 0.095;
      rig.rightBrow.rotation.z = -0.04;
    }
    if (rig.headGroup) {
      rig.headGroup.rotation.x = Math.max(0, Math.sin(t * 5.5)) * 0.14;
    }
    if (rig.mouthMesh) rig.mouthMesh.scale.set(1.18, 1.35 + Math.abs(pulse * 0.5), 1);
  } else {
    if (rig.leftBrow) {
      rig.leftBrow.position.y = 0.088;
      rig.leftBrow.rotation.z = 0;
    }
    if (rig.rightBrow) {
      rig.rightBrow.position.y = 0.088;
      rig.rightBrow.rotation.z = 0;
    }
    if (rig.mouthMesh) rig.mouthMesh.scale.set(1, 1 + Math.abs(pulse * 0.4), 1);
  }
}

/**
 * Giảm chấn lò xo tới hạn (Critically-Damped Spring) cho từng khớp:
 * Tạo quán tính mềm mại, tăng tốc & hãm mượt như cơ bắp người thật (không giật tuyến tính).
 */
export function dampSpring(velocities, key, current, target, dt, smoothTime = 0.085) {
  const omega = 2.0 / Math.max(0.02, smoothTime);
  const x = omega * dt;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const vel = velocities[key] || 0;
  const temp = (vel + omega * change) * dt;
  velocities[key] = (vel - omega * temp) * exp;
  return target + (change + temp) * exp;
}

/**
 * Hòa trộn toàn bộ trạng thái khớp của avatar từ tư thế khung trước sang tư thế đích bằng Quaternion SLERP lò xo tới hạn.
 */
export function springBlendPoseState(rig, dampFn, prev, dt, smoothTime = 0.085) {
  if (!prev) return;
  const dampArm = (prefix, arm, p) => {
    if (!arm || !p) return;
    _springSlerpBone(`${prefix}sq`, arm.group, p.sq, p.sx, p.sy, p.sz, dampFn, dt, smoothTime);

    arm.elbowGroup.rotation.x = dampFn(`${prefix}ex`, p.ex, arm.elbowGroup.rotation.x, dt, smoothTime * 0.92);
    arm.elbowGroup.rotation.z = 0;

    const prevTwist = typeof p.ftY === 'number' ? p.ftY : (p.ey || 0);
    const targetTwist = getForearmTwist(arm);
    setForearmTwist(arm, dampFn(`${prefix}fty`, prevTwist, targetTwist, dt, smoothTime * 0.96));

    // Cổ tay có độ trễ nhẹ tự nhiên (secondary follow-through) bằng SLERP không lật trục
    _springSlerpBone(`${prefix}wq`, arm.wristGroup, p.wq, p.wx, p.wy, p.wz, dampFn, dt, smoothTime * 1.18);

    arm.fingers.forEach((f, fi) => {
      const pf = p.fingers[fi];
      if (!pf) return;
      f.phalanxes.forEach((seg, si) => {
        if (typeof pf[si] === 'number') {
          seg.rotation.x = dampFn(`${prefix}f${fi}_${si}`, pf[si], seg.rotation.x, dt, smoothTime * 0.85);
        }
      });
      if (fi === 0 && f.phalanxes[0]) {
        if (typeof p.thumbBaseY === 'number') {
          f.phalanxes[0].rotation.y = dampFn(`${prefix}tby`, p.thumbBaseY, f.phalanxes[0].rotation.y, dt, smoothTime * 0.85);
        }
        if (typeof p.thumbBaseZ === 'number') {
          f.phalanxes[0].rotation.z = dampFn(`${prefix}tbz`, p.thumbBaseZ, f.phalanxes[0].rotation.z, dt, smoothTime * 0.85);
        }
      }
    });
  };
  dampArm('r_', rig.rightArm, prev.r);
  dampArm('l_', rig.leftArm, prev.l);
  if (rig.headGroup) {
    _springSlerpBone('hq', rig.headGroup, prev.hq, prev.hx, prev.hy, prev.hz, dampFn, dt, smoothTime * 1.25);
  }
}

/**
 * Chuyển động phụ hữu cơ của con người (Secondary Body Language):
 * Thân trên nghiêng/xoay nhẹ theo tay ra dấu, vai nhún tự nhiên khi nâng tay, nhịp thở & chớp mí mắt tự nhiên.
 */
export function applyOrganicSecondaryMotion(state, dampFn, dt) {
  state.breathTime = (state.breathTime || 0) + dt * 1.85;
  state.idleTime = (state.idleTime || 0) + dt;
  const breathWave = Math.sin(state.breathTime);
  const swayWave = Math.sin(state.idleTime * 1.05);

  // 1. Nhịp thở nhẹ nhàng tự nhiên ở lồng ngực
  const breathScale = 1.0 + breathWave * 0.012;
  if (state.chestMesh) {
    state.chestMesh.scale.set(breathScale, 1.0 + breathWave * 0.006, breathScale);
  }

  // 2. Nghiêng/xoay thân trên nhẹ theo cử động tay + nhún cầu vai sinh học
  if (state.torsoGroup && state.rightArm) {
    const rElev = Math.max(0, -state.rightArm.group.rotation.x - 0.30);
    const rYaw = state.rightArm.group.rotation.y || 0;
    const targetTorsoY = -rYaw * 0.22 + swayWave * 0.016;
    const targetTorsoZ = -rElev * 0.025 + Math.cos(state.idleTime * 0.85) * 0.012;
    const targetTorsoX = rElev * 0.022 + breathWave * 0.008;

    state.torsoGroup.rotation.y = dampFn('ty', state.torsoGroup.rotation.y, targetTorsoY, dt, 0.22);
    state.torsoGroup.rotation.z = dampFn('tz', state.torsoGroup.rotation.z, targetTorsoZ, dt, 0.22);
    state.torsoGroup.rotation.x = dampFn('tx', state.torsoGroup.rotation.x, targetTorsoX, dt, 0.22);

    // Vai nhấc nhẹ theo độ nâng cánh tay + nhịp thở (giống xương đòn người thật)
    if (typeof state.rightArm.baseShoulderY === 'number') {
      state.rightArm.group.position.y = state.rightArm.baseShoulderY + rElev * 0.015 + breathWave * 0.003;
    }
    if (state.leftArm && typeof state.leftArm.baseShoulderY === 'number') {
      const lElev = Math.max(0, -state.leftArm.group.rotation.x - 0.30);
      state.leftArm.group.position.y = state.leftArm.baseShoulderY + lElev * 0.015 + breathWave * 0.003;
    }
  }

  // 3. Chớp mí mắt người mềm mại theo đường cong hình sin (~3.4s/nhịp, đóng-mở 170ms)
  state.blinkTime = (state.blinkTime || 0) + dt;
  const blinkCycle = 3.4;
  const blinkDur = 0.17;
  if (state.blinkTime > blinkCycle) {
    const bp = (state.blinkTime - blinkCycle) / blinkDur;
    if (bp >= 1.0) {
      state.isBlinking = false;
      state.blinkTime = 0;
      if (state.leftEyelid) state.leftEyelid.rotation.x = -Math.PI * 0.52;
      if (state.rightEyelid) state.rightEyelid.rotation.x = -Math.PI * 0.52;
      if (state.leftEye && state.rightEye) {
        state.leftEye.scale.y = 1.0;
        state.rightEye.scale.y = 1.0;
      }
    } else {
      state.isBlinking = true;
      const closeFactor = Math.sin(bp * Math.PI); // 0 -> 1 -> 0 mượt mà
      if (state.leftEyelid && state.rightEyelid) {
        const lidAngle = -Math.PI * 0.52 + closeFactor * (Math.PI * 0.50);
        state.leftEyelid.rotation.x = lidAngle;
        state.rightEyelid.rotation.x = lidAngle;
      } else if (state.leftEye && state.rightEye) {
        state.leftEye.scale.y = 1.0 - closeFactor * 0.90;
        state.rightEye.scale.y = 1.0 - closeFactor * 0.90;
      }
    }
  }
}

/**
 * Cập nhật chuyển tiếp đồng cấu âm (quintic smootherstep + Quaternion SLERP) giữa 2 từ hoặc giảm chấn lò xo trong cùng 1 từ.
 * Luôn đặt lại `_springVelocities` khi kết thúc chuyển tiếp để triệt tiêu xung giật vận tốc (velocity jerk).
 */
export function applyCoarticulationOrSpring(renderer, prevPose, dt) {
  if (renderer.transitionFromPose) {
    renderer.transitionElapsed += dt * renderer.speedMultiplier;
    const u = Math.min(1, renderer.transitionElapsed / Math.max(0.05, renderer.transitionDuration || 0.26));
    const smooth = u * u * u * (u * (u * 6 - 15) + 10);
    renderer._blendPoseState(renderer.transitionFromPose, smooth);
    if (u >= 1) {
      renderer.transitionFromPose = null;
      renderer._springVelocities = {};
    }
  } else {
    renderer._springBlendPoseState(prevPose, dt, 0.085);
  }
}

/**
 * Tiến bộ đếm hàng đợi chuỗi cử chỉ; hồi về tư thế nghỉ mượt bằng SLERP ở cuối chuỗi thay vì giật đột ngột,
 * reset vận tốc lò xo ở biên chuyển từ, và KHÔNG tắt RAF khi `liveMirrorEnabled` đang bật.
 * Trả về `true` nếu khung hình này đã được xử lý xong (đang hồi nghỉ hoặc vừa hoàn tất chuỗi).
 */
export function advanceSequenceQueue(renderer, dt) {
  if (renderer._restReturnActive) {
    renderer._restReturnElapsed = (renderer._restReturnElapsed || 0) + dt * renderer.speedMultiplier;
    const dur = Math.max(0.05, renderer._restReturnDuration || 0.22);
    const u = Math.min(1, renderer._restReturnElapsed / dur);
    const smooth = u * u * u * (u * (u * 6 - 15) + 10);

    renderer._resetToRestPose();
    if (renderer._restReturnFromPose) {
      renderer._blendPoseState(renderer._restReturnFromPose, smooth);
    }
    if (typeof renderer._enforceArmConstraints === 'function') {
      renderer._enforceArmConstraints(renderer.rightArm, 1);
      renderer._enforceArmConstraints(renderer.leftArm, -1);
    }

    if (u >= 1) {
      const onDone = renderer.onSequenceComplete;
      renderer.sequenceQueue = [];
      renderer.sequenceIndex = 0;
      renderer.sequenceTimer = 0;
      renderer.sequenceNmmOverride = null;
      renderer.sequenceLoop = false;
      renderer.transitionFromPose = null;
      renderer._restReturnActive = false;
      renderer._restReturnFromPose = null;
      renderer._restReturnElapsed = 0;
      renderer._springVelocities = {};
      renderer.isPlaying = false;
      renderer.currentPoseKey = null;
      renderer._resetToRestPose();
      if (!renderer.liveMirrorEnabled) {
        renderer.pauseRenderLoop();
      }
      if (typeof onDone === 'function') onDone();
      renderer.renderSingleFrame();
      return true;
    }

    renderer.renderSingleFrame();
    return true;
  }

  if (!renderer.sequenceQueue || renderer.sequenceQueue.length === 0) return false;
  renderer.sequenceTimer += dt * renderer.speedMultiplier;
  if (renderer.sequenceTimer < renderer.wordDuration) return false;

  renderer.sequenceIndex++;
  if (renderer.sequenceIndex >= renderer.sequenceQueue.length) {
    if (renderer.sequenceLoop) {
      renderer.sequenceIndex = 0;
    } else {
      renderer._restReturnFromPose = typeof renderer._capturePoseState === 'function'
        ? renderer._capturePoseState()
        : null;
      renderer._restReturnElapsed = 0;
      renderer._restReturnDuration = 0.22;
      renderer._restReturnActive = true;
      renderer._springVelocities = {};
      renderer.transitionFromPose = null;
      renderer.renderSingleFrame();
      return true;
    }
  }

  renderer._springVelocities = {};
  renderer.transitionFromPose = renderer._capturePoseState();
  renderer.transitionElapsed = 0;
  renderer.transitionDuration = 0.26;
  renderer.sequenceTimer = 0;
  renderer.animTime = 0;
  renderer.currentPoseKey = renderer._resolvePoseKey(renderer.sequenceQueue[renderer.sequenceIndex]);
  renderer.currentNmmTag = renderer.sequenceNmmOverride || renderer._inferPoseNmmTag(renderer.currentPoseKey);
  if (typeof renderer.onWordChange === 'function') {
    renderer.onWordChange(renderer.currentPoseKey, renderer.sequenceIndex, renderer.sequenceQueue.length);
  }
  return false;
}
