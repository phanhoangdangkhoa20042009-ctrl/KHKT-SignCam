/**
 * Chức năng duy nhất: Xây dựng mô hình hình học và khung xương giải phẫu Humanoid 3D hữu cơ (vật liệu PBR da/vải mềm, thân trên, đầu, tóc, mắt có mí chớp, lông mày NMM, môi, 2 cánh tay và bàn tay 5 ngón 3 đốt).
 * Đầu vào: `THREE.Scene` để gắn `rootGroup` và hệ số trái/phải (`side = -1 | 1`) khi tạo cánh tay.
 * Đầu ra: Các hàm `buildOrganicHumanoidSkeleton(scene)` trả về đầy đủ tham chiếu khớp/mesh và `createOrganicArm(side, shirtMat, skinMat, skinShadeMat, nailMat)`.
 * Phụ thuộc: `three`.
 */

import * as THREE from 'three';

/**
 * Khởi tạo bộ vật liệu PBR hữu cơ mềm mại (da, áo len, tóc, môi, mắt, móng tay).
 */
export function createOrganicHumanoidMaterials() {
  // 1. Làn da tự nhiên ấm áp có độ mịn tán xạ mềm (Soft Subsurface-like Skin)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xf3c6a5,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.45,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffb899)
  });

  // 2. Tông da trầm nhẹ cho lòng bàn tay & nếp khớp giúp 5 ngón tách bạch tự nhiên
  const skinShadeMat = new THREE.MeshStandardMaterial({
    color: 0xe3af8a,
    roughness: 0.68,
    metalness: 0.0
  });

  // 3. Áo len dệt kim thân thiện màu xanh ngọc trầm mềm mại (Soft Knit Casual Sweater)
  const shirtMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d6f7a,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color(0x99f6e4)
  });

  // 4. Viền cổ áo kem sáng gọn gàng (Soft Crew Collar Trim)
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.84,
    metalness: 0.0
  });

  // 5. Mái tóc nâu đen tự nhiên mềm mại (Soft Stylized Dark Hair)
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: 0x262120,
    roughness: 0.60,
    metalness: 0.03,
    sheen: 0.35,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x645b56)
  });

  // 6. Môi hồng tự nhiên & má hồng ấm áp
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0xd97a70,
    roughness: 0.46,
    metalness: 0.0
  });

  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xf09386,
    transparent: true,
    opacity: 0.22,
    depthWrite: false
  });

  // 7. Vật liệu mắt tự nhiên (tròng trắng, mống mắt nâu ấm, đồng tử, ánh sáng phản chiếu)
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xfefefe,
    roughness: 0.22,
    metalness: 0.0
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    roughness: 0.18,
    metalness: 0.05
  });
  const pupilDarkMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xfce4d6,
    roughness: 0.30,
    metalness: 0.0
  });

  return {
    skinMat,
    skinShadeMat,
    shirtMat,
    collarMat,
    hairMat,
    lipMat,
    blushMat,
    scleraMat,
    irisMat,
    pupilDarkMat,
    catchlightMat,
    nailMat
  };
}

/**
 * Xây dựng 1 cánh tay giải phẫu hữu cơ gồm vai áo, bắp tay, khuỷu, cẳng tay, cổ tay, lòng bàn tay và 5 ngón 3 đốt.
 * @param {number} side 1 = tay phải, -1 = tay trái
 */
