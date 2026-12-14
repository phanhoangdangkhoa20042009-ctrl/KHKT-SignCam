import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { ThreeAvatarRenderer } from '../../../src/avatar/threeAvatarRenderer.js';

function createTestRendererRig() {
  const r = Object.create(ThreeAvatarRenderer.prototype);
  r.animDuration = 1.8;
  r.wordDuration = 1.8;
  r.speedMultiplier = 1.0;
  r.rootGroup = new THREE.Group();
  r.torsoGroup = new THREE.Group();
  r.torsoGroup.position.set(0, 0.44, 0);
  r.rootGroup.add(r.torsoGroup);

  r.headGroup = new THREE.Group();
  r.headGroup.position.set(0, 0.62, 0.04);
  r.torsoGroup.add(r.headGroup);

  r.leftBrow = new THREE.Mesh();
  r.leftBrow.position.set(-0.068, 0.088, 0.244);
  r.rightBrow = new THREE.Mesh();
  r.rightBrow.position.set(0.068, 0.088, 0.244);
  r.mouthMesh = new THREE.Mesh();
  r.headGroup.add(r.leftBrow, r.rightBrow, r.mouthMesh);

  const buildArm = (side) => {
    const group = new THREE.Group();
    group.position.set(side * 0.28, 0.36, 0.02);
    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(0, -0.30, 0);
    const wristGroup = new THREE.Group();
    wristGroup.position.set(0, -0.28, 0);
    const palmMesh = new THREE.Mesh();
    palmMesh.position.set(0, -0.06, 0.02);

    const fingers = [0, 1, 2, 3, 4].map(() => ({
      phalanxes: [new THREE.Group(), new THREE.Group(), new THREE.Group()]
    }));

    wristGroup.add(palmMesh);
    elbowGroup.add(wristGroup);
    group.add(elbowGroup);
    r.torsoGroup.add(group);
    return { group, elbowGroup, wristGroup, palmMesh, fingers };
  };

  r.rightArm = buildArm(1);
  r.leftArm = buildArm(-1);
  return r;
}

