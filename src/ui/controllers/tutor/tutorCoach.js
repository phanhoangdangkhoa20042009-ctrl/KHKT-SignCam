/**
 * tutorCoach - Micro-step gesture coach UI, adaptive pass-threshold sync,
 * practice attempt scaffolding, and lesson completion celebration/XP/TTS.
 */

import { fireCelebrationConfetti } from '../../effects/confettiCelebration.js';
import { formatVslStars } from './tutorCurriculumFilter.js';

export function updateCoachFeedbackUi(ctrl, headline, tip, tone = 'encourage') {
  if (ctrl.dom.tutorCoachHeadline && headline) {
    ctrl.dom.tutorCoachHeadline.textContent = headline;
    if (ctrl.dom.tutorCoachHeadline.dataset) {
      ctrl.dom.tutorCoachHeadline.dataset.tone = tone;
    }
    if (ctrl.dom.tutorCoachHeadline.style) {
      ctrl.dom.tutorCoachHeadline.style.color = '';
    }
  }
  if (ctrl.dom.tutorCoachTip && tip) {
    ctrl.dom.tutorCoachTip.textContent = tip;
  }
}

export function selectMicroStep(ctrl, stepIndex) {
  const lesson = ctrl.activeLesson;
  ctrl.gestureCoach.setStep(stepIndex, lesson?.id);
  const steps = ctrl.renderCoachCard(lesson);
  const current = steps[ctrl.gestureCoach.getCurrentStepIndex(lesson?.id)] || steps[0];
  if (current) {
    ctrl._updateCoachFeedbackUi(
      `${current.title}${lesson?.title ? ` — ${lesson.title}` : ''}`,
      current.instruction,
      'encourage'
    );
  }
  return current || null;
}

export function renderCoachCard(ctrl, lesson = ctrl.activeLesson) {
  const container = ctrl.dom.tutorMicroStepsList;
  const steps = ctrl.gestureCoach.getMicroSteps(lesson);
  if (!container) return steps;
  container.textContent = '';

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    for (const step of steps) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'listitem');
      btn.dataset.stepIndex = String(step.index);
      btn.dataset.stepKey = step.key;
      btn.className = `tutor-micro-step-btn${step.isCurrent ? ' active' : ''}`;
      if (step.isCurrent) {
        btn.setAttribute('aria-current', 'step');
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'micro-step-title';
      titleEl.textContent = `${step.completed ? '✓ ' : ''}${step.title}`;

      const descEl = document.createElement('div');
      descEl.className = 'micro-step-desc';
      descEl.textContent = step.instruction;

      btn.appendChild(titleEl);
      btn.appendChild(descEl);
      btn.addEventListener('click', () => {
        ctrl.selectMicroStep(step.index);
      });
      container.appendChild(btn);
    }
  }

  return steps;
}

export function getEffectivePassThreshold(ctrl, lesson = ctrl.activeLesson) {
  const targetLesson = lesson || ctrl.activeLesson;
  return ctrl.gestureCoach.getEffectiveThreshold(targetLesson?.id, targetLesson);
}

export function syncEvaluatorPassThreshold(ctrl, lesson = ctrl.activeLesson) {
  const evaluator = ctrl.app?.gestureEvaluator;
  if (!evaluator) return ctrl.getEffectivePassThreshold(lesson);
  const threshold = ctrl.getEffectivePassThreshold(lesson);
  if (typeof evaluator.setEffectiveThreshold === 'function') {
    evaluator.setEffectiveThreshold(threshold);
  } else if (typeof evaluator.setPassThreshold === 'function') {
    evaluator.setPassThreshold(threshold);
  }
  return threshold;
}

