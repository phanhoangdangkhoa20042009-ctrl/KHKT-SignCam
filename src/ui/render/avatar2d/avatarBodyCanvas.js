/**
 * 2D Avatar Canvas Body, Background Grid, Motion Trajectory & Hint Banner Drawing
 * Extracted from src/ui/render/signAvatar.js (façade-preserving split).
 */

export function drawBackgroundGrid(ctx, w, h) {
  if (!ctx) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 20; x < w; x += 30) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 20; y < h; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Vẽ đầu và thân hình dày dặn, có da thịt (Volumetric Fleshy Humanoid Companion)
 */
export function drawBody(ctx, cx, cy, scaleFactor = 1.0) {
  if (!ctx) return;
  ctx.save();

  // 1. CỔ DÀY DẶN (Warm Flesh Neck)
  ctx.beginPath();
  ctx.roundRect(cx - 16 * scaleFactor, cy - 44 * scaleFactor, 32 * scaleFactor, 22 * scaleFactor, 8 * scaleFactor);
  const neckGrad = ctx.createLinearGradient(cx - 16, cy - 44, cx + 16, cy - 22);
  neckGrad.addColorStop(0, '#FDBA74');
  neckGrad.addColorStop(1, '#FED7AA');
  ctx.fillStyle = neckGrad;
  ctx.fill();
  ctx.lineWidth = 2 * scaleFactor;
  ctx.strokeStyle = '#EA580C';
  ctx.stroke();

  // 2. THÂN HÌNH ÁO HOODIE DÀY DẶN (Cozy Volumetric Indigo Hoodie)
  ctx.beginPath();
  ctx.roundRect(cx - 56 * scaleFactor, cy - 28 * scaleFactor, 112 * scaleFactor, 105 * scaleFactor, 24 * scaleFactor);
  const bodyGrad = ctx.createLinearGradient(
    cx - 56 * scaleFactor,
    cy - 28 * scaleFactor,
    cx + 56 * scaleFactor,
    cy + 77 * scaleFactor
  );
  bodyGrad.addColorStop(0, '#4338CA'); // Indigo ấm áp
  bodyGrad.addColorStop(0.5, '#3730A3');
  bodyGrad.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2.5 * scaleFactor;
  ctx.strokeStyle = '#6366F1';
  ctx.stroke();

  // Cổ áo hoodie dày dặn (Hoodie Collar Fold)
  ctx.beginPath();
  ctx.ellipse(cx, cy - 26 * scaleFactor, 28 * scaleFactor, 12 * scaleFactor, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#312E81';
  ctx.fill();
  ctx.lineWidth = 2 * scaleFactor;
  ctx.strokeStyle = '#818CF8';
  ctx.stroke();

  // Dây rút áo hoodie (White Drawstrings with Beads)
  ctx.strokeStyle = '#F1F5F9';
  ctx.lineWidth = 2.5 * scaleFactor;
  ctx.beginPath();
  ctx.moveTo(cx - 10 * scaleFactor, cy - 20 * scaleFactor);
  ctx.quadraticCurveTo(cx - 14 * scaleFactor, cy + 2 * scaleFactor, cx - 11 * scaleFactor, cy + 18 * scaleFactor);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + 10 * scaleFactor, cy - 20 * scaleFactor);
  ctx.quadraticCurveTo(cx + 14 * scaleFactor, cy + 2 * scaleFactor, cx + 11 * scaleFactor, cy + 18 * scaleFactor);
  ctx.stroke();

  // Hạt dây rút
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.arc(cx - 11 * scaleFactor, cy + 19 * scaleFactor, 3.5 * scaleFactor, 0, Math.PI * 2);
  ctx.arc(cx + 11 * scaleFactor, cy + 19 * scaleFactor, 3.5 * scaleFactor, 0, Math.PI * 2);
  ctx.fill();

  // Huy hiệu trái tim / bàn tay SignCam trên ngực áo
  ctx.beginPath();
  ctx.arc(cx - 26 * scaleFactor, cy + 6 * scaleFactor, 9 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#38BDF8';
  ctx.shadowColor = '#38BDF8';
  ctx.shadowBlur = 8;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  // Khớp vai tròn dày dặn (Broad Rounded Shoulders)
  ctx.beginPath();
  ctx.arc(cx - 52 * scaleFactor, cy - 8 * scaleFactor, 16 * scaleFactor, 0, Math.PI * 2);
  ctx.arc(cx + 52 * scaleFactor, cy - 8 * scaleFactor, 16 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#4F46E5';
  ctx.fill();
  ctx.lineWidth = 2 * scaleFactor;
  ctx.strokeStyle = '#818CF8';
  ctx.stroke();

  // 3. ĐẦU VÀ KHUÔN MẶT CÓ DA THỊT (Fleshy Expressive Head & Face)
  // Tóc / mũ phong cách hiện đại
  ctx.beginPath();
  ctx.arc(cx, cy - 78 * scaleFactor, 36 * scaleFactor, Math.PI * 0.8, Math.PI * 2.2);
  ctx.fillStyle = '#1E293B';
  ctx.fill();

  // Khuôn mặt bầu bĩnh, mềm mại (Soft Peach Face)
  ctx.beginPath();
  ctx.arc(cx, cy - 72 * scaleFactor, 33 * scaleFactor, 0, Math.PI * 2);
  const faceGrad = ctx.createRadialGradient(
    cx - 6 * scaleFactor, cy - 80 * scaleFactor, 4 * scaleFactor,
    cx, cy - 72 * scaleFactor, 33 * scaleFactor
  );
  faceGrad.addColorStop(0, '#FFF7ED'); // Ánh sáng ấm
  faceGrad.addColorStop(0.5, '#FED7AA'); // Da hồng tự nhiên
  faceGrad.addColorStop(1, '#FDBA74'); // Đổ bóng nhẹ
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.lineWidth = 2.5 * scaleFactor;
  ctx.strokeStyle = '#EA580C';
  ctx.stroke();

  // Tai hai bên mũm mĩm
  ctx.beginPath();
  ctx.arc(cx - 33 * scaleFactor, cy - 72 * scaleFactor, 7 * scaleFactor, 0, Math.PI * 2);
  ctx.arc(cx + 33 * scaleFactor, cy - 72 * scaleFactor, 7 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#FED7AA';
  ctx.fill();
  ctx.lineWidth = 2 * scaleFactor;
  ctx.strokeStyle = '#EA580C';
  ctx.stroke();

  // Má hồng phấn (Soft Rosy Blush Chunks)
  ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx - 18 * scaleFactor, cy - 65 * scaleFactor, 8 * scaleFactor, 4.5 * scaleFactor, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 18 * scaleFactor, cy - 65 * scaleFactor, 8 * scaleFactor, 4.5 * scaleFactor, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lông mày biểu cảm (Expressive Arched Eyebrows)
  ctx.strokeStyle = '#431407';
  ctx.lineWidth = 2.2 * scaleFactor;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 20 * scaleFactor, cy - 84 * scaleFactor);
  ctx.quadraticCurveTo(cx - 13 * scaleFactor, cy - 88 * scaleFactor, cx - 6 * scaleFactor, cy - 84 * scaleFactor);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + 6 * scaleFactor, cy - 84 * scaleFactor);
  ctx.quadraticCurveTo(cx + 13 * scaleFactor, cy - 88 * scaleFactor, cx + 20 * scaleFactor, cy - 84 * scaleFactor);
  ctx.stroke();

  // Đôi mắt to tròn long lanh có hồn (Big Sparkling Anime Eyes)
  const eyeY = cy - 74 * scaleFactor;

  // Tròng mắt trái
  ctx.beginPath();
  ctx.ellipse(cx - 12 * scaleFactor, eyeY, 6.5 * scaleFactor, 8.5 * scaleFactor, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  // Mống mắt màu biển sâu
  ctx.beginPath();
  ctx.arc(cx - 12 * scaleFactor, eyeY + 2 * scaleFactor, 4.5 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#2563EB';
  ctx.fill();
  // Điểm phản chiếu ánh sáng (Twinkle stars)
  ctx.beginPath();
  ctx.arc(cx - 14 * scaleFactor, eyeY - 2 * scaleFactor, 2.5 * scaleFactor, 0, Math.PI * 2);
  ctx.arc(cx - 10 * scaleFactor, eyeY + 4 * scaleFactor, 1.2 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Tròng mắt phải
  ctx.beginPath();
  ctx.ellipse(cx + 12 * scaleFactor, eyeY, 6.5 * scaleFactor, 8.5 * scaleFactor, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 12 * scaleFactor, eyeY + 2 * scaleFactor, 4.5 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#2563EB';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 10 * scaleFactor, eyeY - 2 * scaleFactor, 2.5 * scaleFactor, 0, Math.PI * 2);
  ctx.arc(cx + 14 * scaleFactor, eyeY + 4 * scaleFactor, 1.2 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Chóp mũi nhỏ nhắn đáng yêu
  ctx.beginPath();
  ctx.arc(cx, cy - 67 * scaleFactor, 2 * scaleFactor, 0, Math.PI * 2);
  ctx.fillStyle = '#F97316';
  ctx.fill();

  // Nụ cười rạng rỡ, thân thiện (Warm Smiling Mouth)
  ctx.beginPath();
  ctx.arc(cx, cy - 58 * scaleFactor, 8.5 * scaleFactor, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.fillStyle = '#BE123C';
  ctx.fill();
  ctx.lineWidth = 2 * scaleFactor;
  ctx.strokeStyle = '#881337';
  ctx.stroke();

  // Răng trắng nhỏ khi cười
  ctx.beginPath();
  ctx.arc(cx, cy - 58 * scaleFactor, 5 * scaleFactor, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.restore();
}

export function drawMotionArrow(ctx, frames, cx, cy, w, h) {
  if (!ctx || !Array.isArray(frames) || frames.length === 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 5]);

  ctx.beginPath();
  frames.forEach((f, idx) => {
    const rx = cx + (f.rHand.x * w * 0.48);
    const ry = cy + (f.rHand.y * h * 0.48);
    if (idx === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawHintBanner(ctx, hintText, w, h) {
  if (!ctx) return;
  ctx.save();
  ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
  const textWidth = ctx.measureText(hintText).width;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.roundRect((w - textWidth - 28) / 2, h - 28, textWidth + 28, 24, 12);
  ctx.fill();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#38BDF8';
  ctx.textAlign = 'center';
  ctx.fillText(hintText, w / 2, h - 12);
  ctx.restore();
}
