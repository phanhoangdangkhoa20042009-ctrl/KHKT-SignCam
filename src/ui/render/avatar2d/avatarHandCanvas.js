/**
 * 2D Avatar Canvas Arm, Palm & 5-Finger Volumetric Drawing
 * Extracted from src/ui/render/signAvatar.js (façade-preserving split).
 */

import { HandShapes } from '../../../data/signLibrary.js';

/**
 * Vẽ ngón tay dày dặn, da thịt hồng hào tự nhiên, có móng tay và ngấn khớp
 */
export function drawFleshyFinger(ctx, rootX, rootY, fingerAngle, length, type, accentColor) {
  if (!ctx) return;
  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.rotate(fingerAngle);

  const seg1 = length * 0.55;
  const seg2 = length * 0.45;

  // Đốt 1: Dày dặn 11px
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -seg1);
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#EA580C'; // Viền da
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.lineWidth = 8.5;
  ctx.strokeStyle = '#FED7AA'; // Thịt peach
  ctx.stroke();

  // Khớp ngón tay (Knuckle crease)
  ctx.beginPath();
  ctx.arc(0, -seg1, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FDBA74';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#EA580C';
  ctx.stroke();

  // Đốt 2 & Đầu ngón tay tròn đầy: Dày dặn 9.5px
  ctx.beginPath();
  ctx.moveTo(0, -seg1);
  ctx.lineTo(0, -(seg1 + seg2));
  ctx.lineWidth = 9.5;
  ctx.strokeStyle = '#EA580C';
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.lineWidth = 7.5;
  ctx.strokeStyle = '#FED7AA';
  ctx.stroke();

  // Móng tay nhỏ nhắn hồng nhạt
  ctx.beginPath();
  ctx.ellipse(0, -(seg1 + seg2) + 2, 2.5, 3.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FECDD3';
  ctx.fill();

  ctx.restore();
}

/**
 * Vẽ ngón tay gập tròn dày dặn (Curled Fleshy Knuckle)
 */
export function drawCurledFleshyFinger(ctx, rootX, rootY, radius) {
  if (!ctx) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(rootX, rootY, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FED7AA';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#EA580C';
  ctx.stroke();

  // Nếp gấp đốt ngón tay khi cuộn
  ctx.beginPath();
  ctx.arc(rootX, rootY, radius * 0.6, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.strokeStyle = '#FDBA74';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

/**
 * Bộ render 5 ngón tay dày dặn, da thịt ấm áp, khớp rõ nét
 */
export function drawDetailedHand(ctx, hx, hy, shape, angle, isRightHand, accentColor) {
  if (!ctx) return;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(angle);

  const scale = isRightHand ? 1 : -1;
  ctx.scale(scale, 1);

  // 1. Lòng bàn tay da thịt đầy đặn (Fleshy Palm: 36px x 42px)
  ctx.beginPath();
  ctx.roundRect(-18, -20, 36, 42, 12);
  const palmGrad = ctx.createLinearGradient(-18, -20, 18, 22);
  palmGrad.addColorStop(0, '#FFF7ED');
  palmGrad.addColorStop(0.5, '#FED7AA');
  palmGrad.addColorStop(1, '#FDBA74');
  ctx.fillStyle = palmGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#EA580C';
  ctx.stroke();

  // Đường chỉ tay mềm mại
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.quadraticCurveTo(-2, -2, 10, -6);
  ctx.strokeStyle = 'rgba(234, 88, 12, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 2. Vẽ 5 ngón tay dày dặn theo tư thế
  switch (shape) {
    case HandShapes.OPEN:
    case HandShapes.WAVE:
      // Xòe cả 5 ngón tay mũm mĩm, rõ ràng
      drawFleshyFinger(ctx, -14, -6, -0.62, 24, 'thumb', accentColor);
      drawFleshyFinger(ctx, -8, -20, -0.22, 30, 'index', accentColor);
      drawFleshyFinger(ctx, 0, -22, 0.0, 33, 'middle', accentColor);
      drawFleshyFinger(ctx, 8, -20, 0.20, 28, 'ring', accentColor);
      drawFleshyFinger(ctx, 15, -16, 0.42, 24, 'pinky', accentColor);
      break;

    case HandShapes.THUMB_UP:
      // Ngón cái giơ cao, 4 ngón gập lại
      drawFleshyFinger(ctx, -13, -8, -1.25, 32, 'thumb', '#16A34A');
      drawCurledFleshyFinger(ctx, -6, -14, 12);
      drawCurledFleshyFinger(ctx, 0, -14, 12);
      drawCurledFleshyFinger(ctx, 6, -14, 12);
      drawCurledFleshyFinger(ctx, 13, -12, 11);
      break;

    case HandShapes.OK:
      // Chạm đầu ngón cái và ngón trỏ thành vòng tròn
      ctx.beginPath();
      ctx.arc(-8, -14, 11, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 215, 170, 0.9)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#16A34A';
      ctx.stroke();

      drawFleshyFinger(ctx, 1, -22, 0.05, 32, 'middle', accentColor);
      drawFleshyFinger(ctx, 8, -20, 0.22, 28, 'ring', accentColor);
      drawFleshyFinger(ctx, 15, -16, 0.40, 24, 'pinky', accentColor);
      break;

    case HandShapes.PEACE:
      // Chữ V chiến thắng: Ngón trỏ và giữa giơ cao
      drawCurledFleshyFinger(ctx, -10, -6, 11);
      drawFleshyFinger(ctx, -6, -20, -0.28, 31, 'index', '#38BDF8');
      drawFleshyFinger(ctx, 6, -20, 0.28, 31, 'middle', '#38BDF8');
      drawCurledFleshyFinger(ctx, 8, -14, 11);
      drawCurledFleshyFinger(ctx, 14, -12, 10);
      break;

    case HandShapes.ILY:
      // Ký hiệu I-Love-You: Ngón cái, trỏ, út giơ
      drawFleshyFinger(ctx, -14, -6, -0.85, 26, 'thumb', '#F59E0B');
      drawFleshyFinger(ctx, -6, -20, -0.05, 32, 'index', '#F59E0B');
      drawCurledFleshyFinger(ctx, 1, -14, 12);
      drawCurledFleshyFinger(ctx, 7, -14, 12);
      drawFleshyFinger(ctx, 15, -16, 0.25, 27, 'pinky', '#F59E0B');
      break;

    case HandShapes.POINTING:
      // Chỉ ngón trỏ
      drawCurledFleshyFinger(ctx, -10, -6, 11);
      drawFleshyFinger(ctx, -2, -20, 0.0, 34, 'index', '#38BDF8');
      drawCurledFleshyFinger(ctx, 4, -14, 12);
      drawCurledFleshyFinger(ctx, 9, -14, 12);
      drawCurledFleshyFinger(ctx, 14, -12, 11);
      break;

    case HandShapes.CUP:
      // Khum tay hình chữ C
      ctx.beginPath();
      ctx.arc(0, -12, 18, Math.PI * 0.2, Math.PI * 1.6);
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#FED7AA';
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#EA580C';
      ctx.stroke();

      drawFleshyFinger(ctx, -12, -6, -0.3, 20, 'thumb', '#38BDF8');
      break;

    case HandShapes.FLAT:
    case HandShapes.PALM_UP:
      // Khép các ngón phẳng
      drawFleshyFinger(ctx, -12, -8, -0.4, 22, 'thumb', accentColor);
      drawFleshyFinger(ctx, -6, -20, -0.05, 30, 'index', accentColor);
      drawFleshyFinger(ctx, 0, -22, 0.0, 32, 'middle', accentColor);
      drawFleshyFinger(ctx, 6, -20, 0.05, 28, 'ring', accentColor);
      drawFleshyFinger(ctx, 12, -18, 0.1, 24, 'pinky', accentColor);
      break;

    case HandShapes.FIST:
    default:
      // Nắm đấm dày dặn
      drawCurledFleshyFinger(ctx, -10, -6, 12);
      drawCurledFleshyFinger(ctx, -5, -15, 12);
      drawCurledFleshyFinger(ctx, 1, -15, 12);
      drawCurledFleshyFinger(ctx, 7, -15, 12);
      drawCurledFleshyFinger(ctx, 13, -13, 11);
      break;
  }

  ctx.restore();
}

/**
 * Vẽ cánh tay dày dặn, có da thịt mềm mại và tay áo ấm áp
 */
export function drawArm(ctx, shoulderX, shoulderY, handX, handY, color, handShape, wristAngle, isRightHand) {
  if (!ctx) return;
  ctx.save();

  const dx = handX - shoulderX;
  const dy = handY - shoulderY;
  const armLen = Math.hypot(dx, dy);

  const bendSign = isRightHand ? 1 : -1;
  const midX = (shoulderX + handX) / 2;
  const midY = (shoulderY + handY) / 2;
  const elbowOffset = Math.max(18, Math.min(38, 48 - armLen * 0.16));

  const elbowX = midX + (bendSign * elbowOffset);
  const elbowY = midY + 12;

  // 1. CÁNH TAY TRÊN: Tay áo hoodie phồng dày dặn (26px)
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineWidth = 26;
  ctx.strokeStyle = '#4338CA';
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.lineWidth = 20;
  ctx.strokeStyle = '#4F46E5';
  ctx.stroke();

  // Bo chun tay áo (Hoodie Sleeve Cuff)
  ctx.beginPath();
  ctx.arc(elbowX, elbowY, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#312E81';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#818CF8';
  ctx.stroke();

  // 2. CẲNG TAY: Cánh tay da thịt hồng hào tự nhiên (22px)
  ctx.beginPath();
  ctx.moveTo(elbowX, elbowY);
  ctx.lineTo(handX, handY);
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#EA580C'; // Viền da ấm
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.lineWidth = 18;
  ctx.strokeStyle = '#FED7AA'; // Màu da ấm peach
  ctx.stroke();

  // Đánh dấu cổ tay avatar (Wrist marker indicator, chỉ là điểm vẽ canvas, không phải phần cứng)
  ctx.beginPath();
  ctx.arc(handX, handY, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#1E293B';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(handX, handY, 5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  // 3. VẼ BÀN TAY VÀ 5 NGÓN TAY CÓ DA THỊT, MŨM MĨM, RÕ RÀNG
  drawDetailedHand(ctx, handX, handY, handShape, wristAngle, isRightHand, color);

  ctx.restore();
}
