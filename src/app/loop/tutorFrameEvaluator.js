/**
 * Chức năng duy nhất: Đánh giá cử chỉ từng khung hình trong chế độ Học Ký Hiệu (Sign Tutor), vẽ khung xương bàn tay lên `tutorSkeletonCanvas`, theo dõi cửa sổ luyện tập cho VslGestureCoach và chấm điểm AI Quiz.
 * Đầu vào: Instance `controller` (`InferenceLoopController`), landmarks tay trái/phải đã làm mượt và `frameMeta`.
 * Đầu ra: `TUTOR_HAND_CONNECTIONS`, `getTutorEffectiveThreshold`, `extractJointFeedback`, `trackTutorPracticeAttempt`, `runTutorFrameEvaluation`.
 * Phụ thuộc: `src/i18n/index.js`, `./frameInputPrep.js`.
 */

import { getLanguage } from '../../i18n/index.js';
import { pushTutorHandFrame } from '../../speechTutor/learnToTranslateBridge.js';
import { isFrameQualityBlocked } from './frameInputPrep.js';

export const TUTOR_HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17]
];

export function getTutorEffectiveThreshold(app) {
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

export function extractJointFeedback(evalRes) {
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

export function trackTutorPracticeAttempt(controller, activeHand, evalRes, effectiveThreshold, nowMs, qualityBlocked) {
  const app = controller.app;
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
  const currentHasJointDetail = Boolean(controller._extractJointFeedback(evalRes));
  const peakHasJointDetail = Boolean(controller._extractJointFeedback({ breakdown: win.peakBreakdown }));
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

export function runTutorFrameEvaluation(controller, leftSmoothed, rightSmoothed, frameMeta = {}) {
  const app = controller.app;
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

  let effectiveThreshold = controller._getTutorEffectiveThreshold();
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
    pushTutorHandFrame(app, {
      leftHand: handedness === 'Left' ? activeHand : secondaryHand,
      rightHand: handedness === 'Left' ? secondaryHand : activeHand,
      poseLandmarks: frameMeta.poseLandmarks || null,
      timestampMs: nowMs,
      qualityBlocked: false
    });
    app._cachedTutorEvalRes = app.gestureEvaluator.evaluate(activeHand, app.activeLesson, evalOptions);
  }

  const evalRes = app._cachedTutorEvalRes || {
    score: 0,
    isPassed: false,
    feedback: 'Hãy đưa bàn tay vào khung hình camera...',
    breakdown: { fingerMatch: 0, wristMatch: 0, motionMatch: 0 }
  };

  // Ghi nhận cửa sổ luyện tập chưa đạt (~3s) để VslGestureCoach kích hoạt hỗ trợ 0.5x & ngưỡng 65% khi học viên gặp khó 3 lần
  const attemptFeedback = controller._trackTutorPracticeAttempt(activeHand, evalRes, effectiveThreshold, nowMs, qualityBlocked);
  if (attemptFeedback) {
    effectiveThreshold = controller._getTutorEffectiveThreshold();
  }

  const isPassingScore = !qualityBlocked && Boolean(evalRes.isPassed || evalRes.score >= effectiveThreshold);
  const specificJointFeedback = controller._extractJointFeedback(evalRes);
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
