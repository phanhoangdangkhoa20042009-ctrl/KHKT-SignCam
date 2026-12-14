/**
 * Chức năng duy nhất: Vẽ khung hình Camera Tracking HUD 2D với bộ lọc ban đêm NoIR, khung ngắm 4 góc Reticle, huy hiệu tiếng Việt kèm khoảng cách/hướng đồng hồ và vector mũi tên dẫn tay lấy đồ vật.
 * Đầu vào: Phần tử `canvas` 2D, danh sách `detections` và ngữ cảnh hiển thị (`isNight`, `videoSource`, `isSimulated`, `objectFinder`).
 * Đầu ra: Khung hình Camera Tracking HUD kết xuất trực tiếp trên `canvas` và cập nhật nhãn DOM (`blindTrackedCountText`, `blindPickUpActionText`, `blindNearestObjectLabel`).
 * Phụ thuộc: API Canvas 2D (`canvas.getContext('2d')`) và DOM trình duyệt (nếu tồn tại).
 */

export function renderBlindTrackingHud(
  canvas,
  detections,
  { isNight = false, videoSource = null, isSimulated = false, objectFinder = null } = {}
) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  // 0. Đồng bộ vẽ khung hình video thực tế nếu có nguồn video camera
  if (videoSource && (videoSource.videoWidth > 0 || videoSource.width > 0)) {
    ctx.save();
    if (isNight) {
      ctx.filter = 'grayscale(80%) brightness(1.2) contrast(1.3) sepia(40%) hue-rotate(90deg)';
    }
    ctx.drawImage(videoSource, 0, 0, w, h);
    ctx.restore();
  } else {
    ctx.clearRect(0, 0, w, h);
  }

  const list = (detections && detections.length > 0) ? detections : [];
  const hasDoc = typeof document !== 'undefined' && typeof document.getElementById === 'function';

  // Cập nhật số lượng đồ vật đang theo dõi lên DOM
  const countEl = hasDoc ? document.getElementById('blindTrackedCountText') : null;
  if (countEl) {
    countEl.textContent = isSimulated ? 'Mô phỏng — 0 đồ vật thật' : `${list.length} đồ vật / người`;
  }

  const searchingQuery = (objectFinder && objectFinder.isSearching)
    ? (objectFinder.targetQuery || '').toLowerCase()
    : '';

  let closestObj = null;
  let closestDist = 999;
  let targetObjDetected = null;

  list.forEach((det) => {
    const box = det.box || { x: 0.3, y: 0.3, w: 0.2, h: 0.3, centerX: 0.4, centerY: 0.45 };
    const bx = Math.round(box.x * w);
    const by = Math.round(box.y * h);
    const bw = Math.round(box.w * w);
    const bh = Math.round(box.h * h);

    // Cự ly ước tính (mét)
    const realHeight = det.categoryType === 'human'
      ? 1.7
      : (det.categoryType === 'vehicle' ? 1.5 : (det.label === 'chair' ? 0.85 : 0.25));
    let distM = Number(((realHeight * 520) / Math.max(16, bh)).toFixed(1));
    distM = Math.max(0.3, Math.min(8.0, distM));

    if (distM < closestDist) {
      closestDist = distM;
      closestObj = { name: det.vietnameseName, dist: distM, icon: det.icon };
    }

    // Góc lệch & Hướng đồng hồ (Clock Face)
    const deg = Math.round((box.centerX - 0.5) * 90);
    let clockHour = 12;
    if (deg < -25) clockHour = 10;
    else if (deg < -8) clockHour = 11;
    else if (deg > 25) clockHour = 2;
    else if (deg > 8) clockHour = 1;

    // Kiểm tra xem có phải đồ vật người khiếm thị đang tìm để lấy không (đồng bộ từ đồng nghĩa)
    const isTarget = Boolean(
      (objectFinder && objectFinder.isSearching && objectFinder.isMatchingTarget(det)) ||
      (searchingQuery && (
        det.label.toLowerCase().includes(searchingQuery) ||
        det.vietnameseName.toLowerCase().includes(searchingQuery) ||
        searchingQuery.includes(det.label.toLowerCase()) ||
        searchingQuery.includes(det.vietnameseName.toLowerCase())
      ))
    );

    if (isTarget) {
      targetObjDetected = { det, distM, deg, clockHour, bx, by, bw, bh, box };
    }

    // Màu sắc viền Bounding Box
    let themeColor = '#22D3EE'; // Mặc định Cyan
    if (isTarget) themeColor = '#F59E0B'; // Vàng cam rực rỡ khi là mục tiêu cần lấy
    else if (det.categoryType === 'human') themeColor = '#10B981'; // Xanh lục con người
    else if (det.categoryType === 'obstacle' && distM < 1.2) themeColor = '#EF4444'; // Đỏ nguy hiểm
    else if (isNight) themeColor = '#34D399'; // Xanh dạ quang ban đêm NoIR

    ctx.save();
    // 1. Vẽ Hào quang phát sáng nếu là đồ vật đang tìm
    if (isTarget) {
      ctx.shadowColor = '#F59E0B';
      ctx.shadowBlur = 18;
    }

    // 2. Vẽ Reticle Corners Bounding Box (Góc bo công nghệ HUD 4 cạnh)
    ctx.strokeStyle = themeColor;
    ctx.lineWidth = isTarget ? 3.5 : 2.5;
    const cornerLen = Math.min(bw * 0.25, bh * 0.25, 20);

    // Top-Left
    ctx.beginPath();
    ctx.moveTo(bx, by + cornerLen);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + cornerLen, by);
    ctx.stroke();

    // Top-Right
    ctx.beginPath();
    ctx.moveTo(bx + bw - cornerLen, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw, by + cornerLen);
    ctx.stroke();

    // Bottom-Left
    ctx.beginPath();
    ctx.moveTo(bx, by + bh - cornerLen);
    ctx.lineTo(bx, by + bh);
    ctx.lineTo(bx + cornerLen, by + bh);
    ctx.stroke();

    // Bottom-Right
    ctx.beginPath();
    ctx.moveTo(bx + bw - cornerLen, by + bh);
    ctx.lineTo(bx + bw, by + bh);
    ctx.lineTo(bx + bw, by + bh - cornerLen);
    ctx.stroke();

    // Khung viền mỏng bao quanh
    ctx.strokeStyle = themeColor + '55';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);

    // 3. Tâm điểm ngắm Crosshair ở chính giữa đồ vật
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = themeColor;
    ctx.fill();

    // 4. Vẽ Tag Huy Hiệu Nổi: [Icon] Tên tiếng Việt · Khoảng cách · Giờ đồng hồ
    const badgeText = `${det.icon || '📦'} ${det.vietnameseName} · ${distM}m (${clockHour}h)`;
    ctx.font = 'bold 12px "Be Vietnam Pro", sans-serif';
    const textMetrics = ctx.measureText(badgeText);
    const badgeW = textMetrics.width + 16;
    const badgeH = 22;
    const badgeY = Math.max(4, by - badgeH - 4);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.rect(bx, badgeY, badgeW, badgeH);
    ctx.fill();

    ctx.strokeStyle = themeColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(badgeText, bx + 8, badgeY + 15);

    ctx.restore();
  });

  // 5. Nếu có Đồ vật người khiếm thị đang tìm kiếm -> Vẽ Vector Mũi Tên Hướng Dẫn Lấy Đồ
  const actionTextEl = hasDoc ? document.getElementById('blindPickUpActionText') : null;
  if (targetObjDetected) {
    const { det, distM, deg, clockHour, box } = targetObjDetected;
    const targetX = box.centerX * w;
    const targetY = box.centerY * h;
    const handStartX = w / 2;
    const handStartY = h - 15;

    ctx.save();
    // Vẽ đường dẫn từ tay người dùng (đáy màn hình) tới vật thể
    ctx.beginPath();
    ctx.moveTo(handStartX, handStartY);
    ctx.lineTo(targetX, targetY);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.shadowColor = '#F59E0B';
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.setLineDash([]);

    // Vẽ đầu mũi tên chỉ hướng
    const angle = Math.atan2(targetY - handStartY, targetX - handStartX);
    const arrowLen = 14;
    ctx.beginPath();
    ctx.moveTo(targetX, targetY);
    ctx.lineTo(targetX - arrowLen * Math.cos(angle - Math.PI / 6), targetY - arrowLen * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(targetX, targetY);
    ctx.lineTo(targetX - arrowLen * Math.cos(angle + Math.PI / 6), targetY - arrowLen * Math.sin(angle + Math.PI / 6));
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Điểm xuất phát của bàn tay
    ctx.beginPath();
    ctx.arc(handStartX, handStartY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.restore();

    // Cập nhật thông điệp hành động lấy đồ
    const sideText = deg < -8 ? 'sang bên trái' : (deg > 8 ? 'sang bên phải' : 'thẳng phía trước');
    const actionMsg = `🎯 Hướng dẫn lấy đồ: Đưa tay ${sideText} (${clockHour} giờ), tiến về phía trước ${distM}m để cầm ${det.vietnameseName}!`;
    if (actionTextEl) actionTextEl.textContent = actionMsg;
  } else if (actionTextEl) {
    actionTextEl.textContent = '🎯 Hướng dẫn lấy đồ: Đưa tay theo hướng viền sáng để cầm đồ vật';
  }

  // Cập nhật nhãn vật thể gần nhất ở đáy HUD
  const nearestLabelEl = hasDoc ? document.getElementById('blindNearestObjectLabel') : null;
  if (nearestLabelEl && closestObj) {
    nearestLabelEl.textContent = `Gần nhất: ${closestObj.icon} ${closestObj.name} (${closestObj.dist}m)`;
  }
}
