/**
 * Speech practice progress feedback, coaching updates, attempt recording,
 * breakdown progress bars, and mic toggle controls for SpeechTutorController.
 */

import {
  DEFAULT_PASS_SCORE,
  SCAFFOLD_PASS_SCORE
} from '../../../speechTutor/pedagogy/index.js';
import { fireCelebrationConfetti } from '../../effects/confettiCelebration.js';

export const DIFFICULTY_LABELS = Object.freeze({
  1: 'Dễ',
  2: 'Vừa',
  3: 'Khó'
});

export function formatStars(count) {
  const n = Math.max(0, Math.min(3, Math.floor(Number(count) || 0)));
  return n > 0 ? '★'.repeat(n) : '';
}

export function getDifficultyLabel(difficulty) {
  return DIFFICULTY_LABELS[Number(difficulty)] || 'Dễ';
}

export function handlePracticeProgress(ctrl, data = {}) {
  const score = Math.round(Number(data.score) || 0);
  const effectiveThreshold = ctrl.speechPracticeEngine?.passThreshold || DEFAULT_PASS_SCORE;

  if (ctrl.dom.speechLiveScoreVal) ctrl.dom.speechLiveScoreVal.textContent = `${score}%`;
  if (ctrl.dom.speechScoreCircle) {
    ctrl.dom.speechScoreCircle.textContent = `${score}%`;
    ctrl.dom.speechScoreCircle.style.borderColor =
      score >= effectiveThreshold ? 'var(--accent-green)' : (score >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)');
    ctrl.dom.speechScoreCircle.style.color =
      score >= effectiveThreshold ? 'var(--accent-green)' : (score >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)');
  }
  if (ctrl.dom.speechScoreFill) {
    ctrl.dom.speechScoreFill.style.width = `${score}%`;
  }
  if (ctrl.dom.speechLivePitchHz) {
    ctrl.dom.speechLivePitchHz.textContent = `${data.pitch || 0} Hz`;
  }
  if (ctrl.dom.speechFeedbackMessage && data.feedback) {
    ctrl.dom.speechFeedbackMessage.textContent = data.feedback;
  }

  // Cập nhật 3 thanh điểm thành phần + thanh giữ ổn định 450ms
  const breakdown = data.breakdown || {};
  ctrl._updateBreakdownUI(breakdown);

  // Theo dõi chu kỳ phát âm để ghi nhận attempt khi người học thử nhưng chưa đạt
  const isSpeakingFrame = (Number(data.volume) || 0) > 8 || score > 0;
  if (isSpeakingFrame) {
    ctrl._inUtterance = true;
    if (score >= ctrl._utterancePeakScore) {
      ctrl._utterancePeakScore = score;
      ctrl._utterancePeakBreakdown = { ...breakdown };
    }
  } else if (ctrl._inUtterance) {
    ctrl._inUtterance = false;
    if (!ctrl._utteranceSucceeded && ctrl.activeSpeechLesson && ctrl._utterancePeakScore > 0) {
      ctrl.recordPracticeAttempt(ctrl._utterancePeakScore, ctrl._utterancePeakBreakdown);
    }
    ctrl._utterancePeakScore = 0;
    ctrl._utterancePeakBreakdown = null;
    ctrl._utteranceSucceeded = false;
  }

  // Cập nhật phản hồi tâm lý cảm thông + tự động kích hoạt scaffolding (68%) khi attempt >= 3
  if (ctrl.activeSpeechLesson && (isSpeakingFrame || typeof data.attemptCount === 'number')) {
    const coaching = ctrl.learnerCoach.generateCoachingFeedback({
      lesson: ctrl.activeSpeechLesson,
      scores: {
        total: score,
        mouth: breakdown.mouth,
        breath: breakdown.breath,
        pitch: breakdown.pitch
      },
      attemptCount: typeof data.attemptCount === 'number' ? data.attemptCount : undefined
    });
    if (coaching.needsBreakHint || coaching.effectivePassScore <= SCAFFOLD_PASS_SCORE) {
      ctrl.speechPracticeEngine?.setPassThreshold(SCAFFOLD_PASS_SCORE);
    }
    ctrl._updateCoachMessage(coaching.headline, coaching.singleActionTip, coaching.tone);
  }

  // Cập nhật biểu đồ sóng âm thời gian thực
  if (ctrl.speechWaveformChart && data.waveformBuffer) {
    ctrl.speechWaveformChart.update(data.waveformBuffer, data.rms);
    if (ctrl.dom.waveformMatchStatus) {
      ctrl.dom.waveformMatchStatus.textContent =
        score >= effectiveThreshold ? '✓ Sóng âm khớp xuất sắc' : (score >= 50 ? 'Đang so khớp sóng âm...' : 'Dải sóng mục tiêu');
      ctrl.dom.waveformMatchStatus.style.color =
        score >= effectiveThreshold ? 'var(--accent-green)' : (score >= 50 ? 'var(--primary-cyan)' : 'var(--text-muted)');
    }
  }
}

