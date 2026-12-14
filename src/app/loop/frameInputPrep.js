/**
 * Chức năng duy nhất: Chuẩn bị khung hình gọn <= 480x360 cho MediaPipe, kiểm tra Quality Gate 3 (`isFrameQualityBlocked`), chuẩn hóa danh sách ứng viên Top-K cho Beam Search, vẽ khung xương chính (`renderMainSkeleton`) và đồng bộ landmark tay tới Avatar 3D.
 * Đầu vào: Instance `controller` (`InferenceLoopController`) hoặc `app`, phần tử nguồn khung hình `sourceEl`, cờ chất lượng `flags`, kết quả nhận diện `detection` và landmarks tay/tư thế.
 * Đầu ra: `isFrameQualityBlocked`, `prepareCompactInput`, `downscaleForMediaPipe`, `extractBeamCandidates`, `renderMainSkeleton`, `connectAvatarLandmarks`.
 * Phụ thuộc: `src/config/modes.js`, `src/ui/render/skeletonRenderer.js`.
 */

import { UserModes } from '../../config/modes.js';
import { SkeletonRenderer } from '../../ui/render/skeletonRenderer.js';

/**
 * Quality Gate 3 — frame có bị chặn khỏi pipeline nhận diện không?
 * Ngưỡng 0.25 đã hiệu chỉnh: cử chỉ nhanh đều hướng -> stability ~0.6 (ĐƯỢC phép); tay rung đảo hướng -> stability ~0.13 (BỊ chặn).
 * @param {any} flags MediaPipeQualityFlags
 */
export function isFrameQualityBlocked(flags) {
  if (!flags) return false;
  const detected = [flags.leftHand, flags.rightHand].filter((h) => h && h.detected);
  if (detected.length === 0) return false;
  for (const h of detected) {
    if (h.clothConfusion) return true;
    if (h.edgeProximity > 0.95) return true;
    if (h.landmarkStability < 0.25) return true;
  }
  return false;
}

/**
 * Chuẩn bị khung hình gọn <= 480x360 cho MediaPipe nhằm giảm tải CPU/GPU trên thiết bị di động & ESP32.
 * Không sao chép thừa nếu FrameSource đã chuẩn hóa về <= 480x360.
 */
export function prepareCompactInput(controller, sourceEl, rawTimestamp) {
  const app = controller.app;
  const ts = typeof rawTimestamp === 'number' && Number.isFinite(rawTimestamp)
    ? rawTimestamp
    : (typeof performance !== 'undefined' ? performance.now() : Date.now());

  if (app.frameSource && typeof app.frameSource.prepare === 'function') {
    const prep = app.frameSource.prepare(sourceEl, ts);
    const el = prep?.element || sourceEl;
    const elW = el?.videoWidth || el?.width || 0;
    const elH = el?.videoHeight || el?.height || 0;
    if (elW <= controller.maxMediaPipeWidth && elH <= controller.maxMediaPipeHeight) {
      return prep;
    }
    const downscaled = controller._downscaleForMediaPipe(el, elW, elH);
    return { element: downscaled || el, timestamp: prep?.timestamp ?? ts };
  }

  const srcW = sourceEl?.videoWidth || sourceEl?.width || 0;
  const srcH = sourceEl?.videoHeight || sourceEl?.height || 0;
  const downscaled = (srcW > controller.maxMediaPipeWidth || srcH > controller.maxMediaPipeHeight)
    ? controller._downscaleForMediaPipe(sourceEl, srcW, srcH)
    : sourceEl;
  return { element: downscaled || sourceEl, timestamp: ts };
}

/**
 * Thu nhỏ khung hình vượt quá 480x360 vào offscreen canvas tái sử dụng (zero-alloc sau lần đầu).
 */
export function downscaleForMediaPipe(controller, el, srcW, srcH) {
  if (!el || srcW <= 0 || srcH <= 0) return el;
  const scale = Math.min(controller.maxMediaPipeWidth / srcW, controller.maxMediaPipeHeight / srcH, 1);
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));
  if (!controller._compactCanvas) {
    if (typeof OffscreenCanvas !== 'undefined') {
      controller._compactCanvas = new OffscreenCanvas(targetW, targetH);
    } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      controller._compactCanvas = document.createElement('canvas');
      controller._compactCanvas.width = targetW;
      controller._compactCanvas.height = targetH;
    } else {
      return el;
    }
    controller._compactCtx = typeof controller._compactCanvas.getContext === 'function'
      ? controller._compactCanvas.getContext('2d', { alpha: false })
      : null;
  }
  if (!controller._compactCtx || typeof controller._compactCtx.drawImage !== 'function') return el;
  if (controller._compactCanvas.width !== targetW) controller._compactCanvas.width = targetW;
  if (controller._compactCanvas.height !== targetH) controller._compactCanvas.height = targetH;
  controller._compactCtx.drawImage(el, 0, 0, targetW, targetH);
  return controller._compactCanvas;
}

