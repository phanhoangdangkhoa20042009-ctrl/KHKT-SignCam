/**
 * Chức năng duy nhất: Định nghĩa tư thế VSL 3D cho nhóm Sinh hoạt hàng ngày, Ẩm thực, Gia đình & Họ hàng và Trường học & Học tập.
 * Đầu vào: Mã tư thế (`poseKey`) và ngữ cảnh khung hình (`{ rArm, lArm, headGroup, phase, wave, curlFinger }`).
 * Đầu ra: Hàm `applyDailyNeedsPose(poseKey, ctx)` trả về `true` nếu khớp và đã áp dụng tư thế, ngược lại `false`.
 * Phụ thuộc: Không có phụ thuộc ngoài (thao tác trực tiếp góc xoay rig 3D).
 */

/**
 * Áp dụng tư thế VSL thuộc nhóm sinh hoạt, gia đình, trường học và ẩm thực.
 * @returns {boolean} `true` nếu đã xử lý poseKey
 */
export function applyDailyNeedsPose(poseKey, { rArm, lArm, headGroup, phase, wave, curlFinger, setForearmTwist }) {
  const twist = (arm, rad) => {
    if (typeof setForearmTwist === 'function') setForearmTwist(arm, rad);
    else if (arm?.elbowGroup) arm.elbowGroup.rotation.y = rad;
  };

  // ================= CHỦ ĐỀ 2: SINH HOẠT HÀNG NGÀY =================
  // 8. ĐÓI BỤNG (Zone 2 Low Abdomen/Stomach): Bàn tay đặt thấp xoa vòng tròn giữa bụng dưới (x≈0), không chạm trần clamp
  if (poseKey === 'doi_bung') {
    const rubAng = phase * Math.PI * 4;
    rArm.group.rotation.set(-0.34 + Math.sin(rubAng) * 0.08, -0.80 + Math.cos(rubAng) * 0.10, -0.40);
    rArm.elbowGroup.rotation.set(-1.04 + Math.cos(rubAng) * 0.10, 0, 0);
    rArm.wristGroup.rotation.set(0.24, -0.20, Math.sin(rubAng) * 0.12);
    rArm.fingers.forEach(f => curlFinger(f, 0.22));
    if (headGroup) headGroup.rotation.x = 0.12;
    return true;
  }
  // 9A. UỐNG NƯỚC (Zone 2 Chin/Mouth): Tay khum hình chữ C nâng sát miệng (x≈0, y≈0.47) nghiêng cốc uống, xoay cẳng tay rõ lòng chữ C (KHÔNG quay mu bàn tay), tay trái thả lỏng nghỉ
  if (poseKey === 'uong_nuoc') {
    const tip = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
    rArm.group.rotation.set(-1.38 - tip * 0.08, -0.54, -0.18);
    rArm.elbowGroup.rotation.set(-1.54 - tip * 0.08, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.14 + tip * 0.22, -0.14, 0.16 + tip * 0.16);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 ? 0.42 : 0.70));
    if (headGroup) headGroup.rotation.x = -0.08 - tip * 0.10;
    return true;
  }
  // 9B. CẦN NƯỚC: C-hand nâng hướng miệng uống nước gọn gàng, tay trái thả lỏng tự nhiên (không lơ lửng trước bụng)
  if (poseKey === 'can_nuoc') {
    const tip = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
    rArm.group.rotation.set(-1.28 - tip * 0.08, -0.50, -0.16);
    rArm.elbowGroup.rotation.set(-1.50 - tip * 0.08, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.16 + tip * 0.20, -0.12, 0.14 + tip * 0.14);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 ? 0.42 : 0.70));
    if (headGroup) headGroup.rotation.x = -0.08 - tip * 0.08;
    return true;
  }
  // 10. NHÀ VỆ SINH (WC): Bàn tay tạo hình chữ W giơ cao, lòng bàn tay hướng người xem (+Z), lắc nhẹ
  if (poseKey === 'nha_ve_sinh' || poseKey === 've_sinh') {
    rArm.group.rotation.set(-0.96, 0.10, 0.36);
    rArm.elbowGroup.rotation.set(-1.38, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.36, 0, wave * 0.30);
    rArm.fingers.forEach((f, idx) => {
      if (idx >= 1 && idx <= 3) curlFinger(f, 0.04); // 3 ngón giơ cao chữ W
      else curlFinger(f, 1.24);
    });
    return true;
  }
  // 11. NGHỈ NGƠI / ĐI NGỦ (Zone 1 Cheek): Hai bàn tay áp sát bên má phải (cùng phía đầu, chạm nhau <=0.18m) + đầu nghiêng ngủ
  if (poseKey === 'nghi_ngoi') {
    rArm.group.rotation.set(-1.38, -0.34, -0.20);
    rArm.elbowGroup.rotation.set(-1.46, 0, 0);
    rArm.wristGroup.rotation.set(-0.18, -0.26, -0.22);
    lArm.group.rotation.set(-1.66, 0.78, 0.26);
    lArm.elbowGroup.rotation.set(-1.66, 0, 0);
    lArm.wristGroup.rotation.set(-0.18, 0.22, 0.18);
    rArm.fingers.forEach(f => curlFinger(f, 0.06));
    lArm.fingers.forEach(f => curlFinger(f, 0.06));
    if (headGroup) {
      headGroup.rotation.z = -0.30;
      headGroup.rotation.x = 0.12;
    }
    return true;
  }
  // 12. TRỜI NÓNG: Tay mở quạt mát trước mặt (wrist.z trong [-0.42, +0.42])
  if (poseKey === 'troi_nong') {
    rArm.group.rotation.set(-1.14, -0.14, 0.30);
    rArm.elbowGroup.rotation.set(-1.34, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.28, 0, wave * 0.38);
    rArm.fingers.forEach(f => curlFinger(f, 0.06));
    if (headGroup) headGroup.rotation.x = 0.08;
    return true;
  }
  // 13. TRỜI LẠNH: Hai tay bắt chéo ôm ngực run rẩy
  if (poseKey === 'troi_lanh') {
    const shiver = Math.sin(phase * Math.PI * 12) * 0.07;
    rArm.group.rotation.set(-0.78, -0.72, -0.44);
    rArm.elbowGroup.rotation.set(-1.48 + shiver, 0, 0);
    lArm.group.rotation.set(-0.78, 0.72, 0.44);
    lArm.elbowGroup.rotation.set(-1.48 - shiver, 0, 0);
    rArm.fingers.forEach(f => curlFinger(f, 1.15));
    lArm.fingers.forEach(f => curlFinger(f, 1.15));
    if (headGroup) headGroup.rotation.x = 0.16;
    return true;
  }

  // CHỦ ĐỀ 3: GIA ĐÌNH & HỌ HÀNG (đã hiệu chuẩn theo 33-video human signers + định hướng lòng bàn tay)
  if (['con_cai', 'em_ut', 'ong_ba', 'anh_chi_em', 'gia_dinh', 'anh_trai', 'chi_gai', 'chu_bac'].includes(poseKey)) {
    const pat = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
    if (poseKey === 'gia_dinh') {
      rArm.group.rotation.set(-0.90, 0.12, 0.16);
      rArm.elbowGroup.rotation.set(-1.18, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      lArm.group.rotation.set(-0.90, -0.12, -0.16);
      lArm.elbowGroup.rotation.set(-1.18, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.32, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.25 : 0.08));
      lArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.25 : 0.08));
    } else if (poseKey === 'anh_chi_em') {
      rArm.group.rotation.set(-0.68, -0.10, -0.06);
      rArm.elbowGroup.rotation.set(-1.06 - pat * 0.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.68, 0.10, 0.06);
      lArm.elbowGroup.rotation.set(-1.06 + pat * 0.08, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.10 : 0.78));
      lArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.10 : 0.78));
    } else if (poseKey === 'ong_ba') {
      rArm.group.rotation.set(-0.96, 0.12, 0.14);
      rArm.elbowGroup.rotation.set(-1.22 - pat * 0.10, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.15));
    } else if (poseKey === 'anh_trai') {
      rArm.group.rotation.set(-0.84, 0.08, 0.16);
      rArm.elbowGroup.rotation.set(-1.20, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.12 : 0.85));
    } else if (poseKey === 'chi_gai') {
      rArm.group.rotation.set(-0.86, 0.12, 0.14);
      rArm.elbowGroup.rotation.set(-1.18, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i === 1 ? 0.05 : 0.90));
    } else if (poseKey === 'chu_bac') {
      rArm.group.rotation.set(-0.88, 0.10, 0.16);
      rArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 2 ? 0.05 : 1.10));
    } else if (poseKey === 'con_cai') {
      rArm.group.rotation.set(-0.62, 0.12, 0.12);
      rArm.elbowGroup.rotation.set(-1.02 - pat * 0.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.15));
    } else {
      // em_ut: giơ ngón út
      rArm.group.rotation.set(-0.78, 0.10, 0.22);
      rArm.elbowGroup.rotation.set(-1.24, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.34, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i === 4 ? 0.05 : 1.20));
    }
    return true;
  }

  // CHỦ ĐỀ 4: TRƯỜNG HỌC & HỌC TẬP (chuẩn hóa quy ước dấu vai sy/sz thống nhất + xoay cẳng tay)
  if (['lop_hoc', 'bai_tap', 'thi_cu', 'but_viet', 'thu_vien', 'truong_hoc', 'thay_co', 'hoc_tap', 'sach_vo'].includes(poseKey)) {
    const write = Math.sin(phase * Math.PI * 6) * 0.08;
    if (poseKey === 'sach_vo') {
      // Mở quyển sách bằng 2 lòng bàn tay mở hướng lên-trước
      const open = (Math.sin(phase * Math.PI * 2) + 1) * 0.14;
      rArm.group.rotation.set(-0.64, 0.16 + open * 0.5, 0.20 + open);
      rArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.42, 0, 0);
      lArm.group.rotation.set(-0.64, -0.16 - open * 0.5, -0.20 - open);
      lArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.42, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.08));
      lArm.fingers.forEach(f => curlFinger(f, 0.08));
    } else if (poseKey === 'truong_hoc') {
      // Vỗ nhẹ 2 bàn tay trước ngực (sy < 0, sz < 0 hướng vào trục giữa)
      const clap = Math.abs(Math.sin(phase * Math.PI * 3)) * 0.14;
      rArm.group.rotation.set(-0.74, -0.34 + clap, -0.18);
      rArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.74, 0.34 - clap, 0.18);
      lArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.05));
      lArm.fingers.forEach(f => curlFinger(f, 0.05));
    } else if (poseKey === 'thay_co') {
      // Đưa tay cao ngang trán chỉ về phía trước
      rArm.group.rotation.set(-1.12, -0.22, -0.12);
      rArm.elbowGroup.rotation.set(-1.24, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.05 : 0.85));
    } else if (poseKey === 'lop_hoc') {
      // Khoanh vòng 2 tay biểu thị phòng học
      const sweep = Math.sin(phase * Math.PI * 2) * 0.16;
      rArm.group.rotation.set(-0.74, 0.20 + sweep, 0.28);
      rArm.elbowGroup.rotation.set(-1.02, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      lArm.group.rotation.set(-0.74, -0.20 - sweep, -0.28);
      lArm.elbowGroup.rotation.set(-1.02, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.35));
      lArm.fingers.forEach(f => curlFinger(f, 0.35));
    } else if (poseKey === 'thu_vien') {
      // Tay phải lướt ngang xếp sách trên giá
      rArm.group.rotation.set(-0.92, 0.14 + write * 2, 0.30);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.25));
    } else if (poseKey === 'thi_cu') {
      // Chấm điểm / đánh dấu
      rArm.group.rotation.set(-0.84, -0.18, -0.12 + write);
      rArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i === 1 || i === 2 ? 0.10 : 1.15));
    } else if (poseKey === 'but_viet') {
      // Cầm bút viết trên không
      rArm.group.rotation.set(-0.78, -0.20, -0.12 + write);
      rArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, write);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.55 : 1.15));
    } else if (poseKey === 'bai_tap') {
      // Viết lên lòng bàn tay trái
      rArm.group.rotation.set(-0.78, -0.26, -0.14 + write);
      rArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      lArm.group.rotation.set(-0.62, 0.24, 0.14);
      lArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(lArm, 0.25);
      lArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.25 : 0.95));
      lArm.fingers.forEach(f => curlFinger(f, 0.10));
    } else {
      // hoc_tap: đưa tay mở từ sách lên trán
      rArm.group.rotation.set(-0.98, -0.22, -0.14);
      rArm.elbowGroup.rotation.set(-1.24, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.20));
    }
    return true;
  }

  // CHỦ ĐỀ 6: ẨM THỰC & SINH HOẠT (chuẩn hóa quy ước dấu vai sy/sz thống nhất)
  if (['an_sang', 'uong_tra', 'tam_rua', 'mac_quan_ao', 'nau_an'].includes(poseKey)) {
    if (poseKey === 'an_sang') {
      const eat = (Math.sin(phase * Math.PI * 3) + 1) * 0.5;
      rArm.group.rotation.set(-1.06 - eat * 0.14, -0.44, -0.20);
      rArm.elbowGroup.rotation.set(-1.38, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.20, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 2 ? 0.55 : 1.05));
    } else if (poseKey === 'uong_tra') {
      const sip = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.96 - sip * 0.16, -0.40, -0.18);
      rArm.elbowGroup.rotation.set(-1.36, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.65 : 0.25));
    } else if (poseKey === 'nau_an') {
      const stirAngle = phase * Math.PI * 4;
      rArm.group.rotation.set(-0.68 + Math.cos(stirAngle) * 0.12, -0.22, -0.12 + Math.sin(stirAngle) * 0.10);
      rArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.85));
    } else if (poseKey === 'mac_quan_ao') {
      const pull = Math.sin(phase * Math.PI * 2) * 0.12;
      rArm.group.rotation.set(-0.88 + pull, -0.24, -0.14);
      rArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, 0);
      lArm.group.rotation.set(-0.88 + pull, 0.24, 0.14);
      lArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.22, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.70));
      lArm.fingers.forEach(f => curlFinger(f, 0.70));
    } else {
      // tam_rua
      const rub = Math.sin(phase * Math.PI * 4) * 0.14;
      rArm.group.rotation.set(-0.68 + rub, -0.26, -0.16);
      rArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, 0);
      lArm.group.rotation.set(-0.68 - rub, 0.26, 0.16);
      lArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.22, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.10));
      lArm.fingers.forEach(f => curlFinger(f, 0.10));
    }
    return true;
  }

  return false;
}
