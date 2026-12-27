/**
 * tutorLessonSession - Workspace initialization, lesson loading orchestration,
 * and custom YouTube/course link modal editing for TutorModeController.
 */

import { SignCurriculumManager } from '../../../data/signCurriculum.js';
import { VslQuizEngine } from '../../../learning/vslQuizEngine.js';
import {
  escapeHtml,
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl
} from '../../../utils/securitySanitizer.js';
import {
  DEAD_YOUTUBE_IDS,
  extractYoutubeVideoId,
  parseYoutubeStartSeconds
} from './tutorYoutubeUtils.js';
import { applyLessonVideoUi } from './tutorVideoEmbed.js';
import {
  enrollLearnedSignToTranslation,
  resetTutorHandCapture
} from '../../../speechTutor/learnToTranslateBridge.js';

export function initTutorWorkspace(ctrl) {
  ctrl.app.vslProgress = ctrl.vslProgress;
  ctrl.app.dailyGoal = ctrl.dailyGoal;
  ctrl.app.vslGestureCoach = ctrl.gestureCoach;

  if (ctrl.app.tutorAvatarRenderer && ctrl.tutorAvatarRenderer !== ctrl.app.tutorAvatarRenderer) {
    ctrl.tutorAvatarRenderer = ctrl.app.tutorAvatarRenderer;
    ctrl._attachAvatarPlaybackGuard(ctrl.tutorAvatarRenderer);
  } else if (!ctrl.tutorAvatarRenderer && ctrl.dom.tutorAvatarCanvas) {
    const targetCanvas = ctrl.dom.tutorAvatarCanvas;
    if (typeof ctrl.app._ensureAvatarRenderer === 'function') {
      void ctrl.app._ensureAvatarRenderer('tutor').then((renderer) => {
        if (renderer) {
          ctrl.tutorAvatarRenderer = renderer;
          ctrl._attachAvatarPlaybackGuard(renderer);
          ctrl.setAvatarPlaybackSpeed(ctrl.avatarPlaybackSpeed);
          if (ctrl.activeLesson) ctrl._playLessonOnAvatar(ctrl.activeLesson);
        }
      }).catch(() => {});
    } else {
      void import('../../../avatar/threeAvatarRenderer.js').then(({ ThreeAvatarRenderer }) => {
        if (ctrl.tutorAvatarRenderer || ctrl.dom.tutorAvatarCanvas !== targetCanvas) return;
        const renderer = new ThreeAvatarRenderer(targetCanvas);
        ctrl.tutorAvatarRenderer = renderer;
        ctrl._attachAvatarPlaybackGuard(renderer);
        if (ctrl.app) ctrl.app.tutorAvatarRenderer = renderer;
        void renderer.initialize?.().then(() => {
          if (ctrl.activeLesson) ctrl._playLessonOnAvatar(ctrl.activeLesson);
        }).catch(() => {});
      }).catch(() => {});
    }
  }

  if (ctrl.dom.tutorVideo && ctrl.app.cameraMgr && ctrl.app.cameraMgr.stream) {
    if (ctrl.dom.tutorVideo.srcObject !== ctrl.app.cameraMgr.stream) {
      ctrl.dom.tutorVideo.srcObject = ctrl.app.cameraMgr.stream;
      ctrl.dom.tutorVideo.play().catch(() => {});
    }
  }

  ctrl._bindTutorControls();
  ctrl._syncAvatarSpeedButtons();
  ctrl._syncAvatarMirrorButton();

  const curriculum = ctrl.getAllLessons();
  if (!ctrl.activeLesson) {
    ctrl.activeLesson = curriculum[0];
    ctrl.app.activeLesson = ctrl.activeLesson;
  }

  ctrl.renderProgressBar();
  ctrl.renderCurriculumChips();
  ctrl.loadTutorLesson(ctrl.activeLesson);

  if (ctrl.app.gestureEvaluator) {
    ctrl.app.gestureEvaluator.onSuccess = (lesson, score, breakdown) => {
      const syncRes = enrollLearnedSignToTranslation(ctrl.app, lesson);
      if (syncRes && syncRes.enrolled && typeof ctrl.app.showToast === 'function') {
        ctrl.app.showToast(`✓ Đã đồng bộ "${syncRes.titleVi}" sang Dịch Thủ Ngữ & Quan sát!`, 2500);
      }
      ctrl._recordLessonCompletion(lesson, score, { speakTts: true, breakdown });
    };
  }

  if (!ctrl.quizEngine) {
    ctrl.quizEngine = new VslQuizEngine({
      onStateChange: () => ctrl.updateQuizUi()
    });
    ctrl.app.quizEngine = ctrl.quizEngine;
    ctrl.initQuizControls();
    ctrl.updateQuizUi();
  }
}

