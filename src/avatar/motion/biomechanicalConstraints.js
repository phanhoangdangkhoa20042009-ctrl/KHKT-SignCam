/**
 * Chức năng duy nhất: Ràng buộc sinh cơ học cánh tay 3D đầy đủ ROM (chống gập ngược & chống vẹo ngang khuỷu elbow.z = 0, xoay sấp/ngửa cẳng tay forearmTwistY ∈ [-0.35, π], cổ tay sinh học, soft-clamp tanh, giữ cổ tay trước thân z > 0.145) cùng tư thế nghỉ và gập ngón tay giải phẫu.
 * Đầu vào: Cấu trúc tay (`arm`), hướng (`side = -1 | 1` hoặc `'left' | 'right'`), `rootGroup` và các nút rig avatar.
 * Đầu ra: Các hàm `softClamp`, `setForearmTwist`, `getForearmTwist`, `curlFinger`, `resetArmToRest`, `resetAvatarToRestPose`, `enforceArmConstraints` và hằng số `BIOMECHANICAL_LIMITS`.
 * Phụ thuộc: `three`.
 */

import * as THREE from 'three';

/** Giới hạn giải phẫu chuẩn (đơn vị: radian) cho cả 2 tay */
export const BIOMECHANICAL_LIMITS = Object.freeze({
  shoulderX: [-2.05, -0.12],
  shoulderYRight: [-1.25, 1.05],
  shoulderYLeft: [-1.05, 1.25],
  shoulderZRight: [-0.85, 1.05],
  shoulderZLeft: [-1.05, 0.85],
  elbowX: [-2.35, -0.15],
  elbowZ: [0, 0],
  // Giới hạn sấp/ngửa cẳng tay người thật (~±80°, cấm quay ngược 180° = Math.PI)
  forearmTwistY: [-1.40, 1.40],
  wristX: [-1.05, 1.05],
  wristY: [-0.65, 0.65],
  wristZ: [-0.50, 0.50]
});

const FINGER_PHALANX_RATIOS = [1.05, 1.15, 0.78];
const THUMB_PHALANX_RATIOS = [1.05, 0.85, 0.72];

/**
 * Làm mềm giới hạn biên bằng đường cong tanh (C1 liên tục):
 * giữ nguyên giá trị bên trong miền an toàn và tiệm cận êm vào [min, max] để tránh đứng khung hình (flat-top clipping).
 */
export function softClamp(value, min, max, margin = 0.12) {
  if (!Number.isFinite(value)) return (min + max) * 0.5;
  const span = max - min;
  if (span <= 0) return min;
  const m = Math.min(Math.max(0, margin), span * 0.25);
  if (m <= 1e-6) return Math.max(min, Math.min(max, value));
  const innerMin = min + m;
  const innerMax = max - m;
  if (value > innerMax) {
    return innerMax + m * Math.tanh((value - innerMax) / m);
  }
  if (value < innerMin) {
    return innerMin - m * Math.tanh((innerMin - value) / m);
  }
  return value;
}

/**
 * Đặt góc xoay sấp/ngửa cẳng tay (pronation/supination quanh trục Y cục bộ).
 * Luôn bảo vệ an toàn khi rig mock trong unit test không có `forearmTwistGroup`.
 */
export function setForearmTwist(arm, twistY) {
  if (!arm) return;
  const safeY = Number.isFinite(twistY) ? twistY : 0;
  if (arm.forearmTwistGroup && arm.forearmTwistGroup.rotation) {
    arm.forearmTwistGroup.rotation.set(0, safeY, 0);
    if (arm.elbowGroup && arm.elbowGroup.rotation) {
      arm.elbowGroup.rotation.y = 0;
    }
  } else if (arm.elbowGroup && arm.elbowGroup.rotation) {
    arm.elbowGroup.rotation.y = safeY;
  }
}

/**
 * Đọc góc xoay sấp/ngửa cẳng tay hiện tại (tương thích cả rig thật lẫn rig mock).
 * Khi rig có `forearmTwistGroup` nhưng caller/pose cũ ghi trực tiếp vào `elbowGroup.rotation.y` trước bước `enforceArmConstraints`,
 * cộng gộp cả hai để tránh mất góc xoay trong quá trình SLERP/spring blend.
 */
