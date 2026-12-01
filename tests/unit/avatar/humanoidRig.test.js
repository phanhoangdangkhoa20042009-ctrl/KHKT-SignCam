import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { HumanoidRig, FINGER_NAMES } from '../../../src/avatar/humanoid/humanoidRig.js';
import { KalidokitSolver } from '../../../src/avatar/humanoid/kalidokitSolver.js';

describe('Humanoid Rig & Kalidokit Solver Tests', () => {
  it('dựng thành công hệ thống xương bàn tay với đầy đủ 15 khớp ngón tay cho mỗi bên', () => {
    const scene = new THREE.Scene();
    const rig = new HumanoidRig(scene);

    expect(rig.rightArm).toBeDefined();
    expect(rig.leftArm).toBeDefined();

    // Kiểm tra 5 ngón tay trên tay phải
    for (const fName of FINGER_NAMES) {
      const phalanxes = rig.rightArm.fingers[fName];
      expect(phalanxes).toBeDefined();
      expect(phalanxes.length).toBe(3); // Mỗi ngón phải có đúng 3 đốt xương (Proximal, Intermediate, Distal)
    }

    // Kiểm tra 5 ngón tay trên tay trái
    for (const fName of FINGER_NAMES) {
      const phalanxes = rig.leftArm.fingers[fName];
      expect(phalanxes).toBeDefined();
      expect(phalanxes.length).toBe(3);
    }

    rig.dispose();
  });

  it('áp dụng thành công tư thế ký hiệu VSL với góc uốn cong chuẩn giải phẫu', () => {
    const scene = new THREE.Scene();
    const rig = new HumanoidRig(scene);

    // Thử áp dụng tư thế Xin chào (chao_ban)
    rig.applySignPose('chao_ban', 0.5);
    expect(rig.rightArm.shoulder.rotation.x).toBeLessThan(0); // Cánh tay nâng lên
    expect(rig.rightArm.elbow.rotation.x).toBeGreaterThan(1.0); // Khuỷu gập tự nhiên

    // Thử áp dụng tư thế Cứu tôi (cuu_toi)
    rig.applySignPose('cuu_toi', 0.5);
    expect(rig.leftArm.shoulder.rotation.x).toBeLessThan(-1.0); // Cả 2 tay giơ cao khẩn cấp

    rig.dispose();
  });

  it('bộ giải Kalidokit Solver tính toán chính xác độ cong ngón tay', () => {
    // 21 điểm giả lập bàn tay xòe thẳng
    const straightHand = Array.from({ length: 21 }, (_, i) => ({
      x: 0,
      y: i * 0.05,
      z: 0,
    }));

    const curls = KalidokitSolver.solveHandFingers(straightHand);
    expect(curls.index).toBeDefined();
    expect(curls.index).toBeLessThan(0.5); // Tay xòe thì curl thấp
  });
});
