/**
 * Chức năng duy nhất: Façade điều hành vòng lặp suy luận chính 60Hz RAF (`_loop`) với khử trùng khung hình video (`_lastVideoTime`), đo FPS độc lập, kiểm soát chất lượng khung hình Quality Gate 3 (`isFrameQualityBlocked`), điều phối đánh giá Tutor, dự phòng SignNet ONNX và phát kết quả nhận diện thủ ngữ.
 * Đầu vào: Instance `app` (SignCamApp), dấu thời gian khung hình `timestamp`, kết quả nhận diện `detection` và cờ chất lượng `flags`.
 * Đầu ra: Hàm thuần `isFrameQualityBlocked(flags)` cùng class `InferenceLoopController` cung cấp `needsMainLoop`, `resumeMainLoop`, `updateFpsMeter`, `startFpsMeterLoop`, `stopFpsMeterLoop`, `_loop`, `_runTutorFrameEvaluation`, `updateSignNetStatus`, `trySignNetFallback`, `handleSignDetected` và `connectAvatarLandmarks`.
 * Phụ thuộc: `src/config/modes.js`, `./frameInputPrep.js`, `./tutorFrameEvaluator.js`, `./signDetectionDispatcher.js`.
 */

import { UserModes, MODE_CONFIGS } from '../../config/modes.js';
import { getAdaptiveResolutionForBudget } from '../../vision/frameSource.js';
import { BudgetState } from '../../utils/adaptiveBudgetController.js';
import {
  isFrameQualityBlocked,
  prepareCompactInput,
  downscaleForMediaPipe,
  extractBeamCandidates,
  renderMainSkeleton,
  connectAvatarLandmarks
} from './frameInputPrep.js';
import {
  getTutorEffectiveThreshold,
  extractJointFeedback,
  trackTutorPracticeAttempt,
  runTutorFrameEvaluation
} from './tutorFrameEvaluator.js';
import {
  runPostTutorFrameTasks,
  updateSignNetStatus,
  trySignNetFallback,
  handleSignDetected
} from './signDetectionDispatcher.js';

export { isFrameQualityBlocked };

export class InferenceLoopController {
  constructor(app) {
    this.app = app;
    this._isInferring = false;
    this._droppedStaleFrames = 0;
    this._compactCanvas = null;
    this._compactCtx = null;
    this.maxMediaPipeWidth = 480;
    this.maxMediaPipeHeight = 360;
    this._currentResolutionTier = BudgetState.OPTIMAL;
    this._pendingTier = null;
    this._pendingTierFrames = 0;
    this._tierHysteresisFrames = 8;
    this._lastOverloadNoticeAt = 0;
    this._overloadNoticeCooldownMs = 8000;
    this._cpuDelegateWarned = false;
  }

  /**
   * Điều chỉnh độ phân giải động và cảnh báo người dùng khi thiết bị quá tải hoặc rơi về CPU.
   * Sử dụng hysteresis (8 frame liên tiếp) để tránh giật độ phân giải liên tục.
   */
  applyAdaptiveMobilePolicy(nowMs = performance.now()) {
    const app = this.app;
    if (
      !this._cpuDelegateWarned &&
      app.handEngine &&
      typeof app.handEngine.getActiveDelegate === 'function' &&
      app.handEngine.getActiveDelegate() === 'CPU'
    ) {
      this._cpuDelegateWarned = true;
      if (typeof app.showToast === 'function') {
        app.showToast('⚠️ Thiết bị đang chạy nhận diện tay bằng CPU (WebGL GPU không khả dụng).', 4500);
      }
    }

    if (!app.budgetController) return this._currentResolutionTier;
    const targetState = app.budgetController.currentState || BudgetState.OPTIMAL;

    if (targetState === this._currentResolutionTier) {
      this._pendingTier = null;
      this._pendingTierFrames = 0;
      return this._currentResolutionTier;
    }

    if (this._pendingTier !== targetState) {
      this._pendingTier = targetState;
      this._pendingTierFrames = 1;
      return this._currentResolutionTier;
    }

    this._pendingTierFrames += 1;
    if (this._pendingTierFrames < this._tierHysteresisFrames) {
      return this._currentResolutionTier;
    }

    this._currentResolutionTier = targetState;
    this._pendingTier = null;
    this._pendingTierFrames = 0;

    const { width, height } = getAdaptiveResolutionForBudget(targetState);
    this.maxMediaPipeWidth = width;
    this.maxMediaPipeHeight = height;
    if (app.frameSource && typeof app.frameSource.setTargetResolution === 'function') {
      app.frameSource.setTargetResolution(width, height);
    }

    if (
      (targetState === BudgetState.THROTTLED || targetState === BudgetState.CRITICAL_CONSERVE) &&
      (nowMs - this._lastOverloadNoticeAt) >= this._overloadNoticeCooldownMs &&
      typeof app.showToast === 'function'
    ) {
      this._lastOverloadNoticeAt = nowMs;
      app.showToast(`⚡ Thiết bị đang tải cao — tự hạ độ phân giải xuống ${width}×${height} để giữ mượt.`, 3000);
    }

    return this._currentResolutionTier;
  }

