/**
 * Chức năng duy nhất: Điều hành vòng lặp suy luận chính 60Hz RAF (`_loop`) với khử trùng khung hình video (`_lastVideoTime`), đo FPS độc lập, kiểm soát chất lượng khung hình Quality Gate 3 (`isFrameQualityBlocked`), điều phối FaceEngine theo AdaptiveBudgetController, dự phòng SignNet ONNX và phát kết quả nhận diện thủ ngữ.
 * Đầu vào: Instance `app` (SignCamApp), dấu thời gian khung hình `timestamp`, kết quả nhận diện `detection` và cờ chất lượng `flags`.
 * Đầu ra: Hàm thuần `isFrameQualityBlocked(flags)` cùng class `InferenceLoopController` cung cấp `needsMainLoop`, `resumeMainLoop`, `updateFpsMeter`, `startFpsMeterLoop`, `stopFpsMeterLoop`, `_loop`, `updateSignNetStatus`, `trySignNetFallback`, `handleSignDetected` và `connectAvatarLandmarks`.
 * Phụ thuộc: `src/config/modes.js`, `src/data/vocabulary.js`, `src/ui/render/skeletonRenderer.js`, `src/recognition/features/*`, `src/i18n/index.js`, `src/utils/adaptiveBudgetController.js`, `src/data/vslLabelMap.js`.
 */

import { UserModes, MODE_CONFIGS } from '../../config/modes.js';
import { VOCABULARY } from '../../data/vocabulary.js';
import { SkeletonRenderer } from '../../ui/render/skeletonRenderer.js';
import { extractPovFrameVector } from '../../recognition/features/povFeatures.js';
import { extractObserverFrameVector } from '../../recognition/features/observerFeatures.js';
import { getLanguage } from '../../i18n/index.js';
import { TaskPriority } from '../../utils/adaptiveBudgetController.js';
import { VSL_LABEL_MAP } from '../../data/vslLabelMap.js';

const TUTOR_HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17]
];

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

export class InferenceLoopController {
  constructor(app) {
    this.app = app;
    this._isInferring = false;
    this._droppedStaleFrames = 0;
    this._compactCanvas = null;
    this._compactCtx = null;
    this.maxMediaPipeWidth = 480;
    this.maxMediaPipeHeight = 360;
  }

  /**
   * Chuẩn bị khung hình gọn <= 480x360 cho MediaPipe nhằm giảm tải CPU/GPU trên thiết bị di động & ESP32.
   * Không sao chép thừa nếu FrameSource đã chuẩn hóa về <= 480x360.
   * @private
   */
  _prepareCompactInput(sourceEl, rawTimestamp) {
    const app = this.app;
    const ts = typeof rawTimestamp === 'number' && Number.isFinite(rawTimestamp)
      ? rawTimestamp
      : (typeof performance !== 'undefined' ? performance.now() : Date.now());

    if (app.frameSource && typeof app.frameSource.prepare === 'function') {
      const prep = app.frameSource.prepare(sourceEl, ts);
      const el = prep?.element || sourceEl;
      const elW = el?.videoWidth || el?.width || 0;
      const elH = el?.videoHeight || el?.height || 0;
      if (elW <= this.maxMediaPipeWidth && elH <= this.maxMediaPipeHeight) {
        return prep;
      }
      const downscaled = this._downscaleForMediaPipe(el, elW, elH);
      return { element: downscaled || el, timestamp: prep?.timestamp ?? ts };
    }

    const srcW = sourceEl?.videoWidth || sourceEl?.width || 0;
    const srcH = sourceEl?.videoHeight || sourceEl?.height || 0;
    const downscaled = (srcW > this.maxMediaPipeWidth || srcH > this.maxMediaPipeHeight)
      ? this._downscaleForMediaPipe(sourceEl, srcW, srcH)
      : sourceEl;
    return { element: downscaled || sourceEl, timestamp: ts };
  }

