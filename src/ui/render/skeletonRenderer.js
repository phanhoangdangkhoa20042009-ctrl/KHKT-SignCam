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
const PALM_INDICES = [0, 5, 9, 13, 17];
const POSE_ARM_SEGMENTS = [
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 12]
];
const POSE_JOINTS = [11, 12, 13, 14];
const TWO_PI = Math.PI * 2;
const HUD_FONT = '700 10px "Inter", "Segoe UI", sans-serif';
const TARGET_LOCK_FONT = 'bold 11px "Be Vietnam Pro", sans-serif';
const NOISE_HAND_FONT = '10px sans-serif';
const LEFT_HAND_TAG = 'TAY TRÁI (LEFT) · 60 FPS';
const RIGHT_HAND_TAG = 'TAY PHẢI (RIGHT) · 60 FPS';
const EMPTY_DASH = [];
const FOREARM_DASH = [6, 4];
const NOISE_DASH = [3, 3];

export class SkeletonRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.maxTrail = 20;
    this.trailPoints = [];
    // Pre-allocated zero-GC ring buffer for motion trail
    this._trailX = new Float32Array(this.maxTrail);
    this._trailY = new Float32Array(this.maxTrail);
    this._trailColor = new Array(this.maxTrail);
    this._trailHead = 0;
    this._trailCount = 0;
    // Pre-allocated flat [x0, y0, ..., x20, y20] projection buffer (0 per-landmark object allocations)
    this._handPx = new Float32Array(42);
    this._textWidthCache = new Map();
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

  _measureTextWidthCached(text, font) {
    let width = this._textWidthCache.get(text);
    if (width !== undefined) return width;
    this.ctx.font = font;
    width = this.ctx.measureText(text).width;
    if (this._textWidthCache.size >= 64) {
      this._textWidthCache.clear();
    }
    this._textWidthCache.set(text, width);
    return width;
  }

  render({ leftHand, rightHand, pose, viewMode = 'pov', isMirrored = false, isLocked = false, noiseHands = [] }) {
    this.clear();
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    this.pulsePhase = (this.pulsePhase + 0.08) % TWO_PI;

    // Single save/restore wraps the entire frame (1/frame instead of 51/frame); zero shadowBlur GPU stalls
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Vẽ khung xương cánh tay góc nhìn Observer (vai -> khuỷu -> cổ tay)
    let hasDrawnPoseArm = false;
    if (pose && pose.length >= 17) {
      hasDrawnPoseArm = this._drawPoseSkeleton(pose, w, h, isMirrored);
    }

    // 2. Vẽ bàn tay trái & cẳng tay
    if (leftHand && leftHand.length >= 21) {
      this._drawHandWithArm(
        leftHand,
        '#00F2FE',
        'rgba(0, 242, 254, 0.8)',
        'rgba(0, 242, 254, 0.26)',
        'rgba(0, 242, 254, 0.08)',
        LEFT_HAND_TAG,
        w, h,
        isMirrored,
        !hasDrawnPoseArm
      );
    }

    // 3. Vẽ bàn tay phải & cẳng tay
    if (rightHand && rightHand.length >= 21) {
      this._drawHandWithArm(
        rightHand,
        '#C084FC',
        'rgba(192, 132, 252, 0.8)',
        'rgba(192, 132, 252, 0.26)',
        'rgba(192, 132, 252, 0.08)',
        RIGHT_HAND_TAG,
        w, h,
        isMirrored,
        !hasDrawnPoseArm
      );
    }

    // 4. Vẽ vệt sáng chuyển động ngón tay (Motion trail - zero-allocation ring buffer)
    const activeLead = rightHand ? rightHand[8] : (leftHand ? leftHand[8] : null);
    if (activeLead) {
      const px = isMirrored ? (1 - activeLead.x) * w : activeLead.x * w;
      const py = activeLead.y * h;
      this._trailX[this._trailHead] = px;
      this._trailY[this._trailHead] = py;
      this._trailColor[this._trailHead] = rightHand ? '#C084FC' : '#00F2FE';
      this._trailHead = (this._trailHead + 1) % this.maxTrail;
      if (this._trailCount < this.maxTrail) this._trailCount++;
      this._drawMotionTrail();
    } else if (this._trailCount > 0) {
      this._trailCount = 0;
      this._trailHead = 0;
    }

    // 5. Vẽ chỉ báo Target Lock & Lọc nhiễu đa người (Anti-Crowd Interference)
    if (isLocked && (leftHand || rightHand)) {
      ctx.font = TARGET_LOCK_FONT;
      ctx.fillStyle = 'rgba(7, 11, 20, 0.85)';
      ctx.fillText('🎯 TARGET LOCK: Khóa 1 Người Chính Diện (Lọc Nhiễu)', 17, 27);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.95)';
      ctx.fillText('🎯 TARGET LOCK: Khóa 1 Người Chính Diện (Lọc Nhiễu)', 16, 26);
    }

    // 6. Vẽ cảnh báo mờ các bàn tay ngoại vi (Bystanders) nếu có
    if (noiseHands && noiseHands.length > 0) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
      ctx.setLineDash(NOISE_DASH);
      ctx.lineWidth = 1;
      ctx.font = NOISE_HAND_FONT;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
      for (let i = 0; i < noiseHands.length; i++) {
        const stats = noiseHands[i] && noiseHands[i].stats;
        if (stats) {
          const bx = isMirrored ? (1 - stats.maxX) * w : stats.minX * w;
          const by = stats.minY * h;
          const bw = stats.width * w;
          const bh = stats.height * h;
          ctx.strokeRect(bx, by, bw, bh);
          ctx.fillText('Ngoại vi (Lọc bỏ)', bx + 4, by + 12);
        }
      }
      ctx.setLineDash(EMPTY_DASH);
    }

    ctx.restore();
  }

  _drawHandWithArm(points, color, glowColor, glowSoft, palmFill, tagText, w, h, isMirrored, drawVirtualArm = true) {
    const ctx = this.ctx;
    const coords = this._handPx;

    // Project all 21 landmarks once into flat Float32Array and compute HUD bounds simultaneously
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const len = points.length < 21 ? points.length : 21;
    for (let i = 0; i < len; i++) {
      const pt = points[i];
      const px = isMirrored ? (1 - pt.x) * w : pt.x * w;
      const py = pt.y * h;
      const o = i * 2;
      coords[o] = px;
      coords[o + 1] = py;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    const wristX = coords[0];
    const wristY = coords[1];
    const mcp9X = coords[18];
    const mcp9Y = coords[19];
    const palmRadius = Math.hypot(wristX - mcp9X, wristY - mcp9Y) || 50;

    // A. VẼ CẲNG TAY ẢO (VIRTUAL FOREARM & ELBOW) CHO GÓC NHÌN POV
    if (drawVirtualArm) {
      this._drawVirtualForearm(wristX, wristY, mcp9X, mcp9Y, palmRadius, color, glowColor, glowSoft);
    }

    // B. VẼ MẶT LÒNG BÀN TAY (PALM MESH)
    ctx.fillStyle = palmFill;
    ctx.beginPath();
    for (let i = 0; i < PALM_INDICES.length; i++) {
      const o = PALM_INDICES[i] * 2;
      if (i === 0) ctx.moveTo(coords[o], coords[o + 1]);
      else ctx.lineTo(coords[o], coords[o + 1]);
    }
    ctx.closePath();
    ctx.fill();

    // C. VẼ CÁC XƯƠNG NGÓN TAY (BONES) — 2-pass alpha glow instead of heavy GPU shadowBlur
    ctx.beginPath();
    for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
      const conn = HAND_CONNECTIONS[i];
      const o1 = conn[0] * 2;
      const o2 = conn[1] * 2;
      ctx.moveTo(coords[o1], coords[o1 + 1]);
      ctx.lineTo(coords[o2], coords[o2 + 1]);
    }
    ctx.lineWidth = 7.5;
    ctx.strokeStyle = glowSoft;
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = color;
    ctx.stroke();

    // D. VẼ CÁC KHỚP NGÓN TAY VÀ HÀO QUANG ĐẦU NGÓN TAY (Batched by style — 4 paths instead of 21 save/restore!)
    const haloRadius = 7.5 * (1.0 + 0.25 * Math.sin(this.pulsePhase));

    // D1. Fingertip outer glow halos (5 tips in 1 path)
    ctx.beginPath();
    for (let i = 0; i < FINGERTIP_INDICES.length; i++) {
      const o = FINGERTIP_INDICES[i] * 2;
      const fx = coords[o];
      const fy = coords[o + 1];
      ctx.moveTo(fx + haloRadius, fy);
      ctx.arc(fx, fy, haloRadius, 0, TWO_PI);
    }
    ctx.fillStyle = glowColor;
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1.0;

    // D2. Fingertip crisp cores (5 tips in 1 path)
    ctx.beginPath();
    for (let i = 0; i < FINGERTIP_INDICES.length; i++) {
      const o = FINGERTIP_INDICES[i] * 2;
      const fx = coords[o];
      const fy = coords[o + 1];
      ctx.moveTo(fx + 4.5, fy);
      ctx.arc(fx, fy, 4.5, 0, TWO_PI);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // D3. Intermediate finger joints (15 joints in 1 path; skips wrist=0 and fingertips 4,8,12,16,20)
    ctx.beginPath();
    for (let i = 1; i < len; i++) {
      if ((i & 3) === 0) continue;
      const o = i * 2;
      const jx = coords[o];
      const jy = coords[o + 1];
      ctx.moveTo(jx + 3.2, jy);
      ctx.arc(jx, jy, 3.2, 0, TWO_PI);
    }
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1;
    ctx.stroke();

    // D4. Wrist anchor (2-pass soft halo + crisp core, zero shadowBlur)
    ctx.beginPath();
    ctx.arc(wristX, wristY, 9.5, 0, TWO_PI);
    ctx.fillStyle = glowSoft;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(wristX, wristY, 6.5, 0, TWO_PI);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // E. KHUNG NGẮM HUD VÀ THẺ TRẠNG THÁI TRACKING
    this._drawHandHud(minX, minY, maxX, maxY, tagText, color, glowSoft);
  }

  _drawVirtualForearm(wristX, wristY, mcp9X, mcp9Y, palmRadius, color, glowColor, glowSoft) {
    const ctx = this.ctx;
    // Vector ngược từ MCP9 tới Wrist, chỉ về cẳng tay / khuỷu tay
    const dx = wristX - mcp9X;
    const dy = wristY - mcp9Y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    // Chiều dài cẳng tay ước lượng = 2.6 x chiều dài bàn tay
    const armLength = palmRadius * 2.6;
    const elbowX = wristX + ux * armLength;
    const elbowY = wristY + uy * armLength;

    // Vector pháp tuyến ngang để vẽ xương kép (Radius & Ulna)
    const perpX = -uy * 14;
    const perpY = ux * 14;

    // 1. Đường phát sáng kép cẳng tay (2-pass alpha glow)
    ctx.setLineDash(FOREARM_DASH);
    ctx.beginPath();
    ctx.moveTo(wristX + perpX * 0.5, wristY + perpY * 0.5);
    ctx.lineTo(elbowX + perpX * 0.9, elbowY + perpY * 0.9);
    ctx.moveTo(wristX - perpX * 0.5, wristY - perpY * 0.5);
    ctx.lineTo(elbowX - perpX * 0.9, elbowY - perpY * 0.9);
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = glowSoft;
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color;
    ctx.stroke();

    // 2. Khớp khuỷu tay ảo (Elbow anchor)
    ctx.setLineDash(EMPTY_DASH);
    ctx.beginPath();
    ctx.arc(elbowX, elbowY, 7, 0, TWO_PI);
    ctx.fillStyle = glowColor;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Vòng đai cổ tay (Wrist band ring)
    ctx.beginPath();
    ctx.moveTo(wristX - perpX * 0.8, wristY - perpY * 0.8);
    ctx.lineTo(wristX + perpX * 0.8, wristY + perpY * 0.8);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  }

  _drawHandHud(minX, minY, maxX, maxY, tagText, color, glowSoft) {
    const ctx = this.ctx;
    const pad = 16;
    const x0 = minX - pad;
    const y0 = minY - pad;
    const x1 = maxX + pad;
    const y1 = maxY + pad;
    const cornerSize = 12;

    // All 4 HUD corner brackets batched into 1 path (2-pass soft glow + crisp line)
    ctx.beginPath();
    ctx.moveTo(x0, y0 + cornerSize);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + cornerSize, y0);

    ctx.moveTo(x1 - cornerSize, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y0 + cornerSize);

    ctx.moveTo(x0, y1 - cornerSize);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x0 + cornerSize, y1);

    ctx.moveTo(x1 - cornerSize, y1);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1, y1 - cornerSize);

    ctx.strokeStyle = glowSoft;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Thẻ nhãn HUD góc trên (cached measureText width — 0 measureText/frame on steady state)
    ctx.font = HUD_FONT;
    const textWidth = this._measureTextWidthCached(tagText, HUD_FONT);

    ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
    ctx.fillRect(x0, y0 - 20, textWidth + 14, 18);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0 - 20, textWidth + 14, 18);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(tagText, x0 + 7, y0 - 7);
  }

  _drawPoseSkeleton(pose, w, h, isMirrored) {
    const ctx = this.ctx;
    let drawnCount = 0;

    ctx.beginPath();
    for (let i = 0; i < POSE_ARM_SEGMENTS.length; i++) {
      const seg = POSE_ARM_SEGMENTS[i];
      const pa = pose[seg[0]];
      const pb = pose[seg[1]];
      if (pa && pb && (pa.visibility === undefined || pa.visibility > 0.25) && (pb.visibility === undefined || pb.visibility > 0.25)) {
        const x1 = isMirrored ? (1 - pa.x) * w : pa.x * w;
        const y1 = pa.y * h;
        const x2 = isMirrored ? (1 - pb.x) * w : pb.x * w;
        const y2 = pb.y * h;
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        drawnCount++;
      }
    }
    if (drawnCount > 0) {
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#38BDF8';
      ctx.stroke();
    }

    // Khớp vai và khuỷu tay (batched into 1 path)
    let hasJoint = false;
    ctx.beginPath();
    for (let i = 0; i < POSE_JOINTS.length; i++) {
      const p = pose[POSE_JOINTS[i]];
      if (p && (p.visibility === undefined || p.visibility > 0.25)) {
        const px = isMirrored ? (1 - p.x) * w : p.x * w;
        const py = p.y * h;
        ctx.moveTo(px + 6, py);
        ctx.arc(px, py, 6, 0, TWO_PI);
        hasJoint = true;
      }
    }
    if (hasJoint) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    return drawnCount >= 3;
  }

  _drawMotionTrail() {
    const count = this._trailCount;
    if (count < 2) return;
    const ctx = this.ctx;
    const maxTrail = this.maxTrail;
    const startIdx = (this._trailHead - count + maxTrail) % maxTrail;

    // Group trail segments into 3 tapered opacity/width passes instead of N individual strokes
    const lastIdx = (this._trailHead - 1 + maxTrail) % maxTrail;
    const trailColor = this._trailColor[lastIdx] || '#00F2FE';
    const bands = 3;
    ctx.strokeStyle = trailColor;

    for (let b = 0; b < bands; b++) {
      const iStart = Math.max(1, Math.floor((b * count) / bands));
      const iEnd = Math.floor(((b + 1) * count) / bands);
      if (iEnd <= iStart) continue;
      const progress = (b + 1) / bands;
      ctx.beginPath();
      for (let i = iStart; i < iEnd; i++) {
        const prevSlot = (startIdx + i - 1) % maxTrail;
        const currSlot = (startIdx + i) % maxTrail;
        ctx.moveTo(this._trailX[prevSlot], this._trailY[prevSlot]);
        ctx.lineTo(this._trailX[currSlot], this._trailY[currSlot]);
      }
      ctx.globalAlpha = progress * 0.55;
      ctx.lineWidth = progress * 4.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;
  }
}
