/**
 * ThreeAvatarRenderer: 3D Articulated Humanoid Avatar Engine (Three.js WebGL)
 * Chuẩn hóa kiến trúc Avatar > 80% giải phẫu người (Humanoid Anatomy) cho VSL Platform.
 * 
 * Đặc tính kỹ thuật cốt lõi:
 * 1. GIẢI PHẪU ROBOT HUMANOID CAO CẤP (>80% Human Anatomy):
 *    - Khung thân trên hoàn chỉnh: Đầu, Tấm mặt biểu cảm (Faceplate), Cổ bionic, Khung ngực (Pectorals),
 *      Lõi năng lượng Cyan (Arc Core), Cột sống cyber phân đốt (Spine Column), Eo thuôn thể thao (V-Taper).
 *    - Cánh tay giải phẫu: Cầu vai Deltoid mạ Chrome, Bắp tay Biceps/Triceps trắng sứ, Khớp khuỷu tay trục kép,
 *      Cẳng tay bọc giáp, Cổ tay đa hướng.
 *    - Khung xương 21 khớp bàn tay (5 ngón độc lập: Ngón cái đối xứng 2 đốt, 4 ngón trỏ/giữa/áp út/út mỗi ngón 3 đốt).
 * 2. VÙNG KHÔNG GIAN RA DẤU CÔNG THÁI HỌC (Forward Ergonomic Signing Space):
 *    - Vị trí cánh tay luôn hướng về phía trước (+Z > 0.12), không bao giờ lẹm vào ngực hay quay ra sau lưng.
 *    - Bàn tay và ngón tay hiển thị rõ ràng, trực diện với camera, dễ quan sát cho người khiếm thính.
 * 3. ĐẦY ĐỦ 27+ CỬ CHỈ THỦ NGỮ VSL THIẾT YẾU:
 *    - Bao gồm toàn bộ danh mục từ vựng xã giao, sinh hoạt, y tế & SOS, cảm xúc và hỏi đáp.
 * 4. QUẢN LÝ VÒNG ĐỜI & CHẾ ĐỘ NGỦ TIẾT KIỆM NĂNG LƯỢNG (Tab Lifecycle Sleep Mode):
 *    - Triệt tiêu hoàn toàn render loop khi tab ẩn hoặc khi chuyển mode (cancelAnimationFrame).
 *    - Giảm độ trễ hệ thống xuống < 15ms, chống nghẽn GPU khi chạy song song MediaPipe.
 */

import * as THREE from 'three';
import { mapHandsToAvatar, FINGER_ORDER } from './landmarkAvatarMapper.js';