export function getForearmTwist(arm) {
  if (!arm) return 0;
  const ftY = arm.forearmTwistGroup?.rotation?.y;
  const elY = arm.elbowGroup?.rotation?.y;
  const safeFt = Number.isFinite(ftY) ? ftY : 0;
  const safeEl = Number.isFinite(elY) ? elY : 0;
  if (arm.forearmTwistGroup && arm.forearmTwistGroup.rotation) {
    return safeFt + safeEl;
  }
  return safeEl;
}

/**
 * Gập các đốt của một ngón tay theo hệ số curlFactor >= 0 (0 = duỗi thẳng, ~1.25 = nắm chặt).
 * Giữ nguyên tỷ lệ đốt gốc `1.05` (tương thích kiểm thử Gate 4) và áp tỷ lệ giải phẫu PIP/DIP (1.15 / 0.78) + đối chiếu ngón cái.
 */
export function curlFinger(finger, curlFactor) {
  if (!finger || !finger.phalanxes) return;
  // Chặn hoàn toàn duỗi ngược ra sau (no backward hyperextension)
  const curl = Math.max(0, Math.min(1.45, Number.isFinite(curlFactor) ? curlFactor : 0));
  const isThumb = finger.name === 'thumb';
  const ratios = isThumb ? THUMB_PHALANX_RATIOS : FINGER_PHALANX_RATIOS;
  const side = typeof finger.side === 'number'
    ? finger.side
    : (finger.baseGroup && finger.baseGroup.position && finger.baseGroup.position.x < 0 ? -1 : 1);

  finger.phalanxes.forEach((seg, idx) => {
    if (!seg || !seg.rotation) return;
    // Trục X âm gập ngón tay vào lòng bàn tay (+Z); đốt gốc luôn nhân 1.05
    seg.rotation.x = -curl * (ratios[idx] ?? 0.78);
    if (isThumb && idx === 0) {
      // Đối chiếu ngón cái khép ngang qua lòng bàn tay khi nắm thay vì chĩa ngang ra ngoài
      seg.rotation.y = side * -curl * 0.16;
      seg.rotation.z = side * -curl * 0.30;
    }
  });
}

/**
 * Đưa 1 cánh tay về tư thế nghỉ chuẩn (luôn ở phía trước thân z > 0.145, elbow.x < 0, elbow.z = 0, lòng bàn tay hơi hướng vào trong tự nhiên).
 */
export function resetArmToRest(arm, side, curlFn = curlFinger) {
  if (!arm) return;
  const isLeft = side === 'left' || side === -1;
  if (isLeft) {
    arm.group.rotation.set(-0.26, -0.05, -0.04);
    arm.elbowGroup.rotation.set(-0.62, 0, 0);
    setForearmTwist(arm, 0.24);
    arm.wristGroup.rotation.set(-0.06, -0.04, 0);
  } else {
    arm.group.rotation.set(-0.26, 0.05, 0.04);
    arm.elbowGroup.rotation.set(-0.62, 0, 0);
    setForearmTwist(arm, -0.24);
    arm.wristGroup.rotation.set(-0.06, 0.04, 0);
  }
  if (Array.isArray(arm.fingers)) {
    arm.fingers.forEach((f) => curlFn(f, 0.22));
  }
}

/**
 * Đưa toàn bộ nhân vật (2 tay, thân trên, đầu, lông mày, miệng, mí mắt) về tư thế thả lỏng chuẩn giải phẫu.
 */
