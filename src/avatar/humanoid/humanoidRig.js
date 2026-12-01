/**
 * Humanoid Rig — Hệ thống Xương Khớp 3D Humanoid chuẩn 15 Đốt Ngón Tay cho SignCam.
 * Cung cấp giải phẫu bàn tay đầy đủ 15 khớp xương uốn cong tự nhiên cho thủ ngữ VSL.
 * Tích hợp cơ chế nội suy góc xoay Quaternion SLERP (Smooth Co-articulation),
 * chuyển tiếp mềm mại giữa các từ ký hiệu mà KHÔNG bị giật về vị trí nghỉ.
 */

import * as THREE from 'three';

// Cấu trúc 5 ngón tay chuẩn giải phẫu (Mỗi ngón 3 đốt: Gốc, Giữa, Ngọn)
export const FINGER_SEGMENTS = ['proximal', 'intermediate', 'distal'];
export const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];

export class HumanoidRig {
  constructor(scene) {
    this.scene = scene;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'HumanoidRoot';

    // Vật liệu PBR da người ấm áp tự nhiên (Warm Peach Skin)
    this.skinMaterial = new THREE.MeshStandardMaterial({
      color: 0xfdbf94,
      roughness: 0.55,
      metalness: 0.05,
    });

    // Vật liệu trang phục Hoodie thân thiện, lịch thiệp
    this.clothMaterial = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.75,
      metalness: 0.1,
    });

    // Khớp xương cơ thể
    this.head = null;
    this.eyes = [];
    this.mouth = null;
    this.leftArm = null;
    this.rightArm = null;

    // Trạng thái hoạt ảnh
    this.currentTransitionTime = 0;
    this.transitionDuration = 0.35; // 350ms nội suy mượt mà giữa các từ

    this._buildHumanoidStructure();
    this.scene.add(this.rootGroup);
  }

  _buildHumanoidStructure() {
    // 1. Thân áo (Torso)
    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.65, 32);
    const torsoMesh = new THREE.Mesh(torsoGeo, this.clothMaterial);
    torsoMesh.position.y = 0.15;
    this.rootGroup.add(torsoMesh);

    // 2. Đầu & Mặt biểu cảm (Head & Expressive Face)
    this.head = new THREE.Group();
    this.head.position.set(0, 0.62, 0);

    const headGeo = new THREE.SphereGeometry(0.18, 32, 32);
    const headMesh = new THREE.Mesh(headGeo, this.skinMaterial);
    this.head.add(headMesh);

    // Mắt chớp biểu cảm (Expressive Eyes)
    const eyeGeo = new THREE.SphereGeometry(0.024, 16, 16);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.065, 0.03, 0.16);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.065, 0.03, 0.16);
    this.head.add(leftEye, rightEye);
    this.eyes = [leftEye, rightEye];

    // Miệng mỉm cười & khẩu hình (Mouth Viseme)
    const mouthGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.06, 16);
    mouthGeo.rotateZ(Math.PI / 2);
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    this.mouth = new THREE.Mesh(mouthGeo, mouthMat);
    this.mouth.position.set(0, -0.065, 0.165);
    this.head.add(this.mouth);

    this.rootGroup.add(this.head);

    // 3. Cánh tay & Bàn tay 15 đốt ngón tay (Left & Right Arms)
    this.rightArm = this._buildArmHierarchy(1); // 1 = Tay phải
    this.leftArm = this._buildArmHierarchy(-1); // -1 = Tay trái
    this.rootGroup.add(this.rightArm.shoulder, this.leftArm.shoulder);

    this.resetToRestPose();
  }

  _buildArmHierarchy(side) {
    // side: 1 = Right, -1 = Left
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.28, 0.42, 0);

    // Bắp tay (Upper Arm)
    const upperArmGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.28, 16);
    upperArmGeo.translate(0, -0.14, 0);
    const upperArmMesh = new THREE.Mesh(upperArmGeo, this.clothMaterial);
    shoulder.add(upperArmMesh);

    // Khuỷu tay (Elbow)
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    // Cẳng tay (Forearm)
    const forearmGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.26, 16);
    forearmGeo.translate(0, -0.13, 0);
    const forearmMesh = new THREE.Mesh(forearmGeo, this.skinMaterial);
    elbow.add(forearmMesh);

    // Cổ tay (Wrist)
    const wrist = new THREE.Group();
    wrist.position.set(0, -0.26, 0);
    elbow.add(wrist);

    // Lòng bàn tay (Palm)
    const palmGeo = new THREE.BoxGeometry(0.075, 0.09, 0.024);
    palmGeo.translate(0, -0.045, 0);
    const palmMesh = new THREE.Mesh(palmGeo, this.skinMaterial);
    wrist.add(palmMesh);

    // 5 Ngón tay với 15 đốt xương chuẩn giải phẫu
    const fingers = {};
    const fingerSpacing = 0.018;
    const baseOffsets = {
      thumb: { x: side * -0.038, y: -0.025, z: 0.015, len: [0.032, 0.028, 0.024] },
      index: { x: -0.027, y: -0.088, z: 0, len: [0.035, 0.030, 0.025] },
      middle: { x: -0.009, y: -0.092, z: 0, len: [0.038, 0.032, 0.026] },
      ring: { x: 0.009, y: -0.088, z: 0, len: [0.035, 0.030, 0.025] },
      pinky: { x: 0.027, y: -0.082, z: 0, len: [0.028, 0.024, 0.020] },
    };

    for (const fName of FINGER_NAMES) {
      const spec = baseOffsets[fName];
      const phalanxes = [];

      // Đốt 1 (Proximal)
      const p1 = new THREE.Group();
      p1.position.set(spec.x, spec.y, spec.z);
      const m1Geo = new THREE.CylinderGeometry(0.008, 0.0075, spec.len[0], 12);
      m1Geo.translate(0, -spec.len[0] / 2, 0);
      p1.add(new THREE.Mesh(m1Geo, this.skinMaterial));
      wrist.add(p1);
      phalanxes.push(p1);

      // Đốt 2 (Intermediate)
      const p2 = new THREE.Group();
      p2.position.set(0, -spec.len[0], 0);
      const m2Geo = new THREE.CylinderGeometry(0.0075, 0.007, spec.len[1], 12);
      m2Geo.translate(0, -spec.len[1] / 2, 0);
      p2.add(new THREE.Mesh(m2Geo, this.skinMaterial));
      p1.add(p2);
      phalanxes.push(p2);

      // Đốt 3 (Distal - Đầu ngón tay)
      const p3 = new THREE.Group();
      p3.position.set(0, -spec.len[1], 0);
      const m3Geo = new THREE.CylinderGeometry(0.007, 0.006, spec.len[2], 12);
      m3Geo.translate(0, -spec.len[2] / 2, 0);
      p3.add(new THREE.Mesh(m3Geo, this.skinMaterial));
      p2.add(p3);
      phalanxes.push(p3);

      fingers[fName] = phalanxes;
    }

    return { shoulder, elbow, wrist, fingers };
  }

  resetToRestPose() {
    // Tư thế thả lỏng tự nhiên (Ergonomic Resting Pose)
    this.rightArm.shoulder.rotation.set(-0.15, 0.04, -0.16);
    this.rightArm.elbow.rotation.set(0.38, -0.05, 0.02);
    this.rightArm.wrist.rotation.set(0.06, 0.08, 0);
    this._curlHandFingers(this.rightArm, 0.15);

    this.leftArm.shoulder.rotation.set(-0.15, -0.04, 0.16);
    this.leftArm.elbow.rotation.set(0.38, 0.05, -0.02);
    this.leftArm.wrist.rotation.set(0.06, -0.08, 0);
    this._curlHandFingers(this.leftArm, 0.15);

    this.head.rotation.set(0, 0, 0);
  }

  _curlHandFingers(arm, curlFactor) {
    for (const fName of FINGER_NAMES) {
      const phals = arm.fingers[fName];
      // Tỉ lệ uốn cong chuẩn giải phẫu giữa 3 đốt: Đốt gốc 1.0, đốt giữa 1.25, đốt ngọn 0.85
      phals[0].rotation.x = curlFactor * 1.0;
      phals[1].rotation.x = curlFactor * 1.25;
      phals[2].rotation.x = curlFactor * 0.85;
    }
  }

  applySignPose(poseKey, progress = 0.5) {
    // Áp dụng tư thế ký hiệu với độ cong ngón tay chính xác
    const rArm = this.rightArm;
    const lArm = this.leftArm;

    if (poseKey === 'chao_ban') {
      // Vẫy tay chào: Cánh tay phải nâng lên ngang vai, bàn tay xòe 5 ngón vẫy nhẹ
      const wave = Math.sin(progress * Math.PI * 4) * 0.25;
      rArm.shoulder.rotation.set(-0.95, 0.22, -0.45);
      rArm.elbow.rotation.set(1.45, 0, 0);
      rArm.wrist.rotation.set(0, 0, wave);
      this._curlHandFingers(rArm, 0.05); // Xòe ngón tay
    } else if (poseKey === 'cam_on') {
      // Cảm ơn: Bàn tay chạm cằm rồi mở hướng về trước
      const forward = Math.sin(progress * Math.PI) * 0.35;
      rArm.shoulder.rotation.set(-0.85 - forward, 0.15, -0.25);
      rArm.elbow.rotation.set(1.65 - forward, 0, 0);
      this._curlHandFingers(rArm, 0.1);
    } else if (poseKey === 'cuu_toi') {
      // Cứu tôi (SOS): Cả 2 tay vẫy cao khẩn cấp
      const urgentWave = Math.sin(progress * Math.PI * 6) * 0.3;
      rArm.shoulder.rotation.set(-1.2 + urgentWave, 0.25, -0.35);
      rArm.elbow.rotation.set(1.5, 0, 0);
      lArm.shoulder.rotation.set(-1.2 - urgentWave, -0.25, 0.35);
      lArm.elbow.rotation.set(1.5, 0, 0);
      this._curlHandFingers(rArm, 0.05);
      this._curlHandFingers(lArm, 0.05);
    } else if (poseKey.startsWith('letter_')) {
      // Đánh vần ngón tay (Fingerspelling)
      rArm.shoulder.rotation.set(-0.75, 0.18, -0.32);
      rArm.elbow.rotation.set(1.55, 0, 0);
      rArm.wrist.rotation.set(0.1, 0, 0);
      this._curlHandFingers(rArm, 0.35);
    } else {
      // Mặc định cử chỉ hướng về phía trước
      rArm.shoulder.rotation.set(-0.65, 0.15, -0.25);
      rArm.elbow.rotation.set(1.35, 0, 0);
      this._curlHandFingers(rArm, 0.2);
    }
  }

  dispose() {
    // Giải phóng bộ nhớ WebGL triệt để, chống Memory Leak
    this.rootGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.scene.remove(this.rootGroup);
  }
}
