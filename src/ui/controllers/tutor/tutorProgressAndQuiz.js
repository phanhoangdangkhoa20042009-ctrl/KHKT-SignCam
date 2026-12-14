/**
 * tutorProgressAndQuiz - Gamification HUD (XP/level/streak/daily goal/due reviews),
 * spaced-repetition & cross-mode speech lesson jumping, and VSL Quiz UI controls.
 */

import { findMatchingSpeechLesson } from '../../../learning/progress/index.js';
import { SpeechCurriculumManager } from '../../../speechTutor/speechCurriculum.js';

export function renderProgressBar(ctrl) {
  const summary = ctrl.vslProgress.getSummary();
  const goalStatus = ctrl.dailyGoal.getStatus();
  const dueLessons = ctrl.vslProgress.getDueReviewLessons(ctrl.getAllLessons());

  if (ctrl.dom.tutorLevelBadge) {
    ctrl.dom.tutorLevelBadge.textContent = `Lv.${summary.level.level} ${summary.level.title} · ${summary.totalXp} XP`;
  }
  if (ctrl.dom.tutorStreakBadge) {
    ctrl.dom.tutorStreakBadge.textContent = `🔥 ${summary.streak} ngày`;
  }
  if (ctrl.dom.tutorDailyGoalBadge) {
    ctrl.dom.tutorDailyGoalBadge.textContent = `🎯 Hôm nay: ${goalStatus.completedToday}/${goalStatus.target} bài`;
  }
  const dueLabel = `🔁 Ôn lại (${dueLessons.length} bài)`;
  if (ctrl.dom.tutorReviewDueBadge) {
    ctrl.dom.tutorReviewDueBadge.textContent = dueLabel;
  } else if (ctrl.dom.btnTutorReviewDue) {
    ctrl.dom.btnTutorReviewDue.textContent = dueLabel;
  }
  if (ctrl.dom.btnTutorReviewDue && ctrl.dom.btnTutorReviewDue.dataset) {
    ctrl.dom.btnTutorReviewDue.dataset.dueCount = String(dueLessons.length);
  }

  return { summary, goalStatus, dueCount: dueLessons.length };
}

export function jumpToDueReviewLesson(ctrl) {
  const due = ctrl.vslProgress.getDueReviewLessons(ctrl.getAllLessons());
  if (due.length === 0) {
    if (typeof ctrl.app?.showToast === 'function') {
      ctrl.app.showToast('✓ Hiện chưa có bài nào đến hạn ôn tập — bạn đang giữ phong độ rất tốt!');
    }
    return null;
  }
  const target = ctrl.loadLessonById(due[0].id);
  if (target && typeof ctrl.app?.showToast === 'function') {
    ctrl.app.showToast(`🔁 Ôn tập giãn cách: ${target.title}`);
  }
  return target;
}

export function jumpToNextRecommendedLesson(ctrl) {
  const next = ctrl.vslProgress.getRecommendedNextLesson(ctrl.getAllLessons());
  if (!next) return null;
  const loaded = ctrl.loadLessonById(next.id);
  if (loaded && typeof ctrl.app?.showToast === 'function') {
    ctrl.app.showToast(`✨ Bài tiếp theo gợi ý: ${loaded.title}`);
  }
  return loaded;
}

export function jumpToMatchingSpeechLesson(ctrl) {
  const speechLessons = SpeechCurriculumManager.getLessons();
  const matched = findMatchingSpeechLesson(ctrl.activeLesson, speechLessons);
  if (!matched) return null;

  ctrl.vslProgress.markDualLearner();
  ctrl.renderProgressBar();

  const applySpeechLesson = () => {
    if (ctrl.app?.speechCtrl && typeof ctrl.app.speechCtrl.loadLessonById === 'function') {
      ctrl.app.speechCtrl.loadLessonById(matched.id);
    } else if (ctrl.app?.speechCtrl && typeof ctrl.app.speechCtrl.loadLesson === 'function') {
      ctrl.app.speechCtrl.loadLesson(matched);
    }
  };

  let switchResult = null;
  if (typeof ctrl.app?.switchMode === 'function') {
    switchResult = ctrl.app.switchMode('speech-tutor');
  } else if (typeof ctrl.app?._navigateToMode === 'function') {
    switchResult = ctrl.app._navigateToMode('speech-tutor');
  } else if (typeof ctrl.app?._switchMode === 'function') {
    switchResult = ctrl.app._switchMode('speech-tutor', false);
  } else if (typeof document !== 'undefined') {
    document.getElementById('navHubSpeechTutor')?.click();
  }

  if (switchResult && typeof switchResult.then === 'function') {
    switchResult.then(applySpeechLesson).catch(() => {});
  } else {
    applySpeechLesson();
  }

  if (typeof ctrl.app?.showToast === 'function') {
    ctrl.app.showToast(`🗣️ Luyện phát âm từ tương ứng: ${matched.title}`);
  }
  return matched;
}

