/**
 * Chức năng duy nhất: Định nghĩa tư thế VSL 3D cho nhóm từ cốt lõi, Chào hỏi & Xã giao, Cảm xúc & Ý kiến, Hỏi đáp & Định hướng và Đại từ/Thời gian cốt lõi.
 * Đầu vào: Mã tư thế (`poseKey`) và ngữ cảnh khung hình (`{ rArm, lArm, headGroup, phase, wave, waveAbs, curlFinger }`).
 * Đầu ra: Hàm `applyGreetingsPose(poseKey, ctx)` trả về `true` nếu khớp và đã áp dụng tư thế, ngược lại `false`.
 * Phụ thuộc: Không có phụ thuộc ngoài (thao tác trực tiếp góc xoay rig 3D).
 */

/**
 * Áp dụng tư thế VSL thuộc nhóm cốt lõi, chào hỏi, cảm xúc, hỏi đáp và đại từ/thời gian.
 * @returns {boolean} `true` nếu đã xử lý poseKey
 */
export function applyGreetingsPose(poseKey, { rArm, lArm, headGroup, phase, wave, waveAbs, curlFinger, setForearmTwist }) {
  const twist = (arm, rad) => {
    if (typeof setForearmTwist === 'function') setForearmTwist(arm, rad);
    else if (arm?.elbowGroup) arm.elbowGroup.rotation.y = rad;
  };

  // 0. TỪ ĐƠN CỐT LÕI CÂU VSL: TÔI (Zone 3 Ngực) / MUỐN (Zone 5 Hai tay kéo) / ĂN (Zone 2 Miệng)
  if (poseKey === 'toi') {
    // Zone 3 (Chest/Heart): Ngón trỏ phải chỉ dứt khoát vào giữa ngực mình (rArm sy < 0 hướng vào trục giữa x=0)
    rArm.group.rotation.set(-0.66, -0.84, -0.42);
    rArm.elbowGroup.rotation.set(-1.60, 0, 0);
    rArm.wristGroup.rotation.set(-0.28, -0.42, 0.14);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 ? 0.04 : 1.28));
    return true;
  }
  if (poseKey === 'muon') {
    // Zone 5 (2-Hand Interactive): Hai bàn tay khum vuốt kéo mượt từ trước vào sát thân
    const pull = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
    rArm.group.rotation.set(-0.64 + pull * 0.14, -0.34 - pull * 0.12, -0.06 - pull * 0.14);
    rArm.elbowGroup.rotation.set(-0.96 - pull * 0.40, 0, 0);
    twist(rArm, 0.20);
    rArm.wristGroup.rotation.set(0.24, -0.14, 0);
    lArm.group.rotation.set(-0.64 + pull * 0.14, 0.34 + pull * 0.12, 0.06 + pull * 0.14);
    lArm.elbowGroup.rotation.set(-0.96 - pull * 0.40, 0, 0);
    twist(lArm, 0.20);
    lArm.wristGroup.rotation.set(0.24, 0.14, 0);
    rArm.fingers.forEach(f => curlFinger(f, 0.78));
    lArm.fingers.forEach(f => curlFinger(f, 0.78));
    return true;
  }
  if (poseKey === 'an') {
    // Zone 2 (Chin/Mouth): Các đầu ngón tay chụm gọn đưa vào giữa miệng/cằm (sy < 0 đưa vào x=0)
    const bite = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
    rArm.group.rotation.set(-1.02 - bite * 0.10, -0.70, -0.30);
    rArm.elbowGroup.rotation.set(-1.58 - bite * 0.10, 0, 0);
    rArm.wristGroup.rotation.set(-0.32, -0.20, 0);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 ? 0.62 : 1.06));
    if (headGroup) headGroup.rotation.x = bite * 0.08;
    return true;
  }

  // ================= CHỦ ĐỀ 1: CHÀO HỎI & XÃ GIAO =================
  // 1. XIN CHÀO (Zone 1 Head/Temple): Vai mở ngang tự nhiên (sz≈0.48), khuỷu gập mềm ~76° (ZERO elbow.z), lòng bàn tay xoay thẳng hướng người xem (+Z, nZ > 0.85) vẫy mượt trong mặt phẳng trán
  if (poseKey === 'chao_ban') {
    rArm.group.rotation.set(-1.72, 0.14, 0.48 + wave * 0.08);
    rArm.elbowGroup.rotation.set(-1.24, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.18, 0.24, -wave * 0.28);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 ? 0.08 : 0.04));
    if (headGroup) {
      headGroup.rotation.y = wave * 0.08;
      headGroup.rotation.z = -0.05;
    }
    return true;
  }
  // 2. CẢM ƠN (Zone 2 Chin/Mouth): Đặt đầu ngón tay nhẹ tại cằm (y≈0.43, KHÔNG che mắt/mũi) rồi quét mượt ra trước-xuống, lòng bàn tay mở hướng người xem
  if (poseKey === 'cam_on') {
    const reach = Math.sin(phase * Math.PI);
    rArm.group.rotation.set(-1.38 + reach * 0.52, -0.56 + reach * 0.34, -0.22 + reach * 0.26);
    rArm.elbowGroup.rotation.set(-1.58 + reach * 0.66, 0, 0);
    twist(rArm, 2.65 + reach * 0.35);
    rArm.wristGroup.rotation.set(0.22 + reach * 0.36, 0, 0);
    rArm.fingers.forEach(f => curlFinger(f, 0.05));
    if (headGroup) headGroup.rotation.x = reach * 0.15;
    return true;
  }
  // 3. XIN LỖI (Zone 3 Chest/Heart): Nắm đấm khép chặt xoay vòng tròn rộng rõ rệt giữa ngực (x≈0)
  if (poseKey === 'xin_loi') {
    const circleAngle = phase * Math.PI * 4;
    rArm.group.rotation.set(-0.72 + Math.sin(circleAngle) * 0.12, -0.78 + Math.cos(circleAngle) * 0.14, -0.32 + Math.cos(circleAngle) * 0.10);
    rArm.elbowGroup.rotation.set(-1.38 + Math.sin(circleAngle) * 0.12, 0, 0);
    rArm.wristGroup.rotation.set(0.20, -0.18, Math.sin(circleAngle) * 0.10);
    rArm.fingers.forEach(f => curlFinger(f, 1.28));
    if (headGroup) headGroup.rotation.x = 0.14;
    return true;
  }
  // 4. TẠM BIỆT (Zone 1/4 Lateral): Giơ tay ngang vai tự nhiên, lòng bàn tay hướng người xem (+Z), 4 ngón gập vẫy rõ rệt
  if (poseKey === 'tam_biet') {
    rArm.group.rotation.set(-1.02, 0.14, 0.56);
    rArm.elbowGroup.rotation.set(-1.40, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.32 + wave * 0.16, 0.26, wave * 0.14);
    const flap = (Math.sin(phase * Math.PI * 6) + 1) * 0.5;
    rArm.fingers.forEach((f, idx) => {
      if (idx === 0) curlFinger(f, 0.15);
      else curlFinger(f, 0.08 + flap * 0.72);
    });
    if (headGroup) headGroup.rotation.y = wave * 0.08;
    return true;
  }
  // 5. BẠN KHỎE KHÔNG? (Zone 5 2-Hand Question): Hai tay mở rộng sang 2 bên, khuỷu gập tự nhiên ~62°, lòng bàn tay mở hướng trước
  if (poseKey === 'khoe_khong') {
    rArm.group.rotation.set(-0.84, 0.22, 0.52);
    rArm.elbowGroup.rotation.set(-1.08, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.56, -0.14, wave * 0.16);
    lArm.group.rotation.set(-0.84, -0.22, -0.52);
    lArm.elbowGroup.rotation.set(-1.08, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.56, 0.14, -wave * 0.16);
    rArm.fingers.forEach(f => curlFinger(f, 0.22));
    lArm.fingers.forEach(f => curlFinger(f, 0.22));
    if (headGroup) {
      headGroup.rotation.y = wave * 0.10;
      headGroup.rotation.z = 0.08;
    }
    return true;
  }
  // 6. BẠN TÊN GÌ?: Hai ngón trỏ-giữa hướng rõ về người đối diện + nghiêng đầu hỏi
  if (poseKey === 'ten_gi') {
    rArm.group.rotation.set(-0.90, -0.06, 0.26);
    rArm.elbowGroup.rotation.set(-1.18, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.36 + wave * 0.14, 0, 0);
    rArm.fingers.forEach((f, idx) => {
      if (idx === 1 || idx === 2) curlFinger(f, 0.05);
      else curlFinger(f, 1.24);
    });
    if (headGroup) headGroup.rotation.z = 0.10 + wave * 0.06;
    return true;
  }
  // 7. RẤT VUI ĐƯỢC GẶP (Zone 5 2-Hand Joyful): Hai bàn tay mở rộng giơ cao vui sướng, lòng bàn tay hướng người xem
  if (poseKey === 'rat_vui') {
    const joy = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
    rArm.group.rotation.set(-1.08 - joy * 0.12, 0.20 - joy * 0.10, 0.64 - joy * 0.12);
    rArm.elbowGroup.rotation.set(-1.26, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.34, 0, wave * 0.20);
    lArm.group.rotation.set(-1.08 - joy * 0.12, -0.20 + joy * 0.10, -0.64 + joy * 0.12);
    lArm.elbowGroup.rotation.set(-1.26, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.34, 0, -wave * 0.20);
    rArm.fingers.forEach(f => curlFinger(f, 0.04));
    lArm.fingers.forEach(f => curlFinger(f, 0.04));
    if (headGroup) headGroup.rotation.x = joy * 0.10;
    return true;
  }

  // ================= CHỦ ĐỀ 4: CẢM XÚC & Ý KIẾN =================
  // 19. TÔI YÊU BẠN (Zone 3 Heart + Raised ILY): Tay phải giơ rõ 3 ngón ILY (cái, trỏ, út) lòng bàn tay hướng thẳng người xem (+Z, nZ > 0.85), ZERO elbow.z; tay trái đặt ấm áp gọn lên tim
  if (poseKey === 'yeu_thuong') {
    rArm.group.rotation.set(-1.02, 0.14, 0.52);
    rArm.elbowGroup.rotation.set(-1.46, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.32, 0.28, wave * 0.16);
    rArm.fingers.forEach((f, idx) => {
      if (idx === 0 || idx === 1 || idx === 4) {
        curlFinger(f, 0.04); // Cái, trỏ, út duỗi thẳng
      } else {
        curlFinger(f, 1.30); // Giữa, áp út gập chặt
      }
    });
    lArm.group.rotation.set(-0.56, 0.76, 0.36);
    lArm.elbowGroup.rotation.set(-1.54, 0, 0);
    twist(lArm, 0.15);
    lArm.wristGroup.rotation.set(0.10, 0.18, 0);
    lArm.fingers.forEach(f => curlFinger(f, 0.08));
    if (headGroup) {
      headGroup.rotation.z = -0.06;
      headGroup.rotation.y = wave * 0.06;
    }
    return true;
  }
  // 20. ĐỒNG Ý / LIKE (Zone 4 Emphatic): Nắm đấm giơ cao ngón cái thẳng đứng (curl >= 0) + gật đầu khẳng định
  if (poseKey === 'dong_y') {
    rArm.group.rotation.set(-0.88, 0.12, 0.38);
    rArm.elbowGroup.rotation.set(-1.18, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.28, 0, 0.12);
    rArm.fingers.forEach((f, idx) => {
      if (idx === 0) curlFinger(f, 0.02); // Ngón cái duỗi thẳng tự nhiên (không gập ngược âm)
      else curlFinger(f, 1.30);
    });
    if (headGroup) headGroup.rotation.x = waveAbs * 0.16;
    return true;
  }
  // 21. KHÔNG ĐỒNG Ý / DISLIKE (Zone 4 Negation): Xoay sấp cẳng tay tự nhiên (forearmTwist = PI, KHÔNG bẻ wrist.x = PI) + vẫy ngang + lắc đầu
  if (poseKey === 'khong_dong_y') {
    rArm.group.rotation.set(-0.66, 0.12 + wave * 0.24, 0.28);
    rArm.elbowGroup.rotation.set(-0.98, 0, 0);
    twist(rArm, Math.PI);
    rArm.wristGroup.rotation.set(0.52, 0, wave * 0.20);
    rArm.fingers.forEach((f, idx) => {
      if (idx === 0) curlFinger(f, 0.02);
      else curlFinger(f, 1.30);
    });
    if (headGroup) headGroup.rotation.y = wave * 0.22;
    return true;
  }
  // 22. TUYỆT VỜI / OK (Zone 4 Emphatic High): Giơ cao ký hiệu OK (tròn cái+trỏ, 3 ngón còn lại xòe rộng), lòng bàn tay hướng người xem
  if (poseKey === 'tuyet_voi') {
    rArm.group.rotation.set(-1.04, 0.04, 0.36);
    rArm.elbowGroup.rotation.set(-1.42, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.38, -0.06, wave * 0.10);
    rArm.fingers.forEach((f, idx) => {
      if (idx <= 1) curlFinger(f, 0.86);
      else curlFinger(f, 0.04);
    });
    return true;
  }
  // 23. CỐ LÊN!: Hai nắm đấm giật mạnh thể hiện quyết tâm
  if (poseKey === 'co_len') {
    const pump = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
    rArm.group.rotation.set(-0.98 - pump * 0.18, 0.12, 0.42);
    rArm.elbowGroup.rotation.set(-1.32 - pump * 0.16, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.24, 0, 0);
    lArm.group.rotation.set(-0.98 - pump * 0.18, -0.12, -0.42);
    lArm.elbowGroup.rotation.set(-1.32 - pump * 0.16, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.24, 0, 0);
    rArm.fingers.forEach(f => curlFinger(f, 1.30));
    lArm.fingers.forEach(f => curlFinger(f, 1.30));
    if (headGroup) headGroup.rotation.x = pump * 0.12;
    return true;
  }
  // 24. BÌNH TĨNH: Hai lòng bàn tay mở ấn nhẹ chậm xuống dưới
  if (poseKey === 'binh_tinh') {
    const calm = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
    rArm.group.rotation.set(-0.58 - calm * 0.18, -0.10, 0.26);
    rArm.elbowGroup.rotation.set(-0.96 - calm * 0.16, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.32, 0, 0);
    lArm.group.rotation.set(-0.58 - calm * 0.18, 0.10, -0.26);
    lArm.elbowGroup.rotation.set(-0.96 - calm * 0.16, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.32, 0, 0);
    rArm.fingers.forEach(f => curlFinger(f, 0.04));
    lArm.fingers.forEach(f => curlFinger(f, 0.04));
    return true;
  }

  // ================= CHỦ ĐỀ 5: HỎI ĐÁP & ĐỊNH HƯỚNG =================
  // 25. Ở ĐÂU?: Hai lòng bàn tay mở rộng lắc hỏi thắc mắc
  if (poseKey === 'o_dau') {
    rArm.group.rotation.set(-0.78, 0.18, 0.46);
    rArm.elbowGroup.rotation.set(-1.04, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.42, 0, wave * 0.22);
    lArm.group.rotation.set(-0.78, -0.18, -0.46);
    lArm.elbowGroup.rotation.set(-1.04, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.42, 0, -wave * 0.22);
    rArm.fingers.forEach(f => curlFinger(f, 0.18));
    lArm.fingers.forEach(f => curlFinger(f, 0.18));
    if (headGroup) headGroup.rotation.y = wave * 0.12;
    return true;
  }
  // 26. BAO NHIÊU TIỀN?: Ngón cái xoa các đầu ngón tay đếm tiền
  if (poseKey === 'bao_nhieu_tien') {
    rArm.group.rotation.set(-0.86, -0.14, 0.20);
    rArm.elbowGroup.rotation.set(-1.20, 0, 0);
    twist(rArm, 1.40);
    const rub = Math.sin(phase * Math.PI * 8) * 0.28;
    rArm.wristGroup.rotation.set(0.28, 0, rub * 0.20);
    rArm.fingers.forEach((f, idx) => {
      if (idx <= 2) curlFinger(f, 0.32 + Math.abs(rub) * 0.22);
      else curlFinger(f, 0.85);
    });
    return true;
  }
  // 27. DỪNG LẠI / STOP (Zone 4 Forward Push): Lòng bàn tay mở thẳng đứng hướng thẳng người xem (+Z) đẩy mạnh về trước, khuỷu gập tự nhiên ~46°
  if (poseKey === 'dung_lai') {
    rArm.group.rotation.set(-1.32, -0.06, 0.14);
    rArm.elbowGroup.rotation.set(-0.82, 0, 0);
    twist(rArm, Math.PI);
    rArm.wristGroup.rotation.set(0.86, 0, 0);
    rArm.fingers.forEach(f => curlFinger(f, 0.04));
    return true;
  }
  // 28. MẸ ƠI (Zone 2 Chin): Ngón cái chạm đúng cằm (|RW.x|<=0.14, y≈0.44), 4 ngón mở hướng trước
  if (poseKey === 'me_oi') {
    rArm.group.rotation.set(-1.30, -0.56, -0.22);
    rArm.elbowGroup.rotation.set(-1.62, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.18, 0, wave * 0.10);
    rArm.fingers.forEach(f => curlFinger(f, 0.08));
    if (headGroup) headGroup.rotation.x = 0.06;
    return true;
  }
  // 29. BỐ ƠI (Zone 1 Forehead): Ngón cái chạm đúng trán (|RW.x|<=0.14, y≈0.58), 4 ngón mở hướng trước
  if (poseKey === 'bo_oi') {
    rArm.group.rotation.set(-1.72, -0.40, -0.20);
    rArm.elbowGroup.rotation.set(-1.32, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.14, 0, wave * 0.10);
    rArm.fingers.forEach(f => curlFinger(f, 0.08));
    if (headGroup) headGroup.rotation.x = 0.06;
    return true;
  }
  // 30. ĐI ĐÂU: Ngón trỏ vung chỉ hướng
  if (poseKey === 'di_dau') {
    rArm.group.rotation.set(-0.78, 0.08 + wave * 0.14, 0.16);
    rArm.elbowGroup.rotation.set(-1.12, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.30, 0, wave * 0.14);
    rArm.fingers.forEach((f, idx) => {
      if (idx === 1 || idx === 2) curlFinger(f, 0.08);
      else curlFinger(f, 0.85);
    });
    if (headGroup) headGroup.rotation.y = wave * 0.12;
    return true;
  }
  // BẠN BÈ: Hai bàn tay bắt nhịp gắn kết trước ngực
  if (poseKey === 'ban_be') {
    rArm.group.rotation.set(-0.70, -0.24, -0.10);
    rArm.elbowGroup.rotation.set(-1.12, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.28, 0, 0);
    lArm.group.rotation.set(-0.70, 0.24, 0.10);
    lArm.elbowGroup.rotation.set(-1.12, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.28, 0, 0);
    rArm.fingers.forEach(f => curlFinger(f, 0.12));
    lArm.fingers.forEach(f => curlFinger(f, 0.12));
    return true;
  }
  // HẸN GẶP LẠI: Vẫy tay chào rồi giơ 2 ngón hướng về phía trước
  if (poseKey === 'hen_gap_lai') {
    rArm.group.rotation.set(-0.88, 0.12 + wave * 0.10, 0.24);
    rArm.elbowGroup.rotation.set(-1.16, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.32, 0, wave * 0.18);
    rArm.fingers.forEach((f, idx) => {
      if (idx === 1 || idx === 2) curlFinger(f, 0.05);
      else curlFinger(f, 1.15);
    });
    if (headGroup) headGroup.rotation.x = 0.06;
    return true;
  }
  // CHỜ MỘT CHÚT / ĐỢI: Giơ ngón trỏ nhẹ trước ngực
  if (poseKey === 'cho_mot_chut') {
    rArm.group.rotation.set(-0.62, 0.08, 0.22);
    rArm.elbowGroup.rotation.set(-1.26, 0, 0);
    twist(rArm, 1.40);
    rArm.wristGroup.rotation.set(0.30, 0, wave * 0.08);
    rArm.fingers.forEach((f, idx) => curlFinger(f, idx <= 1 ? 0.10 : 0.72));
    lArm.group.rotation.set(-0.48, -0.06, -0.14);
    lArm.elbowGroup.rotation.set(-1.02, 0, 0);
    twist(lArm, 1.40);
    lArm.wristGroup.rotation.set(0.24, 0, 0);
    lArm.fingers.forEach(f => curlFinger(f, 0.25));
    return true;
  }

  // CHỦ ĐỀ 2 & 10 BỔ SUNG (ho_ten, vui_ve, khiem_thinh — chuẩn hóa quy ước dấu vai sy/sz thống nhất)
  if (['ho_ten', 'vui_ve', 'khiem_thinh'].includes(poseKey)) {
    if (poseKey === 'khiem_thinh') {
      // Chạm tai rồi chạm miệng (sy < 0, sz < 0 hướng vào mặt)
      const tPos = Math.sin(phase * Math.PI * 2) > 0 ? 0.20 : 0.60;
      rArm.group.rotation.set(-1.16 - tPos * 0.16, -0.36, -0.16);
      rArm.elbowGroup.rotation.set(-1.44, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.22, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 ? 0.05 : 1.25));
    } else if (poseKey === 'ho_ten') {
      // Gõ nhẹ 2 ngón tay trỏ-giữa trước ngực (biểu thị tên gọi)
      const tap = Math.sin(phase * Math.PI * 4) * 0.10;
      rArm.group.rotation.set(-0.76 + tap, -0.26, -0.16);
      rArm.elbowGroup.rotation.set(-1.14, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 || idx === 2 ? 0.05 : 1.25));
    } else {
      // Vui vẻ vỗ nhẹ trước ngực
      const flutter = Math.sin(phase * Math.PI * 6) * 0.12;
      rArm.group.rotation.set(-0.76 + flutter, -0.24, -0.14);
      rArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.26, 0, 0);
      lArm.group.rotation.set(-0.76 - flutter, 0.24, 0.14);
      lArm.elbowGroup.rotation.set(-1.12, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.26, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.05));
      lArm.fingers.forEach(f => curlFinger(f, 0.05));
    }
    return true;
  }

  // ĐẠI TỪ, THỜI GIAN & TÍN HIỆU CỐT LÕI (ban, hom_nay, ngay_mai, hom_qua, chien_thang, chu_y)
  if (['ban', 'hom_nay', 'ngay_mai', 'hom_qua', 'chien_thang', 'chu_y'].includes(poseKey)) {
    if (poseKey === 'ban') {
      // Ngón trỏ chỉ nhẹ về phía người đối diện
      rArm.group.rotation.set(-0.82, 0.06, 0.14);
      rArm.elbowGroup.rotation.set(-0.98, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.28, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 ? 0.06 : 1.15));
    } else if (poseKey === 'hom_nay') {
      // Hai lòng bàn tay hạ nhẹ nhịp đôi trước ngực (biểu thị hiện tại / hôm nay)
      const dip = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
      rArm.group.rotation.set(-0.60 - dip * 0.08, 0.10, 0.14);
      rArm.elbowGroup.rotation.set(-1.06, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.32, 0, 0);
      lArm.group.rotation.set(-0.60 - dip * 0.08, -0.10, -0.14);
      lArm.elbowGroup.rotation.set(-1.06, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.32, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.12));
      lArm.fingers.forEach(f => curlFinger(f, 0.12));
    } else if (poseKey === 'ngay_mai') {
      // Tay phải đặt gần má/thái dương rồi vòng nhẹ về phía trước (tương lai)
      const arc = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.94 + arc * 0.14, 0.08, 0.16);
      rArm.elbowGroup.rotation.set(-1.24 + arc * 0.22, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.30, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 ? 0.10 : 0.72));
    } else if (poseKey === 'hom_qua') {
      // Ngón cái chỉ nhẹ ngược về phía vai (quá khứ)
      const back = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
      rArm.group.rotation.set(-0.92 - back * 0.10, 0.10, 0.18);
      rArm.elbowGroup.rotation.set(-1.32, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.24, 0, 0);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 0 ? 0.06 : 1.05));
    } else if (poseKey === 'chien_thang') {
      // Giơ hai ngón trỏ & giữa chữ V chiến thắng / hòa bình (lòng bàn tay hướng người xem)
      rArm.group.rotation.set(-0.94, 0.08, 0.28);
      rArm.elbowGroup.rotation.set(-1.36, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.36, 0, wave * 0.12);
      rArm.fingers.forEach((f, idx) => curlFinger(f, idx === 1 || idx === 2 ? 0.05 : 1.20));
    } else {
      // chu_y: hai lòng bàn tay song song trước mặt vẫy thu hút sự chú ý
      const attn = Math.sin(phase * Math.PI * 6) * 0.12;
      rArm.group.rotation.set(-0.88, 0.12, 0.24);
      rArm.elbowGroup.rotation.set(-1.26, 0, 0);
      twist(rArm, 1.40);
      rArm.wristGroup.rotation.set(0.34 + attn, 0, 0);
      lArm.group.rotation.set(-0.88, -0.12, -0.24);
      lArm.elbowGroup.rotation.set(-1.26, 0, 0);
      twist(lArm, 1.40);
      lArm.wristGroup.rotation.set(0.34 - attn, 0, 0);
      rArm.fingers.forEach(f => curlFinger(f, 0.08));
      lArm.fingers.forEach(f => curlFinger(f, 0.08));
    }
    return true;
  }

  return false;
}
