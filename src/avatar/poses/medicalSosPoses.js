/**
 * Chức năng duy nhất: Định nghĩa tư thế VSL 3D cho nhóm Y tế, Khẩn cấp SOS và Nghề nghiệp xã hội.
 * Đầu vào: Mã tư thế (`poseKey`) và ngữ cảnh khung hình (`{ rArm, lArm, headGroup, phase, wave, waveAbs, curlFinger }`).
 * Đầu ra: Hàm `applyMedicalSosPose(poseKey, ctx)` trả về `true` nếu khớp và đã áp dụng tư thế, ngược lại `false`.
 * Phụ thuộc: Không có phụ thuộc ngoài (thao tác trực tiếp góc xoay rig 3D).
 */

/**
 * Áp dụng tư thế VSL thuộc nhóm Y tế, Khẩn cấp SOS và Nghề nghiệp.
 * @returns {boolean} `true` nếu đã xử lý poseKey
 */
export function applyMedicalSosPose(poseKey, { rArm, lArm, headGroup, phase, wave, waveAbs, curlFinger, setForearmTwist }) {
  const twist = (arm, rad) => {
    if (typeof setForearmTwist === 'function') setForearmTwist(arm, rad);
    else if (arm?.elbowGroup) arm.elbowGroup.rotation.y = rad;
  };

  // ================= CHỦ ĐỀ 3: Y TẾ & KHẨN CẤP SOS =================
  // 14. CẦN GIÚP ĐỠ (Zone 5 2-Hand Interactive): Bàn tay trái mở ngửa đỡ phía dưới, nắm đấm giơ ngón cái tay phải đặt gọn PHÍA TRÊN không chéo cắt cẳng tay (giupDist <= 0.18m, RW.x > LW.x, RW.y > LW.y), curl >= 0
  if (poseKey === 'giup_do' || poseKey === 'giup_toi') {
    const lift = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
    rArm.group.rotation.set(-0.86 - lift * 0.16, -0.58, -0.24);
    rArm.elbowGroup.rotation.set(-1.16, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.24, -0.12, 0);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 ? 0.04 : 1.26));
    lArm.group.rotation.set(-0.70 - lift * 0.16, 0.58, 0.24);
    lArm.elbowGroup.rotation.set(-1.18, 0, 0);
    twist(lArm, 0.25);
    lArm.wristGroup.rotation.set(0.32, 0.12, 0);
    lArm.fingers.forEach(f => curlFinger(f, 0.04));
    return true;
  }
  // 15. CỨU TÔI VỚI (SOS): Hai cánh tay giơ cao mở ngang tự nhiên vẫy khẩn cấp (khuỷu gập ~65°, không chạm trần clamp, lòng bàn tay hướng người xem)
  if (poseKey === 'cuu_toi') {
    rArm.group.rotation.set(-1.32 + wave * 0.14, 0.18, 0.62);
    rArm.elbowGroup.rotation.set(-1.14, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.30, 0, wave * 0.18);
    lArm.group.rotation.set(-1.32 - wave * 0.14, -0.18, -0.62);
    lArm.elbowGroup.rotation.set(-1.14, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.30, 0, -wave * 0.18);
    rArm.fingers.forEach(f => curlFinger(f, 0.04));
    lArm.fingers.forEach(f => curlFinger(f, 0.04));
    if (headGroup) headGroup.rotation.y = wave * 0.14;
    return true;
  }
  // 16. BỊ ĐAU / MỆT MỎI (Zone 1 Forehead): Lòng bàn tay mở áp cao vào giữa trán (|x|<=0.14, y>=0.58) + cúi đầu nhăn mày (không chạm trần clamp)
  if (poseKey === 'dau_met') {
    rArm.group.rotation.set(-1.76, -0.38, -0.22);
    rArm.elbowGroup.rotation.set(-1.26, 0, 0);
    rArm.wristGroup.rotation.set(-0.22, -0.18, 0.10);
    rArm.fingers.forEach(f => curlFinger(f, 0.14));
    if (headGroup) {
      headGroup.rotation.x = 0.22;
      headGroup.rotation.z = 0.06;
    }
    return true;
  }
  // 17. UỐNG THUỐC: Bàn tay nhúp viên thuốc đưa lên miệng
  if (poseKey === 'uong_thuoc') {
    const med = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
    rArm.group.rotation.set(-1.08 - med * 0.12, -0.62, -0.24);
    rArm.elbowGroup.rotation.set(-1.56 - med * 0.10, 0, 0);
    rArm.fingers.forEach((f, idx) => {
      if (idx <= 1) curlFinger(f, 0.90); // Ngón cái và trỏ nhúp viên thuốc
      else curlFinger(f, 0.18);
    });
    if (headGroup) headGroup.rotation.x = -0.08 - med * 0.12;
    return true;
  }
  // 18A. ĐI BỆNH VIỆN (Zone 5 2-Hand Interactive): 2 ngón phải vươn sang trái vẽ chữ thập (+) trên cánh tay trên trái
  if (poseKey === 'di_benh_vien') {
    const crossStep = phase < 0.5 ? (phase * 2 - 0.5) : ((phase - 0.5) * 2 - 0.5);
    const crossY = phase < 0.5 ? crossStep * 0.14 : 0;
    const crossZ = phase >= 0.5 ? crossStep * 0.14 : 0;
    rArm.group.rotation.set(-1.20 + crossY, -1.04, -0.52 + crossZ);
    rArm.elbowGroup.rotation.set(-1.04, 0, 0);
    rArm.wristGroup.rotation.set(-0.10, -0.26, 0);
    lArm.group.rotation.set(-0.82, 0.18, 0.08);
    lArm.elbowGroup.rotation.set(-0.92, 0, 0);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 || idx === 2 ? 0.05 : 1.24));
    lArm.fingers.forEach(f => curlFinger(f, 0.18));
    if (headGroup) headGroup.rotation.x = waveAbs * 0.08;
    return true;
  }
  // 18B. KHÁM BỆNH: Bắt mạch cổ tay trái bằng 2 ngón tay phải
  if (poseKey === 'kham_benh') {
    const pulse = Math.sin(phase * Math.PI * 6) * 0.06;
    rArm.group.rotation.set(-0.76 + pulse, -0.62, -0.30);
    rArm.elbowGroup.rotation.set(-1.12, 0, 0);
    lArm.group.rotation.set(-0.62, 0.54, 0.22);
    lArm.elbowGroup.rotation.set(-1.00, 0, 0);
    twist(lArm, 0.20);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 || idx === 2 ? 0.08 : 1.22));
    lArm.fingers.forEach(f => curlFinger(f, 0.15));
    return true;
  }
  // ĐAU BỤNG: Tay phải đặt lên bụng xoa nhẹ theo vòng tròn
  if (poseKey === 'dau_bung') {
    const rub = Math.sin(phase * Math.PI * 4) * 0.06;
    rArm.group.rotation.set(-0.52, -0.48, -0.22);
    rArm.elbowGroup.rotation.set(-1.08 + rub, 0, 0);
    rArm.wristGroup.rotation.set(0.15, 0, rub);
    rArm.fingers.forEach(f => curlFinger(f, 0.52));
    if (headGroup) headGroup.rotation.x = 0.10;
    return true;
  }
  // CẦN BÁC SĨ: Hai ngón tay bắt mạch ở cổ tay trái rồi chỉ về phía trước
  if (poseKey === 'bac_si') {
    rArm.group.rotation.set(-0.72, -0.28, -0.14);
    rArm.elbowGroup.rotation.set(-1.12, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.24, 0, 0);
    rArm.fingers.forEach((f, idx) => {
      if (idx === 1 || idx === 2) curlFinger(f, 0.05);
      else curlFinger(f, 1.15);
    });
    lArm.group.rotation.set(-0.56, 0.26, 0.12);
    lArm.elbowGroup.rotation.set(-1.02, 0, 0);
    twist(lArm, 0.25);
    lArm.wristGroup.rotation.set(0.26, 0, 0);
    return true;
  }
  // MỆT MỎI: Hai tay đặt lên ngực rồi hạ xuống chậm
  if (poseKey === 'met_moi') {
    const drop = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
    rArm.group.rotation.set(-0.52 - drop * 0.08, -0.32, -0.14);
    rArm.elbowGroup.rotation.set(-1.08, 0, 0);
    lArm.group.rotation.set(-0.52 - drop * 0.08, 0.32, 0.14);
    lArm.elbowGroup.rotation.set(-1.08, 0, 0);
    rArm.fingers.forEach(f => curlFinger(f, 0.12));
    lArm.fingers.forEach(f => curlFinger(f, 0.12));
    if (headGroup) headGroup.rotation.x = 0.14;
    return true;
  }

  // CHỦ ĐỀ 5: NGHỀ NGHIỆP & XÃ HỘI (chuẩn hóa quy ước dấu vai sy/sz thống nhất + xoay cẳng tay)
  if (['giao_vien', 'bo_doi', 'ky_su', 'nong_dan', 'y_ta', 'tai_xe', 'cong_nhan', 'cong_an'].includes(poseKey)) {
    if (poseKey === 'bo_doi') {
      // Chào điều lệnh ngang trán
      rArm.group.rotation.set(-1.26, -0.26, 0.28);
      rArm.elbowGroup.rotation.set(-1.46, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.05));
    } else if (poseKey === 'tai_xe') {
      const turn = Math.sin(phase * Math.PI * 2) * 0.20;
      rArm.group.rotation.set(-0.74 + turn, 0.16, 0.26);
      rArm.elbowGroup.rotation.set(-1.02, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, 0);
      lArm.group.rotation.set(-0.74 - turn, -0.16, -0.26);
      lArm.elbowGroup.rotation.set(-1.02, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.22, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.85));
      lArm.fingers.forEach(f => curlFinger(f, 0.85));
    } else if (poseKey === 'cong_an') {
      // Giơ tay điều khiển giao thông, lòng bàn tay hướng người xem
      rArm.group.rotation.set(-1.08, 0.12, 0.44);
      rArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.42, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.05));
    } else if (poseKey === 'giao_vien') {
      // Chỉ bảng giảng bài
      rArm.group.rotation.set(-0.98, 0.14, 0.36);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i === 1 ? 0.05 : 1.15));
    } else if (poseKey === 'y_ta') {
      // Đeo mũ y tá / chăm sóc
      rArm.group.rotation.set(-1.22, -0.28, -0.14);
      rArm.elbowGroup.rotation.set(-1.32, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 2 ? 0.10 : 1.05));
    } else if (poseKey === 'ky_su') {
      // Đo đạc / vẽ bản thiết kế 2 tay
      rArm.group.rotation.set(-0.78, 0.16, 0.24);
      rArm.elbowGroup.rotation.set(-1.06, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.78, -0.16, -0.24);
      lArm.elbowGroup.rotation.set(-1.06, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.10 : 1.15));
      lArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.10 : 1.15));
    } else if (poseKey === 'nong_dan') {
      // Đội nón / cuốc đất nhẹ phía trước
      const hoe = Math.sin(phase * Math.PI * 2) * 0.14;
      rArm.group.rotation.set(-0.66 + hoe, 0.12, 0.20);
      rArm.elbowGroup.rotation.set(-0.98, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      lArm.group.rotation.set(-0.66 + hoe, -0.12, -0.20);
      lArm.elbowGroup.rotation.set(-0.98, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.95));
      lArm.fingers.forEach(f => curlFinger(f, 0.95));
    } else {
      // cong_nhan: gõ búa nhẹ phía trước
      const hammer = Math.sin(phase * Math.PI * 4) * 0.16;
      rArm.group.rotation.set(-0.84 + hammer, 0.14, 0.24);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 1.15));
    }
    return true;
  }

  return false;
}
