/**
 * 2D Avatar Scene Composition & Resize Orchestration
 * Extracted from src/ui/render/signAvatar.js (façade-preserving split).
 */

import { SIGN_AVATAR_POSES, HandShapes } from '../../../data/signLibrary.js';

export function forceResizeAndRenderAvatar(renderer, poseKey) {
  const canvas = renderer.canvas;
  if (!canvas) return;
  const w = canvas.clientWidth || canvas.offsetWidth || 480;
  const h = canvas.clientHeight || canvas.offsetHeight || 360;
  if (renderer.vrmEngine) {
    if (w > 0) renderer.vrmEngine.resize(w, h);
    if (poseKey) renderer.vrmEngine.playSign(poseKey);
    else renderer.vrmEngine.stop();
    return;
  }
  if (renderer._vrmLoadPromise && !renderer._vrmFailed) {
    renderer._vrmLoadPromise.then((engine) => {
      if (engine) {
        const cw = canvas.clientWidth || canvas.offsetWidth || 480;
        const ch = canvas.clientHeight || canvas.offsetHeight || 360;
        if (cw > 0) engine.resize(cw, ch);
        if (poseKey) engine.playSign(poseKey);
        else engine.stop();
      } else {
        if (w > 0) { renderer.canvas.width = w; renderer.canvas.height = h; }
        if (poseKey) renderer.playSign(poseKey); else renderer.renderRest();
      }
    }).catch(() => {
      if (w > 0) { renderer.canvas.width = w; renderer.canvas.height = h; }
      renderer.renderRest();
    });
    return;
  }
  if (w > 0) { renderer.canvas.width = w; renderer.canvas.height = h; }
  if (poseKey) renderer.playSign(poseKey);
  else renderer.renderRest();
}

export function renderRestFrame(renderer) {
  if (renderer.vrmEngine || !renderer.ctx || !renderer.canvas) return;
  const w = renderer.canvas.width;
  const h = renderer.canvas.height;
  const ctx = renderer.ctx;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 - 6;

  renderer._drawBackgroundGrid(w, h);
  ctx.save();
  if (renderer.mirrorMode) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  renderer._drawBody(cx, cy);
  renderer._drawArm(cx - 52, cy - 8, cx - 74, cy + 74, '#38BDF8', HandShapes.REST, 0, false);
  renderer._drawArm(cx + 52, cy - 8, cx + 74, cy + 74, '#A855F7', HandShapes.REST, 0, true);
  ctx.restore();
}

export function renderPoseFrame(renderer) {
  if (renderer.vrmEngine || !renderer.ctx || !renderer.canvas) return;
  const w = renderer.canvas.width;
  const h = renderer.canvas.height;
  const ctx = renderer.ctx;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 - 6;

  renderer._drawBackgroundGrid(w, h);

  const poseData = SIGN_AVATAR_POSES[renderer.currentPoseKey];
  const frameIndex = Number.isFinite(renderer.frameIndex) ? renderer.frameIndex : 0;
  const frame = poseData && poseData.frames
    ? (poseData.frames[frameIndex] || poseData.frames[0])
    : null;

  ctx.save();
  if (renderer.mirrorMode) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  renderer._drawBody(cx, cy);

  if (!frame) {
    ctx.restore();
    return;
  }

  // Tọa độ tay trái
  const lx = cx + (frame.lHand.x * w * 0.48);
  const ly = cy + (frame.lHand.y * h * 0.48);
  renderer._drawArm(
    cx - 52,
    cy - 8,
    lx,
    ly,
    '#38BDF8',
    frame.lHand.shape || HandShapes.REST,
    frame.lHand.angle || 0,
    false
  );

  // Tọa độ tay phải (chủ đạo)
  const rx = cx + (frame.rHand.x * w * 0.48);
  const ry = cy + (frame.rHand.y * h * 0.48);
  renderer._drawArm(
    cx + 52,
    cy - 8,
    rx,
    ry,
    '#A855F7',
    frame.rHand.shape || HandShapes.OPEN,
    frame.rHand.angle || 0,
    true
  );

  // Quỹ đạo chuyển động
  if (renderer.showTrajectory && poseData.frames.length > 1) {
    renderer._drawMotionArrow(poseData.frames, cx, cy, w, h);
  }
  ctx.restore();

  // Gợi ý động tác (vẽ ngoài phép lật gương để chữ không bị ngược)
  if (frame.hint) {
    renderer._drawHintBanner(frame.hint, w, h);
  }
}
