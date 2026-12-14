/**
 * Gamification bar, micro-steps, pedagogy cues, recommended lesson jump,
 * and cross-modal VSL lesson bridge for SpeechTutorController.
 */

import { SpeechCurriculumManager } from '../../../speechTutor/speechCurriculum.js';
import { SPEECH_BADGES } from '../../../speechTutor/gamification/index.js';
import { findMatchingVslLesson } from '../../../learning/progress/index.js';
import { DEFAULT_CURRICULUM, SignCurriculumManager } from '../../../data/signCurriculum.js';
import { VslCurriculumMaster } from '../../../data/curriculum/vslCurriculumMaster.js';

export function renderGamificationBar(ctrl) {
  const summary = ctrl.rewardSystem.getSummary();
  const goalStatus = ctrl.dailyGoal.getStatus();
  if (ctrl.dom.speechLevelBadge) {
    ctrl.dom.speechLevelBadge.textContent = `Lv.${summary.level.level} ${summary.level.title} · ${summary.totalXp} XP`;
  }
  if (ctrl.dom.speechStreakBadge) {
    ctrl.dom.speechStreakBadge.textContent = `🔥 ${summary.streak} ngày`;
  }
  if (ctrl.dom.speechDailyGoalBadge) {
    ctrl.dom.speechDailyGoalBadge.textContent = `🎯 Hôm nay: ${goalStatus.completedToday}/${goalStatus.target} bài`;
  }
  if (ctrl.dom.speechBadgesCount) {
    ctrl.dom.speechBadgesCount.textContent = `🏅 ${summary.unlockedBadges.length}/${SPEECH_BADGES.length} huy hiệu`;
  }

  const tray = ctrl.dom.speechBadgesTray;
  if (tray) {
    tray.textContent = '';
    if (summary.unlockedBadges.length === 0) {
      tray.textContent = 'Hoàn thành bài luyện đầu tiên để mở khóa huy hiệu khích lệ!';
    } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      for (const badge of summary.unlockedBadges) {
        const pill = document.createElement('span');
        pill.className = 'speech-badge-pill';
        pill.dataset.badgeId = badge.id;
        pill.title = badge.description;
        pill.textContent = `🏅 ${badge.title}`;
        tray.appendChild(pill);
      }
    } else {
      tray.textContent = summary.unlockedBadges.map((b) => `🏅 ${b.title}`).join(' · ');
    }
  }

  return summary;
}

export function jumpToRecommendedLesson(ctrl) {
  const allLessons = SpeechCurriculumManager.getLessons();
  const recommended = ctrl.rewardSystem.getRecommendedNextLesson(allLessons);
  if (!recommended) return null;

  ctrl.activeSpeechCategory = recommended.category || 'breath';
  if (ctrl.dom.speechCatCards) {
    ctrl.dom.speechCatCards.forEach((card) => {
      card.classList.toggle('active', card.dataset.cat === ctrl.activeSpeechCategory);
    });
  }

  ctrl.activeSpeechLesson = recommended;
  ctrl.app.activeSpeechLesson = recommended;
  ctrl.renderLessons(ctrl.activeSpeechCategory, { skipReloadLesson: true });
  ctrl.loadLesson(recommended);

  if (typeof ctrl.app.showToast === 'function') {
    ctrl.app.showToast(`✨ Bài gợi ý tiếp theo: ${recommended.title}`);
  }
  return recommended;
}

export function selectMicroStep(ctrl, stepIndex) {
  const info = ctrl.learnerCoach.setStep(stepIndex);
  ctrl.renderMicroSteps(ctrl.activeSpeechLesson);
  if (info && info.instruction) {
    ctrl._updateCoachMessage(
      `Bước ${info.index + 1}/3: ${info.title}`,
      info.instruction,
      'encourage'
    );
  }
  return info;
}