export function createOrganicArm(side, shirtMat, skinMat, skinShadeMat, nailMat) {
  const armGroup = new THREE.Group();
  // Đặt khớp vai ôm mềm sát thân trên (+Z = 0.028) để vai xuôi tự nhiên như người thật
  armGroup.position.set(side * 0.242, 0.184, 0.028);

  // 1. Vai áo len bo xuôi tự nhiên + Tay áo lỡ thuôn mượt (Soft Tapered Knit Sleeve)
  const shoulderCapGeo = new THREE.SphereGeometry(0.062, 22, 20);
  shoulderCapGeo.scale(1.04, 1.06, 1.00);
  const shoulderCap = new THREE.Mesh(shoulderCapGeo, shirtMat);
  shoulderCap.position.set(-side * 0.006, 0.003, 0);
  armGroup.add(shoulderCap);

  const sleeveGeo = new THREE.CylinderGeometry(0.056, 0.046, 0.146, 20);
  sleeveGeo.translate(0, -0.072, 0);
  const sleeveMesh = new THREE.Mesh(sleeveGeo, shirtMat);
  armGroup.add(sleeveMesh);

  const sleeveCuffGeo = new THREE.TorusGeometry(0.046, 0.006, 10, 22);
  sleeveCuffGeo.rotateX(Math.PI / 2);
  const sleeveCuff = new THREE.Mesh(sleeveCuffGeo, shirtMat);
  sleeveCuff.position.set(0, -0.142, 0);
  armGroup.add(sleeveCuff);

  // 2. Bắp tay da người thuôn mượt nối tiếp ra khỏi tay áo (Organic Upper Arm)
  const upperArmGeo = new THREE.CylinderGeometry(0.047, 0.041, 0.148, 20);
  upperArmGeo.translate(0, -0.190, 0);
  const upperArmMesh = new THREE.Mesh(upperArmGeo, skinMat);
  armGroup.add(upperArmMesh);

  // 3. Khuỷu tay bo tròn liền mạch cùng màu da (Smooth Organic Elbow — pure X flexion hinge)
  const elbowGroup = new THREE.Group();
  elbowGroup.position.set(0, -0.26, 0);
  armGroup.add(elbowGroup);

  const elbowJointGeo = new THREE.SphereGeometry(0.043, 20, 18);
  const elbowJoint = new THREE.Mesh(elbowJointGeo, skinMat);
  elbowGroup.add(elbowJoint);

  // 4. Khớp xoay sấp/ngửa cẳng tay chuyên biệt (Dedicated Forearm Pronation/Supination Twist Group — local Y)
  const forearmTwistGroup = new THREE.Group();
  forearmTwistGroup.position.set(0, 0, 0);
  elbowGroup.add(forearmTwistGroup);

  // Cẳng tay người thuôn mềm mại về phía cổ tay (Organic Tapered Forearm, không hở khớp)
  const forearmGeo = new THREE.CylinderGeometry(0.042, 0.032, 0.250, 20);
  forearmGeo.translate(0, -0.122, 0);
  const forearmMesh = new THREE.Mesh(forearmGeo, skinMat);
  forearmTwistGroup.add(forearmMesh);

  const forearmContourGeo = new THREE.SphereGeometry(0.041, 16, 14);
  forearmContourGeo.scale(0.98, 1.85, 0.90);
  const forearmContour = new THREE.Mesh(forearmContourGeo, skinMat);
  forearmContour.position.set(side * 0.004, -0.088, 0.004);
  forearmTwistGroup.add(forearmContour);

  // 5. Cổ tay & Bàn tay người tự nhiên 5 ngón (Soft Organic Wrist & 5-Finger Hand)
  const wristGroup = new THREE.Group();
  wristGroup.position.set(0, -0.24, 0);
  forearmTwistGroup.add(wristGroup);

  const wristJointGeo = new THREE.SphereGeometry(0.033, 18, 16);
  wristJointGeo.scale(1.08, 1.02, 0.82);
  const wristJoint = new THREE.Mesh(wristJointGeo, skinMat);
  wristGroup.add(wristJoint);

  // Lòng bàn tay bo tròn tự nhiên (Sculpted Organic Palm — KHÔNG hộp chữ nhật cứng)
  const palmGeo = new THREE.SphereGeometry(0.056, 22, 18);
  palmGeo.scale(0.95, 1.12, 0.34);
  const palmMesh = new THREE.Mesh(palmGeo, skinMat);
  palmMesh.position.set(0, -0.058, 0.004);
  wristGroup.add(palmMesh);

  // Vùng trũng lòng bàn tay sắc độ ấm dịu giúp phân biệt mặt trước/sau bàn tay
  const palmInnerGeo = new THREE.SphereGeometry(0.042, 18, 14);
  palmInnerGeo.scale(0.92, 1.05, 0.22);
  const palmInner = new THREE.Mesh(palmInnerGeo, skinShadeMat);
  palmInner.position.set(0, -0.060, 0.015);
  wristGroup.add(palmInner);

  // Đệm cơ mô cái (Thenar Pad) mềm mại cho ngón cái đối chiếu tự nhiên
  const thenarGeo = new THREE.SphereGeometry(0.028, 16, 14);
  thenarGeo.scale(0.88, 1.32, 0.72);
  const thenarMesh = new THREE.Mesh(thenarGeo, skinMat);
  thenarMesh.position.set(side * 0.032, -0.040, 0.015);
  wristGroup.add(thenarMesh);

  // 6. 5 NGÓN TAY NGƯỜI TỶ LỆ GIẢI PHẪU TỰ NHIÊN (3 đốt mềm mại + đầu ngón & móng tay tinh tế)
  const fingerConfigs = [
    // Ngón cái đối chiếu chuẩn giải phẫu: khi mở xòe rõ sang mép ngoài (+side*X), khi gập khép tự nhiên ngang qua lòng bàn tay
    { name: 'thumb', x: side * 0.053, y: -0.036, z: 0.020, len: 0.034, radius: 0.0128, rotZ: side * 0.42, rotY: side * -0.82, rotX: -0.10, phalanxes: 3 },
    // 4 ngón xếp tuần tự từ trỏ -> giữa -> áp út -> út
    { name: 'index', x: side * 0.035, y: -0.112, z: 0.005, len: 0.034, radius: 0.0112, rotZ: side * -0.05, rotY: 0, rotX: 0, phalanxes: 3 },
    { name: 'middle', x: side * 0.011, y: -0.118, z: 0.005, len: 0.038, radius: 0.0115, rotZ: 0, rotY: 0, rotX: 0, phalanxes: 3 },
    { name: 'ring', x: side * -0.014, y: -0.113, z: 0.005, len: 0.035, radius: 0.0108, rotZ: side * 0.04, rotY: 0, rotX: 0, phalanxes: 3 },
    { name: 'pinky', x: side * -0.038, y: -0.102, z: 0.005, len: 0.028, radius: 0.0098, rotZ: side * 0.09, rotY: 0, rotX: 0, phalanxes: 3 }
  ];

  const fingers = [];
  fingerConfigs.forEach(cfg => {
    const baseGroup = new THREE.Group();
    baseGroup.position.set(cfg.x, cfg.y, cfg.z);
    if (cfg.rotX) baseGroup.rotation.x = cfg.rotX;
    if (cfg.rotY) baseGroup.rotation.y = cfg.rotY;
    if (cfg.rotZ) baseGroup.rotation.z = cfg.rotZ;
    wristGroup.add(baseGroup);

    const phalanxList = [];
    let parentNode = baseGroup;
    const segScales = [1.0, 0.84, 0.70];

    for (let p = 0; p < cfg.phalanxes; p++) {
      const segLen = cfg.len * (segScales[p] || 0.72);
      const segRad = cfg.radius * (1 - p * 0.11);
      const segGroup = new THREE.Group();
      if (p > 0) {
        const prevLen = cfg.len * (segScales[p - 1] || 0.84);
        segGroup.position.set(0, -prevLen, 0);
      }
      parentNode.add(segGroup);

      // Khớp đốt ngón da mềm liền mạch (KHÔNG cầu kim loại/cyan)
      const jGeo = new THREE.SphereGeometry(segRad * 1.04, 12, 12);
      const jMesh = new THREE.Mesh(jGeo, p === 0 ? skinShadeMat : skinMat);
      segGroup.add(jMesh);

      // Đốt ngón tay thuôn mềm mại cùng tông da
      const boneGeo = new THREE.CylinderGeometry(segRad, segRad * 0.88, segLen * 0.92, 12);
      boneGeo.translate(0, -segLen * 0.46, 0);
      const boneMesh = new THREE.Mesh(boneGeo, skinMat);
      segGroup.add(boneMesh);

      // Đầu ngón tay bo tròn mềm + móng tay tinh tế ở mu đốt cuối
      if (p === cfg.phalanxes - 1) {
        const tipGeo = new THREE.SphereGeometry(segRad * 0.90, 12, 12);
        const tipMesh = new THREE.Mesh(tipGeo, skinMat);
        tipMesh.position.set(0, -segLen * 0.90, 0);
        segGroup.add(tipMesh);

        const nailGeo = new THREE.SphereGeometry(segRad * 0.65, 10, 8);
        nailGeo.scale(0.88, 1.15, 0.35);
        const nailMesh = new THREE.Mesh(nailGeo, nailMat);
        nailMesh.position.set(0, -segLen * 0.72, -segRad * 0.72);
        segGroup.add(nailMesh);
      }

      phalanxList.push(segGroup);
      parentNode = segGroup;
    }

    fingers.push({ name: cfg.name, side, phalanxes: phalanxList, baseGroup });
  });

  return {
    group: armGroup,
    upperArmMesh,
    elbowGroup,
    forearmTwistGroup,
    wristGroup,
    palmMesh,
    fingers,
    baseShoulderY: 0.184,
    side
  };
}

