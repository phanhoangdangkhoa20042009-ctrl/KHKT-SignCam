/**
 * Chức năng duy nhất: Điều phối các tác vụ sau Tutor trong khung hình (Visual Viseme Speech Tutor, Studio Recording, Pipeline dịch cử chỉ POV/Observer), cập nhật trạng thái SignNet ONNX, chạy dự phòng `trySignNetFallback` và phát kết quả nhận diện thủ ngữ `handleSignDetected`.
 * Đầu vào: Instance `controller` (`InferenceLoopController`) hoặc `app`, dữ liệu khung hình, chuỗi đặc trưng `seq` và kết quả nhận diện `detection`.
 * Đầu ra: `runPostTutorFrameTasks`, `updateSignNetStatus`, `trySignNetFallback`, `handleSignDetected`.
 * Phụ thuộc: `src/config/modes.js`, `src/data/vocabulary.js`, `src/data/vslLabelMap.js`, `src/recognition/features/*`, `src/utils/adaptiveBudgetController.js`.
 */

import { UserModes } from '../../config/modes.js';
import { VOCABULARY } from '../../data/vocabulary.js';
import { VSL_LABEL_MAP } from '../../data/vslLabelMap.js';
import { extractPovFrameVector } from '../../recognition/features/povFeatures.js';
import { extractObserverFrameVector } from '../../recognition/features/observerFeatures.js';
import { TaskPriority } from '../../utils/adaptiveBudgetController.js';

/**
 * Chạy các bước 5.2 (Visual Viseme), Studio Recording và bước 6 (Pipeline dịch cử chỉ chính).
 */
export function runPostTutorFrameTasks(app, ctx) {
  const { inputEl, prepTimestamp, timestamp, poseLandmarks, leftSmoothed, rightSmoothed, qualityBlocked } = ctx;

  // 5.2. ĐO ĐẠC KHẨU HÌNH MIỆNG THỊ GIÁC (VISUAL VISEME SPEECH TUTOR)
  if (app.isSpeechPracticing && app.speechPracticeEngine && app.speechPracticeEngine.isListening && (!app.budgetController || app.budgetController.shouldRun(TaskPriority.PROSODY_AU))) {
    if (!app.faceEngine.isReady && !app.faceEngine.isLoading) {
      app.faceEngine.initialize();
    }
    if (app.faceEngine.isReady) {
      const faceRes = app.faceEngine.detect(inputEl, prepTimestamp);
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
        const faceRes = app.faceEngine.detect(inputEl, prepTimestamp);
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
      } else {
        if (!leftSmoothed && !rightSmoothed && app.gestureSpamGuard) {
          app.gestureSpamGuard.evaluate(null, false);
        }
        // Chỉ chốt câu khi tay KHÔNG đang thực hiện cử chỉ mới (tránh xóa dở câu khi đang ký từ tiếp theo)
        const isCurrentlyGesturing = Boolean(activePipeline?.segmenter?.isGesturing?.());
        if (isCurrentlyGesturing) {
          app.sentenceBuilder?.touchActivity?.(timestamp || performance.now());
        } else if (app.sentenceBuilder && typeof app.sentenceBuilder.checkSilenceTimeout === 'function') {
          app.sentenceBuilder.checkSilenceTimeout(timestamp || performance.now());
        }
      }
    }
  }
}

export function updateSignNetStatus(app) {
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

export async function trySignNetFallback(controller, seq, pipeline, timestamp, predictFn) {
  const app = controller.app;
  if (!seq || app._signNetBusy) return;
  if (!app.signNetInference || !app.signNetInference.isReady()) { controller.updateSignNetStatus(); return; }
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
    const signNetPass = res.confidence >= 0.24 && (res.margin === undefined || res.margin >= 0.02);
    const gateRes = (signNetPass && pipeline && pipeline.gate) ? pipeline.gate.evaluate(pred, timestamp || performance.now()) : { pass: false, prediction: pred };
    if (gateRes.pass) {
      controller.handleSignDetected({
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

export function handleSignDetected(controller, detection) {
  const app = controller.app;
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

  // Mọi token đã vượt qua DecisionGate đều phải được nạp vào bộ ghép câu (không bị GestureSpamGuard chặn mất từ trong câu)
  const token = matchedVocab?.label || label;
  const nowMs = typeof detection?.timestamp === 'number' && Number.isFinite(detection.timestamp)
    ? detection.timestamp
    : performance.now();
  const grammaticalMarker = detection?.nmmState?.marker || detection?.grammaticalMarker || detection?.nmm || null;
  const directionalAgreement = detection?.directionalAgreement || null;
  const beamCandidates = controller._extractBeamCandidates(detection, token);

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

  // Kiểm soát phát âm chống spam: Chỉ phát âm ĐÚNG 1 LẦN khi bắt đầu giơ cử chỉ (Rising Edge)
  const shouldSpeak = app.gestureSpamGuard ? app.gestureSpamGuard.evaluate(token, true) : true;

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