export function initQuizControls(ctrl) {
  const btnSkip = document.getElementById('btnQuizSkip');
  const btnRestart = document.getElementById('btnQuizRestart');

  if (btnSkip) {
    btnSkip.addEventListener('click', () => {
      if (ctrl.quizEngine) {
        ctrl.quizEngine.skipQuestion();
        ctrl.updateQuizUi();
        ctrl.app.showToast('Đã bỏ qua câu hỏi.');
      }
    });
  }

  if (btnRestart) {
    btnRestart.addEventListener('click', () => {
      if (ctrl.quizEngine) {
        ctrl._lastQuizScore = 0;
        ctrl._quizCompletionRecorded = false;
        ctrl.quizEngine.restartQuiz();
        ctrl.updateQuizUi();
        ctrl.app.showToast('✓ Đã khởi động lại bài kiểm tra Quiz VSL.');
      }
    });
  }
}

export function updateQuizUi(ctrl) {
  if (!ctrl.quizEngine) return;
  const progress = ctrl.quizEngine.getProgress();
  const q = ctrl.quizEngine.getCurrentQuestion();

  if (progress.score > ctrl._lastQuizScore) {
    ctrl._lastQuizScore = progress.score;
    const quizLesson = ctrl.activeLesson || ctrl.getAllLessons()[0];
    if (quizLesson) {
      ctrl.vslProgress.recordSignPractice({ lesson: quizLesson, accuracy: 85, attempts: 1 });
      ctrl.dailyGoal.recordCompletion({ source: 'sign', lessonId: quizLesson.id });
      ctrl.renderProgressBar();
      ctrl.renderCurriculumChips();
    }
  }

  const scoreVal = document.getElementById('quizScoreVal');
  const streakVal = document.getElementById('quizStreakVal');
  const qTitle = document.getElementById('quizQuestionTitle');
  const qRatio = document.getElementById('quizProgressRatio');
  const qPrompt = document.getElementById('quizPromptText');
  const qHint = document.getElementById('quizHintText');
  const feedback = document.getElementById('quizStatusFeedback');

  if (scoreVal) scoreVal.textContent = progress.score;
  if (streakVal) streakVal.textContent = `${progress.streak} 🔥`;

  if (progress.isCompleted) {
    if (!ctrl._quizCompletionRecorded) {
      ctrl._quizCompletionRecorded = true;
      const quizLesson = ctrl.activeLesson || ctrl.getAllLessons()[0];
      if (quizLesson) {
        ctrl.vslProgress.recordSignPractice({ lesson: quizLesson, accuracy: 90, attempts: 1 });
        ctrl.dailyGoal.recordCompletion({ source: 'sign', lessonId: quizLesson.id });
        ctrl.renderProgressBar();
        ctrl.renderCurriculumChips();
      }
    }
    if (qTitle) qTitle.textContent = '🎉 HOÀN THÀNH BÀI THỰC HÀNH QUIZ!';
    if (qRatio) qRatio.textContent = '100%';
    if (qPrompt) qPrompt.textContent = `Chúc mừng bạn đã đạt ${progress.score} điểm tuyệt đối! Bạn đã nắm vững các cử chỉ VSL cơ bản.`;
    if (qHint) qHint.textContent = 'Nhấn "Làm lại từ đầu" nếu bạn muốn rèn luyện thêm lần nữa.';
    if (feedback) feedback.innerHTML = '<span class="material-symbols-outlined" style="color:#22C55E;">emoji_events</span> Xuất sắc! Bạn đã vượt qua bài thi.';
    return;
  }

  if (q) {
    if (qTitle) qTitle.textContent = `${q.title} (${q.difficulty})`;
    if (qRatio) qRatio.textContent = `Câu ${progress.current}/${progress.total}`;
    if (qPrompt) qPrompt.textContent = q.prompt;
    if (qHint) qHint.textContent = `Gợi ý: ${q.hint}`;
  }
}