  /** @private */
  _prepareCompactInput(sourceEl, rawTimestamp) {
    return prepareCompactInput(this, sourceEl, rawTimestamp);
  }

  /** @private */
  _downscaleForMediaPipe(el, srcW, srcH) {
    return downscaleForMediaPipe(this, el, srcW, srcH);
  }

  /** @private */
  _extractBeamCandidates(detection, fallbackToken) {
    return extractBeamCandidates(detection, fallbackToken);
  }

  needsMainLoop() {
    const app = this.app;
    if (app._loopStopped) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (app.isStudioRecording) return true;
    // Các chế độ không tự mở webcam không cần chạy main inference loop trừ khi camera thật sự đang stream
    if (
      app.currentMode === UserModes.POV_AVATAR ||
      app.currentMode === UserModes.SETTINGS ||
      app.currentMode === UserModes.HEARING
    ) {
      return Boolean(app.cameraMgr && (app.cameraMgr.isStreaming || app.cameraMgr.stream || app.cameraMgr.isEspConnected));
    }
    const config = MODE_CONFIGS[app.currentMode];
    if (config && config.cameraFacing && config.cameraFacing !== 'none') return true;
    if (app.cameraMgr && (app.cameraMgr.isStreaming || app.cameraMgr.stream || app.cameraMgr.isEspConnected)) return true;
    return false;
  }

  resumeMainLoop() {
    const app = this.app;
    if (app._loopStopped || app._loopRafId) return;
    if (!this.needsMainLoop()) {
      this.startFpsMeterLoop();
      return;
    }
    this.stopFpsMeterLoop();
    app._loopRafId = requestAnimationFrame((ts) => app._loop(ts));
  }

  updateFpsMeter(nowTs) {
    const app = this.app;
    const now = typeof nowTs === 'number' && Number.isFinite(nowTs)
      ? nowTs
      : (typeof performance !== 'undefined' ? performance.now() : Date.now());
    app._fpsFrames = (app._fpsFrames || 0) + 1;
    if (!app._fpsWindowStart) {
      app._fpsWindowStart = now;
    }
    const elapsed = now - app._fpsWindowStart;
    if (elapsed > 2000) {
      // Sau khi chuyển tab hoặc tác vụ dài, khởi động lại cửa sổ đo để không báo sai 0/1 FPS
      app._fpsFrames = 1;
      app._fpsWindowStart = now;
    } else if (elapsed >= 500) {
      app._measuredFps = Math.max(1, Math.round((app._fpsFrames * 1000) / elapsed));
      app._fpsFrames = 0;
      app._fpsWindowStart = now;
    }
    if (app.cameraMgr && typeof app.cameraMgr.tickFps === 'function') {
      app.cameraMgr.tickFps();
    }
    const currentFps = app._measuredFps || (app.cameraMgr ? app.cameraMgr.fps : 0);
    const fpsText = currentFps > 0 ? `${currentFps} FPS` : '-- FPS';
    if (app.dom.fpsMeter && app.dom.fpsMeter.textContent !== fpsText) app.dom.fpsMeter.textContent = fpsText;
    if (app.dom.stripFps && app.dom.stripFps.textContent !== fpsText) app.dom.stripFps.textContent = fpsText;
  }

