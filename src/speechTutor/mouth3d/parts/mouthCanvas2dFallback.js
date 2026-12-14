/**
 * Canvas 2.5D shaded anatomical fallback renderer when WebGL is unavailable.
 */

import { computeLipApertureMetrics } from './mouthPoseMath.js';

/**
 * Syncs backing store dimensions and DPR transform on the 2D fallback canvas.
 */
export function syncCanvas2dSize(canvas, ctx2d, width, height) {
  if (!canvas) return;
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  if (ctx2d && typeof ctx2d.setTransform === 'function') {
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

/**
 * Renders the 2.5D anatomical mouth frame onto a 2D canvas context.
 */
export function renderMouthCanvas2D(ctx, width, height, currentPose, currentOrbit) {
  if (!ctx) return;

  const w = width;
  const h = height;
  const m = computeLipApertureMetrics(currentPose);
  const p = m.pose;

  // Perspective offset for side35 view
  const yawFactor = Math.sin(currentOrbit.yaw); // 0 in front, ~0.57 in side35
  const scale = Math.min(w / 3.4, h / 2.25);
  const cx = w * 0.5 - yawFactor * scale * 0.12;
  const cy = h * 0.48;

  const toX = (x3, z3 = 0) => cx + (x3 * Math.cos(currentOrbit.yaw) + z3 * yawFactor * 0.55) * scale;
  const toY = (y3) => cy - y3 * scale;

  ctx.clearRect(0, 0, w, h);

  // 1. Warm studio radial backdrop (#221A33 center -> #141022 edge)
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, scale * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  bg.addColorStop(0, '#221a33');
  bg.addColorStop(0.55, '#1b152a');
  bg.addColorStop(1, '#141022');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 2. Sculpted lower-face skin silhouette
  const skinGrad = ctx.createRadialGradient(
    toX(0.18, 0.3),
    toY(0.25),
    scale * 0.25,
    toX(0, 0),
    toY(-0.1),
    scale * 1.65
  );
  skinGrad.addColorStop(0, '#f7d2bc');
  skinGrad.addColorStop(0.55, '#edbda3');
  skinGrad.addColorStop(1, '#b68069');
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.ellipse(
    toX(0, 0),
    toY(-0.08 + m.jawDropY * 0.25),
    scale * 1.48,
    scale * (1.16 + 0.16 * m.effectiveOpen),
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Subtle philtrum dimple
  ctx.fillStyle = 'rgba(176, 118, 96, 0.24)';
  ctx.beginPath();
  ctx.ellipse(toX(0, m.upperZ * 0.4), toY(m.upperInnerY + m.upperThickness + 0.16), scale * 0.11, scale * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Oral cavity interior
  const leftCornerX = toX(-m.cornerX, m.cornerZ);
  const rightCornerX = toX(m.cornerX, m.cornerZ);
  const cornerY = toY(m.cornerY);
  const upInY = toY(m.upperInnerY);
  const lowInY = toY(m.lowerInnerY);
  const midMouthX = toX(0, (m.upperZ + m.lowerZ) * 0.5);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(leftCornerX, cornerY);
  ctx.quadraticCurveTo(midMouthX, upInY - scale * 0.04, rightCornerX, cornerY);
  ctx.quadraticCurveTo(midMouthX, lowInY + scale * 0.04, leftCornerX, cornerY);
  ctx.closePath();

  const cavityGrad = ctx.createRadialGradient(midMouthX, (upInY + lowInY) * 0.5, scale * 0.05, midMouthX, (upInY + lowInY) * 0.5, scale * 0.72);
  cavityGrad.addColorStop(0, '#2a0711');
  cavityGrad.addColorStop(1, '#5d182a');
  ctx.fillStyle = cavityGrad;
  ctx.fill();
  ctx.clip();

  // 4. Upper teeth arch inside clipped mouth
  const teethW = (rightCornerX - leftCornerX) * 0.74;
  const teethTopY = toY(0.20);
  const teethH = scale * 0.21;
  ctx.fillStyle = '#faf6ee';
  ctx.beginPath();
  ctx.roundRect?.(midMouthX - teethW * 0.5, teethTopY, teethW, teethH, 6);
  if (!ctx.roundRect) {
    ctx.rect(midMouthX - teethW * 0.5, teethTopY, teethW, teethH);
  }
  ctx.fill();

  // Lower teeth
  const lowerTeethY = toY(-0.08 + m.jawDropY);
  ctx.fillStyle = '#f2ece0';
  ctx.fillRect(midMouthX - teethW * 0.44, lowerTeethY, teethW * 0.88, scale * 0.16);

  // 5. Articulated tongue (rises visibly for tongueTipUp / tongueBackUp)
  const tongueApexY = toY(
    Math.min(0.11, -0.24 + m.jawDropY * 0.45 + 0.44 * p.tongueTipUp + 0.28 * p.tongueBackUp)
  );
  const tongueGrad = ctx.createLinearGradient(midMouthX, tongueApexY, midMouthX, lowInY + scale * 0.2);
  tongueGrad.addColorStop(0, '#ea8692');
  tongueGrad.addColorStop(1, '#b84b5d');
  ctx.fillStyle = tongueGrad;
  ctx.beginPath();
  ctx.ellipse(
    midMouthX,
    tongueApexY + scale * 0.26,
    scale * (0.42 - 0.08 * p.tongueTipUp),
    scale * (0.28 + 0.10 * p.tongueTipUp + 0.08 * p.tongueBackUp),
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.restore();

  // 6. Sculpted Upper Lip (with Cupid's bow)
  const upOutY = toY(m.upperInnerY + m.upperThickness);
  const bowY = toY(m.upperInnerY + m.upperThickness * 1.15);
  const upCenterX = toX(0, m.upperZ);

  const upperLipGrad = ctx.createLinearGradient(upCenterX, bowY, upCenterX, upInY);
  upperLipGrad.addColorStop(0, '#e07b89');
  upperLipGrad.addColorStop(0.65, '#d26272');
  upperLipGrad.addColorStop(1, '#9f3349');
  ctx.fillStyle = upperLipGrad;
  ctx.beginPath();
  ctx.moveTo(leftCornerX, cornerY);
  ctx.bezierCurveTo(
    leftCornerX + (upCenterX - leftCornerX) * 0.48,
    bowY,
    upCenterX - scale * 0.16,
    bowY,
    upCenterX,
    upOutY + scale * 0.03
  );
  ctx.bezierCurveTo(
    upCenterX + scale * 0.16,
    bowY,
    rightCornerX - (rightCornerX - upCenterX) * 0.48,
    bowY,
    rightCornerX,
    cornerY
  );
  ctx.quadraticCurveTo(upCenterX, upInY, leftCornerX, cornerY);
  ctx.closePath();
  ctx.fill();

  // 7. Sculpted Lower Lip (fuller pillow, curls inward under upper incisors on teethOnLip)
  const lowOutY = toY(m.lowerInnerY - m.lowerThickness);
  const lowCenterX = toX(0, m.lowerZ);
  const lowerLipGrad = ctx.createLinearGradient(lowCenterX, lowInY, lowCenterX, lowOutY);
  lowerLipGrad.addColorStop(0, '#a73a50');
  lowerLipGrad.addColorStop(0.42, '#dd7382');
  lowerLipGrad.addColorStop(1, '#c7596a');
  ctx.fillStyle = lowerLipGrad;
  ctx.beginPath();
  ctx.moveTo(leftCornerX, cornerY);
  ctx.quadraticCurveTo(lowCenterX, lowInY, rightCornerX, cornerY);
  ctx.bezierCurveTo(
    rightCornerX - (rightCornerX - lowCenterX) * 0.34,
    lowOutY,
    leftCornerX + (lowCenterX - leftCornerX) * 0.34,
    lowOutY,
    leftCornerX,
    cornerY
  );
  ctx.closePath();
  ctx.fill();

  // Soft glossy specular highlight on lower lip
  ctx.fillStyle = 'rgba(255, 232, 236, 0.34)';
  ctx.beginPath();
  ctx.ellipse(
    lowCenterX + scale * 0.04,
    (lowInY + lowOutY) * 0.52,
    scale * 0.24 * (1 - 0.35 * p.lipRound),
    scale * 0.045,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
}
