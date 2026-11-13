/**
 * Skeleton Renderer: Kết xuất đồ họa theo dõi Khung xương Bàn tay, Ngón tay & Cánh tay
 * Phong cách Cyberpunk HUD / Edge Vision Neon:
 * - 21 mốc bàn tay với hiệu ứng phát sáng (Neon Glow) và vòng hào quang đầu ngón tay
 * - Lưới diện tích lòng bàn tay (Palm Surface Mesh) trực quan
 * - Theo dõi cánh tay:
 *   + Góc nhìn POV: Cẳng tay ảo (Virtual Forearm Radius & Ulna) ngoại suy từ trục cổ tay
 *   + Góc nhìn Observer: Khung xương vai - khuỷu tay - cổ tay từ PoseLandmarker
 * - Khung ngắm HUD (Bounding Brackets) và nhãn hiển thị trạng thái tracking thời gian thực
 * - Vệt sáng chuyển động (Motion Comet Trail) theo quỹ đạo đầu ngón tay
 */

const HAND_CONNECTIONS = [
  // Ngón cái
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Ngón trỏ
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Ngón giữa
  [0, 9], [9, 10], [10, 11], [11, 12],
  // Ngón áp út
  [0, 13], [13, 14], [14, 15], [15, 16],
  // Ngón út
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Khung lòng bàn tay
  [5, 9], [9, 13], [13, 17], [0, 5], [0, 17]
];

const FINGERTIP_INDICES = [4, 8, 12, 16, 20];