export function renderMicroSteps(ctrl, lesson = ctrl.activeSpeechLesson) {
  const container = ctrl.dom.speechMicroStepsList;
  if (!container) return [];
  const steps = ctrl.learnerCoach.getMicroSteps(lesson);
  container.textContent = '';

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    for (const step of steps) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'listitem');
      btn.dataset.stepIndex = String(step.index);
      btn.dataset.stepKey = step.key;
      btn.className = `speech-micro-step-btn${step.isCurrent ? ' active' : ''}`;
      if (step.isCurrent) {
        btn.setAttribute('aria-current', 'step');
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'micro-step-title';
      titleEl.textContent = `${step.completed ? '✓ ' : ''}${step.index + 1}. ${step.title}`;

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

export function renderPedagogyCues(ctrl, lesson = ctrl.activeSpeechLesson) {
  const container = ctrl.dom.speechPedagogyCues;
  if (!container || !lesson) return;
  container.textContent = '';

  const cues = [
    {
      key: 'breathCue',
      title: '🌬️ Hơi thở',
      text: lesson.breathCue || 'Hít nhẹ bằng mũi và đẩy luồng hơi đều qua miệng.',
      accent: 'rgba(14,165,233,0.12)',
      border: 'rgba(14,165,233,0.35)',
      titleColor: '#7DD3FC'
    },
    {
      key: 'tactileCue',
      title: '✋ Xúc giác',
      text: lesson.tactileCue || lesson.vibrationNote || 'Đặt đầu ngón tay lên cổ họng để cảm nhận nhịp rung.',
      accent: 'rgba(16,185,129,0.12)',
      border: 'rgba(16,185,129,0.35)',
      titleColor: '#6EE7B7'
    },
    {
      key: 'commonMistake',
      title: '💡 Lỗi hay gặp',
      text: lesson.commonMistake || 'Tránh gồng cứng vai và cổ khi đẩy hơi ra.',
      accent: 'rgba(245,158,11,0.12)',
      border: 'rgba(245,158,11,0.35)',
      titleColor: '#FDE68A'
    }
  ];

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    for (const cue of cues) {
      const card = document.createElement('div');
      card.className = `speech-cue-card cue-${cue.key}`;
      card.dataset.cueKey = cue.key;

      const head = document.createElement('div');
      head.className = 'speech-cue-head';
      head.textContent = cue.title;

      const body = document.createElement('div');
      body.className = 'speech-cue-body';
      body.textContent = cue.text;

      card.appendChild(head);
      card.appendChild(body);
      container.appendChild(card);
    }
  }
}

export function jumpToMatchingSignLesson(ctrl) {
  if (ctrl.breathingPacer?.isRunning()) {
    ctrl.stopBreathingPacer();
  }

  const tutorLessons =
    typeof ctrl.app?.tutorCtrl?.getAllLessons === 'function'
      ? ctrl.app.tutorCtrl.getAllLessons()
      : VslCurriculumMaster.getUnifiedCurriculum(
          typeof localStorage !== 'undefined'
            ? SignCurriculumManager.getCurriculum()
            : DEFAULT_CURRICULUM
        );

  const matched = findMatchingVslLesson(ctrl.activeSpeechLesson, tutorLessons);
  if (!matched) return null;

  const applyTutorLesson = () => {
    if (ctrl.app?.tutorCtrl?.vslProgress?.markDualLearner) {
      ctrl.app.tutorCtrl.vslProgress.markDualLearner();
    }
    if (ctrl.app?.tutorCtrl && typeof ctrl.app.tutorCtrl.loadLessonById === 'function') {
      ctrl.app.tutorCtrl.loadLessonById(matched.id);
    } else if (ctrl.app?.tutorCtrl && typeof ctrl.app.tutorCtrl.loadTutorLesson === 'function') {
      ctrl.app.tutorCtrl.loadTutorLesson(matched);
    }
    if (ctrl.app?.tutorCtrl && typeof ctrl.app.tutorCtrl.renderProgressBar === 'function') {
      ctrl.app.tutorCtrl.renderProgressBar();
    }
  };

  let switchResult = null;
  if (typeof ctrl.app?.switchMode === 'function') {
    switchResult = ctrl.app.switchMode('learn');
  } else if (typeof ctrl.app?._navigateToMode === 'function') {
    switchResult = ctrl.app._navigateToMode('learn');
  } else if (typeof ctrl.app?._switchMode === 'function') {
    switchResult = ctrl.app._switchMode('learn', false);
  } else if (typeof document !== 'undefined') {
    document.getElementById('navHubPractice')?.click();
  }

  if (switchResult && typeof switchResult.then === 'function') {
    switchResult.then(applyTutorLesson).catch(() => {});
  } else {
    applyTutorLesson();
  }

  if (typeof ctrl.app?.showToast === 'function') {
    ctrl.app.showToast(`🤟 Chuyển sang ký hiệu VSL tương ứng: ${matched.title}`);
  }
  return matched;
}