/**
 * Chuẩn hóa danh sách ứng viên Top-K cho VslBeamSearchDecoder / SentenceBuilder.addBeamStep().
 */
export function extractBeamCandidates(detection, fallbackToken) {
  const rawList = Array.isArray(detection?.topCandidates) && detection.topCandidates.length > 0
    ? detection.topCandidates
    : (Array.isArray(detection?.candidates) && detection.candidates.length > 0
      ? detection.candidates
      : (Array.isArray(detection?.top3) && detection.top3.length > 0 ? detection.top3 : null));

  const out = [];
  if (rawList) {
    for (let i = 0; i < rawList.length; i++) {
      const c = rawList[i];
      if (!c) continue;
      const lbl = typeof c === 'string' ? c : (c.label || c.token);
      if (!lbl || lbl === 'none' || lbl === 'unknown') continue;
      const conf = typeof c === 'object'
        ? (c.confidence !== undefined ? c.confidence : c.prob)
        : undefined;
      out.push({
        label: lbl,
        token: lbl,
        confidence: typeof conf === 'number' && Number.isFinite(conf) ? conf : undefined,
        distance: typeof c === 'object' ? c.distance : undefined
      });
    }
  }

  if (out.length === 0 && fallbackToken) {
    out.push({
      label: fallbackToken,
      token: fallbackToken,
      confidence: typeof detection?.confidence === 'number' && Number.isFinite(detection.confidence)
        ? detection.confidence
        : 0.85,
      distance: detection?.distance
    });
  }
  return out;
}

/**
 * Render Skeleton chính (Chỉ render khi ở POV_SPEAK hoặc OBSERVER).
 */
export function renderMainSkeleton(app, ctx) {
  const { isSignGestureMode, sourceEl, isVideoSource, isCanvasSource, leftSmoothed, rightSmoothed, poseLandmarks } = ctx;
  if (!(isSignGestureMode && (app.currentMode === UserModes.POV_SPEAK || app.currentMode === UserModes.OBSERVER) && app.dom.skeletonCanvas)) {
    return;
  }
  if (!app.skeletonRenderer) {
    app.skeletonRenderer = new SkeletonRenderer(app.dom.skeletonCanvas);
  }
  const vid = app.dom.cameraVideo;
  const vw = Math.round(
    (isVideoSource && sourceEl.videoWidth) ? sourceEl.videoWidth :
    (isCanvasSource && sourceEl.width) ? sourceEl.width :
    (vid && vid.videoWidth) ? vid.videoWidth :
    (vid?.clientWidth || 640)
  );
  const vh = Math.round(
    (isVideoSource && sourceEl.videoHeight) ? sourceEl.videoHeight :
    (isCanvasSource && sourceEl.height) ? sourceEl.height :
    (vid && vid.videoHeight) ? vid.videoHeight :
    (vid?.clientHeight || 480)
  );
  if (app.dom.skeletonCanvas.width !== vw || app.dom.skeletonCanvas.height !== vh) {
    app.dom.skeletonCanvas.width = vw;
    app.dom.skeletonCanvas.height = vh;
    app.skeletonRenderer.resize(vw, vh);
  }
  app.skeletonRenderer.render({
    leftHand: leftSmoothed,
    rightHand: rightSmoothed,
    pose: poseLandmarks,
    viewMode: app.currentMode,
    isMirrored: app.cameraMgr.isFlipped,
    isLocked: app.isSignerLocked,
    noiseHands: app.currentNoiseHands
  });
}

/**
 * Đồng bộ landmark bàn tay thật tới Hero Avatar 3D.
 */
export function connectAvatarLandmarks(app, leftHand, rightHand) {
  const hero = app.heroAvatarRenderer;
  if (!hero || typeof hero.updateLandmarks !== 'function') return;
  hero.updateLandmarks({
    leftHand,
    rightHand,
    mirrored: Boolean(app.cameraMgr && app.cameraMgr.isFlipped)
  });
}