  /**
   * Thu nhỏ khung hình vượt quá 480x360 vào offscreen canvas tái sử dụng (zero-alloc sau lần đầu).
   * @private
   */
  _downscaleForMediaPipe(el, srcW, srcH) {
    if (!el || srcW <= 0 || srcH <= 0) return el;
    const scale = Math.min(this.maxMediaPipeWidth / srcW, this.maxMediaPipeHeight / srcH, 1);
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));
    if (!this._compactCanvas) {
      if (typeof OffscreenCanvas !== 'undefined') {
        this._compactCanvas = new OffscreenCanvas(targetW, targetH);
      } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        this._compactCanvas = document.createElement('canvas');
        this._compactCanvas.width = targetW;
        this._compactCanvas.height = targetH;
      } else {
        return el;
      }
      this._compactCtx = typeof this._compactCanvas.getContext === 'function'
        ? this._compactCanvas.getContext('2d', { alpha: false })
        : null;
    }
    if (!this._compactCtx || typeof this._compactCtx.drawImage !== 'function') return el;
    if (this._compactCanvas.width !== targetW) this._compactCanvas.width = targetW;
    if (this._compactCanvas.height !== targetH) this._compactCanvas.height = targetH;
    this._compactCtx.drawImage(el, 0, 0, targetW, targetH);
    return this._compactCanvas;
  }

  /**
   * Chuẩn hóa danh sách ứng viên Top-K cho VslBeamSearchDecoder / SentenceBuilder.addBeamStep().
   * @private
   */
  _extractBeamCandidates(detection, fallbackToken) {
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
          const prep = this._prepareCompactInput(sourceEl, timestamp || performance.now());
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
          let poseLandmarks = null;
          const isPoseNeeded = (
            app.currentMode === UserModes.OBSERVER ||
            (app.isStudioRecording && app.currentMode === UserModes.OBSERVER)
          );
          if (isPoseNeeded && app.poseEngine.isReady) {
            const poseRes = app.poseEngine.detect(inputEl, prep.timestamp);
            if (poseRes && poseRes.landmarks && poseRes.landmarks[0]) {
              poseLandmarks = poseRes.landmarks[0];
              app.lastPoseLandmarks = poseLandmarks;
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
          if (isSignGestureMode && (app.currentMode === UserModes.POV_SPEAK || app.currentMode === UserModes.OBSERVER) && app.dom.skeletonCanvas) {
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

          // 5.2. ĐO ĐẠC KHẨU HÌNH MIỆNG THỊ GIÁC (VISUAL VISEME SPEECH TUTOR)
          if (app.isSpeechPracticing && app.speechPracticeEngine && app.speechPracticeEngine.isListening && (!app.budgetController || app.budgetController.shouldRun(TaskPriority.PROSODY_AU))) {
            if (!app.faceEngine.isReady && !app.faceEngine.isLoading) {
              app.faceEngine.initialize();
            }
            if (app.faceEngine.isReady) {
              const faceRes = app.faceEngine.detect(inputEl, prep.timestamp);
              if (faceRes && faceRes.landmarks) {
                app.speechPracticeEngine.setMouthLandmarks(faceRes.landmarks, app.activeSpeechLesson);
              }
            }
          }

          // Thu thập mẫu chuyển động nếu Studio Recording đang kích hoạt
          if (app.isStudioRecording) {
            const opts = { isLeftHanded: app.isLeftHanded };
            let vec = null;
            if (app.currentMode === UserModes.OBSERVER) {
              vec = extractObserverFrameVector(poseLandmarks, leftSmoothed, rightSmoothed, opts);
            } else {
              vec = extractPovFrameVector(leftSmoothed, rightSmoothed, opts);
            }
            if (vec) {
              app.studioBuffer.push(vec);
              app.studioRingBuffer.push(vec);
              app.studioTimestamps.push(timestamp || performance.now());
            }
          }

          // 6. Pipeline Dịch cử chỉ chính (Chỉ chạy trong POV_SPEAK và OBSERVER)
          if (qualityBlocked) {
            // Quality Gate 3: bỏ qua frame nhiễu (vải che / tay run / tay sát mép) — không nạp vào segmenter
            if (!app._qualityWarnAt || performance.now() - app._qualityWarnAt > 4000) {
              app._qualityWarnAt = performance.now();
              app.showToast('⚠️ Tín hiệu tay bị nhiễu (vải che / tay sát mép) — hãy đưa tay vào giữa khung hình.', 2500);
            }
          } else if (app.isTranslating && (app.currentMode === UserModes.POV_SPEAK || app.currentMode === UserModes.OBSERVER)) {
            let detection = null;
            const pipelineOpts = { isWebcamMode: true, isLeftHanded: app.isLeftHanded };
            if (app.currentMode === UserModes.OBSERVER) {
              const faceNowMs = timestamp || performance.now();
              const allowFaceByBudget = !app.budgetController || app.budgetController.shouldRun(TaskPriority.PROSODY_AU);
              const allowFaceByRate = (faceNowMs - app._lastObserverFaceDetectMs) >= 33;
              if (app.faceEngine && app.faceEngine.isReady && allowFaceByBudget && allowFaceByRate) {
                app._lastObserverFaceDetectMs = faceNowMs;
                const faceRes = app.faceEngine.detect(inputEl, prep.timestamp);
                if (faceRes && faceRes.landmarks) {
                  pipelineOpts.faceLandmarks = faceRes.landmarks;
                }
              }
              detection = app.observerPipeline.processFrame(poseLandmarks, leftSmoothed, rightSmoothed, timestamp, pipelineOpts);
            } else {
              detection = app.povPipeline.processFrame(leftSmoothed, rightSmoothed, timestamp, pipelineOpts);
            }

            if (detection) {
              app._handleSignDetected(detection);
            } else {
              const activePipeline = app.currentMode === UserModes.OBSERVER ? app.observerPipeline : app.povPipeline;
              const pendingSeq = activePipeline && typeof activePipeline.takeCompletedSequence === 'function' ? activePipeline.takeCompletedSequence() : null;
              if (pendingSeq) {
                app._trySignNetFallback(pendingSeq, activePipeline, timestamp);
              } else if (!leftSmoothed && !rightSmoothed) {
                if (app.gestureSpamGuard) {
                  app.gestureSpamGuard.evaluate(null, false);
                }
                if (app.sentenceBuilder && typeof app.sentenceBuilder.checkSilenceTimeout === 'function') {
                  app.sentenceBuilder.checkSilenceTimeout(timestamp || performance.now());
                }
              } else if (app.sentenceBuilder && typeof app.sentenceBuilder.checkSilenceTimeout === 'function') {
                app.sentenceBuilder.checkSilenceTimeout(timestamp || performance.now());
              }
            }
          }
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
    const app = this.app;
    const lesson = app.activeLesson;
    if (app.tutorCtrl && typeof app.tutorCtrl.getEffectivePassThreshold === 'function') {
      return app.tutorCtrl.getEffectivePassThreshold(lesson);
    }
    const coach = app.vslGestureCoach || app.tutorCtrl?.gestureCoach;
    if (coach && typeof coach.getEffectiveThreshold === 'function') {
      return coach.getEffectiveThreshold(lesson?.id, lesson);
    }
    const lessonMin = Number(lesson?.targetRule?.minScore);
    return Number.isFinite(lessonMin) && lessonMin > 0 ? lessonMin : 75;
  }

  _extractJointFeedback(evalRes) {
    const breakdown = evalRes?.breakdown;
    if (!breakdown || typeof breakdown !== 'object') return '';
    if (typeof breakdown.jointTip === 'string' && breakdown.jointTip.trim()) {
      return breakdown.jointTip.trim();
    }
    if (Array.isArray(breakdown.jointErrors) && breakdown.jointErrors.length > 0) {
      const first = breakdown.jointErrors[0];
      if (typeof first === 'string' && first.trim()) return first.trim();
      if (first && typeof first === 'object') {
        const msg = first.tip || first.message || first.advice || first.feedback || '';
        if (typeof msg === 'string' && msg.trim()) return msg.trim();
      }
    }
    return '';
  }

  _trackTutorPracticeAttempt(activeHand, evalRes, effectiveThreshold, nowMs, qualityBlocked) {
    const app = this.app;
    const lesson = app.activeLesson;
    if (!lesson || !lesson.id) return null;

    const lessonId = String(lesson.id);
    const isPassing = Boolean(evalRes && (evalRes.isPassed || evalRes.score >= effectiveThreshold));

    if (!activeHand || activeHand.length < 21 || isPassing || app.gestureEvaluator?.hasCelebrated) {
      if (isPassing || app.gestureEvaluator?.hasCelebrated) {
        app._tutorPracticeWindow = null;
      }
      return null;
    }

    // Không ghi nhận thất bại khi frame bị Quality Gate 3 chặn
    if (qualityBlocked) return null;

    const attemptWindowMs = Number.isFinite(Number(app._tutorAttemptWindowMs))
      ? Math.max(250, Number(app._tutorAttemptWindowMs))
      : 3000;
    const gapResetMs = 1200;

    let win = app._tutorPracticeWindow;
    if (!win || win.lessonId !== lessonId || (nowMs - win.lastHandSeenMs) > gapResetMs) {
      win = {
        lessonId,
        windowStartMs: nowMs,
        lastHandSeenMs: nowMs,
        peakScore: evalRes?.score || 0,
        peakBreakdown: evalRes?.breakdown || null,
        lastRecordedAtMs: win && win.lessonId === lessonId ? win.lastRecordedAtMs : 0
      };
      app._tutorPracticeWindow = win;
    }

    win.lastHandSeenMs = nowMs;
    const currentScore = Number(evalRes?.score) || 0;
    const currentHasJointDetail = Boolean(this._extractJointFeedback(evalRes));
    const peakHasJointDetail = Boolean(this._extractJointFeedback({ breakdown: win.peakBreakdown }));
    if (currentScore >= win.peakScore || (currentHasJointDetail && !peakHasJointDetail)) {
      win.peakScore = Math.max(win.peakScore, currentScore);
      if (evalRes?.breakdown) {
        win.peakBreakdown = evalRes.breakdown;
      }
    }

    const windowElapsed = nowMs - win.windowStartMs;
    const sinceLastRecord = win.lastRecordedAtMs > 0 ? (nowMs - win.lastRecordedAtMs) : attemptWindowMs;
    if (windowElapsed >= attemptWindowMs && sinceLastRecord >= attemptWindowMs) {
      const recordedScore = win.peakScore;
      const recordedBreakdown = win.peakBreakdown;
      win.lastRecordedAtMs = nowMs;
      win.windowStartMs = nowMs;
      win.peakScore = 0;
      win.peakBreakdown = null;

      if (app.tutorCtrl && typeof app.tutorCtrl.recordPracticeAttempt === 'function') {
        return app.tutorCtrl.recordPracticeAttempt(recordedScore, recordedBreakdown, { lesson });
      }
      const coach = app.vslGestureCoach || app.tutorCtrl?.gestureCoach;
      if (coach && typeof coach.recordAttempt === 'function') {
        return coach.recordAttempt(lessonId, recordedScore, lesson, recordedBreakdown);
      }
    }

    return null;
  }

  _runTutorFrameEvaluation(leftSmoothed, rightSmoothed, frameMeta = {}) {
    const app = this.app;
    const tCanvas = app.dom.tutorSkeletonCanvas;
    const tCtx = tCanvas.getContext('2d');
    const tw = 340;
    const th = 190;
    if (tCanvas.width !== tw) tCanvas.width = tw;
    if (tCanvas.height !== th) tCanvas.height = th;
    tCtx.clearRect(0, 0, tw, th);

    if (app.dom.tutorVideo && app.cameraMgr && app.cameraMgr.stream) {
      if (app.dom.tutorVideo.srcObject !== app.cameraMgr.stream) {
        app.dom.tutorVideo.srcObject = app.cameraMgr.stream;
        app.dom.tutorVideo.play().catch(() => {});
      }
    }

    const nowMs = Number.isFinite(frameMeta.timestampMs)
      ? frameMeta.timestampMs
      : (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const qualityBlocked = typeof frameMeta.qualityBlocked === 'boolean'
      ? frameMeta.qualityBlocked
      : (typeof app._isFrameQualityBlocked === 'function'
        ? Boolean(app._isFrameQualityBlocked(app.lastQualityFlags))
        : isFrameQualityBlocked(app.lastQualityFlags));

    const isLeftHanded = Boolean(app.isLeftHanded);
    let activeHand = null;
    let secondaryHand = null;
    let handedness = isLeftHanded ? 'Left' : 'Right';
    if (isLeftHanded) {
      if (leftSmoothed) {
        activeHand = leftSmoothed;
        handedness = 'Left';
        secondaryHand = rightSmoothed || null;
      } else if (rightSmoothed) {
        activeHand = rightSmoothed;
        handedness = 'Right';
      }
    } else if (rightSmoothed) {
      activeHand = rightSmoothed;
      handedness = 'Right';
      secondaryHand = leftSmoothed || null;
    } else if (leftSmoothed) {
      activeHand = leftSmoothed;
      handedness = 'Left';
    }

    let effectiveThreshold = this._getTutorEffectiveThreshold();
    const isMirrored = Boolean((app.cameraMgr ?? app.cameraManager)?.isFlipped);
    const evalOptions = {
      handedness,
      isLeftHanded,
      isMirrored,
      secondaryHand,
      timestampMs: nowMs,
      qualityBlocked,
      passThreshold: effectiveThreshold,
      ...(frameMeta.frameWidth && frameMeta.frameHeight
        ? { aspectRatio: frameMeta.frameWidth / frameMeta.frameHeight }
        : {})
    };

    // Đánh giá cử chỉ qua GestureEvaluator (tính toán mỗi 2 frame để tối ưu 60 FPS, vẽ khung xương mỗi frame)
    // Quality Gate 3: không đẩy frame bị nhiễu/vải che/sát mép vào evaluator để tránh đầu độc motionHistory hoặc reset chuỗi đạt
    app._tutorEvalCounter = (app._tutorEvalCounter || 0) + 1;
    if (qualityBlocked && activeHand) {
      const prev = app._cachedTutorEvalRes;
      app._cachedTutorEvalRes = {
        score: prev?.score || 0,
        isPassed: false,
        feedback: 'Tín hiệu tay hơi mờ hoặc sát mép — hãy đưa bàn tay vào giữa khung hình nhé.',
        breakdown: prev?.breakdown || { fingerMatch: 0, wristMatch: 0, motionMatch: 0, jointErrors: [], jointTip: '' },
        qualityBlocked: true
      };
    } else if (
      (app._tutorEvalCounter % 2 === 0 || !app._cachedTutorEvalRes || frameMeta.forceEval) &&
      app.gestureEvaluator &&
      typeof app.gestureEvaluator.evaluate === 'function'
    ) {
      app._cachedTutorEvalRes = app.gestureEvaluator.evaluate(activeHand, app.activeLesson, evalOptions);
    }

    const evalRes = app._cachedTutorEvalRes || {
      score: 0,
      isPassed: false,
      feedback: 'Hãy đưa bàn tay vào khung hình camera...',
      breakdown: { fingerMatch: 0, wristMatch: 0, motionMatch: 0 }
    };

    // Ghi nhận cửa sổ luyện tập chưa đạt (~3s) để VslGestureCoach kích hoạt hỗ trợ 0.5x & ngưỡng 65% khi học viên gặp khó 3 lần
    const attemptFeedback = this._trackTutorPracticeAttempt(activeHand, evalRes, effectiveThreshold, nowMs, qualityBlocked);
    if (attemptFeedback) {
      effectiveThreshold = this._getTutorEffectiveThreshold();
    }

    const isPassingScore = !qualityBlocked && Boolean(evalRes.isPassed || evalRes.score >= effectiveThreshold);
    const specificJointFeedback = this._extractJointFeedback(evalRes);
    const coachFeedbackText = specificJointFeedback || evalRes.feedback;

    if (activeHand && activeHand.length >= 21) {
      const handColor = isPassingScore ? '#22C55E' : '#38BDF8';
      tCtx.save();
      tCtx.strokeStyle = handColor;
      tCtx.lineWidth = 3;
      tCtx.lineCap = 'round';
      TUTOR_HAND_CONNECTIONS.forEach(([i, j]) => {
        const p1 = activeHand[i];
        const p2 = activeHand[j];
        if (p1 && p2) {
          tCtx.beginPath();
          tCtx.moveTo((1 - p1.x) * tw, p1.y * th);
          tCtx.lineTo((1 - p2.x) * tw, p2.y * th);
          tCtx.stroke();
        }
      });
      activeHand.forEach((p, idx) => {
        tCtx.beginPath();
        tCtx.arc((1 - p.x) * tw, p.y * th, idx === 4 || idx === 8 ? 4.5 : 3, 0, Math.PI * 2);
        tCtx.fillStyle = '#FFFFFF';
        tCtx.fill();
      });
      tCtx.restore();
    }

    const tutorLang = getLanguage();
    const guideStep = (app.gestureEvaluator && typeof app.gestureEvaluator.getPlacementStep === 'function')
      ? app.gestureEvaluator.getPlacementStep(activeHand, Boolean(app.isSignerLocked))
      : { step: 1, key: 'bring_hand', text: '' };
    if (!activeHand) {
      if (app.dom.tutorAccuracyDot) app.dom.tutorAccuracyDot.style.background = '#94A3B8';
      if (app.dom.tutorAccuracyBadge) {
        app.dom.tutorAccuracyBadge.style.borderColor = '#64748B';
        app.dom.tutorAccuracyBadge.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
      }
      if (app.dom.tutorAccuracyText) {
        app.dom.tutorAccuracyText.textContent = tutorLang === 'en' ? '⏳ Watching: Bring hand into camera frame' : '⏳ Đang quan sát: Đưa bàn tay vào khung hình';
      }
    } else if (isPassingScore) {
      if (app.dom.tutorAccuracyDot) app.dom.tutorAccuracyDot.style.background = '#22C55E';
      if (app.dom.tutorAccuracyBadge) {
        app.dom.tutorAccuracyBadge.style.borderColor = '#22C55E';
        app.dom.tutorAccuracyBadge.style.boxShadow = '0 0 16px rgba(34,197,94,0.5)';
      }
      if (app.dom.tutorAccuracyText) {
        app.dom.tutorAccuracyText.textContent = tutorLang === 'en' ? `✓ YOU ARE DOING IT RIGHT! (${evalRes.score}%)` : `✓ BẠN ĐANG LÀM ĐÚNG! (${evalRes.score}%)`;
      }
    } else {
      if (app.dom.tutorAccuracyDot) app.dom.tutorAccuracyDot.style.background = '#F59E0B';
      if (app.dom.tutorAccuracyBadge) {
        app.dom.tutorAccuracyBadge.style.borderColor = '#F59E0B';
        app.dom.tutorAccuracyBadge.style.boxShadow = '0 0 12px rgba(245,158,11,0.4)';
      }
      if (app.dom.tutorAccuracyText) {
        app.dom.tutorAccuracyText.textContent = tutorLang === 'en' ? `⚠️ Adjust: ${coachFeedbackText}` : `⚠️ Cần chỉnh: ${coachFeedbackText}`;
      }
    }

    if (app.dom.tutorLiveScoreVal) app.dom.tutorLiveScoreVal.textContent = `${evalRes.score}%`;
    if (app.dom.tutorScoreCircle) {
      app.dom.tutorScoreCircle.textContent = `${evalRes.score}%`;
      app.dom.tutorScoreCircle.style.borderColor = isPassingScore ? 'var(--accent-green)' : 'var(--primary-cyan)';
      app.dom.tutorScoreCircle.style.color = isPassingScore ? 'var(--accent-green)' : 'var(--primary-cyan)';
    }
    if (app.dom.tutorScoreFill) {
      app.dom.tutorScoreFill.style.width = `${evalRes.score}%`;
    }
    if (app.dom.tutorFeedbackMessage) {
      if (!activeHand) {
        app.dom.tutorFeedbackMessage.textContent = guideStep.text;
      } else if (qualityBlocked) {
        app.dom.tutorFeedbackMessage.textContent = evalRes.feedback;
      } else if (!app.isSignerLocked) {
        app.dom.tutorFeedbackMessage.textContent = guideStep.text;
      } else {
        app.dom.tutorFeedbackMessage.textContent = coachFeedbackText;
      }
    }

    // Đánh giá thử thách tương tác AI Quiz (VSL Platform)
    if (app.quizEngine && !app.quizEngine.isCompleted) {
      let detectedQuizToken = null;
      const currentQuizQ = (app.quizEngine && typeof app.quizEngine.getCurrentQuestion === 'function') ? app.quizEngine.getCurrentQuestion() : null;
      const lessonToken = app.activeLesson ? (app.activeLesson.signKey || app.activeLesson.id) : null;
      if (evalRes && evalRes.isPassed && currentQuizQ && lessonToken && (lessonToken === currentQuizQ.expectedToken || app.activeLesson.id === currentQuizQ.expectedToken)) {
        detectedQuizToken = currentQuizQ.expectedToken;
      }
      if (detectedQuizToken) {
        const quizRes = app.quizEngine.evaluateGesture(detectedQuizToken, (evalRes.score || 70) / 100);
        const feedbackEl = document.getElementById('quizStatusFeedback');
        if (feedbackEl && quizRes) {
          feedbackEl.textContent = quizRes.feedback;
          if (quizRes.status === 'CORRECT' || quizRes.status === 'FINISHED') {
            feedbackEl.style.color = '#22C55E';
            app.tts.speak(quizRes.feedback, 'vi', true);
            app._updateQuizUi();
          } else {
            feedbackEl.style.color = 'var(--primary-cyan)';
          }
        }
      }
    }
  }

  updateSignNetStatus() {
    const app = this.app;
    if (!app._stripAiStatusEl && typeof document !== 'undefined') {
      app._stripAiStatusEl = document.getElementById('stripAiStatus');
    }
    const el = app._stripAiStatusEl;
    if (!el) return;
    const ready = Boolean(app.signNetInference && typeof app.signNetInference.isReady === 'function' && app.signNetInference.isReady());
    app._signNetReady = ready;
    const text = ready ? 'SignNet: REAL' : 'SignNet: dang tai / DTW dang chay';
    const color = ready ? 'var(--accent-green)' : '#F59E0B';
    if (app._lastSignNetStatusText !== text) {
      app._lastSignNetStatusText = text;
      if (el.textContent !== text) el.textContent = text;
    }
    if (app._lastSignNetStatusColor !== color) {
      app._lastSignNetStatusColor = color;
      el.style.color = color;
    }
  }

  async trySignNetFallback(seq, pipeline, timestamp, predictFn) {
    const app = this.app;
    if (!seq || app._signNetBusy) return;
    if (!app.signNetInference || !app.signNetInference.isReady()) { this.updateSignNetStatus(); return; }
    app._signNetBusy = true;
    try {
      const res = predictFn ? await predictFn(seq) : await app.signNetInference.predict(seq);
      if (!res || !res.label || res.label === 'unknown' || res.label === 'none') return;
      const viLabel = VSL_LABEL_MAP[res.label] || res.label;
      const rawTop = Array.isArray(res.topCandidates) && res.topCandidates.length > 0
        ? res.topCandidates
        : (Array.isArray(res.top3) ? res.top3 : null);
      const topCandidates = rawTop
        ? rawTop
            .filter(c => c && (c.label || c.token))
            .map(c => ({
              label: c.label || c.token,
              confidence: c.confidence !== undefined ? c.confidence : c.prob
            }))
        : [{ label: res.label, confidence: res.confidence }];
      const nmmState = pipeline && typeof pipeline.getNmmState === 'function' ? pipeline.getNmmState() : undefined;
      const pred = {
        label: res.label,
        title: viLabel,
        spokenVi: viLabel,
        confidence: res.confidence,
        margin: res.margin,
        topCandidates,
        source: 'signnet-real',
        ...(nmmState ? { nmmState } : {})
      };
      const signNetPass = res.confidence >= 0.65 && (res.margin === undefined || res.margin >= 0.10);
      const gateRes = (signNetPass && pipeline && pipeline.gate) ? pipeline.gate.evaluate(pred, timestamp || performance.now()) : { pass: false, prediction: pred };
      if (gateRes.pass) {
        this.handleSignDetected({
          type: 'dynamic',
          source: 'signnet-real',
          topCandidates,
          ...(nmmState ? { nmmState } : {}),
          ...gateRes.prediction
        });
      }
    } catch (err) {
      console.warn('[SignCamApp] SignNet predict loi, giu DTW/static:', err);
    } finally {
      app._signNetBusy = false;
    }
  }

  handleSignDetected(detection) {
    const app = this.app;
    const { label, title, confidence, spokenVi, margin, alias } = detection;

    const matchedVocab = VOCABULARY.find(v =>
      v.label === label ||
      v.id === label ||
      v.staticRule === label ||
      (alias && (v.label === alias || v.staticRule === alias || v.id === alias))
    );
    const templateVi = VSL_LABEL_MAP[label];
    const displayText = matchedVocab ? matchedVocab.vi : (title && title !== label ? title : (templateVi || title || label));
    const subText = matchedVocab ? (matchedVocab.category ? `${matchedVocab.category} · Thủ ngữ VSL` : 'Thủ ngữ VSL chuẩn') : 'Thủ ngữ VSL';
    const textToSpeak = spokenVi || matchedVocab?.spokenVi || displayText;

    // Cập nhật UI (100% Thuần Việt, loại bỏ hoàn toàn tiếng Anh và phiên âm IPA)
    if (app.dom.detectedText) app.dom.detectedText.textContent = displayText;
    if (app.dom.detectedSubText) app.dom.detectedSubText.textContent = subText;
    app._updateHandTrackingHud(true, app.smoothedLatency, displayText);
    if (app.dom.detectedIpa) {
      app.dom.detectedIpa.textContent = '';
      app.dom.detectedIpa.style.display = 'none';
    }

    const confPercent = Math.min(100, Math.round(confidence * 100));
    if (app.dom.confidenceGauge) app.dom.confidenceGauge.textContent = `${confPercent}%`;
    if (app.dom.marginVal) app.dom.marginVal.textContent = margin !== undefined ? margin.toFixed(2) : '0.45';

    // Kiểm soát phát âm chống spam: Chỉ phát âm ĐÚNG 1 LẦN khi bắt đầu giơ cử chỉ (Rising Edge)
    const token = matchedVocab?.label || label;
    const shouldSpeak = app.gestureSpamGuard ? app.gestureSpamGuard.evaluate(token, true) : true;

    if (shouldSpeak) {
      const nowMs = typeof detection?.timestamp === 'number' && Number.isFinite(detection.timestamp)
        ? detection.timestamp
        : performance.now();
      const grammaticalMarker = detection?.nmmState?.marker || detection?.grammaticalMarker || detection?.nmm || null;
      const directionalAgreement = detection?.directionalAgreement || null;
      const beamCandidates = this._extractBeamCandidates(detection, token);

      if (app.sentenceBuilder && typeof app.sentenceBuilder.addBeamStep === 'function') {
        app.sentenceBuilder.addBeamStep(beamCandidates, {
          nmm: grammaticalMarker,
          grammaticalMarker,
          directionalAgreement,
          timestamp: nowMs
        });
      } else if (app.sentenceBuilder && typeof app.sentenceBuilder.addToken === 'function') {
        app.sentenceBuilder.addToken(
          token,
          nowMs,
          grammaticalMarker ? { grammaticalMarker } : {}
        );
      }
      if (typeof app._updatePredictions === 'function') {
        app._updatePredictions(token);
      }
    }

    if (app.currentMode === UserModes.POV_SPEAK || app.currentMode === UserModes.OBSERVER) {
      if (shouldSpeak) {
        app._lastSpokenSignText = textToSpeak;
        app._lastSpokenSignTime = performance.now();
        app.tts.speak(textToSpeak, 'vi');
        app.deviceHub.sendSpeakerCommand(token);
        app._addDialogueItem('Người khiếm thính (Bạn)', displayText, true);
      }
    }

    // Avatar (không ghi đè khi người dùng đang phát chuỗi thủ công)
    if (app.currentMode === UserModes.POV_AVATAR) {
      if (app.heroAvatarRenderer && performance.now() >= (app._manualAvatarActiveUntil || 0)) {
        app.heroAvatarRenderer.playSign(token);
        if (app.dom.heroAvatarCurrentPose) app.dom.heroAvatarCurrentPose.textContent = displayText;
        if (app.dom.heroPhraseHintText) {
          app.dom.heroPhraseHintText.textContent = `Đang thực hiện cử chỉ: "${token}"`;
        }
      }
      if (app.avatarRenderer) {
        app.avatarRenderer.playSign(token);
        if (app.dom.avatarCurrentPose) app.dom.avatarCurrentPose.textContent = displayText;
      }
    }
  }

  connectAvatarLandmarks(leftHand, rightHand) {
    const app = this.app;
    const hero = app.heroAvatarRenderer;
    if (!hero || typeof hero.updateLandmarks !== 'function') return;
    hero.updateLandmarks({
      leftHand,
      rightHand,
      mirrored: Boolean(app.cameraMgr && app.cameraMgr.isFlipped)
    });
  }
}
