/**
 * Chức năng duy nhất: Định nghĩa tư thế VSL 3D hiệu chuẩn từ corpus 33 video người ký hiệu thực cho các chủ đề Tự nhiên & Thời tiết, Động vật & Thực vật, Giao thông & Địa điểm và 10 cử chỉ corpus mở rộng.
 * Đầu vào: Mã tư thế (`poseKey`) và ngữ cảnh khung hình (`{ rArm, lArm, headGroup, phase, curlFinger }`).
 * Đầu ra: Hàm `applyCorpusPose(poseKey, ctx)` trả về `true` nếu khớp và đã áp dụng tư thế, ngược lại `false`.
 * Phụ thuộc: Không có phụ thuộc ngoài (thao tác trực tiếp góc xoay rig 3D).
 */

/**
 * Áp dụng tư thế VSL thuộc nhóm Tự nhiên/Thời tiết, Động thực vật, Giao thông/Địa điểm và Corpus 33 video.
 * @returns {boolean} `true` nếu đã xử lý poseKey
 */
export function applyCorpusPose(poseKey, { rArm, lArm, headGroup, phase, curlFinger, setForearmTwist }) {
  const twist = (arm, rad) => {
    if (typeof setForearmTwist === 'function') setForearmTwist(arm, rad);
    else if (arm?.elbowGroup) arm.elbowGroup.rotation.y = rad;
  };

  // CHỦ ĐỀ 7: TỰ NHIÊN & THỜI TIẾT (đã hiệu chuẩn theo người ký hiệu thực 33-video + định hướng lòng bàn tay)
  if (['troi_mua', 'troi_nang', 'gio_bao', 'sam_chop', 'mat_troi', 'mat_trang', 'may_troi', 'cau_vong'].includes(poseKey)) {
    if (poseKey === 'troi_mua') {
      const rainDrop = (Math.sin(phase * Math.PI * 6) + 1) * 0.5;
      rArm.group.rotation.set(-0.78 - rainDrop * 0.10, 0.08, 0.18);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.78 - rainDrop * 0.10, -0.08, -0.18);
      lArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, 0.08 + (idx % 2 === 0 ? rainDrop : 1 - rainDrop) * 0.24));
      lArm.fingers.forEach((f, idx) => curlFinger(f, 0.08 + (idx % 2 === 0 ? 1 - rainDrop : rainDrop) * 0.24));
    } else if (poseKey === 'sam_chop') {
      const flash = Math.sin(phase * Math.PI * 4) * 0.16;
      rArm.group.rotation.set(-1.12 + flash, 0.08, 0.20);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i === 1 ? 0.05 : 1.20));
    } else if (poseKey === 'troi_nang') {
      rArm.group.rotation.set(-1.12, 0.10, 0.26);
      rArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.34, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.08));
    } else if (poseKey === 'gio_bao') {
      const sway = Math.sin(phase * Math.PI * 4) * 0.20;
      rArm.group.rotation.set(-0.86, 0.12 + sway, 0.22);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.86, -0.12 + sway, -0.22);
      lArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.15));
      lArm.fingers.forEach(f => curlFinger(f, 0.15));
    } else if (poseKey === 'mat_troi') {
      // Vòng tròn trên cao rồi xòe tia nắng
      rArm.group.rotation.set(-1.08, 0.08, 0.22);
      rArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      lArm.group.rotation.set(-0.88, -0.08, -0.18);
      lArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.62));
      lArm.fingers.forEach(f => curlFinger(f, 0.62));
    } else if (poseKey === 'mat_trang') {
      // Hình chữ C cong như trăng khuyết
      rArm.group.rotation.set(-1.06, 0.12, 0.24);
      rArm.elbowGroup.rotation.set(-1.18, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.55));
    } else if (poseKey === 'may_troi') {
      // Hai tay uốn lượn đám mây trên cao (khuỷu gập tự nhiên ~62°, không đơ thẳng)
      const floatY = Math.sin(phase * Math.PI * 2) * 0.08;
      rArm.group.rotation.set(-1.18 + floatY, 0.10, 0.26);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      lArm.group.rotation.set(-1.18 - floatY, -0.10, -0.26);
      lArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.36));
      lArm.fingers.forEach(f => curlFinger(f, 0.36));
    } else {
      // cau_vong: vẽ vòng cung cầu vồng
      const arch = (phase - 0.5) * 0.34;
      rArm.group.rotation.set(-0.84, 0.08 + arch, 0.20);
      rArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.75));
    }
    return true;
  }

  // CHỦ ĐỀ 8: ĐỘNG VẬT & THỰC VẬT (ZERO elbow.z trên con_ca + định hướng lòng bàn tay)
  if (['con_ca', 'con_ga', 'con_bo', 'con_lon', 'con_ngua', 'con_chim', 'con_cho', 'con_meo', 'cay_xanh', 'bong_hoa'].includes(poseKey)) {
    if (poseKey === 'con_ca') {
      const swim = Math.sin(phase * Math.PI * 6) * 0.18;
      rArm.group.rotation.set(-0.72, 0.10 + swim * 0.4, 0.14 + swim * 0.3);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, swim * 0.9);
      rArm.fingers.forEach(f => curlFinger(f, 0.08));
    } else if (poseKey === 'con_chim') {
      const flap = Math.sin(phase * Math.PI * 6) * 0.14;
      rArm.group.rotation.set(-0.74, 0.08, 0.22 + flap);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      lArm.group.rotation.set(-0.74, -0.08, -0.22 - flap);
      lArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 1.05));
      lArm.fingers.forEach(f => curlFinger(f, 1.05));
    } else if (poseKey === 'con_ga') {
      const peck = Math.sin(phase * Math.PI * 6) * 0.08;
      rArm.group.rotation.set(-0.56 + peck, 0.08, 0.12);
      rArm.elbowGroup.rotation.set(-1.14, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.22 : 0.12));
    } else if (poseKey === 'con_bo') {
      rArm.group.rotation.set(-0.84, 0.10, 0.18);
      rArm.elbowGroup.rotation.set(-1.24, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.84, -0.10, -0.18);
      lArm.elbowGroup.rotation.set(-1.24, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i === 0 || i === 4 ? 0.85 : 1.18));
      lArm.fingers.forEach((f, i) => curlFinger(f, i === 0 || i === 4 ? 0.85 : 1.18));
    } else if (poseKey === 'con_lon') {
      rArm.group.rotation.set(-0.74, 0.08, 0.12);
      rArm.elbowGroup.rotation.set(-1.20, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.34));
    } else if (poseKey === 'con_ngua') {
      rArm.group.rotation.set(-1.12, 0.12, 0.22);
      rArm.elbowGroup.rotation.set(-1.26, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 2 ? 0.05 : 1.20));
    } else if (poseKey === 'con_cho') {
      const pat = Math.sin(phase * Math.PI * 4) * 0.10;
      rArm.group.rotation.set(-0.60 + pat, 0.10, 0.14);
      rArm.elbowGroup.rotation.set(-0.98, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.15));
    } else if (poseKey === 'con_meo') {
      const stroke = Math.sin(phase * Math.PI * 4) * 0.08;
      rArm.group.rotation.set(-0.76, 0.10 + stroke, 0.14);
      rArm.elbowGroup.rotation.set(-1.26, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      lArm.group.rotation.set(-0.76, -0.10 - stroke, -0.14);
      lArm.elbowGroup.rotation.set(-1.26, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.52 : 0.44));
      lArm.fingers.forEach((f, i) => curlFinger(f, i <= 1 ? 0.52 : 0.44));
    } else if (poseKey === 'cay_xanh') {
      rArm.group.rotation.set(-1.04, 0.10, 0.22);
      rArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      lArm.group.rotation.set(-0.62, -0.10, -0.14);
      lArm.elbowGroup.rotation.set(-1.06, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.05));
      lArm.fingers.forEach(f => curlFinger(f, 0.10));
    } else {
      // bong_hoa: nở hoa trước ngực
      const bloom = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.82, 0.10, 0.14);
      rArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.82, -0.10, -0.14);
      lArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, (1 - bloom) * 0.75));
      lArm.fingers.forEach(f => curlFinger(f, (1 - bloom) * 0.75));
    }
    return true;
  }

  // CHỦ ĐỀ 9: GIAO THÔNG & ĐỊA ĐIỂM (chuẩn hóa quy ước dấu vai sy/sz + khuỷu gập tự nhiên trên may_bay)
  if (['xe_may', 'xe_dap', 'o_to', 'may_bay', 'tau_hoa', 'tram_xe_buyt', 'cho_mua_ban'].includes(poseKey)) {
    if (poseKey === 'may_bay') {
      const fly = Math.sin(phase * Math.PI * 2) * 0.14;
      rArm.group.rotation.set(-1.12, 0.14, 0.42 + fly);
      rArm.elbowGroup.rotation.set(-0.98, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 || idx === 4 ? 0.05 : 1.25));
    } else if (poseKey === 'xe_may') {
      // Vặn ga xe máy bằng tay phải
      const rev = Math.sin(phase * Math.PI * 4) * 0.22;
      rArm.group.rotation.set(-0.72, 0.16, 0.28);
      rArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24 + rev, 0, 0);
      lArm.group.rotation.set(-0.72, -0.16, -0.28);
      lArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.95));
      lArm.fingers.forEach(f => curlFinger(f, 0.95));
    } else if (poseKey === 'xe_dap') {
      // Đạp xe: hai tay xoay vòng trước bụng
      const pedal = phase * Math.PI * 4;
      rArm.group.rotation.set(-0.62 + Math.sin(pedal) * 0.14, 0.14, 0.22);
      rArm.elbowGroup.rotation.set(-0.98 + Math.cos(pedal) * 0.14, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, 0);
      lArm.group.rotation.set(-0.62 - Math.sin(pedal) * 0.14, -0.14, -0.22);
      lArm.elbowGroup.rotation.set(-0.98 - Math.cos(pedal) * 0.14, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.22, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.80));
      lArm.fingers.forEach(f => curlFinger(f, 0.80));
    } else if (poseKey === 'o_to') {
      // Cầm vô lăng ô tô đánh lái trái-phải
      const steer = Math.sin(phase * Math.PI * 2) * 0.20;
      rArm.group.rotation.set(-0.78 + steer, 0.18, 0.26);
      rArm.elbowGroup.rotation.set(-1.06, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      lArm.group.rotation.set(-0.78 - steer, -0.18, -0.26);
      lArm.elbowGroup.rotation.set(-1.06, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.85));
      lArm.fingers.forEach(f => curlFinger(f, 0.85));
    } else if (poseKey === 'tram_xe_buyt') {
      rArm.group.rotation.set(-0.92, 0.12, 0.26);
      rArm.elbowGroup.rotation.set(-1.02, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 ? 0.05 : 1.15));
    } else if (poseKey === 'tau_hoa') {
      // Tàu hỏa: hai tay nắm kéo đẩy nhịp nhàng dọc sườn
      const chug = Math.sin(phase * Math.PI * 6) * 0.18;
      rArm.group.rotation.set(-0.62 + chug, 0.14, 0.26);
      rArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      lArm.group.rotation.set(-0.62 - chug, -0.14, -0.26);
      lArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 1.05));
      lArm.fingers.forEach(f => curlFinger(f, 1.05));
    } else {
      // Chợ mua bán: hai tay trao đổi qua lại
      const trade = Math.sin(phase * Math.PI * 4) * 0.16;
      rArm.group.rotation.set(-0.74, 0.16 + trade, 0.22);
      rArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.74, -0.16 + trade, -0.22);
      lArm.elbowGroup.rotation.set(-1.04, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.20));
      lArm.fingers.forEach(f => curlFinger(f, 0.20));
    }
    return true;
  }

  // CHỦ ĐỀ 33-VIDEO CORPUS THỰC TẾ (doi_dien, mua_dong, them, mua_xuan, mua_thu, nguoi_yeu, lam_quen, giao_tiep, hieu_khong, thich_khong)
  if (['doi_dien', 'mua_dong', 'them', 'mua_xuan', 'mua_thu', 'nguoi_yeu', 'lam_quen', 'giao_tiep', 'hieu_khong', 'thich_khong'].includes(poseKey)) {
    if (poseKey === 'doi_dien') {
      const pulse = Math.sin(phase * Math.PI * 2) * 0.06;
      rArm.group.rotation.set(-0.60, -0.18, -0.10);
      rArm.elbowGroup.rotation.set(-1.20 + pulse, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0.20, 0);
      lArm.group.rotation.set(-0.60, 0.18, 0.10);
      lArm.elbowGroup.rotation.set(-1.20 + pulse, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.26, -0.20, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.72));
      lArm.fingers.forEach(f => curlFinger(f, 0.72));
    } else if (poseKey === 'mua_dong') {
      const shiver = Math.sin(phase * Math.PI * 10) * 0.05;
      rArm.group.rotation.set(-0.56, 0.08, 0.12);
      rArm.elbowGroup.rotation.set(-1.12 + shiver, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      lArm.group.rotation.set(-0.56, -0.08, -0.12);
      lArm.elbowGroup.rotation.set(-1.12 - shiver, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.60));
      lArm.fingers.forEach(f => curlFinger(f, 0.60));
      if (headGroup) headGroup.rotation.x = 0.08;
    } else if (poseKey === 'them') {
      const crave = Math.sin(phase * Math.PI * 4) * 0.06;
      rArm.group.rotation.set(-0.74 - crave, -0.20, -0.10);
      rArm.elbowGroup.rotation.set(-1.22, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.66));
      if (headGroup) headGroup.rotation.x = 0.06;
    } else if (poseKey === 'mua_xuan') {
      const bloom = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.72 - bloom * 0.14, 0.12, 0.18);
      rArm.elbowGroup.rotation.set(-1.14, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.72 - bloom * 0.14, -0.12, -0.18);
      lArm.elbowGroup.rotation.set(-1.14, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, (1 - bloom) * 0.72));
      lArm.fingers.forEach(f => curlFinger(f, (1 - bloom) * 0.72));
    } else if (poseKey === 'mua_thu') {
      const drift = Math.sin(phase * Math.PI * 4) * 0.14;
      rArm.group.rotation.set(-0.86, 0.12 + drift, 0.22);
      rArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, drift * 0.6);
      rArm.fingers.forEach(f => curlFinger(f, 0.12));
    } else if (poseKey === 'nguoi_yeu') {
      rArm.group.rotation.set(-0.68, -0.22, -0.10);
      rArm.elbowGroup.rotation.set(-1.18, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      lArm.group.rotation.set(-0.68, 0.22, 0.10);
      lArm.elbowGroup.rotation.set(-1.18, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.25));
      lArm.fingers.forEach(f => curlFinger(f, 0.25));
    } else if (poseKey === 'lam_quen') {
      const greet = Math.sin(phase * Math.PI * 4) * 0.10;
      rArm.group.rotation.set(-0.70 + greet, 0.14, 0.16);
      rArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      lArm.group.rotation.set(-0.70 - greet, -0.14, -0.16);
      lArm.elbowGroup.rotation.set(-1.10, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.15));
      lArm.fingers.forEach(f => curlFinger(f, 0.15));
    } else if (poseKey === 'giao_tiep') {
      const talk = Math.sin(phase * Math.PI * 4) * 0.14;
      rArm.group.rotation.set(-0.74, 0.12 + talk, 0.18);
      rArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      lArm.group.rotation.set(-0.74, -0.12 + talk, -0.18);
      lArm.elbowGroup.rotation.set(-1.08, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.12));
      lArm.fingers.forEach(f => curlFinger(f, 0.12));
    } else if (poseKey === 'hieu_khong') {
      // Zone 1 (Temple Question): Ngón trỏ chỉ sát thái dương phải (RW.y >= 0.56) + nghiêng đầu hỏi
      rArm.group.rotation.set(-1.58, -0.14, 0.28);
      rArm.elbowGroup.rotation.set(-1.52, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.18, -0.14, 0.08);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 ? 0.04 : 1.25));
      if (headGroup) {
        headGroup.rotation.z = 0.14;
        headGroup.rotation.x = -0.04;
      }
    } else {
      // thich_khong
      rArm.group.rotation.set(-0.76, 0.12, 0.16);
      rArm.elbowGroup.rotation.set(-1.16, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx <= 1 ? 0.25 : 0.75));
      if (headGroup) headGroup.rotation.z = 0.08;
    }
    return true;
  }

  return false;
}