export function recordPracticeAttempt(ctrl, score, breakdown = null) {
  if (!ctrl.activeSpeechLesson) return null;
  const attemptRes = ctrl.learnerCoach.recordAttempt(
    ctrl.activeSpeechLesson.id,
    score,
    ctrl.activeSpeechLesson
  );

  if (attemptRes.needsBreakHint || attemptRes.effectivePassScore <= SCAFFOLD_PASS_SCORE) {
    ctrl.speechPracticeEngine?.setPassThreshold(SCAFFOLD_PASS_SCORE);
  }

  let headline = attemptRes.headline;
  let tip = attemptRes.singleActionTip;
  if (breakdown && typeof breakdown === 'object') {
    const coaching = ctrl.learnerCoach.generateCoachingFeedback({
      lesson: ctrl.activeSpeechLesson,
      scores: {
        total: score,
        mouth: breakdown.mouth,
        breath: breakdown.breath,
        pitch: breakdown.pitch
      },
      attemptCount: attemptRes.attemptCount
    });
    headline = coaching.headline;
    tip = coaching.singleActionTip;
  }

  ctrl._updateCoachMessage(headline, tip, attemptRes.tone);
  return attemptRes;
}

export function handlePracticeSuccess(ctrl, lesson, score) {
  const activeLesson = lesson || ctrl.activeSpeechLesson;
  if (!activeLesson) return null;

  ctrl._utteranceSucceeded = true;
  ctrl._inUtterance = false;
  ctrl._utterancePeakScore = 0;
  ctrl._utterancePeakBreakdown = null;

  const coachRes = ctrl.learnerCoach.recordAttempt(activeLesson.id, score, activeLesson);
  const result = ctrl.rewardSystem.recordPracticeResult({
    lesson: activeLesson,
    score,
    attempts: coachRes.attemptCount
  });
  ctrl.dailyGoal.recordCompletion({
    source: 'speech',
    lessonId: activeLesson.id
  });

  ctrl._updateCoachMessage(coachRes.headline, coachRes.singleActionTip, 'celebrate');
  ctrl.renderGamificationBar();
  if (ctrl.app?.tutorCtrl && typeof ctrl.app.tutorCtrl.renderProgressBar === 'function') {
    ctrl.app.tutorCtrl.renderProgressBar();
  }
  ctrl.renderLessons(ctrl.activeSpeechCategory || activeLesson.category || 'alphabet', {
    skipReloadLesson: true
  });

  fireCelebrationConfetti();

  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      Array.isArray(result.hapticCelebrationPattern)
    ) {
      navigator.vibrate(result.hapticCelebrationPattern);
    }
  } catch {}

  const starsText = formatStars(result.stars) || '✨';
  const badgesText = result.newlyUnlockedBadges.length > 0
    ? ` · Huy hiệu mới: ${result.newlyUnlockedBadges.map((b) => b.title).join(', ')}`
    : '';
  ctrl.app.showToast(
    `🎉 Xuất sắc ${score}%! ${starsText} +${result.xpGained} XP — "${activeLesson.title}"${badgesText}`
  );

  return result;
}

