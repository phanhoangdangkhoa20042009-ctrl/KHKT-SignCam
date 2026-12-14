/**
 * Chức năng duy nhất: Vẽ màn hình Radar Không Gian 180° lên Canvas 2D (vòm radar, vòng cự ly 1m–4m, tia phương vị, tia quét sweep, điểm chướng ngại vật màu theo mức nguy hiểm và nhãn chế độ mô phỏng).
 * Đầu vào: Phần tử `canvas` 2D và trạng thái hiện tại (`isNight`, `sweepAngle`, `radarObstacles`, `isSimulated`).
 * Đầu ra: Khung hình HUD Radar 180° được kết xuất trực tiếp lên ngữ cảnh 2D của `canvas`.
 * Phụ thuộc: API Canvas 2D (`canvas.getContext('2d')`) và kiểm tra theme sáng `document.body.classList`.
 */

export function renderBlindRadarHud(canvas, { isNight = false, sweepAngle = 0, radarObstacles = [], isSimulated = false } = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const isBrightTheme =
    typeof document !== 'undefined' &&
    Boolean(document.body && document.body.classList && document.body.classList.contains('theme-bright')) &&
    !isNight;

  // Màu sắc thích ứng theo chế độ
  const radarColor = isNight ? '#10B981' : (isBrightTheme ? '#0EA5E9' : '#22D3EE');
  const bgTint = isNight
    ? 'rgba(6, 78, 59, 0.25)'
    : (isBrightTheme ? 'rgba(241, 245, 249, 0.75)' : 'rgba(15, 23, 42, 0.5)');
  const gridLineColor = isNight
    ? 'rgba(16, 185, 129, 0.28)'
    : (isBrightTheme ? 'rgba(148, 163, 184, 0.35)' : 'rgba(34, 211, 238, 0.2)');
  const textColor = isNight
    ? 'rgba(16, 185, 129, 0.85)'
    : (isBrightTheme ? '#475569' : 'rgba(255, 255, 255, 0.6)');

  const cx = w / 2;
  const cy = h - 18;
  const maxRadius = Math.min(w * 0.48, h - 28);

  // 1. Vòm Radar nền
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, maxRadius, 0, Math.PI, true);
  ctx.fillStyle = bgTint;
  ctx.fill();

  // 2. Các vòng tròn đồng mức khoảng cách (1m, 2m, 3m, 4m)
  const rings = [0.25, 0.5, 0.75, 1.0];
  const distances = ['1m', '2m', '3m', '4m'];

  rings.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius * r, 0, Math.PI, true);
    ctx.lineWidth = 1;
    ctx.strokeStyle = gridLineColor;
    ctx.stroke();

    // Nhãn khoảng cách
    ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = textColor;
    ctx.fillText(distances[idx], cx + maxRadius * r - 20, cy - 4);
  });

  // 3. Các tia quét phương vị (-45°, 0° chính diện, +45°)
  const angles = [-Math.PI * 0.75, -Math.PI * 0.5, -Math.PI * 0.25];
  angles.forEach((ang) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * maxRadius, cy + Math.sin(ang) * maxRadius);
    ctx.strokeStyle = isBrightTheme ? 'rgba(148, 163, 184, 0.4)' : 'rgba(255, 255, 255, 0.15)';
    ctx.setLineDash([3, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  // Nhãn khu vực
  ctx.font = '700 10px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = textColor;
  ctx.fillText('TRÁI (30°)', cx - maxRadius * 0.75, cy - maxRadius * 0.4);
  ctx.fillText('CHÍNH DIỆN', cx - 28, cy - maxRadius * 0.88);
  ctx.fillText('PHẢI (30°)', cx + maxRadius * 0.45, cy - maxRadius * 0.4);

  // 4. Tia quét Radar Sweep Line
  const sweepLineAngle = -Math.PI + (sweepAngle % Math.PI);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweepLineAngle) * maxRadius, cy + Math.sin(sweepLineAngle) * maxRadius);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = radarColor;
  ctx.shadowColor = radarColor;
  ctx.shadowBlur = isBrightTheme ? 6 : 10;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Vạt sáng nan quạt theo sau tia quét
  const sweepGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxRadius);
  sweepGrad.addColorStop(0, 'transparent');
  sweepGrad.addColorStop(
    1,
    isNight ? 'rgba(16, 185, 129, 0.18)' : (isBrightTheme ? 'rgba(14, 165, 233, 0.15)' : 'rgba(34, 211, 238, 0.15)')
  );
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, maxRadius, sweepLineAngle - 0.35, sweepLineAngle, false);
  ctx.closePath();
  ctx.fillStyle = sweepGrad;
  ctx.fill();

  // 5. Vẽ các điểm chướng ngại vật (Obstacle Blips) kèm biểu tượng
  (radarObstacles || []).forEach((obs) => {
    const radDist = (obs.distanceMeters / 4.5) * maxRadius;
    const radAngle = -Math.PI / 2 + (obs.angle * Math.PI / 180);

    const ox = cx + Math.cos(radAngle) * radDist;
    const oy = cy + Math.sin(radAngle) * radDist;

    let blipColor = '#10B981'; // Xanh an toàn
    if (obs.distanceMeters < 1.1) blipColor = '#EF4444'; // Đỏ nguy hiểm
    else if (obs.distanceMeters < 2.6) blipColor = '#F59E0B'; // Vàng chú ý

    // Vòng tròn phát xung cảnh báo
    ctx.beginPath();
    ctx.arc(ox, oy, 7, 0, Math.PI * 2);
    ctx.fillStyle = blipColor;
    ctx.shadowColor = blipColor;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Tâm điểm trắng
    ctx.beginPath();
    ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Icon và nhãn vật cản
    ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = isBrightTheme ? '#0F172A' : '#F1F5F9';
    const icon = obs.icon || '⚠️';
    ctx.fillText(`${icon} ${obs.type} (${obs.distanceMeters}m)`, ox + 9, oy - 2);
  });

  // 6. Điểm vị trí người dùng ở gốc tâm
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = radarColor;
  ctx.lineWidth = 2.5;
  ctx.fill();
  ctx.stroke();

  if (isSimulated) {
    ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = '#F59E0B';
    ctx.fillText('MÔ PHỎNG — CHƯA CÓ DỮ LIỆU THẬT', cx - 120, 20);
  }

  ctx.restore();
}