  startFpsMeterLoop() {
    const app = this.app;
    if (app._fpsMeterRafId || app._loopStopped || app._loopRafId) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    app._fpsFrames = 0;
    app._fpsWindowStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = (ts) => {
      if (app._loopStopped || app._loopRafId) { app._fpsMeterRafId = null; return; }
      if (typeof document !== 'undefined' && document.hidden) { app._fpsMeterRafId = null; return; }
      this.updateFpsMeter(ts);
      app._fpsMeterRafId = requestAnimationFrame(tick);
    };
    app._fpsMeterRafId = requestAnimationFrame(tick);
  }

  stopFpsMeterLoop() {
    const app = this.app;
    if (app._fpsMeterRafId) { cancelAnimationFrame(app._fpsMeterRafId); app._fpsMeterRafId = null; }
  }

  // ================= MAIN INFERENCE LOOP =================
  async _loop(timestamp) {
    const app = this.app;
    const isCamActive = Boolean(app.cameraMgr && (app.cameraMgr.isStreaming || app.cameraMgr.stream || app.cameraMgr.isEspConnected));
    const sourceEl = app.cameraMgr ? app.cameraMgr.getSourceElement() : null;

    if (isCamActive && sourceEl && (sourceEl.videoWidth > 0 || sourceEl.width > 0)) {
      const isVideoSource = sourceEl.tagName === 'VIDEO';
      const isCanvasSource = sourceEl.tagName === 'CANVAS';
      const currentVideoTime = isVideoSource ? sourceEl.currentTime : -1;
      const isDuplicateVideoFrame = isVideoSource && typeof currentVideoTime === 'number' && currentVideoTime === app._lastVideoTime;

      // Phase 4 (E8): Khử trùng khung hình CANVAS cho luồng ESP32_IOT / ESP32_USB theo monotonic frameSeq
      let currentCanvasSeq = null;
      if (isCanvasSource) {
        if (app.cameraMgr && typeof app.cameraMgr.getFrameSeq === 'function') {
          currentCanvasSeq = app.cameraMgr.getFrameSeq();
        } else if (typeof sourceEl._frameSeq === 'number') {
          currentCanvasSeq = sourceEl._frameSeq;
        } else if (sourceEl.dataset && sourceEl.dataset.frameSeq !== undefined) {
          const parsedSeq = Number(sourceEl.dataset.frameSeq);
          if (Number.isFinite(parsedSeq)) currentCanvasSeq = parsedSeq;
        }
      }
      const isBlankEsp32Canvas = isCanvasSource && currentCanvasSeq === 0 && Boolean(app.cameraMgr?.isEspConnected);
      const isDuplicateCanvasFrame = isCanvasSource && currentCanvasSeq !== null && (isBlankEsp32Canvas || currentCanvasSeq === app._lastCanvasFrameSeq);
      const isDuplicateFrame = isDuplicateVideoFrame || isDuplicateCanvasFrame;
      const inferenceBusy = Boolean(app.isInferring || this._isInferring);

      if (!isDuplicateFrame && inferenceBusy) {
        // Latest-frame-only guard: bỏ qua khung bị chồng lấn khi khung trước chưa xử lý xong
        this._droppedStaleFrames++;
      }

      if (!isDuplicateFrame && !inferenceBusy) {
        if (isVideoSource) {
          app._lastVideoTime = currentVideoTime;
        } else if (isCanvasSource && currentCanvasSeq !== null) {
          app._lastCanvasFrameSeq = currentCanvasSeq;
        }
        if (app.budgetController) {
          app.budgetController.startFrame(timestamp || performance.now());
        }
        const startInference = performance.now();
        this._isInferring = true;
        app.isInferring = true;
        let hasTrackedHands = false;
        let ranSignGestureMode = false;
        try {
          const frameNowMs = timestamp || performance.now();
          this.applyAdaptiveMobilePolicy(frameNowMs);
          const prep = this._prepareCompactInput(sourceEl, frameNowMs);
          // Sử dụng canvas chuẩn hóa <= 480x360 cân bằng độ nét ngón tay và tốc độ GPU
          const inputEl = prep.element;

          // 0. CÁCH LY PIPELINE THEO CHẾ ĐỘ HIỆN HÀNH (Chống lag đa tác vụ)
          const isSignGestureMode = (
            app.currentMode === UserModes.POV_SPEAK ||
            app.currentMode === UserModes.POV_AVATAR ||
            app.currentMode === UserModes.OBSERVER ||
            app.currentMode === UserModes.LEARN ||
            app.isStudioRecording
          );
          ranSignGestureMode = isSignGestureMode;

          // 1. Nhận diện bàn tay (Chỉ chạy trong chế độ Dịch POV, Observer hoặc Học Ký Hiệu)
          let leftHand = null;
          let rightHand = null;
          if (isSignGestureMode && app.handEngine.isReady) {
            const handResult = app.handEngine.detect(inputEl, prep.timestamp);
            if (handResult && handResult.landmarks) {
              const hands = app.handEngine.classifyHands(
                handResult.landmarks,
                handResult.handedness,
                app.cameraMgr.isFlipped,
                app.lastPoseLandmarks || null
              );
              leftHand = hands.left;
              rightHand = hands.right;
              app.currentNoiseHands = hands.noiseHands || [];
              app.isSignerLocked = Boolean(hands.isLocked);
            }
          }

          // 2. Landmarks đã được làm mượt duy nhất 1 lần trong HandEngine.detect() (bỏ double-smoothing gây trễ)
          const leftSmoothed = isSignGestureMode ? leftHand : null;
          const rightSmoothed = isSignGestureMode ? rightHand : null;
          hasTrackedHands = Boolean(leftSmoothed || rightSmoothed);

          // 3. Pose Landmarker (Chỉ chạy trong chế độ Quan sát đối diện hoặc Studio Observer)
          // Giãn nhịp khi quá tải (THROTTLED: 2 frame/lần, CRITICAL_CONSERVE: 3 frame/lần) và giữ pose gần nhất
          let poseLandmarks = null;
          const isPoseNeeded = (
            app.currentMode === UserModes.OBSERVER ||
            (app.isStudioRecording && app.currentMode === UserModes.OBSERVER)
          );
          if (isPoseNeeded && app.poseEngine.isReady) {
            const poseCadence = this._currentResolutionTier === BudgetState.CRITICAL_CONSERVE
              ? 3
              : (this._currentResolutionTier === BudgetState.THROTTLED ? 2 : 1);
            const frameIdx = app.budgetController ? app.budgetController.frameIndex : 0;
            const shouldRunPose = poseCadence <= 1 || (frameIdx % poseCadence) === 0 || !app.lastPoseLandmarks;
            if (shouldRunPose) {
              const poseRes = app.poseEngine.detect(inputEl, prep.timestamp);
              if (poseRes && poseRes.landmarks && poseRes.landmarks[0]) {
                poseLandmarks = poseRes.landmarks[0];
                app.lastPoseLandmarks = poseLandmarks;
              }
            } else {
              poseLandmarks = app.lastPoseLandmarks || null;
            }
          }

          // 3b. QUALITY GATE 3 — đánh giá chất lượng frame (sau khi đã có pose landmarks)
          const frameWidth = (sourceEl.videoWidth || sourceEl.width || 640);
          const frameHeight = (sourceEl.videoHeight || sourceEl.height || 480);
          const qualityFlags = (isSignGestureMode && app.handEngine.isReady)
            ? app.handEngine.checkQuality(
                app.handEngine.getFrameCounter(), prep.timestamp,
                leftHand, rightHand, poseLandmarks, frameWidth, frameHeight
              )
            : null;
          app.lastQualityFlags = qualityFlags;
          const qualityBlocked = typeof app._isFrameQualityBlocked === 'function'
            ? Boolean(app._isFrameQualityBlocked(qualityFlags))
            : isFrameQualityBlocked(qualityFlags);

          // 3c. Avatar 3D bám theo tay thật (chế độ Robot Avatar)
          app._connectAvatarLandmarks(leftSmoothed, rightSmoothed);

          // 4. Render Skeleton chính (Chỉ render khi ở POV_SPEAK hoặc OBSERVER)
          renderMainSkeleton(app, {
            isSignGestureMode,
            sourceEl,
            isVideoSource,
            isCanvasSource,
            leftSmoothed,
            rightSmoothed,
            poseLandmarks
          });

          // 5. ĐÁNH GIÁ CỬ CHỈ TRONG CHẾ ĐỘ HỌC KÝ HIỆU (SIGN TUTOR)
          if (app.currentMode === UserModes.LEARN && app.dom.tutorSkeletonCanvas) {
            this._runTutorFrameEvaluation(leftSmoothed, rightSmoothed, {
              qualityBlocked,
              timestampMs: prep.timestamp,
              frameWidth,
              frameHeight,
              poseLandmarks
            });
          }

          // 5.2 + Studio Recording + 6. Pipeline Dịch cử chỉ chính
          runPostTutorFrameTasks(app, {
            inputEl,
            prepTimestamp: prep.timestamp,
            timestamp,
            poseLandmarks,
            leftSmoothed,
            rightSmoothed,
            qualityBlocked
          });
        } catch (e) {
          console.warn('Inference frame error:', e);
        } finally {
          this._isInferring = false;
          app.isInferring = false;
        }

        const elapsed = performance.now() - startInference;
        if (app.budgetController) {
          app.budgetController.endFrame(performance.now());
        }
        app.smoothedLatency = app.smoothedLatency === 0 ? elapsed : app.smoothedLatency * 0.85 + elapsed * 0.15;
        if (ranSignGestureMode) {
          app._updateHandTrackingHud(hasTrackedHands, app.smoothedLatency);
        }
        const nowMs = performance.now();
        if (!app._lastLatencyUiTime || nowMs - app._lastLatencyUiTime > 250) {
          app._lastLatencyUiTime = nowMs;
          if (app.dom.latencyMeter) app.dom.latencyMeter.textContent = `${app.smoothedLatency.toFixed(1)} ms`;
          if (app.dom.stripLatency) app.dom.stripLatency.textContent = `${app.smoothedLatency.toFixed(1)} ms`;
        }
      }

      // Phase 1 Task 2: phản ánh trạng thái SignNet REAL / đang tải thật bằng DOM ref đã cache (không gọi getElementById mỗi tick).
      if (app._stripAiStatusEl) {
        const readyNow = Boolean(app.signNetInference && typeof app.signNetInference.isReady === 'function' && app.signNetInference.isReady());
        if (readyNow !== app._signNetReady || !app._lastSignNetStatusText) {
          app._updateSignNetStatus();
        }
      }
    }

    // Phase 3: fpsMeter chạy mỗi RAF tick, kể cả khi không có camera (headless / Learn), không nằm trong if (isCamActive).
    this.updateFpsMeter(timestamp);

    if (!app._loopStopped && this.needsMainLoop()) {
      app._loopRafId = requestAnimationFrame((ts) => app._loop(ts));
    } else {
      app._loopRafId = null;
      this.startFpsMeterLoop();
    }
  }

  _getTutorEffectiveThreshold() {
    return getTutorEffectiveThreshold(this.app);
  }

  _extractJointFeedback(evalRes) {
    return extractJointFeedback(evalRes);
  }

  _trackTutorPracticeAttempt(activeHand, evalRes, effectiveThreshold, nowMs, qualityBlocked) {
    return trackTutorPracticeAttempt(this, activeHand, evalRes, effectiveThreshold, nowMs, qualityBlocked);
  }

  _runTutorFrameEvaluation(leftSmoothed, rightSmoothed, frameMeta = {}) {
    return runTutorFrameEvaluation(this, leftSmoothed, rightSmoothed, frameMeta);
  }

  updateSignNetStatus() {
    return updateSignNetStatus(this.app);
  }

  async trySignNetFallback(seq, pipeline, timestamp, predictFn) {
    return trySignNetFallback(this, seq, pipeline, timestamp, predictFn);
  }

  handleSignDetected(detection) {
    return handleSignDetected(this, detection);
  }

  connectAvatarLandmarks(leftHand, rightHand) {
    return connectAvatarLandmarks(this.app, leftHand, rightHand);
  }
}