export function updateBreakdownUI(ctrl, breakdown = {}) {
  const hasMouth = typeof breakdown.mouth === 'number' && Number.isFinite(breakdown.mouth);
  const mouthVal = hasMouth ? Math.max(0, Math.min(100, Math.round(breakdown.mouth))) : 0;
  const breathVal = Math.max(0, Math.min(100, Math.round(Number(breakdown.breath) || 0)));
  const pitchVal = Math.max(0, Math.min(100, Math.round(Number(breakdown.pitch) || 0)));
  const holdRatio = Math.max(0, Math.min(1, Number(breakdown.holdProgress) || 0));
  const holdPct = Math.round(holdRatio * 100);

  if (ctrl.dom.speechPillarMouthVal) {
    ctrl.dom.speechPillarMouthVal.textContent = hasMouth ? `${mouthVal}%` : '--';
  }
  if (ctrl.dom.speechPillarMouthBar) {
    ctrl.dom.speechPillarMouthBar.style.width = `${hasMouth ? mouthVal : 0}%`;
  }
  if (ctrl.dom.speechPillarBreathVal) {
    ctrl.dom.speechPillarBreathVal.textContent = `${breathVal}%`;
  }
  if (ctrl.dom.speechPillarBreathBar) {
    ctrl.dom.speechPillarBreathBar.style.width = `${breathVal}%`;
  }
  if (ctrl.dom.speechPillarPitchVal) {
    ctrl.dom.speechPillarPitchVal.textContent = `${pitchVal}%`;
  }
  if (ctrl.dom.speechPillarPitchBar) {
    ctrl.dom.speechPillarPitchBar.style.width = `${pitchVal}%`;
  }
  if (ctrl.dom.speechHoldProgressBar) {
    ctrl.dom.speechHoldProgressBar.style.width = `${holdPct}%`;
    ctrl.dom.speechHoldProgressBar.setAttribute?.('aria-valuenow', String(holdPct));
  }
  if (ctrl.dom.speechHoldProgressVal) {
    ctrl.dom.speechHoldProgressVal.textContent = `${holdPct}%`;
  }
}

export function updateCoachMessage(ctrl, headline, tip, tone = 'encourage') {
  if (ctrl.dom.speechCoachHeadline && headline) {
    ctrl.dom.speechCoachHeadline.textContent = headline;
    if (ctrl.dom.speechCoachHeadline.dataset) {
      ctrl.dom.speechCoachHeadline.dataset.tone = tone;
    }
    if (ctrl.dom.speechCoachHeadline.style) {
      ctrl.dom.speechCoachHeadline.style.color = '';
    }
  }
  if (ctrl.dom.speechCoachTip && tip) {
    ctrl.dom.speechCoachTip.textContent = tip;
  }
}

export async function togglePractice(ctrl) {
  if (!ctrl.speechPracticeEngine) return;

  if (ctrl.isSpeechPracticing) {
    if (ctrl._inUtterance && !ctrl._utteranceSucceeded && ctrl._utterancePeakScore > 0) {
      ctrl.recordPracticeAttempt(ctrl._utterancePeakScore, ctrl._utterancePeakBreakdown);
    }
    ctrl._inUtterance = false;
    ctrl._utterancePeakScore = 0;
    ctrl._utterancePeakBreakdown = null;
    ctrl._utteranceSucceeded = false;

    ctrl.speechPracticeEngine.stop();
    if (ctrl.breathingPacer?.isRunning()) {
      ctrl.stopBreathingPacer();
    }
    ctrl.isSpeechPracticing = false;
    ctrl.app.isSpeechPracticing = false;
    ctrl.updateSpeechMicUi();
    ctrl.app.showToast('Đã dừng luyện âm.');
  } else {
    const ok = await ctrl.speechPracticeEngine.start(ctrl.activeSpeechLesson);
    if (ok) {
      ctrl.isSpeechPracticing = true;
      ctrl.app.isSpeechPracticing = true;
      ctrl.updateSpeechMicUi();
      ctrl.app.showToast('🎤 Microphone đang lắng nghe! Hãy phát âm to rõ ràng.');
    } else {
      ctrl.app.showToast('⚠️ Không thể kích hoạt microphone. Vui lòng cấp quyền truy cập mic.');
    }
  }
}

export function updateSpeechMicUi(ctrl) {
  if (ctrl.dom.speechMicStatusBadge) {
    ctrl.dom.speechMicStatusBadge.textContent = ctrl.isSpeechPracticing ? 'Đang Lắng Nghe...' : 'Sẵn Sàng';
    ctrl.dom.speechMicStatusBadge.style.color = ctrl.isSpeechPracticing ? 'var(--accent-green)' : 'var(--text-muted)';
  }
  if (ctrl.dom.speechMicActionIcon) {
    ctrl.dom.speechMicActionIcon.textContent = ctrl.isSpeechPracticing ? 'stop' : 'mic';
  }
  if (ctrl.dom.speechMicActionText) {
    ctrl.dom.speechMicActionText.textContent = ctrl.isSpeechPracticing ? 'Dừng Luyện Âm' : 'Bắt Đầu Luyện Âm';
  }
  if (ctrl.dom.btnToggleSpeechPractice) {
    ctrl.dom.btnToggleSpeechPractice.classList.toggle('primary', !ctrl.isSpeechPracticing);
  }
}