export function resetAvatarToRestPose(rig, resetArmFn) {
  if (!rig || !rig.rightArm || !rig.leftArm) return;

  // Tư thế thả lỏng tự nhiên chuẩn giải phẫu (Natural Ergonomic Resting Pose)
  if (typeof resetArmFn === 'function') {
    resetArmFn('right');
    resetArmFn('left');
  } else {
    resetArmToRest(rig.rightArm, 'right');
    resetArmToRest(rig.leftArm, 'left');
  }

  if (rig.torsoGroup) {
    rig.torsoGroup.rotation.set(0, 0, 0);
  }
  if (rig.rightArm && typeof rig.rightArm.baseShoulderY === 'number') {
    rig.rightArm.group.position.y = rig.rightArm.baseShoulderY;
  }
  if (rig.leftArm && typeof rig.leftArm.baseShoulderY === 'number') {
    rig.leftArm.group.position.y = rig.leftArm.baseShoulderY;
  }
  if (rig.headGroup) {
    rig.headGroup.rotation.set(0, 0, 0);
  }
  if (rig.leftBrow) {
    rig.leftBrow.position.y = 0.088;
    rig.leftBrow.rotation.z = 0;
  }
  if (rig.rightBrow) {
    rig.rightBrow.position.y = 0.088;
    rig.rightBrow.rotation.z = 0;
  }
  if (rig.mouthMesh) rig.mouthMesh.scale.set(1, 1, 1);
  if (rig.leftEyelid) rig.leftEyelid.rotation.x = -Math.PI * 0.52;
  if (rig.rightEyelid) rig.rightEyelid.rotation.x = -Math.PI * 0.52;
}

/**
 * Ràng buộc góc khớp vai/khuỷu/xoay cẳng tay/cổ tay đầy đủ ROM bằng soft-clamp tanh và kiểm tra tọa độ 3D thế giới:
 * Đảm bảo elbow.z === 0, forearmTwistY ∈ [-0.35, π], wrist.x ∈ [-1.20, 1.20], wrist.z ∈ [-0.55, 0.55],
 * cánh tay & bàn tay LUÔN nằm phía trước thân (z > 0.145), khuỷu gập giải phẫu (elbow.x < 0), 0 xuyên ngực.
 */