describe('ThreeAvatarRenderer Multi-Keyframe & Facial NMM (Task 3.2 & 3.3)', () => {
  it('chuyển động nhiều pha (Multi-Keyframe) thay đổi góc tay mượt giữa t=0, t=0.5, t=1.0 và luôn giữ bàn tay phía trước thân (z > 0.12)', () => {
    const renderer = createTestRendererRig();
    const poses = ['chao_ban', 'cam_on', 'xin_loi', 'doi_bung', 'an', 'khoe_khong', 'khong_dong_y'];

    for (const key of poses) {
      const zSamples = [];
      const rotYSamples = [];
      for (const t of [0.0, 0.65, 1.25]) {
        renderer._applySignPose(key, t);
        renderer._applyMultiKeyframeMotion(key, t);
        renderer._enforceArmConstraints(renderer.rightArm, 1);
        renderer._enforceArmConstraints(renderer.leftArm, -1);
        renderer.rootGroup.updateMatrixWorld(true);

        const worldPalm = new THREE.Vector3();
        renderer.rightArm.palmMesh.getWorldPosition(worldPalm);
        zSamples.push(worldPalm.z);
        rotYSamples.push(renderer.rightArm.group.rotation.y);
      }

      // Mọi pha chuyển động phải giữ bàn tay phía trước thân (z > 0.12)
      expect(Math.min(...zSamples)).toBeGreaterThan(0.12);
      // Quỹ đạo multi-keyframe phải tạo thay đổi thực sự giữa các pha
      const spread = Math.max(...rotYSamples) - Math.min(...rotYSamples);
      expect(spread).toBeGreaterThan(0.01);
    }
  });

  it('_applyFacialNmm điều khiển lông mày, đầu và miệng theo question / negation / affirmation', () => {
    const renderer = createTestRendererRig();

    renderer._applyFacialNmm('question', 0.5);
    expect(renderer.leftBrow.position.y).toBeGreaterThan(0.10);
    expect(renderer.headGroup.rotation.z).toBeCloseTo(0.08, 4);

    renderer._applyFacialNmm('negation', 0.21);
    expect(renderer.leftBrow.position.y).toBeLessThan(0.085);
    expect(Math.abs(renderer.headGroup.rotation.y)).toBeGreaterThan(0.10);

    renderer._applyFacialNmm('affirmation', 0.25);
    expect(renderer.mouthMesh.scale.y).toBeGreaterThan(1.2);
  });

  it('xây dựng khung xương 3D nâng cấp: scale >= 1.15, 5 ngón 3 đốt (ngón cái đối chiếu), wordDuration trong [1.35, 1.5]s', () => {
    const r = Object.create(ThreeAvatarRenderer.prototype);
    r.scene = new THREE.Scene();
    r._buildHumanoidSkeleton();

    expect(ThreeAvatarRenderer.DEFAULT_WORD_DURATION).toBeGreaterThanOrEqual(1.35);
    expect(ThreeAvatarRenderer.DEFAULT_WORD_DURATION).toBeLessThanOrEqual(1.5);
    expect(r.rootGroup.scale.x).toBeGreaterThanOrEqual(1.15);

    // 5 ngón tay đủ 3 đốt xương, ngón cái có góc đối chiếu (rotation.y != 0, rotation.z != 0)
    expect(r.rightArm.fingers).toHaveLength(5);
    expect(r.leftArm.fingers).toHaveLength(5);
    for (const f of r.rightArm.fingers) {
      expect(f.phalanxes).toHaveLength(3);
    }
    const rightThumb = r.rightArm.fingers[0];
    expect(rightThumb.name).toBe('thumb');
    expect(Math.abs(rightThumb.baseGroup.rotation.y)).toBeGreaterThan(0.2);
    expect(Math.abs(rightThumb.baseGroup.rotation.z)).toBeGreaterThan(0.3);
  });

  it('playSequence đồng cấu âm liên tục giữa các từ (KHÔNG giật về rest pose) và giữ wrist.z > 0.14, elbow.x < 0', () => {
    const r = Object.create(ThreeAvatarRenderer.prototype);
    r.scene = new THREE.Scene();
    r.animDuration = 2.0;
    r.wordDuration = ThreeAvatarRenderer.DEFAULT_WORD_DURATION;
    r.speedMultiplier = 1.0;
    r.breathTime = 0;
    r.blinkTime = 0;
    r.isBlinking = false;
    r.liveMirrorEnabled = false;
    r.startRenderLoop = () => {};
    r.pauseRenderLoop = () => {};
    r.renderSingleFrame = () => {};
    r._buildHumanoidSkeleton();

    const changedWords = [];
    r.playSequence(['mat_troi', 'doi_dien', 'chao_ban'], (tok, idx) => {
      changedWords.push({ tok, idx });
    });

    // Mô phỏng bước frame từ cuối từ 1 (mat_troi, vai cao ~66°) sang đầu từ 2 (doi_dien)
    let fakeNow = 1000;
    const origNow = performance.now;
    performance.now = () => fakeNow;
    try {
      r.lastFrameTime = fakeNow;
      // Chạy đến giữa từ 1 để đạt đỉnh mat_troi
      for (let i = 0; i < 16; i++) {
        fakeNow += 50;
        r._updateFrame();
      }
      const peakMatTroiShoulderX = r.rightArm.group.rotation.x;
      expect(peakMatTroiShoulderX).toBeLessThan(-0.9);

      // Chạy qua ngưỡng wordDuration (1.4s) sang từ 2 (doi_dien)
      let transitioned = false;
      for (let i = 0; i < 16; i++) {
        fakeNow += 50;
        r._updateFrame();
        if (r.sequenceIndex === 1 && !transitioned) {
          transitioned = true;
          // Phải kích hoạt bộ đệm đồng cấu âm (transitionFromPose) và chuyển mượt, không giật về rest pose (-0.26)
          expect(r.transitionFromPose).not.toBeNull();
          expect(r.rightArm.group.rotation.x).toBeLessThan(-0.42);
        }
        r.rootGroup.updateMatrixWorld(true);
        const wr = new THREE.Vector3();
        r.rightArm.wristGroup.getWorldPosition(wr);
        expect(wr.z).toBeGreaterThan(0.14);
        expect(r.rightArm.elbowGroup.rotation.x).toBeLessThan(0);
      }
      expect(transitioned).toBe(true);
      expect(changedWords.map((w) => w.tok)).toEqual(['mat_troi', 'doi_dien']);
    } finally {
      performance.now = origNow;
    }
  });

  it('báo cáo hiệu chuẩn Robot-vs-Human trên corpus 33 video giảm rõ rệt sai số góc & quỹ đạo cổ tay, 100% hợp lệ giải phẫu', () => {
    const reportPath = path.resolve(process.cwd(), 'data/processed/robot_vs_human_error_report.json');
    expect(fs.existsSync(reportPath)).toBe(true);
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));

    expect(report.before_calibration.matched_signs_count).toBeGreaterThanOrEqual(25);
    expect(report.after_calibration.matched_signs_count).toBe(report.before_calibration.matched_signs_count);
    expect(report.after_calibration.summary.mean_angular_error_deg).toBeLessThan(
      report.before_calibration.summary.mean_angular_error_deg - 5.0
    );
    expect(report.after_calibration.summary.mean_wrist_trajectory_rmse).toBeLessThan(
      report.before_calibration.summary.mean_wrist_trajectory_rmse - 0.15
    );
    expect(report.after_calibration.summary.anatomical_validity_pct).toBe(100);
    expect(report.after_calibration.summary.total_torso_clips).toBe(0);
  });

  it('camera framing giữ trọn đầu, mắt, lông mày NMM và hai tay trong khung hình với 10–18% headroom trên mọi viewport', () => {
    const r = Object.create(ThreeAvatarRenderer.prototype);
    r.scene = new THREE.Scene();
    r._buildHumanoidSkeleton();
    r._resetToRestPose();
    r.rootGroup.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(r.rootGroup);
    const browPos = new THREE.Vector3();
    r.leftBrow.getWorldPosition(browPos);

    for (const [w, h] of [[1100, 504], [429, 380], [339, 318]]) {
      const cam = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
      cam.position.set(0, 0.39, 2.66);
      cam.lookAt(0, 0.34, 0);
      cam.updateMatrixWorld(true);

      const topNdc = new THREE.Vector3(0, box.max.y, 0.05).project(cam);
      const botNdc = new THREE.Vector3(0, box.min.y, 0.0).project(cam);
      const browNdc = browPos.clone().project(cam);
      const edgeNdc = new THREE.Vector3(box.max.x, 0.35, 0.25).project(cam);

      const headroomPct = (1 - topNdc.y) * 50;
      const botMarginPct = (botNdc.y + 1) * 50;
      expect(headroomPct).toBeGreaterThanOrEqual(10);
      expect(headroomPct).toBeLessThanOrEqual(18);
      expect(botMarginPct).toBeGreaterThanOrEqual(10);
      expect(browNdc.y).toBeLessThan(0.70);
      expect(Math.abs(edgeNdc.x)).toBeLessThan(0.85);
    }
  });

  it('mái tóc phủ kín 100% vòm đỉnh đầu (0 khoảng hói) và hoàn toàn KHÔNG che mắt hay lông mày (0 đỉnh tóc trong vùng mắt)', () => {
    const r = Object.create(ThreeAvatarRenderer.prototype);
    r.scene = new THREE.Scene();
    r._buildHumanoidSkeleton();
    r._resetToRestPose();
    r.rootGroup.updateMatrixWorld(true);

    const hairMeshes = [];
    let eyeZoneHairVerts = 0;
    r.headGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      if (obj.material?.color?.getHex?.() !== 0x262120) return;
      if (obj === r.leftBrow || obj === r.rightBrow) return;
      if (obj.parent === r.leftEye || obj.parent === r.rightEye) return;
      hairMeshes.push(obj);
      obj.updateMatrix();
      const pos = obj.geometry.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrix);
        if (v.z > 0.08 && v.y < 0.105 && Math.abs(v.x) < 0.14) {
          eyeZoneHairVerts++;
        }
      }
    });
    expect(hairMeshes.length).toBeGreaterThanOrEqual(6);
    expect(eyeZoneHairVerts).toBe(0);

    // Raycast từ ngoài vào vòm đỉnh đầu (elevation 40..85°, azimuth -70..70°): 0 tia chạm trực tiếp da đầu
    const rc = new THREE.Raycaster();
    const headOrigin = new THREE.Vector3();
    r.headGroup.getWorldPosition(headOrigin);
    headOrigin.y += 0.10 * r.rootGroup.scale.y;
    let exposedScalp = 0;
    for (let az = -70; az <= 70; az += 20) {
      for (let el = 40; el <= 85; el += 15) {
        const radAz = (az * Math.PI) / 180;
        const radEl = (el * Math.PI) / 180;
        const dir = new THREE.Vector3(
          Math.sin(radAz) * Math.cos(radEl),
          Math.sin(radEl),
          Math.cos(radAz) * Math.cos(radEl)
        ).normalize();
        rc.set(headOrigin.clone().addScaledVector(dir, 1.0), dir.clone().negate());
        const hits = rc.intersectObjects([r.headMesh, ...hairMeshes], false);
        if (hits.length && hits[0].object === r.headMesh) exposedScalp++;
      }
    }
    expect(exposedScalp).toBe(0);
    // Tỷ lệ cổ tự nhiên (khoảng cách giữa tâm đầu và cổ áo <= 0.25 đơn vị local)
    expect(r.headGroup.position.y).toBeLessThanOrEqual(0.53);
    expect(r.headGroup.position.y).toBeGreaterThanOrEqual(0.49);
  });

  it('nhân vật 3D Humanoid hữu cơ dùng vật liệu da/vải mềm (metalness = 0), mí mắt chớp mượt và chuyển động phụ lò xo', () => {
    const r = Object.create(ThreeAvatarRenderer.prototype);
    r.scene = new THREE.Scene();
    r.breathTime = 0;
    r.idleTime = 0;
    r.blinkTime = 0;
    r.isBlinking = false;
    r._springVelocities = {};
    r._buildHumanoidSkeleton();

    // Vật liệu thân áo len và da mặt/bàn tay không phải kim loại robot
    expect(r.headMesh.material.metalness).toBe(0);
    expect(r.chestMesh.material.metalness).toBe(0);
    expect(r.rightArm.palmMesh.material.metalness).toBe(0);
    expect(r.leftEyelid).toBeDefined();
    expect(r.rightEyelid).toBeDefined();

    // Chuyển động phụ hữu cơ: nâng tay phải tạo xoay/nghiêng thân trên nhẹ & nhún cầu vai sinh học
    r.rightArm.group.rotation.set(-1.05, 0.25, 0.05);
    for (let i = 0; i < 12; i++) {
      r._applyOrganicSecondaryMotion(0.033);
    }
    expect(Math.abs(r.torsoGroup.rotation.y)).toBeGreaterThan(0.005);
    expect(r.rightArm.group.position.y).toBeGreaterThan(r.rightArm.baseShoulderY);
  });

  it('_resolvePoseKey khớp chuẩn chu_bac, chu_y, hom_nay, ngay_mai, hom_qua, ban, chien_thang, ok/yes/no/hi và không va chạm nguy_hiem/suy_nghi/kinh_nghiem/nghien_cuu', () => {
    const r = Object.create(ThreeAvatarRenderer.prototype);
    expect(r._resolvePoseKey('chu_bac')).toBe('chu_bac');
    expect(r._resolvePoseKey('chu_y')).toBe('chu_y');
    expect(r._resolvePoseKey('chu_a')).toBe('letter_a');
    expect(r._resolvePoseKey('letter_n')).toBe('letter_n');
    expect(r._resolvePoseKey('hom_nay')).toBe('hom_nay');
    expect(r._resolvePoseKey('ngay_mai')).toBe('ngay_mai');
    expect(r._resolvePoseKey('hom_qua')).toBe('hom_qua');
    expect(r._resolvePoseKey('ban')).toBe('ban');
    expect(r._resolvePoseKey('chien_thang')).toBe('chien_thang');
    expect(r._resolvePoseKey('uong_nuoc')).toBe('uong_nuoc');
    expect(r._resolvePoseKey('ok')).toBe('tuyet_voi');
    expect(r._resolvePoseKey('yes')).toBe('dong_y');
    expect(r._resolvePoseKey('no')).toBe('khong_dong_y');
    expect(r._resolvePoseKey('hi')).toBe('chao_ban');
    expect(r._resolvePoseKey('nguy_hiem')).toBe('cuu_toi');
    expect(r._resolvePoseKey('suy_nghi')).toBe('hieu_khong');
    expect(r._resolvePoseKey('kinh_nghiem')).toBe('hoc_tap');
    expect(r._resolvePoseKey('nghien_cuu')).toBe('hoc_tap');
  });
});