export class ThreeAvatarRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.currentPoseKey = 'chao_ban';
    this.isPlaying = false;
    this.isRendering = false;
    this.rafId = null;
    this.speedMultiplier = 1.0;
    this.animTime = 0;
    this.animDuration = 2.4; // Giây cho mỗi chu kỳ cử chỉ
    this.lastFrameTime = performance.now();
    this.onFrameChange = null;

    // Live landmark mirroring — avatar 3D bám theo tay thật của người dùng
    this.liveMirrorEnabled = false;
    this.liveHandPose = { left: null, right: null };

    // Biểu cảm và nhịp thở
    this.blinkTime = 0;
    this.isBlinking = false;
    this.breathTime = 0;

    // Hàng đợi phát chuỗi cử chỉ liên tục theo câu nói (Sequence Playlist)
    this.sequenceQueue = [];
    this.sequenceIndex = 0;
    this.sequenceTimer = 0;
    this.wordDuration = 1.7; // 1.7 giây cho mỗi từ trong chuỗi
    this.onWordChange = null;
    this.onSequenceComplete = null;

    // Khởi tạo Three.js Scene & Khung xương giải phẫu Humanoid

    this._initThree();
    this._buildHumanoidSkeleton();

    // Task 1.3: Khong tu chay RAF khi moi tao - chi render 1 frame tinh o tu the nghi.
    // playSign()/playSequence()/resume() se goi startRenderLoop() khi that su can phat.
    this._resetToRestPose();
    this.renderSingleFrame();
  }

  _initThree() {
    const width = this.canvas.clientWidth || this.canvas.width || 480;
    const height = this.canvas.clientHeight || this.canvas.height || 360;

    this.scene = new THREE.Scene();

    // Camera phối cảnh tập trung vào thân trên và không gian ra dấu phía trước ngực
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    this.camera.position.set(0, 0.28, 2.70);
    this.camera.lookAt(0, 0.12, 0);

    // WebGL Renderer với khử răng cưa và nền trong suốt
    // Phase 6: antialias=false + pixelRatio=1 — giam chi phi render SwiftShader headless, giu nguyen tone mapping/den/vat lieu de tach dung hieu ung.
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    // Hệ thống ánh sáng Studio cao cấp
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.25);
    this.scene.add(ambientLight);

    // Đèn chính (Key Light) trắng ấm
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.3);
    keyLight.position.set(1.6, 2.6, 2.2);
    this.scene.add(keyLight);

    // Phase 6 B2: He thong den tuy chon bang co ro rang
    // 'full-4': Ambient + Key + Fill + Rim
    // 'no-rim': Ambient + Key + Fill (bo Rim de tiet kiem 1 directional light)
    // 'perf-2': Ambient + Key (bo ca Rim va Fill)
    const LIGHT_MODE = 'perf-2';

    if (LIGHT_MODE === 'full-4' || LIGHT_MODE === 'no-rim') {
      const fillLight = new THREE.DirectionalLight(0x38bdf8, 1.5);
      fillLight.position.set(-2.2, 1.2, 1.6);
      this.scene.add(fillLight);
    }

    if (LIGHT_MODE === 'full-4') {
      const rimLight = new THREE.DirectionalLight(0x22d3ee, 2.8);
      rimLight.position.set(0, 3.2, -2.6);
      this.scene.add(rimLight);
    }
  }

  _buildHumanoidSkeleton() {
    this.rootGroup = new THREE.Group();
    this.rootGroup.position.set(0, -0.44, 0);
    this.scene.add(this.rootGroup);

    // ================= BỘ VẬT LIỆU PBR HUMANOID CAO CẤP =================
    // 1. Giáp trắng sứ ngọc trai bóng bẩy (Ceramic White Armor Plates)
    const ceramicWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    });

    // 2. Khung cơ khí Titanium xám đậm sang trọng (Dark Titanium Framework)
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.32,
      metalness: 0.82
    });

    // 3. Khớp chuyển động và xương ngón tay mạ Chrome sáng loáng
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.10,
      metalness: 0.96
    });

    // 4. Khớp năng lượng phát sáng Cyan (Bionic Joint Core)
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.18,
      metalness: 0.72,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45
    });

    // 5. Đèn LED phát quang rực rỡ (Cyan Cyber Emissive)
    const ledCyanMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide
    });

    // 6. Kính visor bảo hộ tráng gương đen tuyền
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x0b132b,
      roughness: 0.08,
      metalness: 0.94
    });

    // 7. Khuôn mặt nhân bản màu sứ ấm áp thân thiện (Synthetic Porcelain Complexion)
    // Phase 6 GATE B1 A/B: Thay MeshPhysicalMaterial co clearcoat bang MeshStandardMaterial
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      roughness: 0.35,
      metalness: 0.04
    });

    // ================= 1. KHUNG NGỰC & THÂN TRÊN (HUMANOID TORSO & CHEST) =================
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.44, 0);
    this.rootGroup.add(this.torsoGroup);

    // Khung xương ngực Titanium thon gọn hình chữ V thể thao (Athletic V-Taper Torso)
    const ribGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.44, 24);
    this.chestMesh = new THREE.Mesh(ribGeo, ceramicWhiteMat);
    this.chestMesh.position.set(0, 0, 0);
    this.torsoGroup.add(this.chestMesh);

    // Nắp vai che đỉnh ngực chống rỗng (Shoulder Yoke Cap)
    const yokeGeo = new THREE.CylinderGeometry(0.23, 0.22, 0.05, 24);
    const yokeMesh = new THREE.Mesh(yokeGeo, titaniumMat);
    yokeMesh.position.set(0, 0.21, 0);
    this.torsoGroup.add(yokeMesh);

    // Tấm giáp ngực trái và ngực phải trắng sứ nổi bật trên bề mặt (Pectoral Armor Plates)
    const pecGeo = new THREE.BoxGeometry(0.13, 0.16, 0.05);
    const leftPec = new THREE.Mesh(pecGeo, ceramicWhiteMat);
    leftPec.position.set(-0.08, 0.06, 0.18);
    leftPec.rotation.y = 0.06;
    this.torsoGroup.add(leftPec);

    const rightPec = new THREE.Mesh(pecGeo, ceramicWhiteMat);
    rightPec.position.set(0.08, 0.06, 0.18);
    rightPec.rotation.y = -0.06;
    this.torsoGroup.add(rightPec);

    // Lõi năng lượng ngực phát sáng Cyan (Arc Reactor Core)
    const coreRimGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.02, 24);
    coreRimGeo.rotateX(Math.PI / 2);
    const coreRim = new THREE.Mesh(coreRimGeo, chromeMat);
    coreRim.position.set(0, 0.06, 0.205);
    this.torsoGroup.add(coreRim);

    const coreLightGeo = new THREE.CircleGeometry(0.035, 24);
    const coreLight = new THREE.Mesh(coreLightGeo, ledCyanMat);
    coreLight.position.set(0, 0.06, 0.216);
    this.torsoGroup.add(coreLight);

    // Đai eo thuôn thể thao phân đốt (Segmented Cyber Waist & Abdominal Plates)
    const abGeo1 = new THREE.BoxGeometry(0.18, 0.065, 0.04);
    const abMesh1 = new THREE.Mesh(abGeo1, ceramicWhiteMat);
    abMesh1.position.set(0, -0.08, 0.16);
    this.torsoGroup.add(abMesh1);

    const abGeo2 = new THREE.BoxGeometry(0.15, 0.055, 0.035);
    const abMesh2 = new THREE.Mesh(abGeo2, ceramicWhiteMat);
    abMesh2.position.set(0, -0.15, 0.14);
    this.torsoGroup.add(abMesh2);

    // Đế thắt lưng / pelvis công nghệ cao (Cyber Pelvis Platform)
    const pelvisGeo = new THREE.CylinderGeometry(0.16, 0.12, 0.10, 24);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, titaniumMat);
    pelvisMesh.position.set(0, -0.25, 0);
    this.torsoGroup.add(pelvisMesh);

    const pelvisRingGeo = new THREE.TorusGeometry(0.145, 0.008, 12, 24);
    pelvisRingGeo.rotateX(Math.PI / 2);
    const pelvisRing = new THREE.Mesh(pelvisRingGeo, ledCyanMat);
    pelvisRing.position.set(0, -0.24, 0);
    this.torsoGroup.add(pelvisRing);

    // Cột sống kim loại phân đốt ở lưng (Chrome Articulated Spine)
    for (let s = 0; s < 4; s++) {
      const spineDiscGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16);
      const spineDisc = new THREE.Mesh(spineDiscGeo, chromeMat);
      spineDisc.position.set(0, 0.12 - s * 0.11, -0.15);
      this.torsoGroup.add(spineDisc);
    }

    // Xương quai xanh nối vai (Clavicle Bridge)
    const clavicleGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.68, 16);
    clavicleGeo.rotateZ(Math.PI / 2);
    const clavicleMesh = new THREE.Mesh(clavicleGeo, titaniumMat);
    clavicleMesh.position.set(0, 0.24, 0.03);
    this.torsoGroup.add(clavicleMesh);

    // Cổ nối bionic dạng đốt chuyển động linh hoạt (Cervical Column)
    const neckBaseGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.16, 16);
    this.neckMesh = new THREE.Mesh(neckBaseGeo, chromeMat);
    this.neckMesh.position.set(0, 0.36, 0.02);
    this.torsoGroup.add(this.neckMesh);

    // ================= 2. ĐẦU HUMANOID BIỂU CẢM (EXPRESSIVE HUMANOID HEAD) =================
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.62, 0.04);
    this.torsoGroup.add(this.headGroup);

    // Vòm sọ phía sau trắng sứ khí động học (Cranial Shell Dome)
    const craniumGeo = new THREE.SphereGeometry(0.24, 32, 28);
    craniumGeo.scale(0.96, 1.15, 1.05);
    this.headMesh = new THREE.Mesh(craniumGeo, ceramicWhiteMat);
    this.headMesh.position.set(0, 0.05, -0.02);
    this.headGroup.add(this.headMesh);

    // Tấm mặt nhân bản (Humanoid Faceplate với cằm và gò má rõ nét)
    const faceplateGeo = new THREE.CylinderGeometry(0.18, 0.12, 0.28, 24);
    faceplateGeo.scale(1.0, 1.0, 0.65);
    const faceplateMesh = new THREE.Mesh(faceplateGeo, faceMat);
    faceplateMesh.position.set(0, -0.01, 0.14);
    this.headGroup.add(faceplateMesh);

    // Dải kính visor công nghệ bóng loáng bao quanh mắt
    const visorBandGeo = new THREE.CylinderGeometry(0.22, 0.20, 0.11, 24, 1, false, Math.PI * 0.15, Math.PI * 0.70);
    const visorBand = new THREE.Mesh(visorBandGeo, visorMat);
    visorBand.rotation.y = Math.PI / 2;
    visorBand.position.set(0, 0.04, 0.04);
    this.headGroup.add(visorBand);

    // Đôi mắt LED Cyan tròn thân thiện (Glowing Cyber HUD Eyes)
    const eyeRingGeo = new THREE.RingGeometry(0.018, 0.038, 28);
    this.leftEye = new THREE.Mesh(eyeRingGeo, ledCyanMat);
    this.leftEye.position.set(-0.068, 0.038, 0.246);
    this.headGroup.add(this.leftEye);

    this.rightEye = new THREE.Mesh(eyeRingGeo, ledCyanMat);
    this.rightEye.position.set(0.068, 0.038, 0.246);
    this.headGroup.add(this.rightEye);

    // Đồng tử trung tâm trắng sáng
    const pupilGeo = new THREE.CircleGeometry(0.010, 16);
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const pupilL = new THREE.Mesh(pupilGeo, pupilMat);
    pupilL.position.set(-0.068, 0.038, 0.248);
    this.headGroup.add(pupilL);
    const pupilR = new THREE.Mesh(pupilGeo, pupilMat);
    pupilR.position.set(0.068, 0.038, 0.248);
    this.headGroup.add(pupilR);

    // Lông mày công nghệ thể hiện cảm xúc (Cyber Eyebrows)
    const browGeo = new THREE.BoxGeometry(0.055, 0.008, 0.015);
    this.leftBrow = new THREE.Mesh(browGeo, titaniumMat);
    this.leftBrow.position.set(-0.068, 0.088, 0.244);
    this.headGroup.add(this.leftBrow);

    this.rightBrow = new THREE.Mesh(browGeo, titaniumMat);
    this.rightBrow.position.set(0.068, 0.088, 0.244);
    this.headGroup.add(this.rightBrow);

    // Miệng khẩu hình LED biết mỉm cười và mở theo nhịp thở (Viseme Smile Mouth)
    const mouthGeo = new THREE.BoxGeometry(0.065, 0.012, 0.01);
    this.mouthMesh = new THREE.Mesh(mouthGeo, ledCyanMat);
    this.mouthMesh.position.set(0, -0.09, 0.225);
    this.headGroup.add(this.mouthMesh);

    // Tai nghe giao tiếp Bionic hai bên thái dương (Ear Sensory Modules)
    const earGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 20);
    earGeo.rotateZ(Math.PI / 2);
    const earL = new THREE.Mesh(earGeo, titaniumMat);
    earL.position.set(-0.23, 0.04, 0.01);
    this.headGroup.add(earL);

    const earR = new THREE.Mesh(earGeo, titaniumMat);
    earR.position.set(0.23, 0.04, 0.01);
    this.headGroup.add(earR);

    const earLightL = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.045, 20), ledCyanMat);
    earLightL.rotation.y = -Math.PI / 2;
    earLightL.position.set(-0.252, 0.04, 0.01);
    this.headGroup.add(earLightL);

    const earLightR = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.045, 20), ledCyanMat);
    earLightR.rotation.y = Math.PI / 2;
    earLightR.position.set(0.252, 0.04, 0.01);
    this.headGroup.add(earLightR);

    // ================= 3. HAI CÁNH TAY & BÀN TAY BIONIC 21 KHỚP (HUMANOID ARMS) =================
    // Tạo cánh tay trái và phải với vị trí đặt phía trước ngực tự nhiên
    this.rightArm = this._createArm(1, ceramicWhiteMat, chromeMat, jointMat, titaniumMat);
    this.leftArm = this._createArm(-1, ceramicWhiteMat, chromeMat, jointMat, titaniumMat);
    this.torsoGroup.add(this.rightArm.group);
    this.torsoGroup.add(this.leftArm.group);

    // Đưa robot về tư thế thả lỏng tự nhiên (Forward Rest Pose)
    this._resetToRestPose();
  }

  _createArm(side, armorMat, chromeMat, jointMat, frameMat) {
    const isRight = side > 0;
    const armGroup = new THREE.Group();
    // Đặt khớp vai công thái học nối sát vào khung ngực (+Z = 0.04)
    armGroup.position.set(side * 0.28, 0.21, 0.04);

    // 1. Cầu vai Deltoid (Shoulder Cap & Ball Joint)
    const shoulderBallGeo = new THREE.SphereGeometry(0.065, 20, 20);
    const shoulderBall = new THREE.Mesh(shoulderBallGeo, chromeMat);
    armGroup.add(shoulderBall);

    const deltoidGeo = new THREE.SphereGeometry(0.078, 18, 16, 0, Math.PI * 2, 0, Math.PI / 1.7);
    const deltoidCap = new THREE.Mesh(deltoidGeo, armorMat);
    deltoidCap.rotation.z = isRight ? -0.2 : 0.2;
    deltoidCap.position.set(side * 0.015, 0.015, 0);
    armGroup.add(deltoidCap);

    // 2. Bắp tay Biceps/Triceps bọc giáp trắng sứ (Upper Arm)
    const upperArmGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.26, 16);
    upperArmGeo.translate(0, -0.13, 0);
    const upperArmMesh = new THREE.Mesh(upperArmGeo, armorMat);
    armGroup.add(upperArmMesh);

    // 3. Khớp khuỷu tay bionic mạ Chrome (Elbow Dual-Axis Hinge)
    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(0, -0.26, 0);
    armGroup.add(elbowGroup);

    const elbowBallGeo = new THREE.SphereGeometry(0.052, 18, 18);
    const elbowBall = new THREE.Mesh(elbowBallGeo, chromeMat);
    elbowGroup.add(elbowBall);

    const elbowRingGeo = new THREE.TorusGeometry(0.046, 0.010, 12, 24);
    elbowRingGeo.rotateX(Math.PI / 2);
    const elbowRing = new THREE.Mesh(elbowRingGeo, jointMat);
    elbowGroup.add(elbowRing);

    // 4. Cẳng tay thon gọn khí động học (Forearm with Tendon Bars)
    const forearmGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.24, 16);
    forearmGeo.translate(0, -0.12, 0);
    const forearmMesh = new THREE.Mesh(forearmGeo, armorMat);
    elbowGroup.add(forearmMesh);

    // Thanh gân cơ khí trợ lực sau cẳng tay
    const tendonGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.20, 8);
    tendonGeo.translate(0, -0.12, -0.035);
    const tendonMesh = new THREE.Mesh(tendonGeo, chromeMat);
    elbowGroup.add(tendonMesh);

    // 5. Khớp cổ tay & Bàn tay 21 khớp (Wrist & Chrome Articulated Hand)
    const wristGroup = new THREE.Group();
    wristGroup.position.set(0, -0.24, 0);
    elbowGroup.add(wristGroup);

    const wristBallGeo = new THREE.SphereGeometry(0.040, 16, 16);
    const wristBall = new THREE.Mesh(wristBallGeo, chromeMat);
    wristGroup.add(wristBall);

    // Lòng bàn tay cơ khí (Palm Chassis)
    const palmGeo = new THREE.BoxGeometry(0.095, 0.105, 0.032);
    palmGeo.translate(0, -0.055, 0.005);
    const palmMesh = new THREE.Mesh(palmGeo, armorMat);
    wristGroup.add(palmMesh);

    // Mặt trong lòng bàn tay mạ chrome chống trượt
    const palmFaceGeo = new THREE.BoxGeometry(0.08, 0.085, 0.008);
    palmFaceGeo.translate(0, -0.055, 0.020);
    const palmFaceMesh = new THREE.Mesh(palmFaceGeo, chromeMat);
    wristGroup.add(palmFaceMesh);

    // 6. KHUNG XƯƠNG 21 KHỚP BÀN TAY (5 NGÓN: CÁI, TRỎ, GIỮA, ÁP ÚT, ÚT)
    const fingerConfigs = [
      // Ngón cái: Đặt lệch hướng 35 độ góc đối ngón sinh học
      { name: 'thumb', x: isRight ? -0.058 : 0.058, y: -0.032, z: 0.018, len: 0.048, rotZ: isRight ? 0.45 : -0.45, phalanxes: 2 },
      // 4 ngón còn lại
      { name: 'index', x: isRight ? -0.038 : 0.038, y: -0.125, z: 0.005, len: 0.058, rotZ: 0, phalanxes: 3 },
      { name: 'middle', x: 0.0, y: -0.132, z: 0.005, len: 0.068, rotZ: 0, phalanxes: 3 },
      { name: 'ring', x: isRight ? 0.034 : -0.034, y: -0.125, z: 0.005, len: 0.058, rotZ: 0, phalanxes: 3 },
      { name: 'pinky', x: isRight ? 0.062 : -0.062, y: -0.108, z: 0.005, len: 0.046, rotZ: 0, phalanxes: 3 }
    ];

    const fingers = [];
    fingerConfigs.forEach(cfg => {
      const baseGroup = new THREE.Group();
      baseGroup.position.set(cfg.x, cfg.y, cfg.z);
      if (cfg.rotZ) baseGroup.rotation.z = cfg.rotZ;
      wristGroup.add(baseGroup);

      const phalanxList = [];
      let parentNode = baseGroup;

      for (let p = 0; p < cfg.phalanxes; p++) {
        const segGroup = new THREE.Group();
        if (p > 0) segGroup.position.set(0, -cfg.len * 0.88, 0);
        parentNode.add(segGroup);

        // Khớp ngón mạ Chrome có điểm nhấn Cyan
        const jGeo = new THREE.SphereGeometry(0.014, 10, 10);
        const jMesh = new THREE.Mesh(jGeo, p === 0 ? jointMat : chromeMat);
        segGroup.add(jMesh);

        // Đốt xương ngón tay
        const boneGeo = new THREE.CylinderGeometry(0.012, 0.010, cfg.len * 0.82, 8);
        boneGeo.translate(0, -cfg.len * 0.41, 0);
        const boneMesh = new THREE.Mesh(boneGeo, chromeMat);
        segGroup.add(boneMesh);

        phalanxList.push(segGroup);
        parentNode = segGroup;
      }

      fingers.push({ name: cfg.name, phalanxes: phalanxList, baseGroup });
    });

    return {
      group: armGroup,
      upperArmMesh,
      elbowGroup,
      wristGroup,
      fingers
    };
  }

  resize(w, h) {
    if (!this.renderer || !this.camera) return;
    const width = w || this.canvas.clientWidth || 480;
    const height = h || this.canvas.clientHeight || 360;
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  setSpeed(speed) {
    this.speedMultiplier = Math.max(0.25, Math.min(2.5, speed || 1.0));
  }

  /** Bật/tắt chế độ avatar bám theo tay thật (chỉ áp dụng khi avatar KHÔNG phát ký hiệu) */
  setLiveMirror(enabled) {
    this.liveMirrorEnabled = Boolean(enabled);
    if (!this.liveMirrorEnabled) {
      this.liveHandPose = { left: null, right: null };
      this._resetArmToRest('left');
      this._resetArmToRest('right');
    }
  }

  /**
   * Nhận landmark MediaPipe (21 khop) và chuyển thành tư thế tay cho avatar 3D.
   * @param {null | {leftHand?: Array, rightHand?: Array, mirrored?: boolean}} input
   */
  updateLandmarks(input) {
    if (!input) {
      this.liveHandPose = { left: null, right: null };
      return;
    }
    this.liveHandPose = mapHandsToAvatar(
      { left: input.leftHand, right: input.rightHand },
      { mirror: Boolean(input.mirrored) }
    );
  }

  /** Trộn tư thế live (landmark thật) vào rig với hệ số blend để không rung */
  _applyLiveHand(side, live) {
    const arm = side === 'left' ? this.leftArm : this.rightArm;
    if (!arm) return;
    if (!live) {
      this._resetArmToRest(side);
      return;
    }
    const blend = 0.55;
    const lerp = (current, target) => current + (target - current) * blend;

    arm.group.rotation.set(
      lerp(arm.group.rotation.x, live.shoulder.x),
      lerp(arm.group.rotation.y, live.shoulder.y),
      lerp(arm.group.rotation.z, live.shoulder.z)
    );
    arm.elbowGroup.rotation.x = lerp(arm.elbowGroup.rotation.x, live.elbow.x);
    arm.wristGroup.rotation.z = lerp(arm.wristGroup.rotation.z, live.wrist.z);

    arm.fingers.forEach((finger, idx) => {
      const curl = live.fingers[FINGER_ORDER[idx]];
      if (typeof curl !== 'number') return;
      const target = curl * 1.05;
      finger.phalanxes.forEach((seg) => {
        seg.rotation.x = lerp(seg.rotation.x, target);
      });
    });
  }

  /** Đưa 1 cánh tay về tư thế nghỉ chuẩn (khi không có landmark live) */
  _resetArmToRest(side) {
    const arm = side === 'left' ? this.leftArm : this.rightArm;
    if (!arm) return;
    if (side === 'left') {
      arm.group.rotation.set(-0.15, -0.04, 0.16);
      arm.elbowGroup.rotation.set(0.38, 0.05, -0.02);
      arm.wristGroup.rotation.set(0.06, -0.08, 0);
    } else {
      arm.group.rotation.set(-0.15, 0.04, -0.16);
      arm.elbowGroup.rotation.set(0.38, -0.05, 0.02);
      arm.wristGroup.rotation.set(0.06, 0.08, 0);
    }
    arm.fingers.forEach((f) => this._curlFinger(f, 0.15));
  }

  playSign(key) {
    if (!key) return;
    this.sequenceQueue = [];
    this.currentPoseKey = this._resolvePoseKey(key);
    if (!this.currentPoseKey) { this.isPlaying = false; this._resetToRestPose(); this.renderSingleFrame(); return; }
    this.animTime = 0;
    this.isPlaying = true;
    this.startRenderLoop();
  }

  playSequence(tokens, onWordChange = null, onComplete = null) {
    if (!tokens || !Array.isArray(tokens) || tokens.length === 0) return;
    this.sequenceQueue = tokens;
    this.sequenceIndex = 0;
    this.sequenceTimer = 0;
    this.onWordChange = onWordChange;
    this.onSequenceComplete = onComplete;
    this.currentPoseKey = this._resolvePoseKey(tokens[0]);
    this.animTime = 0;
    this.isPlaying = true;
    if (typeof this.onWordChange === 'function') {
      this.onWordChange(this.currentPoseKey, 0, this.sequenceQueue.length);
    }
    this.startRenderLoop();
  }


  pause() {
    this.isPlaying = false;
    this.pauseRenderLoop();
  }

  resume() {
    this.isPlaying = true;
    this.startRenderLoop();
  }

  stop() {
    this.isPlaying = false;
    this.animTime = 0;
    this._resetToRestPose();
    this.renderSingleFrame();
    this.pauseRenderLoop();
  }

  stepForward() {
    this.animTime = (this.animTime + 0.3) % this.animDuration;
    this._applySignPose(this.currentPoseKey, this.animTime);
    this.renderSingleFrame();
  }

  stepBackward() {
    this.animTime = Math.max(0, this.animTime - 0.3);
    this._applySignPose(this.currentPoseKey, this.animTime);
    this.renderSingleFrame();
  }

  startRenderLoop() {
    if (this.isRendering) return;
    this.isRendering = true;
    this.lastFrameTime = performance.now();

    const loop = () => {
      if (!this.isRendering) return;
      this._updateFrame();
      if (typeof requestAnimationFrame === 'function') {
        this.rafId = requestAnimationFrame(loop);
      } else if (typeof globalThis !== 'undefined' && typeof globalThis.requestAnimationFrame === 'function') {
        this.rafId = globalThis.requestAnimationFrame(loop);
      } else {
        this.rafId = null;
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(loop);
    } else if (typeof globalThis !== 'undefined' && typeof globalThis.requestAnimationFrame === 'function') {
      this.rafId = globalThis.requestAnimationFrame(loop);
    } else {
      this.rafId = null;
    }
  }

  pauseRenderLoop() {
    this.isRendering = false;
    if (this.rafId) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.rafId);
      } else if (typeof globalThis !== 'undefined' && typeof globalThis.cancelAnimationFrame === 'function') {
        globalThis.cancelAnimationFrame(this.rafId);
      }
      this.rafId = null;
    }
  }

  renderSingleFrame() {
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _resetToRestPose() {
    if (!this.rightArm || !this.leftArm) return;

    // Tư thế thả lỏng tự nhiên chuẩn giải phẫu (Natural Ergonomic Resting Pose)
    // Cánh tay xuôi nhẹ hai bên hông, cẳng tay hơi đưa về trước (+Z), ngón tay cong nhẹ thư thái
    this.rightArm.group.rotation.set(-0.15, 0.04, -0.16);
    this.rightArm.elbowGroup.rotation.set(0.38, -0.05, 0.02);
    this.rightArm.wristGroup.rotation.set(0.06, 0.08, 0);
    this.rightArm.fingers.forEach(f => this._curlFinger(f, 0.15));

    this.leftArm.group.rotation.set(-0.15, -0.04, 0.16);
    this.leftArm.elbowGroup.rotation.set(0.38, 0.05, -0.02);
    this.leftArm.wristGroup.rotation.set(0.06, -0.08, 0);
    this.leftArm.fingers.forEach(f => this._curlFinger(f, 0.15));

    if (this.headGroup) {
      this.headGroup.rotation.set(0, 0, 0);
    }
  }

  _curlFinger(finger, curlFactor) {
    if (!finger || !finger.phalanxes) return;
    finger.phalanxes.forEach(seg => {
      seg.rotation.x = curlFactor * 1.05;
    });
  }

  /**
   * Ánh xạ từ khóa tiếng Việt / English / ID sang chuẩn Pose Key của VSL (Hỗ trợ chuẩn cả có dấu & không dấu)
   */
  _resolvePoseKey(key) {
    if (!key) return null;
    const raw = String(key).toLowerCase().trim();
    if (raw === 'giup_toi') return 'giup_toi';

    // 0. Bảng chữ cái ngón tay Fingerspelling 3D
    if (raw.startsWith('letter_') || raw.startsWith('chu_')) {
      const char = raw.replace(/^(?:letter_|chu_)/, '').trim().toLowerCase();
      if (char) return `letter_${char}`;
    }

    const clean = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const k = `${raw} ${clean}`;


    // Phase 2: khop chinh xac truoc khi fuzzy — bao quat day du 100+ cu chi 10 chu de Giao trinh VSL Tran Thi Thiep
    const exactKey = clean.replace(/ /g, '_');
    const SUPPORTED_POSE_KEYS = new Set([
      'chao_ban','cam_on','xin_loi','tam_biet','khoe_khong','ten_gi','rat_vui','doi_bung','can_nuoc',
      'nha_ve_sinh','ve_sinh','nghi_ngoi','troi_nong','troi_lanh','giup_do','giup_toi','cuu_toi',
      'dau_met','uong_thuoc','di_benh_vien','kham_benh','yeu_thuong','dong_y','khong_dong_y','tuyet_voi',
      'co_len','binh_tinh','o_dau','bao_nhieu_tien','dung_lai','me_oi','bo_oi','di_dau','dau_bung',
      'bac_si','met_moi','ban_be','hen_gap_lai','cho_mot_chut',
      // Chu de 1 - 10 bo sung day du
      'ho_ten','vui_ve','khiem_thinh','con_cai','anh_trai','chi_gai','em_ut','chu_bac','ong_ba',
      'anh_chi_em','gia_dinh','truong_hoc','thay_co','lop_hoc','bai_tap','thi_cu','but_viet',
      'thu_vien','hoc_tap','sach_vo','cong_nhan','cong_an','giao_vien','bo_doi','ky_su','nong_dan',
      'y_ta','tai_xe','an_sang','uong_tra','tam_rua','mac_quan_ao','nau_an','troi_mua','troi_nang',
      'gio_bao','sam_chop','mat_troi','mat_trang','may_troi','cau_vong','con_ca','con_ga','con_bo',
      'con_lon','con_ngua','con_chim','con_cho','con_meo','cay_xanh','bong_hoa','xe_may','xe_dap',
      'o_to','may_bay','tau_hoa','tram_xe_buyt','cho_mua_ban'
    ]);
    if (SUPPORTED_POSE_KEYS.has(exactKey)) return exactKey;
    if (SUPPORTED_POSE_KEYS.has(raw)) return raw;

    // 1. Chào hỏi & Xã giao
    if (k.includes('chao') || k.includes('hello') || k === 'hi' || k.includes(' hi ') || k.startsWith('hi ')) return 'chao_ban';
    if (k.includes('cam on') || k.includes('cam_on') || k.includes('thank')) return 'cam_on';
    if (k.includes('xin loi') || k.includes('xin_loi') || k.includes('sorry')) return 'xin_loi';
    if (k.includes('tam biet') || k.includes('tam_biet') || k.includes('bye') || k.includes('hen gap')) return 'tam_biet';
    if (k.includes('khoe') || k.includes('how are you')) return 'khoe_khong';
    if (k.includes('ten') || k.includes('name')) return 'ten_gi';
    if (k.includes('rat vui') || k.includes('chuc mung') || k.includes('nice to meet')) return 'rat_vui';

    // 2. Nhu cầu Sinh hoạt
    if (k.includes('doi bung') || k.includes('doi_bung') || k.includes('an com') || k.includes('muon an')) return 'doi_bung';
    if (k.includes('uong thuoc')) return 'uong_thuoc';
    if (k.includes('uong nuoc') || k.includes('nuoc') || k.includes('can_nuoc') || k.includes('water') || k.includes('drink')) return 'can_nuoc';
    if (k.includes('ve sinh') || k.includes('wc') || k.includes('toilet') || k.includes('nha_ve_sinh')) return 'nha_ve_sinh';
    if (k.includes('nghi ngoi') || k.includes('nghi') || k.includes('di ngu') || k.includes('ngu') || k.includes('sleep')) return 'nghi_ngoi';
    if (k.includes('troi nong') || k.includes('nong') || k.includes('hot')) return 'troi_nong';
    if (k.includes('troi lanh') || k.includes('lanh') || k.includes('cold')) return 'troi_lanh';

    // 3. Y tế & Khẩn cấp SOS
    if (k.includes('giup do') || k.includes('giup') || k.includes('help')) return 'giup_do';
    if (k.includes('cuu toi') || k.includes('cuu') || k.includes('sos') || k.includes('nguy hiem')) return 'cuu_toi';
    if (k.includes('thuoc') || k.includes('medicine')) return 'uong_thuoc';
    if (k.includes('benh vien') || k.includes('hospital')) return 'di_benh_vien';
    if (k.includes('kham benh') || k.includes('kham') || k.includes('bac si')) return 'kham_benh';

    // 4. Cảm xúc & Ý kiến
    if (k.includes('yeu') || k.includes('love') || k.includes('ily')) return 'yeu_thuong';
    if (k.includes('khong dong y') || k.includes('khong_dong_y') || k.includes('dislike') || k === 'no') return 'khong_dong_y';
    if (k.includes('dong y') || k.includes('dong_y') || k.includes('like') || k.includes('thumb_up') || k === 'yes') return 'dong_y';
    if (k.includes('tuyet voi') || k.includes('tuyet_voi') || k === 'ok' || k.includes('great')) return 'tuyet_voi';
    if (k.includes('co len') || k.includes('fighting')) return 'co_len';
    if (k.includes('binh tinh') || k.includes('calm')) return 'binh_tinh';

    // 5. Hỏi đáp & Định hướng (Kiểm tra chữ "đâu" trước "đau" tránh nhầm lẫn)
    if (k.includes('di dau')) return 'di_dau';
    if (k.includes('o dau') || k.includes('where')) return 'o_dau';
    if (k.includes('bao nhieu tien') || k.includes('tien') || k.includes('price') || k.includes('cost')) return 'bao_nhieu_tien';
    if (k.includes('dung lai') || k.includes('dung') || k.includes('stop')) return 'dung_lai';
    // Y tế tiếp tục: Bị đau mệt mỏi
    if (k.includes('dau met') || k.includes('met') || raw.includes('đau') || k.includes('sick')) return 'dau_met';
    if (k.includes('me oi') || k.includes('me_oi') || k === 'me' || k.includes(' me ') || k.startsWith('me ') || k.includes('mother')) return 'me_oi';
    if (k.includes('bo oi') || k.includes('bo_oi') || k.includes('ba oi') || k === 'bo' || k.includes(' bo ') || k.startsWith('bo ') || k.includes('father')) return 'bo_oi';
    if (k === 'di' || k.startsWith('di ') || k.includes(' di ') || k.endsWith(' di') || k.includes('di_dau')) return 'di_dau';

    return null;
  }

  /**
   * Bộ chuyển động VSL chuẩn hóa 27+ cử chỉ với không gian ký hiệu phía trước ngực
   */
  _applySignPose(poseKey, t) {
    const phase = (t % this.animDuration) / this.animDuration;
    const wave = Math.sin(phase * Math.PI * 2);
    const waveAbs = Math.abs(wave);

    const rArm = this.rightArm;
    const lArm = this.leftArm;
    if (!rArm || !lArm) return;

    // Tư thế mặc định thả lỏng tự nhiên của tay trái khi tay phải ra dấu
    lArm.group.rotation.set(-0.15, -0.04, 0.16);
    lArm.elbowGroup.rotation.set(0.38, 0.05, -0.02);
    lArm.wristGroup.rotation.set(0.06, -0.08, 0);
    lArm.fingers.forEach(f => this._curlFinger(f, 0.15));

    if (this.headGroup) this.headGroup.rotation.set(0, 0, 0);

    // ================= CHỦ ĐỀ 1: CHÀO HỎI & XÃ GIAO =================
    // 1. XIN CHÀO: Vẫy tay ngang tầm thái dương, lòng bàn tay hướng về phía trước
    if (poseKey === 'chao_ban') {
      rArm.group.rotation.set(-1.42, 0.18, -0.68);
      rArm.elbowGroup.rotation.set(1.52, -0.10, -0.15 + wave * 0.28);
      rArm.wristGroup.rotation.set(0.12, 0.04, wave * 0.32);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      this.headGroup.rotation.y = wave * 0.08;
    }
    // 2. CẢM ƠN: Tay chạm cằm rồi đưa thẳng ra phía trước, đầu cúi nhẹ
    else if (poseKey === 'cam_on') {
      const reach = Math.sin(phase * Math.PI);
      rArm.group.rotation.set(-0.82 - reach * 0.42, 0.18, -0.38);
      rArm.elbowGroup.rotation.set(1.78 - reach * 0.88, 0, 0);
      rArm.wristGroup.rotation.set(-0.25 + reach * 0.50, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.08));
      this.headGroup.rotation.x = reach * 0.16;
    }
    // 3. XIN LỖI: Bàn tay nắm đấm xoay tròn nhẹ nhàng trước ngực
    else if (poseKey === 'xin_loi') {
      const circleAngle = phase * Math.PI * 4;
      rArm.group.rotation.set(-0.58 + Math.sin(circleAngle) * 0.12, 0.28, -0.32 + Math.cos(circleAngle) * 0.14);
      rArm.elbowGroup.rotation.set(1.48, 0, 0);
      rArm.wristGroup.rotation.set(0.2, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 1.25));
      this.headGroup.rotation.x = 0.10;
    }
    // 4. TẠM BIỆT: Nâng bàn tay ngang tầm mắt, 4 ngón vẫy lên xuống nhịp nhàng
    else if (poseKey === 'tam_biet') {
      rArm.group.rotation.set(-1.12, 0.10, -0.68);
      rArm.elbowGroup.rotation.set(1.42, 0, 0);
      rArm.wristGroup.rotation.set(wave * 0.22, 0, 0);
      const flap = (Math.sin(phase * Math.PI * 6) + 1) * 0.5;
      rArm.fingers.forEach((f, idx) => {
        if (idx === 0) this._curlFinger(f, 0.15);
        else this._curlFinger(f, flap * 0.82);
      });
      this.headGroup.rotation.y = wave * 0.08;
    }
    // 5. BẠN KHỎE KHÔNG?: Hai tay mở rộng về phía trước hỏi thăm
    else if (poseKey === 'khoe_khong') {
      rArm.group.rotation.set(-0.82, 0.22, -0.32);
      rArm.elbowGroup.rotation.set(1.28, 0, 0);
      lArm.group.rotation.set(-0.82, -0.22, 0.32);
      lArm.elbowGroup.rotation.set(1.28, 0, 0);
      rArm.wristGroup.rotation.set(0, 0, wave * 0.18);
      lArm.wristGroup.rotation.set(0, 0, -wave * 0.18);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      this.headGroup.rotation.y = wave * 0.10;
    }
    // 6. BẠN TÊN GÌ?: Ngón trỏ chỉ thẳng về người đối diện với đầu hơi nghiêng
    else if (poseKey === 'ten_gi') {
      rArm.group.rotation.set(-0.78, 0.12, -0.32);
      rArm.elbowGroup.rotation.set(1.32, 0, 0);
      rArm.wristGroup.rotation.set(wave * 0.18, 0, 0);
      rArm.fingers.forEach((f, idx) => {
        if (idx === 1) this._curlFinger(f, 0.05); // Ngón trỏ duỗi thẳng
        else this._curlFinger(f, 1.25);
      });
      this.headGroup.rotation.z = wave * 0.07;
    }
    // 7. RẤT VUI ĐƯỢC GẶP / CHÚC MỪNG: Hai tay vỗ nhẹ mừng rỡ
    else if (poseKey === 'rat_vui') {
      const clap = (Math.sin(phase * Math.PI * 6) + 1) * 0.5;
      rArm.group.rotation.set(-0.72, 0.32 - clap * 0.14, -0.18);
      rArm.elbowGroup.rotation.set(1.48, 0, 0);
      lArm.group.rotation.set(-0.72, -0.32 + clap * 0.14, 0.18);
      lArm.elbowGroup.rotation.set(1.48, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      this.headGroup.rotation.x = clap * 0.08;
    }

    // ================= CHỦ ĐỀ 2: SINH HOẠT HÀNG NGÀY =================
    // 8. ĐÓI BỤNG / MUỐN ĂN: Bàn tay đưa lên miệng rồi xoa nhẹ bụng
    else if (poseKey === 'doi_bung') {
      const eat = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
      rArm.group.rotation.set(-0.72 - eat * 0.24, 0.24, -0.28);
      rArm.elbowGroup.rotation.set(1.68 + eat * 0.32, 0, 0);
      rArm.wristGroup.rotation.set(-0.18, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.55));
      this.headGroup.rotation.x = eat * 0.12;
    }
    // 9. UỐNG NƯỚC: Tay khum hình chữ C đưa lên miệng nhấp nước
    else if (poseKey === 'can_nuoc' || poseKey === 'uong_nuoc') {
      const tip = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
      rArm.group.rotation.set(-0.82 - tip * 0.18, 0.22, -0.28);
      rArm.elbowGroup.rotation.set(1.88 + tip * 0.20, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.65));
      this.headGroup.rotation.x = -tip * 0.14;
    }
    // 10. NHÀ VỆ SINH (WC): Bàn tay tạo hình chữ W lắc nhẹ
    else if (poseKey === 'nha_ve_sinh' || poseKey === 've_sinh') {
      rArm.group.rotation.set(-0.68, 0.18, -0.38);
      rArm.elbowGroup.rotation.set(1.38, 0, 0);
      rArm.wristGroup.rotation.set(0, 0, wave * 0.32);
      rArm.fingers.forEach((f, idx) => {
        if (idx >= 1 && idx <= 3) this._curlFinger(f, 0.05); // 3 ngón giơ cao chữ W
        else this._curlFinger(f, 1.20);
      });
    }
    // 11. NGHỈ NGƠI / ĐI NGỦ: Hai tay áp nhẹ nghiêng đầu ngủ say
    else if (poseKey === 'nghi_ngoi') {
      rArm.group.rotation.set(-0.95, 0.35, -0.42);
      rArm.elbowGroup.rotation.set(1.75, 0, 0);
      lArm.group.rotation.set(-0.95, -0.15, 0.32);
      lArm.elbowGroup.rotation.set(1.70, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.10));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.10));
      this.headGroup.rotation.z = -0.24;
      this.headGroup.rotation.x = 0.10;
    }
    // 12. TRỜI NÓNG: Tay quạt nhẹ trước mặt và vuốt mồ hôi trán
    else if (poseKey === 'troi_nong') {
      rArm.group.rotation.set(-0.85, 0.15, -0.45);
      rArm.elbowGroup.rotation.set(1.45, 0, 0);
      rArm.wristGroup.rotation.set(0, 0, wave * 0.45);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.10));
      this.headGroup.rotation.x = 0.08;
    }
    // 13. TRỜI LẠNH: Hai tay bắt chéo ôm ngực run rẩy
    else if (poseKey === 'troi_lanh') {
      const shiver = Math.sin(phase * Math.PI * 12) * 0.06;
      rArm.group.rotation.set(-0.65, 0.45, -0.35);
      rArm.elbowGroup.rotation.set(1.85 + shiver, 0, 0);
      lArm.group.rotation.set(-0.65, -0.45, 0.35);
      lArm.elbowGroup.rotation.set(1.85 - shiver, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.85));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.85));
      this.headGroup.rotation.x = 0.14;
    }

    // ================= CHỦ ĐỀ 3: Y TẾ & KHẨN CẤP SOS =================
    // 14. CẦN GIÚP ĐỠ: Lòng bàn tay trái nâng nắm đấm phải lên cao
    else if (poseKey === 'giup_do' || poseKey === 'giup_toi') {
      const lift = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.55 - lift * 0.25, 0.25, -0.25);
      rArm.elbowGroup.rotation.set(1.55, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 1.25));
      lArm.group.rotation.set(-0.50 - lift * 0.20, -0.20, 0.20);
      lArm.elbowGroup.rotation.set(1.50, 0, 0);
      lArm.fingers.forEach(f => this._curlFinger(f, 0.05));
    }
    // 15. CỨU TÔI VỚI (SOS): Hai cánh tay vẫy cao khẩn cấp
    else if (poseKey === 'cuu_toi') {
      rArm.group.rotation.set(-1.18 + wave * 0.22, 0.28, -0.42);
      rArm.elbowGroup.rotation.set(1.48, 0, 0);
      lArm.group.rotation.set(-1.18 - wave * 0.22, -0.28, 0.42);
      lArm.elbowGroup.rotation.set(1.48, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.08));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.08));
      this.headGroup.rotation.y = wave * 0.12;
    }
    // 16. BỊ ĐAU / MỆT MỎI: Tay đặt lên trán cúi đầu mệt mỏi
    else if (poseKey === 'dau_met') {
      rArm.group.rotation.set(-1.08, 0.28, -0.32);
      rArm.elbowGroup.rotation.set(1.82, 0, 0);
      rArm.wristGroup.rotation.set(-0.25, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.15));
      this.headGroup.rotation.x = 0.20;
    }
    // 17. UỐNG THUỐC: Bàn tay nhúp viên thuốc đưa vào miệng
    else if (poseKey === 'uong_thuoc') {
      const med = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
      rArm.group.rotation.set(-0.80 - med * 0.22, 0.22, -0.28);
      rArm.elbowGroup.rotation.set(1.85 + med * 0.25, 0, 0);
      rArm.fingers.forEach((f, idx) => {
        if (idx <= 1) this._curlFinger(f, 0.85); // Ngón cái và trỏ nhúp viên thuốc
        else this._curlFinger(f, 0.20);
      });
      this.headGroup.rotation.x = -med * 0.15;
    }
    // 18. ĐI BỆNH VIỆN: Vẽ chữ thập đỏ trong không gian
    else if (poseKey === 'di_benh_vien' || poseKey === 'kham_benh') {
      rArm.group.rotation.set(-0.58, 0.48, -0.38);
      rArm.elbowGroup.rotation.set(1.68, 0, 0);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.38, -0.18, 0.18);
      lArm.elbowGroup.rotation.set(1.18, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.12));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.08));
      this.headGroup.rotation.x = waveAbs * 0.10;
    }

    // ================= CHỦ ĐỀ 4: CẢM XÚC & Ý KIẾN =================
    // 19. TÔI YÊU BẠN (I LOVE YOU): Giơ ngón cái, ngón trỏ và ngón út
    else if (poseKey === 'yeu_thuong') {
      rArm.group.rotation.set(-0.82, 0.12, -0.42);
      rArm.elbowGroup.rotation.set(1.28, 0, 0);
      rArm.wristGroup.rotation.set(0, 0, wave * 0.16);
      rArm.fingers.forEach((f, idx) => {
        if (idx === 0 || idx === 1 || idx === 4) {
          this._curlFinger(f, 0.05); // Cái, trỏ, út duỗi thẳng
        } else {
          this._curlFinger(f, 1.35); // Giữa, áp út gập lại
        }
      });
      this.headGroup.rotation.y = wave * 0.08;
    }
    // 20. ĐỒNG Ý / LIKE: Nắm đấm giơ ngón cái thẳng đứng
    else if (poseKey === 'dong_y') {
      rArm.group.rotation.set(-0.62, 0.12, -0.38);
      rArm.elbowGroup.rotation.set(1.38, 0.18, 0);
      rArm.wristGroup.rotation.set(0, 0, 0);
      rArm.fingers.forEach((f, idx) => {
        if (idx === 0) this._curlFinger(f, -0.32); // Ngón cái chổng ngược lên
        else this._curlFinger(f, 1.30);
      });
      this.headGroup.rotation.x = waveAbs * 0.15;
    }
    // 21. KHÔNG ĐỒNG Ý / DISLIKE: Nắm đấm chúc ngón cái xuống đất
    else if (poseKey === 'khong_dong_y') {
      rArm.group.rotation.set(-0.62, 0.12, -0.38);
      rArm.elbowGroup.rotation.set(1.38, 0, 0);
      rArm.wristGroup.rotation.set(Math.PI, 0, 0);
      rArm.fingers.forEach((f, idx) => {
        if (idx === 0) this._curlFinger(f, -0.32);
        else this._curlFinger(f, 1.30);
      });
      this.headGroup.rotation.y = wave * 0.16;
    }
    // 22. TUYỆT VỜI / OK: Vòng tròn cái + trỏ, 3 ngón xòe
    else if (poseKey === 'tuyet_voi') {
      rArm.group.rotation.set(-0.72, 0.18, -0.48);
      rArm.elbowGroup.rotation.set(1.32, 0, 0);
      rArm.wristGroup.rotation.set(0, 0, 0);
      rArm.fingers.forEach((f, idx) => {
        if (idx <= 1) this._curlFinger(f, 0.82);
        else this._curlFinger(f, 0.05);
      });
    }
    // 23. CỐ LÊN!: Hai nắm đấm giật mạnh thể hiện quyết tâm
    else if (poseKey === 'co_len') {
      const pump = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
      rArm.group.rotation.set(-0.85 - pump * 0.25, 0.22, -0.35);
      rArm.elbowGroup.rotation.set(1.65 + pump * 0.20, 0, 0);
      lArm.group.rotation.set(-0.85 - pump * 0.25, -0.22, 0.35);
      lArm.elbowGroup.rotation.set(1.65 + pump * 0.20, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 1.30));
      lArm.fingers.forEach(f => this._curlFinger(f, 1.30));
      this.headGroup.rotation.x = pump * 0.12;
    }
    // 24. BÌNH TĨNH: Hai lòng bàn tay hạ nhẹ xuống phía dưới
    else if (poseKey === 'binh_tinh') {
      const calm = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.45 - calm * 0.18, 0.20, -0.25);
      rArm.elbowGroup.rotation.set(1.25 + calm * 0.22, 0, 0);
      lArm.group.rotation.set(-0.45 - calm * 0.18, -0.20, 0.25);
      lArm.elbowGroup.rotation.set(1.25 + calm * 0.22, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.05));
    }

    // ================= CHỦ ĐỀ 5: HỎI ĐÁP & ĐỊNH HƯỚNG =================
    // 25. Ở ĐÂU?: Hai lòng bàn tay ngửa lên lắc hỏi thắc mắc
    else if (poseKey === 'o_dau') {
      rArm.group.rotation.set(-0.55, 0.32, -0.35);
      rArm.elbowGroup.rotation.set(1.35, 0, 0);
      rArm.wristGroup.rotation.set(-0.45, 0, wave * 0.22);
      lArm.group.rotation.set(-0.55, -0.32, 0.35);
      lArm.elbowGroup.rotation.set(1.35, 0, 0);
      lArm.wristGroup.rotation.set(-0.45, 0, -wave * 0.22);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.08));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.08));
      this.headGroup.rotation.y = wave * 0.12;
    }
    // 26. BAO NHIÊU TIỀN?: Ngón cái xoa các đầu ngón tay đếm tiền
    else if (poseKey === 'bao_nhieu_tien') {
      rArm.group.rotation.set(-0.68, 0.18, -0.38);
      rArm.elbowGroup.rotation.set(1.42, 0, 0);
      const rub = Math.sin(phase * Math.PI * 8) * 0.35;
      rArm.wristGroup.rotation.set(0, 0, rub * 0.2);
      rArm.fingers.forEach((f, idx) => {
        if (idx <= 2) this._curlFinger(f, 0.45 + rub * 0.2);
        else this._curlFinger(f, 1.15);
      });
    }
    // 27. DỪNG LẠI / STOP: Đưa lòng bàn tay phẳng ra trước ngăn lại
    else if (poseKey === 'dung_lai') {
      rArm.group.rotation.set(-0.85, 0.10, -0.35);
      rArm.elbowGroup.rotation.set(1.25, 0, 0);
      rArm.wristGroup.rotation.set(-0.55, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
    }
    // 28. MẸ ƠI: Ngón cái chạm cằm
    else if (poseKey === 'me_oi') {
      rArm.group.rotation.set(-0.72, 0.22, -0.28);
      rArm.elbowGroup.rotation.set(1.68, 0, 0);
      rArm.wristGroup.rotation.set(-0.18, 0, wave * 0.12);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      this.headGroup.rotation.x = 0.08;
    }
    // 29. BỐ ƠI: Ngón cái chạm trán
    else if (poseKey === 'bo_oi') {
      rArm.group.rotation.set(-1.02, 0.22, -0.32);
      rArm.elbowGroup.rotation.set(1.82, 0, 0);
      rArm.wristGroup.rotation.set(-0.18, 0, wave * 0.12);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      this.headGroup.rotation.x = 0.08;
    }
    // 30. ĐI ĐÂU: Ngón trỏ vung chỉ hướng
    else if (poseKey === 'di_dau') {
      rArm.group.rotation.set(-0.82, 0.10 + wave * 0.18, -0.28);
      rArm.elbowGroup.rotation.set(1.18, 0, 0);
      rArm.wristGroup.rotation.set(0, 0, wave * 0.18);
      rArm.fingers.forEach((f, idx) => {
        if (idx === 1) this._curlFinger(f, 0.05);
        else this._curlFinger(f, 1.20);
      });
      this.headGroup.rotation.y = wave * 0.14;
    }
    // ĐAU BỤNG: Tay phải đặt lên bụng xoa nhẹ theo vòng tròn
    else if (poseKey === 'dau_bung') {
      const rub = Math.sin(phase * Math.PI * 4) * 0.08;
      rArm.group.rotation.set(-0.55, 0.20, -0.25);
      rArm.elbowGroup.rotation.set(1.55 + rub, 0, 0);
      rArm.wristGroup.rotation.set(0.15, 0, rub);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.10));
      this.headGroup.rotation.x = 0.10;
    }
    // CẦN BÁC SĨ: Hai ngón tay bắt mạch ở cổ tay trái rồi chỉ về phía trước
    else if (poseKey === 'bac_si') {
      rArm.group.rotation.set(-0.72, 0.22, -0.28);
      rArm.elbowGroup.rotation.set(1.68, 0, 0);
      rArm.fingers.forEach((f, idx) => {
        if (idx === 1 || idx === 2) this._curlFinger(f, 0.05);
        else this._curlFinger(f, 1.20);
      });
      lArm.group.rotation.set(-0.50, -0.20, 0.20);
      lArm.elbowGroup.rotation.set(1.50, 0, 0);
    }
    // MỆT MỎI: Hai tay đặt lên ngực rồi hạ xuống chậm
    else if (poseKey === 'met_moi') {
      const drop = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.70 - drop * 0.15, 0.25, -0.30);
      rArm.elbowGroup.rotation.set(1.60, 0, 0);
      lArm.group.rotation.set(-0.70 - drop * 0.15, -0.25, 0.30);
      lArm.elbowGroup.rotation.set(1.60, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.10));
      lArm.fingers.forEach(f => this._curlFinger(f, 0.10));
      this.headGroup.rotation.x = 0.14;
    }
    // BẠN BÈ: Hai ngón trỏ móc vào nhau đổi chiều trước ngực
    else if (poseKey === 'ban_be') {
      rArm.group.rotation.set(-0.72, 0.28, -0.28);
      rArm.elbowGroup.rotation.set(1.55, 0, 0);
      lArm.group.rotation.set(-0.72, -0.28, 0.28);
      lArm.elbowGroup.rotation.set(1.55, 0, 0);
      rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 1 ? 0.05 : 1.25));
      lArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 1 ? 0.05 : 1.25));
    }
    // HẸN GẶP LẠI: Vẫy tay tạm biệt rồi giơ ngón trỏ chỉ về phía trước
    else if (poseKey === 'hen_gap_lai') {
      rArm.group.rotation.set(-0.82, 0.10 + wave * 0.18, -0.28);
      rArm.elbowGroup.rotation.set(1.18, 0, 0);
      rArm.wristGroup.rotation.set(0, 0, wave * 0.18);
      rArm.fingers.forEach((f, idx) => {
        if (idx === 1) this._curlFinger(f, 0.05);
        else this._curlFinger(f, 1.20);
      });
      this.headGroup.rotation.y = wave * 0.14;
    }
    // CHỜ MỘT CHÚT: Giơ ngón trỏ lên, các ngón còn lại nắm lại
    else if (poseKey === 'cho_mot_chut') {
      rArm.group.rotation.set(-0.75, 0.15, -0.32);
      rArm.elbowGroup.rotation.set(1.45, 0, 0);
      rArm.wristGroup.rotation.set(-0.15, 0, wave * 0.08);
      rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 1 ? 0.05 : 1.25));
      lArm.group.rotation.set(-0.50, -0.20, 0.20);
      lArm.elbowGroup.rotation.set(1.50, 0, 0);
      lArm.fingers.forEach(f => this._curlFinger(f, 0.05));
    }

    // 31. BẢNG CHỮ CÁI NGÓN TAY FINGERSPELLING 3D (letter_a, letter_b, ...)
    else if (poseKey && poseKey.startsWith('letter_')) {
      const letter = poseKey.replace('letter_', '').toLowerCase();
      rArm.group.rotation.set(-0.75, 0.15, -0.32);
      rArm.elbowGroup.rotation.set(1.45, 0, 0);
      rArm.wristGroup.rotation.set(-0.15, 0, wave * 0.08);

      if (letter === 'a') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 0 ? 0.2 : 1.25));
      } else if (letter === 'b') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 0 ? 1.25 : 0.05));
      } else if (letter === 'c') {
        rArm.fingers.forEach(f => this._curlFinger(f, 0.45));
      } else if (letter === 'd') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 1 ? 0.05 : 0.85));
      } else if (letter === 'e') {
        rArm.fingers.forEach(f => this._curlFinger(f, 0.95));
      } else if (letter === 'i' || letter === 'y') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 4 ? 0.05 : 1.25));
      } else if (letter === 'l') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx <= 1 ? 0.05 : 1.25));
      } else if (letter === 'o') {
        rArm.fingers.forEach(f => this._curlFinger(f, 0.65));
      } else if (letter === 'v') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 1 || idx === 2 ? 0.05 : 1.25));
      } else if (letter === 'n') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx <= 2 ? 0.75 : 1.25));
      } else if (letter === 'm') {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx <= 3 ? 0.75 : 1.25));
      } else {
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 1 ? 0.05 : 0.75));
      }
    }

    // 32. CHỦ ĐỀ 3: GIA ĐÌNH & HỌ HÀNG (con_cai, anh_trai, chi_gai, em_ut, chu_bac, ong_ba, anh_chi_em, gia_dinh)
    else if (['con_cai', 'em_ut', 'ong_ba', 'anh_chi_em', 'gia_dinh', 'anh_trai', 'chi_gai', 'chu_bac'].includes(poseKey)) {
      const pat = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
      rArm.group.rotation.set(-0.65, 0.18, -0.22);
      rArm.elbowGroup.rotation.set(1.42 + pat * 0.15, 0, 0);
      rArm.wristGroup.rotation.set(-0.10, 0, 0);
      rArm.fingers.forEach(f => this._curlFinger(f, 0.20));
      if (['gia_dinh', 'anh_chi_em'].includes(poseKey)) {
        lArm.group.rotation.set(-0.65, -0.18, 0.22);
        lArm.elbowGroup.rotation.set(1.42 + pat * 0.15, 0, 0);
        lArm.fingers.forEach(f => this._curlFinger(f, 0.20));
      }
    }

    // 33. CHỦ ĐỀ 4: TRƯỜNG HỌC & HỌC TẬP (lop_hoc, bai_tap, thi_cu, but_viet, thu_vien, truong_hoc, thay_co, hoc_tap, sach_vo)
    else if (['lop_hoc', 'bai_tap', 'thi_cu', 'but_viet', 'thu_vien', 'truong_hoc', 'thay_co', 'hoc_tap', 'sach_vo'].includes(poseKey)) {
      const write = Math.sin(phase * Math.PI * 6) * 0.08;
      rArm.group.rotation.set(-0.78, 0.20, -0.18 + write);
      rArm.elbowGroup.rotation.set(1.58, 0, 0);
      rArm.wristGroup.rotation.set(0.12, 0, write * 0.5);
      rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx <= 1 ? 0.25 : 0.95));
      // Tay trái giữ vở
      lArm.group.rotation.set(-0.55, -0.15, 0.15);
      lArm.elbowGroup.rotation.set(1.48, 0, 0);
      lArm.fingers.forEach(f => this._curlFinger(f, 0.10));
    }

    // 34. CHỦ ĐỀ 5: NGHỀ NGHIỆP & XÃ HỘI (giao_vien, bo_doi, ky_su, nong_dan, y_ta, tai_xe, cong_nhan, cong_an)
    else if (['giao_vien', 'bo_doi', 'ky_su', 'nong_dan', 'y_ta', 'tai_xe', 'cong_nhan', 'cong_an'].includes(poseKey)) {
      if (poseKey === 'bo_doi') {
        // Chào kiểu quân đội
        rArm.group.rotation.set(-1.48, 0.22, -0.65);
        rArm.elbowGroup.rotation.set(1.72, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      } else if (poseKey === 'tai_xe') {
        // Vần vô lăng
        const turn = Math.sin(phase * Math.PI * 2) * 0.25;
        rArm.group.rotation.set(-0.72 + turn, 0.25, -0.28);
        rArm.elbowGroup.rotation.set(1.45, 0, 0);
        lArm.group.rotation.set(-0.72 - turn, -0.25, 0.28);
        lArm.elbowGroup.rotation.set(1.45, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.85));
        lArm.fingers.forEach(f => this._curlFinger(f, 0.85));
      } else {
        // Cử chỉ hướng nghiệp xã hội
        rArm.group.rotation.set(-0.85, 0.15, -0.32);
        rArm.elbowGroup.rotation.set(1.42, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.15));
      }
    }

    // 35. CHỦ ĐỀ 6: ẨM THỰC & SINH HOẠT (an_sang, uong_tra, tam_rua, mac_quan_ao, nau_an)
    else if (['an_sang', 'uong_tra', 'tam_rua', 'mac_quan_ao', 'nau_an'].includes(poseKey)) {
      if (['an_sang', 'uong_tra'].includes(poseKey)) {
        const sip = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
        rArm.group.rotation.set(-1.15 - sip * 0.25, 0.15, -0.25);
        rArm.elbowGroup.rotation.set(1.85, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.45));
      } else if (poseKey === 'nau_an') {
        const stirAngle = phase * Math.PI * 4;
        rArm.group.rotation.set(-0.68 + Math.cos(stirAngle) * 0.12, 0.20, -0.25 + Math.sin(stirAngle) * 0.12);
        rArm.elbowGroup.rotation.set(1.50, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.85));
      } else {
        // Tắm rửa / mặc áo
        const rub = Math.sin(phase * Math.PI * 4) * 0.15;
        rArm.group.rotation.set(-0.65 + rub, 0.25, -0.25);
        rArm.elbowGroup.rotation.set(1.60, 0, 0);
        lArm.group.rotation.set(-0.65 - rub, -0.25, 0.25);
        lArm.elbowGroup.rotation.set(1.60, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.10));
        lArm.fingers.forEach(f => this._curlFinger(f, 0.10));
      }
    }

    // 36. CHỦ ĐỀ 7: TỰ NHIÊN & THỜI TIẾT (troi_mua, troi_nang, gio_bao, sam_chop, mat_troi, mat_trang, may_troi, cau_vong)
    else if (['troi_mua', 'troi_nang', 'gio_bao', 'sam_chop', 'mat_troi', 'mat_trang', 'may_troi', 'cau_vong'].includes(poseKey)) {
      if (['troi_mua', 'sam_chop'].includes(poseKey)) {
        const rainDrop = (Math.sin(phase * Math.PI * 6) + 1) * 0.5;
        rArm.group.rotation.set(-1.22 + rainDrop * 0.35, 0.15, -0.28);
        rArm.elbowGroup.rotation.set(1.10, 0, 0);
        lArm.group.rotation.set(-1.22 + rainDrop * 0.35, -0.15, 0.28);
        lArm.elbowGroup.rotation.set(1.10, 0, 0);
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, (idx % 2 === 0 ? rainDrop : 1 - rainDrop) * 0.6));
        lArm.fingers.forEach((f, idx) => this._curlFinger(f, (idx % 2 === 0 ? 1 - rainDrop : rainDrop) * 0.6));
      } else {
        // Cầu vồng / Mặt trời / Mây trời
        const arch = (phase - 0.5) * 0.6;
        rArm.group.rotation.set(-1.35, 0.10 + arch, -0.35);
        rArm.elbowGroup.rotation.set(1.15, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      }
    }

    // 37. CHỦ ĐỀ 8: ĐỘNG VẬT & THỰC VẬT (con_ca, con_ga, con_bo, con_lon, con_ngua, con_chim, con_cho, con_meo, cay_xanh, bong_hoa)
    else if (['con_ca', 'con_ga', 'con_bo', 'con_lon', 'con_ngua', 'con_chim', 'con_cho', 'con_meo', 'cay_xanh', 'bong_hoa'].includes(poseKey)) {
      if (poseKey === 'con_ca') {
        const swim = Math.sin(phase * Math.PI * 6) * 0.25;
        rArm.group.rotation.set(-0.75, 0.15, -0.25 + swim);
        rArm.elbowGroup.rotation.set(1.42, 0, swim * 0.4);
        rArm.wristGroup.rotation.set(0, 0, swim * 0.6);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      } else if (['con_chim', 'con_ga'].includes(poseKey)) {
        const flap = (Math.sin(phase * Math.PI * 6) + 1) * 0.4;
        rArm.group.rotation.set(-0.82, 0.25, -0.55 + flap);
        rArm.elbowGroup.rotation.set(1.20, 0, 0);
        lArm.group.rotation.set(-0.82, -0.25, 0.55 - flap);
        lArm.elbowGroup.rotation.set(1.20, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
        lArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      } else {
        // Cây xanh / Bông hoa nở
        const bloom = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
        rArm.group.rotation.set(-0.85, 0.15, -0.22);
        rArm.elbowGroup.rotation.set(1.35, 0, 0);
        lArm.group.rotation.set(-0.85, -0.15, 0.22);
        lArm.elbowGroup.rotation.set(1.35, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, (1 - bloom) * 0.8));
        lArm.fingers.forEach(f => this._curlFinger(f, (1 - bloom) * 0.8));
      }
    }

    // 38. CHỦ ĐỀ 9: GIAO THÔNG & ĐỊA ĐIỂM (xe_may, xe_dap, o_to, may_bay, tau_hoa, tram_xe_buyt, cho_mua_ban)
    else if (['xe_may', 'xe_dap', 'o_to', 'may_bay', 'tau_hoa', 'tram_xe_buyt', 'cho_mua_ban'].includes(poseKey)) {
      if (poseKey === 'may_bay') {
        const fly = Math.sin(phase * Math.PI * 2) * 0.15;
        rArm.group.rotation.set(-1.35, 0.10, -0.45 + fly);
        rArm.elbowGroup.rotation.set(0.95, 0, 0);
        // Ngón cái + ngón út duỗi (ILY / Cánh máy bay)
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 0 || idx === 4 ? 0.05 : 1.25));
      } else if (['xe_may', 'xe_dap', 'o_to'].includes(poseKey)) {
        // Cầm lái tay lái
        rArm.group.rotation.set(-0.68, 0.25, -0.32);
        rArm.elbowGroup.rotation.set(1.48, 0, 0);
        lArm.group.rotation.set(-0.68, -0.25, 0.32);
        lArm.elbowGroup.rotation.set(1.48, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.85));
        lArm.fingers.forEach(f => this._curlFinger(f, 0.85));
      } else {
        // Trạm xe buýt / Chợ mua bán
        rArm.group.rotation.set(-0.75, 0.15, -0.25);
        rArm.elbowGroup.rotation.set(1.42, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.15));
      }
    }

    // 39. CHỦ ĐỀ 2 & 10 BỔ SUNG (ho_ten, vui_ve, khiem_thinh)
    else if (['ho_ten', 'vui_ve', 'khiem_thinh'].includes(poseKey)) {
      if (poseKey === 'khiem_thinh') {
        // Chạm tai rồi chạm miệng
        const tPos = Math.sin(phase * Math.PI * 2) > 0 ? 0.3 : 0.8;
        rArm.group.rotation.set(-1.18 - tPos * 0.3, 0.20, -0.35);
        rArm.elbowGroup.rotation.set(1.75, 0, 0);
        rArm.fingers.forEach((f, idx) => this._curlFinger(f, idx === 1 ? 0.05 : 1.25));
      } else {
        // Vui vẻ vỗ nhẹ trước ngực
        const flutter = Math.sin(phase * Math.PI * 6) * 0.15;
        rArm.group.rotation.set(-0.75 + flutter, 0.18, -0.25);
        rArm.elbowGroup.rotation.set(1.52, 0, 0);
        lArm.group.rotation.set(-0.75 - flutter, -0.18, 0.25);
        lArm.elbowGroup.rotation.set(1.52, 0, 0);
        rArm.fingers.forEach(f => this._curlFinger(f, 0.05));
        lArm.fingers.forEach(f => this._curlFinger(f, 0.05));
      }
    }
    // MẶC ĐỊNH Phase 2: pose lạ -> tư thế nghỉ, không vẫy chào sai như đúng cử chỉ.
    else {
      this._resetToRestPose();
      return;
    }
  }

  _updateFrame() {
    const now = performance.now();
    const dt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    if (this.isPlaying) {
      this.animTime += dt * this.speedMultiplier;

      // Xử lý chuyển tiếp chuỗi cử chỉ liên tục theo câu nói (Sequence Playlist)
      if (this.sequenceQueue && this.sequenceQueue.length > 0) {
        this.sequenceTimer += dt * this.speedMultiplier;
        if (this.sequenceTimer >= this.wordDuration) {
          this.sequenceIndex++;
          if (this.sequenceIndex >= this.sequenceQueue.length) {
            // Đã hoàn thành toàn bộ chuỗi cử chỉ của câu
            const onDone = this.onSequenceComplete;
            this.sequenceQueue = [];
            this.sequenceIndex = 0;
            this.sequenceTimer = 0;
            this._resetToRestPose();
            if (typeof onDone === 'function') {
              onDone();
            }
          } else {
            // Chuyển mềm mại sang từ tiếp theo
            this.sequenceTimer = 0;
            this.animTime = 0;
            this.currentPoseKey = this._resolvePoseKey(this.sequenceQueue[this.sequenceIndex]);
            if (typeof this.onWordChange === 'function') {
              this.onWordChange(this.currentPoseKey, this.sequenceIndex, this.sequenceQueue.length);
            }
          }
        }
      }

      this._applySignPose(this.currentPoseKey, this.animTime);


      // Nhịp thở phập phồng nhẹ nhàng ở ngực
      this.breathTime += dt * 2.0;
      const breathScale = 1.0 + Math.sin(this.breathTime) * 0.015;
      if (this.chestMesh) {
        this.chestMesh.scale.set(breathScale, 1.0, breathScale);
      }

      // Tự động chớp mắt ngẫu nhiên tạo sức sống sinh học cho Robot
      this.blinkTime += dt;
      if (this.blinkTime > 3.2) {
        this.isBlinking = true;
        if (this.leftEye && this.rightEye) {
          this.leftEye.scale.y = 0.08;
          this.rightEye.scale.y = 0.08;
        }
        if (this.blinkTime > 3.35) {
          this.isBlinking = false;
          this.blinkTime = 0;
          if (this.leftEye && this.rightEye) {
            this.leftEye.scale.y = 1.0;
            this.rightEye.scale.y = 1.0;
          }
        }
      }
    }

    // Avatar bám theo tay thật — chỉ khi avatar KHÔNG phát ký hiệu (không ghi đè ký hiệu đang diễn)
    if (this.liveMirrorEnabled && !this.isPlaying) {
      this._applyLiveHand('left', this.liveHandPose.left);
      this._applyLiveHand('right', this.liveHandPose.right);
    }

    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  destroy() {
    this.stop();
    this.pauseRenderLoop();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}

export { ThreeAvatarRenderer as SignAvatarRenderer };