export function recordPracticeAttempt(
  ctrl,
  accuracy,
  breakdown = null,
  { lesson = ctrl.activeLesson, autoApplySlowSpeed = true } = {}
) {
  const targetLesson = lesson || ctrl.activeLesson;
  if (!targetLesson) return null;

  const score = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)));
  const coachFeedback = ctrl.gestureCoach.recordAttempt(targetLesson.id, score, targetLesson, breakdown);

  const displayTip = coachFeedback.jointTip
    ? `${coachFeedback.jointTip} (${coachFeedback.handTip})`
    : coachFeedback.handTip;
  ctrl._updateCoachFeedbackUi(coachFeedback.headline, displayTip, coachFeedback.tone);

  const effectiveThreshold = ctrl._syncEvaluatorPassThreshold(targetLesson);

  if (coachFeedback.suggestSlowSpeed) {
    if (autoApplySlowSpeed && ctrl.avatarPlaybackSpeed > 0.5) {
      ctrl.setAvatarPlaybackSpeed(0.5);
    }
    if (ctrl._scaffoldToastLessonId !== targetLesson.id) {
      ctrl._scaffoldToastLessonId = targetLesson.id;
      if (typeof ctrl.app?.showToast === 'function') {
        ctrl.app.showToast(
          `💡 Đã gợi ý tốc độ chậm 0.5x và hạ ngưỡng khích lệ xuống ${effectiveThreshold}% để bạn luyện thật thoải mái nhé!`
        );
      }
    }
  }

  return coachFeedback;
}

export function recordLessonCompletion(
  ctrl,
  lesson,
  accuracy = 90,
  { speakTts = true, breakdown = null } = {}
) {
  const targetLesson = lesson || ctrl.activeLesson;
  if (!targetLesson) return null;

  const score = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)));
  const coachFeedback = ctrl.gestureCoach.recordAttempt(targetLesson.id, score, targetLesson, breakdown);
  if (ctrl.app) {
    ctrl.app._tutorPracticeWindow = null;
  }
  const progressResult = ctrl.vslProgress.recordSignPractice({
    lesson: targetLesson,
    accuracy: score,
    attempts: coachFeedback.attemptCount
  });
  const dailyGoalStatus = ctrl.dailyGoal.recordCompletion({
    source: 'sign',
    lessonId: targetLesson.id
  });

  ctrl._updateCoachFeedbackUi(
    coachFeedback.headline,
    coachFeedback.jointTip || coachFeedback.handTip,
    coachFeedback.tone
  );
  ctrl.renderProgressBar();
  ctrl.renderCurriculumChips();
  if (ctrl.app?.speechCtrl && typeof ctrl.app.speechCtrl.renderGamificationBar === 'function') {
    ctrl.app.speechCtrl.renderGamificationBar();
  }

  fireCelebrationConfetti();
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      Array.isArray(progressResult.hapticCelebrationPattern)
    ) {
      navigator.vibrate(progressResult.hapticCelebrationPattern);
    }
  } catch {}

  const starsText = formatVslStars(progressResult.stars) || '✨';
  const badgesText = progressResult.newlyUnlockedBadges.length > 0
    ? ` · Huy hiệu mới: ${progressResult.newlyUnlockedBadges.map((b) => b.title).join(', ')}`
    : '';
  if (typeof ctrl.app?.showToast === 'function') {
    ctrl.app.showToast(
      `🎉 Xuất sắc! Bạn đã đạt ${score}% ${starsText} +${progressResult.xpGained} XP — "${targetLesson.title}"${badgesText}`
    );
  }

  if (ctrl.dom.tutorCelebrationOverlay) {
    const overlayTextEl = ctrl.dom.tutorCelebrationOverlay.querySelector?.('div');
    if (overlayTextEl) overlayTextEl.textContent = `XUẤT SẮC! ĐẠT ${score}%`;
    ctrl.dom.tutorCelebrationOverlay.style.display = 'flex';
    setTimeout(() => {
      if (ctrl.dom.tutorCelebrationOverlay) {
        ctrl.dom.tutorCelebrationOverlay.style.display = 'none';
      }
    }, 2600);
  }

  if (speakTts && ctrl.app?.tts && typeof ctrl.app.tts.speak === 'function') {
    ctrl.app.tts.speak(`Xuất sắc! Bạn đã hoàn thành chính xác cử chỉ ${targetLesson.title}`, 'vi', true);
  }

  return { progressResult, dailyGoalStatus, coachFeedback };
}