/**
 * Xây dựng toàn bộ khung xương Humanoid hữu cơ và gắn vào Scene Three.js.
 * @param {THREE.Scene} scene
 * @param {Function} [armBuilder] Hàm tạo cánh tay (mặc định `createOrganicArm`)
 */
export function buildOrganicHumanoidSkeleton(scene, armBuilder = createOrganicArm) {
  const rootGroup = new THREE.Group();
  rootGroup.position.set(0, -0.46, 0);
  rootGroup.scale.setScalar(1.16);
  scene.add(rootGroup);

  const {
    skinMat,
    skinShadeMat,
    shirtMat,
    collarMat,
    hairMat,
    lipMat,
    blushMat,
    scleraMat,
    irisMat,
    pupilDarkMat,
    catchlightMat,
    nailMat
  } = createOrganicHumanoidMaterials();

  // ================= 1. THÂN TRÊN MỀM MẠI & ÁO LEN TỰ NHIÊN (ORGANIC HUMAN TORSO) =================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.44, 0);
  rootGroup.add(torsoGroup);

  // Dáng thân trên mềm mại bằng LatheGeometry (ngực-eo-vai dốc tự nhiên, liền mạch với tay áo)
  const torsoProfile = [
    new THREE.Vector2(0.01, -0.29),
    new THREE.Vector2(0.155, -0.28),
    new THREE.Vector2(0.168, -0.22),
    new THREE.Vector2(0.162, -0.10),
    new THREE.Vector2(0.192, 0.03),
    new THREE.Vector2(0.214, 0.14),
    new THREE.Vector2(0.195, 0.205),
    new THREE.Vector2(0.142, 0.245),
    new THREE.Vector2(0.092, 0.268)
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 32);
  torsoGeo.scale(1.10, 1.0, 0.74);
  const chestMesh = new THREE.Mesh(torsoGeo, shirtMat);
  chestMesh.position.set(0, 0, 0);
  torsoGroup.add(chestMesh);

  // Đệm cơ cầu vai dốc xuôi mềm mại (Soft Sloping Shoulders — không phồng vuông)
  const shoulderSlopeGeo = new THREE.SphereGeometry(0.094, 22, 18);
  shoulderSlopeGeo.scale(1.36, 0.66, 0.84);
  const leftSlope = new THREE.Mesh(shoulderSlopeGeo, shirtMat);
  leftSlope.position.set(-0.148, 0.180, 0.014);
  leftSlope.rotation.z = 0.34;
  torsoGroup.add(leftSlope);

  const rightSlope = new THREE.Mesh(shoulderSlopeGeo, shirtMat);
  rightSlope.position.set(0.148, 0.180, 0.014);
  rightSlope.rotation.z = -0.34;
  torsoGroup.add(rightSlope);

  // Viền cổ áo len tròn mềm mại màu kem sáng (Crew-neck Collar)
  const collarGeo = new THREE.TorusGeometry(0.088, 0.015, 14, 32);
  collarGeo.rotateX(Math.PI / 2);
  collarGeo.scale(1.05, 1.0, 0.90);
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.position.set(0, 0.266, 0.014);
  torsoGroup.add(collarMesh);

  // Viền gấu áo mềm mại phía dưới
  const hemGeo = new THREE.TorusGeometry(0.160, 0.013, 12, 28);
  hemGeo.rotateX(Math.PI / 2);
  hemGeo.scale(1.08, 1.0, 0.75);
  const hemMesh = new THREE.Mesh(hemGeo, collarMat);
  hemMesh.position.set(0, -0.272, 0);
  torsoGroup.add(hemMesh);

  // Cổ người tỷ lệ chuẩn tự nhiên (ngắn & đầy đặn hơn, nối liền cổ áo với cằm)
  const neckGeo = new THREE.CylinderGeometry(0.068, 0.082, 0.115, 24);
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, 0.312, 0.018);
  torsoGroup.add(neckMesh);

  // ================= 2. ĐẦU NGƯỜI ẤM ÁP, TÓC MỀM & BIỂU CẢM TỰ NHIÊN =================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.505, 0.028);
  torsoGroup.add(headGroup);

  // Khuôn mặt & hộp sọ người điêu khắc mềm mại bằng LatheGeometry (cằm thon, má bầu, trán mượt)
  const headProfile = [
    new THREE.Vector2(0.005, -0.168),
    new THREE.Vector2(0.062, -0.158),
    new THREE.Vector2(0.118, -0.120),
    new THREE.Vector2(0.154, -0.052),
    new THREE.Vector2(0.168, 0.025),
    new THREE.Vector2(0.172, 0.100),
    new THREE.Vector2(0.158, 0.172),
    new THREE.Vector2(0.112, 0.222),
    new THREE.Vector2(0.005, 0.242)
  ];
  const headGeo = new THREE.LatheGeometry(headProfile, 36);
  headGeo.scale(0.95, 1.0, 0.98);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.set(0, 0.005, 0);
  headGroup.add(headMesh);

  // Mái tóc vòm đỉnh phủ kín 100% da đầu phía trên (r=0.194 > head r=0.172) & dứt khoát trên chân tóc (y >= +0.112, KHÔNG che mắt!)
  const hairCapGeo = new THREE.SphereGeometry(0.194, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.45);
  hairCapGeo.scale(1.00, 1.05, 1.05);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.068, -0.002);
  hairCap.rotation.x = -0.18; // Nghiêng nhẹ ra sau -> phủ kín 100% vòm đỉnh đầu, mép trước cao sạch trên trán
  headGroup.add(hairCap);

  // Khối tóc sau đầu & gáy nằm gọn phía sau mặt phẳng tai (maxZ <= +0.055, KHÔNG lấn vào vùng mắt/má)
  const hairBackGeo = new THREE.SphereGeometry(0.168, 28, 22);
  hairBackGeo.scale(1.02, 1.08, 0.72);
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.position.set(0, 0.032, -0.072);
  headGroup.add(hairBack);

  // Khối tóc mái đầy đặn mềm mại rẽ ngôi nhẹ trên trán (strictly y >= 0.125) + tóc mai hai bên tai
  const bangCurves = [
    [new THREE.Vector3(-0.125, 0.195, 0.085), new THREE.Vector3(-0.045, 0.188, 0.158), new THREE.Vector3(0.065, 0.152, 0.166)],
    [new THREE.Vector3(-0.145, 0.168, 0.075), new THREE.Vector3(-0.095, 0.162, 0.152), new THREE.Vector3(-0.015, 0.142, 0.168)],
    [new THREE.Vector3(0.025, 0.212, 0.088), new THREE.Vector3(0.098, 0.184, 0.145), new THREE.Vector3(0.148, 0.135, 0.112)],
    [new THREE.Vector3(-0.075, 0.228, 0.065), new THREE.Vector3(0.015, 0.215, 0.148), new THREE.Vector3(0.115, 0.165, 0.138)],
    [new THREE.Vector3(-0.162, 0.145, 0.028), new THREE.Vector3(-0.172, 0.095, 0.025), new THREE.Vector3(-0.168, 0.028, 0.018)],
    [new THREE.Vector3(0.162, 0.145, 0.028), new THREE.Vector3(0.172, 0.095, 0.025), new THREE.Vector3(0.168, 0.028, 0.018)]
  ];
  bangCurves.forEach((pts, idx) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const strandGeo = new THREE.TubeGeometry(curve, 14, idx < 4 ? 0.030 : 0.022, 10, false);
    const strandMesh = new THREE.Mesh(strandGeo, hairMat);
    headGroup.add(strandMesh);
  });

  // Đôi tai người mềm mại hai bên (Natural Human Ears — KHÔNG tai nghe robot)
  const earGeo = new THREE.SphereGeometry(0.040, 16, 14);
  earGeo.scale(0.45, 0.92, 0.62);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.168, 0.002, -0.005);
  earL.rotation.z = 0.12;
  headGroup.add(earL);

  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.168, 0.002, -0.005);
  earR.rotation.z = -0.12;
  headGroup.add(earR);

  // Sống mũi & đầu mũi bo tròn tự nhiên
  const noseBridgeGeo = new THREE.CapsuleGeometry(0.013, 0.028, 8, 12);
  const noseBridge = new THREE.Mesh(noseBridgeGeo, skinMat);
  noseBridge.position.set(0, -0.012, 0.168);
  noseBridge.rotation.x = -0.18;
  headGroup.add(noseBridge);

  const noseTipGeo = new THREE.SphereGeometry(0.016, 14, 12);
  noseTipGeo.scale(1.15, 0.85, 0.92);
  const noseTip = new THREE.Mesh(noseTipGeo, skinMat);
  noseTip.position.set(0, -0.028, 0.178);
  headGroup.add(noseTip);

  // Má hồng ấm áp tăng sức sống tự nhiên
  const blushGeo = new THREE.CircleGeometry(0.034, 18);
  const blushL = new THREE.Mesh(blushGeo, blushMat);
  blushL.position.set(-0.095, -0.032, 0.152);
  blushL.rotation.y = -0.35;
  headGroup.add(blushL);

  const blushR = new THREE.Mesh(blushGeo, blushMat);
  blushR.position.set(0.095, -0.032, 0.152);
  blushR.rotation.y = 0.35;
  headGroup.add(blushR);

  // Đôi mắt người biểu cảm ấm áp (Tròng trắng + Mống mắt nâu + Đồng tử + Ánh sáng + Mí mắt chớp tự nhiên)
  const buildHumanEye = (side) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.060, 0.030, 0.148);

    const scleraGeo = new THREE.SphereGeometry(0.026, 20, 18);
    scleraGeo.scale(1.08, 0.92, 0.72);
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    eyeGroup.add(sclera);

    const irisGeo = new THREE.SphereGeometry(0.0155, 18, 16);
    irisGeo.scale(1.0, 1.0, 0.45);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, 0.0155);
    eyeGroup.add(iris);

    const pupilGeo = new THREE.CircleGeometry(0.0085, 16);
    const pupil = new THREE.Mesh(pupilGeo, pupilDarkMat);
    pupil.position.set(0, 0, 0.0230);
    eyeGroup.add(pupil);

    const glint1 = new THREE.Mesh(new THREE.CircleGeometry(0.0042, 12), catchlightMat);
    glint1.position.set(0.0052, 0.0055, 0.0236);
    eyeGroup.add(glint1);

    const glint2 = new THREE.Mesh(new THREE.CircleGeometry(0.0020, 10), catchlightMat);
    glint2.position.set(-0.0045, -0.0042, 0.0236);
    eyeGroup.add(glint2);

    // Đường mi trên mềm mại
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.026, 0.006, 0.015),
      new THREE.Vector3(0, 0.020, 0.020),
      new THREE.Vector3(0.026, 0.006, 0.015)
    ]);
    const lashMesh = new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 12, 0.0032, 8, false), hairMat);
    eyeGroup.add(lashMesh);

    // Mí mắt trên màu da đóng mở mượt khi chớp mắt
    const lidGeo = new THREE.SphereGeometry(0.0275, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    lidGeo.scale(1.10, 0.95, 0.76);
    const eyelid = new THREE.Mesh(lidGeo, skinMat);
    eyelid.rotation.x = -Math.PI * 0.52;
    eyeGroup.add(eyelid);

    headGroup.add(eyeGroup);
    return { eyeGroup, eyelid };
  };

  const leftEyeRig = buildHumanEye(-1);
  const rightEyeRig = buildHumanEye(1);

  // Lông mày cong tự nhiên thể hiện NMM (nhướn hỏi / nhíu phủ định / vui vẻ)
  const buildBrow = (side) => {
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * -0.028, -0.003, 0.002),
      new THREE.Vector3(0, 0.006, 0.006),
      new THREE.Vector3(side * 0.030, -0.004, -0.004)
    ]);
    const browGeo = new THREE.TubeGeometry(browCurve, 12, 0.0052, 8, false);
    const browMesh = new THREE.Mesh(browGeo, hairMat);
    browMesh.position.set(side * 0.060, 0.088, 0.164);
    headGroup.add(browMesh);
    return browMesh;
  };
  const leftBrow = buildBrow(-1);
  const rightBrow = buildBrow(1);

  // Đôi môi mỉm cười mềm mại đồng bộ khẩu hình NMM (Natural Curved Lips)
  const mouthMesh = new THREE.Group();
  mouthMesh.position.set(0, -0.078, 0.158);
  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.032, 0.006, -0.006),
    new THREE.Vector3(-0.010, 0.001, 0.004),
    new THREE.Vector3(0, 0.000, 0.005),
    new THREE.Vector3(0.010, 0.001, 0.004),
    new THREE.Vector3(0.032, 0.006, -0.006)
  ]);
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 16, 0.0058, 8, false), lipMat);
  mouthMesh.add(upperLip);

  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.028, 0.004, -0.005),
    new THREE.Vector3(0, -0.007, 0.005),
    new THREE.Vector3(0.028, 0.004, -0.005)
  ]);
  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(lowerLipCurve, 14, 0.0062, 8, false), lipMat);
  mouthMesh.add(lowerLip);
  headGroup.add(mouthMesh);

  // ================= 3. HAI CÁNH TAY & BÀN TAY NGƯỜI TỰ NHIÊN 5 NGÓN (ORGANIC HUMAN ARMS) =================
  const rightArm = armBuilder(1, shirtMat, skinMat, skinShadeMat, nailMat);
  const leftArm = armBuilder(-1, shirtMat, skinMat, skinShadeMat, nailMat);
  torsoGroup.add(rightArm.group);
  torsoGroup.add(leftArm.group);

  return {
    rootGroup,
    torsoGroup,
    chestMesh,
    neckMesh,
    headGroup,
    headMesh,
    leftEye: leftEyeRig.eyeGroup,
    rightEye: rightEyeRig.eyeGroup,
    leftEyelid: leftEyeRig.eyelid,
    rightEyelid: rightEyeRig.eyelid,
    leftBrow,
    rightBrow,
    mouthMesh,
    rightArm,
    leftArm
  };
}