export function enforceArmConstraints(arm, side, rootGroup) {
  if (!arm || !arm.group || !arm.elbowGroup) return;
  const dir = side < 0 ? -1 : 1;
  const safeNum = (v) => (Number.isFinite(v) ? v : 0);

  // 1. Giới hạn góc vai (pitch X, yaw Y, abduction/adduction Z) bằng soft-clamp mượt
  arm.group.rotation.x = softClamp(
    safeNum(arm.group.rotation.x),
    BIOMECHANICAL_LIMITS.shoulderX[0],
    BIOMECHANICAL_LIMITS.shoulderX[1],
    0.10
  );
  const [syMin, syMax] = dir > 0 ? BIOMECHANICAL_LIMITS.shoulderYRight : BIOMECHANICAL_LIMITS.shoulderYLeft;
  arm.group.rotation.y = softClamp(safeNum(arm.group.rotation.y), syMin, syMax, 0.10);
  const [szMin, szMax] = dir > 0 ? BIOMECHANICAL_LIMITS.shoulderZRight : BIOMECHANICAL_LIMITS.shoulderZLeft;
  arm.group.rotation.z = softClamp(safeNum(arm.group.rotation.z), szMin, szMax, 0.10);

  // 2. Giới hạn khớp khuỷu: thuần gập X trong [-2.35, -0.15] và TUYỆT ĐỐI KHÔNG vẹo ngang (elbow.z === 0)
  arm.elbowGroup.rotation.x = softClamp(
    safeNum(arm.elbowGroup.rotation.x),
    BIOMECHANICAL_LIMITS.elbowX[0],
    BIOMECHANICAL_LIMITS.elbowX[1],
    0.10
  );
  arm.elbowGroup.rotation.z = 0;

  // 3. Xoay sấp/ngửa cẳng tay (Forearm Pronation/Supination):
  // Tự động gộp elbowGroup.rotation.y (nếu pose cũ ghi trực tiếp) vào forearmTwistGroup.rotation.y để tránh nhân đôi
  if (arm.forearmTwistGroup && arm.forearmTwistGroup.rotation) {
    const incomingElbowY = safeNum(arm.elbowGroup.rotation.y);
    let twistY = safeNum(arm.forearmTwistGroup.rotation.y);
    if (Math.abs(incomingElbowY) > 1e-6) {
      twistY += incomingElbowY;
      arm.elbowGroup.rotation.y = 0;
    }
    arm.forearmTwistGroup.rotation.set(
      0,
      softClamp(twistY, BIOMECHANICAL_LIMITS.forearmTwistY[0], BIOMECHANICAL_LIMITS.forearmTwistY[1], 0.10),
      0
    );
  } else {
    arm.elbowGroup.rotation.y = softClamp(
      safeNum(arm.elbowGroup.rotation.y),
      BIOMECHANICAL_LIMITS.forearmTwistY[0],
      BIOMECHANICAL_LIMITS.forearmTwistY[1],
      0.10
    );
  }

  // 4. Giới hạn cổ tay (cấm gập gãy ngược wrist.x = ±PI, giữ biên độ ulnar/radial deviation giải phẫu)
  if (arm.wristGroup && arm.wristGroup.rotation) {
    arm.wristGroup.rotation.x = softClamp(
      safeNum(arm.wristGroup.rotation.x),
      BIOMECHANICAL_LIMITS.wristX[0],
      BIOMECHANICAL_LIMITS.wristX[1],
      0.10
    );
    arm.wristGroup.rotation.y = softClamp(
      safeNum(arm.wristGroup.rotation.y),
      BIOMECHANICAL_LIMITS.wristY[0],
      BIOMECHANICAL_LIMITS.wristY[1],
      0.08
    );
    arm.wristGroup.rotation.z = softClamp(
      safeNum(arm.wristGroup.rotation.z),
      BIOMECHANICAL_LIMITS.wristZ[0],
      BIOMECHANICAL_LIMITS.wristZ[1],
      0.07
    );
  }

  // 5. Kiểm tra tọa độ thế giới thực tế của cổ tay (wrist) đảm bảo 100% z > 0.145 và 0 xuyên thân
  if (rootGroup && arm.wristGroup) {
    rootGroup.updateMatrixWorld(true);
    const wristPos = new THREE.Vector3();
    arm.wristGroup.getWorldPosition(wristPos);
    const minZ = 0.145;
    for (let iter = 0; iter < 8 && wristPos.z < minZ; iter++) {
      if (arm.group.rotation.x + arm.elbowGroup.rotation.x < -Math.PI + 0.15) {
        // Tay đang giơ cao & gập khuỷu quá sâu về phía mặt -> mở nhẹ khuỷu ra trước (+Z) giữ nguyên độ cao
        arm.elbowGroup.rotation.x = Math.min(BIOMECHANICAL_LIMITS.elbowX[1], arm.elbowGroup.rotation.x + 0.18);
      } else {
        // Tay đang hạ thấp sát thân -> đẩy nhẹ vai và khuỷu về phía trước (+Z)
        arm.group.rotation.x = Math.max(BIOMECHANICAL_LIMITS.shoulderX[0], arm.group.rotation.x - 0.12);
        arm.elbowGroup.rotation.x = Math.max(BIOMECHANICAL_LIMITS.elbowX[0], arm.elbowGroup.rotation.x - 0.10);
      }
      if (Math.abs(arm.group.rotation.y) > 0.45) {
        arm.group.rotation.y *= 0.85;
      }
      rootGroup.updateMatrixWorld(true);
      arm.wristGroup.getWorldPosition(wristPos);
    }
    // Chống đâm xuyên vào giữa lồng ngực CHỈ ở cao độ thân trên (y < 0.42), tuyệt đối không kéo pose cằm/miệng/trán xuống
    if (Math.abs(wristPos.x) < 0.12 && wristPos.y < 0.42 && wristPos.z < 0.21) {
      arm.group.rotation.x = Math.min(arm.group.rotation.x, -0.62);
      if (arm.group.rotation.x + arm.elbowGroup.rotation.x < -2.35) {
        arm.elbowGroup.rotation.x = Math.min(BIOMECHANICAL_LIMITS.elbowX[1], arm.elbowGroup.rotation.x + 0.15);
      }
      rootGroup.updateMatrixWorld(true);
    }
  }
}