export function loadTutorLessonSession(ctrl, lesson) {
  if (!lesson) return;
  ctrl.activeLesson = lesson;
  ctrl.app.activeLesson = lesson;
  if (ctrl.dom.tutorPoseBadge) {
    const levelTag = lesson.difficulty || lesson.level;
    ctrl.dom.tutorPoseBadge.textContent = levelTag ? `${lesson.title} · ${levelTag}` : lesson.title;
  }
  if (ctrl.dom.lessonDescriptionText) {
    const sv = lesson.sourceVideo;
    const sourceNote = sv
      ? ` | Nguồn 33-Video VSL: Video #${String(sv.videoNum).padStart(2, '0')} (${sv.windowId}, ${sv.startSec}s–${sv.endSec}s)`
      : '';
    ctrl.dom.lessonDescriptionText.textContent = `${lesson.description}${sourceNote}`;
  }

  applyLessonVideoUi(ctrl, lesson);

  if (ctrl.dom.tutorStepsList && lesson.steps) {
    ctrl.dom.tutorStepsList.innerHTML = lesson.steps.map(s => `
      <div class="tutor-step-row">
        <span class="tutor-step-badge">Bước ${escapeHtml(s.step)}</span>
        <span>${escapeHtml(s.text)}</span>
      </div>
    `).join('');
  }

  if (ctrl.dom.tutorTipsBox && lesson.tips) {
    ctrl.dom.tutorTipsBox.textContent = `💡 Mẹo: ${lesson.tips}`;
  }

  const microSteps = ctrl.gestureCoach.startLesson(lesson);
  ctrl.renderCoachCard(lesson);
  const firstStep = microSteps[0];
  ctrl._updateCoachFeedbackUi(
    `${firstStep?.title || '1. Quan sát chậm 0.5x'} — ${lesson.title}`,
    firstStep?.instruction || lesson.tips || 'Hãy quan sát chậm 0.5x để ghi nhớ hình bàn tay và hướng di chuyển nhé.',
    'encourage'
  );

  if (ctrl.tutorAvatarRenderer) {
    ctrl._playLessonOnAvatar(lesson);
    if (ctrl.dom.iconTutorPlay) ctrl.dom.iconTutorPlay.textContent = 'pause';
    if (ctrl.dom.textTutorPlay) ctrl.dom.textTutorPlay.textContent = 'Tạm Dừng';
  }

  if (ctrl.app.gestureEvaluator && typeof ctrl.app.gestureEvaluator.resetLesson === 'function') {
    ctrl.app.gestureEvaluator.resetLesson(lesson.id);
  }
  resetTutorHandCapture(ctrl.app);
  ctrl._scaffoldToastLessonId = null;
  if (ctrl.app) {
    ctrl.app._tutorPracticeWindow = null;
    ctrl.app._cachedTutorEvalRes = null;
  }
  ctrl._syncEvaluatorPassThreshold(lesson);
  ctrl.app._lastLessonCelebrated = false;
}

export function openEditLinkModal(ctrl) {
  if (!ctrl.activeLesson || !ctrl.dom.editLinkModal) return;
  ctrl.app._editingModalType = 'sign';
  if (ctrl.dom.modalLessonTitle) ctrl.dom.modalLessonTitle.textContent = ctrl.activeLesson.title;
  if (ctrl.dom.inputYoutubeLink) ctrl.dom.inputYoutubeLink.value = ctrl.activeLesson.youtubeUrl || '';
  if (ctrl.dom.inputCourseLink) ctrl.dom.inputCourseLink.value = ctrl.activeLesson.courseUrl || '';
  ctrl.dom.editLinkModal.classList.add('active');
}

export function saveEditLessonLink(ctrl) {
  if (ctrl.app._editingModalType === 'speech') {
    if (ctrl.app.speechCtrl) ctrl.app.speechCtrl.saveEditModal();
    return;
  }
  if (!ctrl.activeLesson) return;
  let ytLink = String(ctrl.dom.inputYoutubeLink?.value || '').trim();
  const rawCourseLink = String(ctrl.dom.inputCourseLink?.value || '').trim();
  let safeCourseLink = '';

  if (ytLink) {
    const vidId = extractYoutubeVideoId(ytLink);
    if (!vidId) {
      ctrl.app?.showToast?.('⚠️ Chỉ hỗ trợ link video YouTube hợp lệ (youtube.com hoặc youtu.be).');
      return false;
    }
    if (DEAD_YOUTUBE_IDS.has(vidId)) {
      ctrl.app?.showToast?.('⚠️ Link video YouTube này đã hỏng hoặc không hỗ trợ nhúng. Vui lòng chọn video khác.');
      return false;
    }
    const startSec = parseYoutubeStartSeconds(ytLink);
    ytLink = sanitizeYouTubeEmbedUrl(
      `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=0&rel=0${startSec > 0 ? `&start=${startSec}` : ''}`
    );
    if (!ytLink) {
      ctrl.app?.showToast?.('⚠️ Link nhúng YouTube không hợp lệ.');
      return false;
    }
  }

  if (rawCourseLink) {
    safeCourseLink = sanitizeHttpUrl(rawCourseLink, '');
    if (!safeCourseLink) {
      ctrl.app?.showToast?.('⚠️ Link khóa học không hợp lệ (chỉ chấp nhận http:// hoặc https://).');
      return false;
    }
  }

  SignCurriculumManager.saveCustomLinks(ctrl.activeLesson.id, ytLink, safeCourseLink);
  ctrl.activeLesson = ctrl.getLessonById(ctrl.activeLesson.id);
  ctrl.loadTutorLesson(ctrl.activeLesson);

  if (ctrl.dom.editLinkModal) ctrl.dom.editLinkModal.classList.remove('active');
  ctrl.app?.showToast?.('✓ Đã cập nhật link video YouTube & khóa học thành công!');
  return true;
}