export class SkeletonRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.trailPoints = [];
    this.maxTrail = 20;
    this.pulsePhase = 0;
  }

  resize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  render({ leftHand, rightHand, pose, viewMode = 'pov', isMirrored = false, isLocked = false, noiseHands = [] }) {
    this.clear();
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    this.pulsePhase = (this.pulsePhase + 0.08) % (Math.PI * 2);

    // 1. Vẽ khung xương cánh tay góc nhìn Observer (vai -> khuỷu -> cổ tay)
    let hasDrawnPoseArm = false;
    if (pose && pose.length >= 17) {
      hasDrawnPoseArm = this._drawPoseSkeleton(pose, w, h, isMirrored);
    }

    // 2. Vẽ bàn tay trái & cẳng tay
    if (leftHand && leftHand.length >= 21) {
      this._drawHandWithArm(leftHand, {
        color: '#00F2FE',
        glowColor: 'rgba(0, 242, 254, 0.8)',
        sideLabel: 'TAY TRÁI (LEFT)',
        w, h,
        isMirrored,
        drawVirtualArm: !hasDrawnPoseArm
      });
    }

    // 3. Vẽ bàn tay phải & cẳng tay
    if (rightHand && rightHand.length >= 21) {
      this._drawHandWithArm(rightHand, {
        color: '#C084FC',
        glowColor: 'rgba(192, 132, 252, 0.8)',
        sideLabel: 'TAY PHẢI (RIGHT)',
        w, h,
        isMirrored,
        drawVirtualArm: !hasDrawnPoseArm
      });
    }

    // 4. Vẽ vệt sáng chuyển động ngón tay (Motion trail)
    const activeLead = rightHand ? rightHand[8] : (leftHand ? leftHand[8] : null);
    if (activeLead) {
      const px = isMirrored ? (1 - activeLead.x) * w : activeLead.x * w;
      const py = activeLead.y * h;
      this.trailPoints.push({ x: px, y: py, color: rightHand ? '#C084FC' : '#00F2FE' });
      if (this.trailPoints.length > this.maxTrail) this.trailPoints.shift();
      this._drawMotionTrail();
    } else {
      this.trailPoints = [];
    }

    // 5. Vẽ chỉ báo Target Lock & Lọc nhiễu đa người (Anti-Crowd Interference)
    if (isLocked && (leftHand || rightHand)) {
      ctx.save();
      ctx.font = 'bold 11px "Be Vietnam Pro", sans-serif';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.9)';
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = 8;
      ctx.fillText('🎯 TARGET LOCK: Khóa 1 Người Chính Diện (Lọc Nhiễu)', 16, 26);
      ctx.restore();
    }

    // 6. Vẽ cảnh báo mờ các bàn tay ngoại vi (Bystanders) nếu có
    if (noiseHands && noiseHands.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      noiseHands.forEach(nh => {
        if (nh.stats) {
          const bx = isMirrored ? (1 - nh.stats.maxX) * w : nh.stats.minX * w;
          const by = nh.stats.minY * h;
          const bw = nh.stats.width * w;
          const bh = nh.stats.height * h;
          ctx.strokeRect(bx, by, bw, bh);
          ctx.font = '10px sans-serif';
          ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
          ctx.fillText('Ngoại vi (Lọc bỏ)', bx + 4, by + 12);
        }
      });
      ctx.restore();
    }
  }

  _drawHandWithArm(points, { color, glowColor, sideLabel, w, h, isMirrored, drawVirtualArm = true }) {
    const ctx = this.ctx;

    const toPx = (pt) => ({
      x: isMirrored ? (1 - pt.x) * w : pt.x * w,
      y: pt.y * h
    });

    const wrist = toPx(points[0]);
    const mcp9 = toPx(points[9]);
    const palmRadius = Math.hypot(wrist.x - mcp9.x, wrist.y - mcp9.y) || 50;

    // A. VẼ CẲNG TAY ẢO (VIRTUAL FOREARM & ELBOW) CHO GÓC NHÌN POV
    if (drawVirtualArm) {
      this._drawVirtualForearm(wrist, mcp9, palmRadius, color, glowColor);
    }

    // B. VẼ MẶT LÒNG BÀN TAY (PALM MESH)
    ctx.save();
    ctx.fillStyle = color === '#00F2FE' ? 'rgba(0, 242, 254, 0.08)' : 'rgba(192, 132, 252, 0.08)';
    ctx.beginPath();
    const palmIndices = [0, 5, 9, 13, 17];
    palmIndices.forEach((idx, i) => {
      const pt = toPx(points[idx]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // C. VẼ CÁC XƯƠNG NGÓN TAY (BONES)
    ctx.save();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = color;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();

    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = toPx(points[a]);
      const p2 = toPx(points[b]);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();
    ctx.restore();

    // D. VẼ CÁC KHỚP NGÓN TAY VÀ HÀO QUANG ĐẦU NGÓN TAY
    const pulseScale = 1.0 + 0.25 * Math.sin(this.pulsePhase);

    for (let i = 0; i < points.length; i++) {
      const p = toPx(points[i]);
      const isTip = FINGERTIP_INDICES.includes(i);
      const isWrist = (i === 0);

      ctx.save();
      if (isTip) {
        // Vòng hào quang phát sáng ở đầu 5 ngón tay
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.5 * pulseScale, 0, Math.PI * 2);
        ctx.fillStyle = glowColor;
        ctx.globalAlpha = 0.35;
        ctx.fill();

        // Điểm đầu ngón
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = 1.0;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (isWrist) {
        // Vòng tròn lớn tại khớp cổ tay
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.stroke();
      } else {
        // Các khớp ngón giữa
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#070B14';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    // E. KHUNG NGẮM HUD VÀ THẺ TRẠNG THÁI TRACKING
    this._drawHandHud(points, toPx, sideLabel, color, glowColor);
  }

  _drawVirtualForearm(wrist, mcp9, palmRadius, color, glowColor) {
    const ctx = this.ctx;
    // Vector ngược từ MCP9 tới Wrist, chỉ về cẳng tay / khuỷu tay
    const dx = wrist.x - mcp9.x;
    const dy = wrist.y - mcp9.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    // Chiều dài cẳng tay ước lượng = 2.6 x chiều dài bàn tay
    const armLength = palmRadius * 2.6;
    const elbow = {
      x: wrist.x + ux * armLength,
      y: wrist.y + uy * armLength
    };

    // Vector pháp tuyến ngang để vẽ xương kép (Radius & Ulna)
    const perpX = -uy * 14;
    const perpY = ux * 14;

    ctx.save();
    // 1. Đường phát sáng kép cẳng tay
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 10;
    ctx.setLineDash([6, 4]);

    ctx.beginPath();
    ctx.moveTo(wrist.x + perpX * 0.5, wrist.y + perpY * 0.5);
    ctx.lineTo(elbow.x + perpX * 0.9, elbow.y + perpY * 0.9);
    ctx.moveTo(wrist.x - perpX * 0.5, wrist.y - perpY * 0.5);
    ctx.lineTo(elbow.x - perpX * 0.9, elbow.y - perpY * 0.9);
    ctx.stroke();

    // 2. Khớp khuỷu tay ảo (Elbow anchor)
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(elbow.x, elbow.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = glowColor;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Vòng đai cổ tay (Wrist band ring)
    ctx.beginPath();
    ctx.moveTo(wrist.x - perpX * 0.8, wrist.y - perpY * 0.8);
    ctx.lineTo(wrist.x + perpX * 0.8, wrist.y + perpY * 0.8);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.restore();
  }

  _drawHandHud(points, toPx, sideLabel, color, glowColor) {
    const ctx = this.ctx;

    // Tìm bounding box bao quanh bàn tay
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pt of points) {
      const p = toPx(pt);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const pad = 16;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    const cornerSize = 12;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 6;

    // Góc trên - trái
    ctx.beginPath();
    ctx.moveTo(minX, minY + cornerSize);
    ctx.lineTo(minX, minY);
    ctx.lineTo(minX + cornerSize, minY);
    ctx.stroke();

    // Góc trên - phải
    ctx.beginPath();
    ctx.moveTo(maxX - cornerSize, minY);
    ctx.lineTo(maxX, minY);
    ctx.lineTo(maxX, minY + cornerSize);
    ctx.stroke();

    // Góc dưới - trái
    ctx.beginPath();
    ctx.moveTo(minX, maxY - cornerSize);
    ctx.lineTo(minX, maxY);
    ctx.lineTo(minX + cornerSize, maxY);
    ctx.stroke();

    // Góc dưới - phải
    ctx.beginPath();
    ctx.moveTo(maxX - cornerSize, maxY);
    ctx.lineTo(maxX, maxY);
    ctx.lineTo(maxX, maxY - cornerSize);
    ctx.stroke();

    // Thẻ nhãn HUD góc trên
    ctx.font = '700 10px "Inter", "Segoe UI", sans-serif';
    const tagText = `${sideLabel} · 60 FPS`;
    const textWidth = ctx.measureText(tagText).width;

    ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
    ctx.fillRect(minX, minY - 20, textWidth + 14, 18);
    ctx.strokeStyle = color;
    ctx.strokeRect(minX, minY - 20, textWidth + 14, 18);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(tagText, minX + 7, minY - 7);

    ctx.restore();
  }

  _drawPoseSkeleton(pose, w, h, isMirrored) {
    const ctx = this.ctx;
    const toPx = (pt) => ({
      x: isMirrored ? (1 - pt.x) * w : pt.x * w,
      y: pt.y * h
    });

    // Các cặp vai - khuỷu - cổ tay (11-13-15: Cánh tay trái, 12-14-16: Cánh tay phải)
    const armSegments = [
      { a: 11, b: 13, name: 'Bắp tay trái' },
      { a: 13, b: 15, name: 'Cẳng tay trái' },
      { a: 12, b: 14, name: 'Bắp tay phải' },
      { a: 14, b: 16, name: 'Cẳng tay phải' },
      { a: 11, b: 12, name: 'Hai vai' }
    ];

    let drawnCount = 0;
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#38BDF8';
    ctx.shadowColor = 'rgba(56, 189, 248, 0.8)';
    ctx.shadowBlur = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();

    for (const { a, b } of armSegments) {
      const pa = pose[a], pb = pose[b];
      if (pa && pb && (pa.visibility === undefined || pa.visibility > 0.25) && (pb.visibility === undefined || pb.visibility > 0.25)) {
        const p1 = toPx(pa);
        const p2 = toPx(pb);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        drawnCount++;
      }
    }
    ctx.stroke();

    // Khớp vai và khuỷu tay
    const joints = [11, 12, 13, 14];
    for (const j of joints) {
      const p = pose[j];
      if (p && (p.visibility === undefined || p.visibility > 0.25)) {
        const pt = toPx(p);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    ctx.restore();
    return drawnCount >= 3;
  }

  _drawMotionTrail() {
    if (this.trailPoints.length < 2) return;
    const ctx = this.ctx;
    ctx.save();

    for (let i = 1; i < this.trailPoints.length; i++) {
      const prev = this.trailPoints[i - 1];
      const curr = this.trailPoints[i];
      const progress = i / this.trailPoints.length;

      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.strokeStyle = curr.color || '#00F2FE';
      ctx.globalAlpha = progress * 0.6;
      ctx.lineWidth = progress * 5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }
}
