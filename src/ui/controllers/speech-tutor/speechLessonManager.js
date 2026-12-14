/**
 * Speech lesson list rendering, lesson loading, lesson-by-id lookup,
 * and custom video/course link editing modal for SpeechTutorController.
 */

import { SpeechCurriculumManager } from '../../../speechTutor/speechCurriculum.js';
import { getRestPoseForLesson } from '../../../speechTutor/mouth3d/index.js';
import {
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl
} from '../../../utils/securitySanitizer.js';
import {
  DEAD_YOUTUBE_IDS,
  extractYoutubeVideoId,
  parseYoutubeStartSeconds
} from './speechYoutubeUtils.js';
import { applyLessonVideoUi } from './speechVideoEmbed.js';
import { formatStars, getDifficultyLabel } from './speechPracticeFeedbackUi.js';

export function loadLessonById(ctrl, lessonId) {
  const allLessons = SpeechCurriculumManager.getLessons();
  const target = allLessons.find((l) => l.id === lessonId) || allLessons[0] || null;
  if (!target) return null;

  ctrl.activeSpeechCategory = target.category || 'alphabet';
  if (ctrl.dom.speechCatCards) {
    ctrl.dom.speechCatCards.forEach((card) => {
      card.classList?.toggle('active', card.dataset?.cat === ctrl.activeSpeechCategory);
    });
  }

  ctrl.activeSpeechLesson = target;
  ctrl.app.activeSpeechLesson = target;
  ctrl.renderLessons(ctrl.activeSpeechCategory, { skipReloadLesson: true });
  ctrl.loadLesson(target);
  return target;
}

export function renderLessons(ctrl, category, { skipReloadLesson = false } = {}) {
  if (!ctrl.dom.speechLessonChipsList) return;
  const allLessons = SpeechCurriculumManager.getLessons();
  const filtered = allLessons.filter(l => l.category === category);
  const lessonsToDisplay = filtered.length > 0 ? filtered : allLessons;
  const progressMap = ctrl.rewardSystem.getSummary().lessonProgress || {};

  if (!ctrl.activeSpeechLesson || !lessonsToDisplay.find(l => l.id === ctrl.activeSpeechLesson.id)) {
    ctrl.activeSpeechLesson = lessonsToDisplay[0];
    ctrl.app.activeSpeechLesson = ctrl.activeSpeechLesson;
  }

  const listEl = ctrl.dom.speechLessonChipsList;
  listEl.textContent = '';

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    for (const l of lessonsToDisplay) {
      const entry = progressMap[l.id];
      const stars = entry ? (entry.bestStars || 0) : 0;
      const starsStr = formatStars(stars);
      const diffLabel = getDifficultyLabel(l.difficulty);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `curriculum-chip-btn${ctrl.activeSpeechLesson?.id === l.id ? ' active' : ''}`;
      btn.dataset.id = l.id;
      btn.dataset.difficulty = String(l.difficulty || 1);
      btn.dataset.stars = String(stars);

      const baseTitle = `${l.phoneme ? `[${l.phoneme}] ` : ''}${l.title}`;
      const metaParts = [diffLabel];
      if (starsStr) metaParts.push(starsStr);
      btn.textContent = `${baseTitle} · ${metaParts.join(' ')}`;

      btn.addEventListener('click', () => {
        ctrl.loadLesson(l);
        ctrl.renderLessons(category, { skipReloadLesson: true });
      });
      listEl.appendChild(btn);
    }
  }

  if (!skipReloadLesson && ctrl.activeSpeechLesson) {
    ctrl.loadLesson(ctrl.activeSpeechLesson);
  }
}

export function loadLesson(ctrl, lesson) {
  if (ctrl.breathingPacer?.isRunning()) {
    ctrl.stopBreathingPacer();
  }
  ctrl.lipSyncPlayer?.stop?.({ resetToRest: false });
  ctrl._updateMouthLiveBadge('');
  ctrl.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');

  ctrl.activeSpeechLesson = lesson;
  ctrl.app.activeSpeechLesson = lesson;
  ctrl._inUtterance = false;
  ctrl._utterancePeakScore = 0;
  ctrl._utterancePeakBreakdown = null;
  ctrl._utteranceSucceeded = false;

  if (ctrl.dom.speechActiveLessonTitle) {
    ctrl.dom.speechActiveLessonTitle.textContent = lesson.title;
  }
  const heroBadgeEl = typeof document !== 'undefined' ? document.getElementById('speechHeroPhonemeBadge') : null;
  if (heroBadgeEl) {
    const heroLabel = String(lesson.phoneme || lesson.sampleWord || lesson.title || 'A')
      .split('/')[0]
      .trim();
    heroBadgeEl.textContent = heroLabel.length > 14 ? `${heroLabel.slice(0, 14)}…` : heroLabel;
    heroBadgeEl.dataset.len = heroLabel.length > 4 ? 'long' : 'short';
  }
  if (ctrl.dom.speechActiveSampleWord) {
    ctrl.dom.speechActiveSampleWord.textContent = `Từ mẫu: ${lesson.sampleWord || lesson.phoneme || ''}`;
  }
  if (ctrl.dom.speechTargetPitchHz) {
    ctrl.dom.speechTargetPitchHz.textContent = `${lesson.targetPitchHz || 180} Hz`;
  }
  if (ctrl.dom.speechMouthShapeText) {
    ctrl.dom.speechMouthShapeText.textContent = lesson.mouthShape || 'Mở rộng vừa phải theo phát âm chuẩn.';
  }
  if (ctrl.dom.speechTonguePositionText) {
    ctrl.dom.speechTonguePositionText.textContent = lesson.tonguePosition || 'Thân lưỡi thả lỏng tự nhiên.';
  }
  if (ctrl.dom.speechVibrationNoteText) {
    ctrl.dom.speechVibrationNoteText.textContent = lesson.vibrationNote || 'Dây thanh quản rung nhẹ khi đẩy luồng hơi.';
  }

  // Khởi tạo 3 bước vi mô, thông tin sư phạm & đồng bộ ngưỡng scaffolding cho bài học
  const steps = ctrl.learnerCoach.startLesson(lesson);
  const effectiveThreshold = ctrl.learnerCoach.getEffectivePassScore(lesson.id);
  if (ctrl.speechPracticeEngine && typeof ctrl.speechPracticeEngine.setPassThreshold === 'function') {
    ctrl.speechPracticeEngine.setPassThreshold(effectiveThreshold);
  }
  ctrl.renderMicroSteps(lesson);
  ctrl.renderPedagogyCues(lesson);
  const firstStep = steps[0];
  ctrl._updateCoachMessage(
    `Bước 1/3: ${firstStep?.title || 'Khởi động hơi thở'} — ${lesson.title}`,
    firstStep?.instruction || lesson.breathCue || 'Thả lỏng vai và quan sát khẩu hình trong gương nhé!',
    'encourage'
  );
  ctrl._updateBreakdownUI({ mouth: null, breath: 0, pitch: 0, holdProgress: 0 });

  // Video & external link - hỗ trợ cả youtubeUrl & videoUrl đã kiểm chứng, chuẩn hóa sang youtube-nocookie embed + fallback an toàn
  applyLessonVideoUi(ctrl, lesson);

  // Cập nhật mô hình miệng 3D ngay sang rest pose chuẩn của bài học mới
  if (ctrl.mouth3dRenderer) {
    const restPose = getRestPoseForLesson(lesson);
    ctrl.mouth3dRenderer.setPose(restPose, { immediate: true });
  }

  // Render realistic anatomical Viseme SVG mouth model (passes full lesson for phoneme precision)
  ctrl.drawVisemeSvg(lesson);

  // Cập nhật sóng âm mục tiêu của bài học
  if (ctrl.speechWaveformChart) {
    ctrl.speechWaveformChart.setTargetLesson(lesson.id || lesson.targetPhoneme || 'a');
  }

  // Reset practice state for new lesson
  if (ctrl.isSpeechPracticing && ctrl.speechPracticeEngine) {
    ctrl.speechPracticeEngine.stop();
    ctrl.speechPracticeEngine.start(lesson);
  }
}

export function openEditModal(ctrl) {
  if (!ctrl.activeSpeechLesson || !ctrl.dom.editLinkModal) return;
  ctrl.app._editingModalType = 'speech';
  if (ctrl.dom.modalLessonTitle) ctrl.dom.modalLessonTitle.textContent = ctrl.activeSpeechLesson.title;
  if (ctrl.dom.inputYoutubeLink) ctrl.dom.inputYoutubeLink.value = ctrl.activeSpeechLesson.youtubeUrl || ctrl.activeSpeechLesson.videoUrl || '';
  if (ctrl.dom.inputCourseLink) ctrl.dom.inputCourseLink.value = ctrl.activeSpeechLesson.courseUrl || '';
  ctrl.dom.editLinkModal.classList.add('active');
}

export function saveEditModal(ctrl) {
  if (!ctrl.activeSpeechLesson) return;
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

  SpeechCurriculumManager.saveCustomLessonLink(ctrl.activeSpeechLesson.id, ytLink, safeCourseLink);
  const all = SpeechCurriculumManager.getLessons();
  const updated = all.find(l => l.id === ctrl.activeSpeechLesson.id) || ctrl.activeSpeechLesson;
  ctrl.activeSpeechLesson = ytLink ? { ...updated, isCustomVideo: true } : updated;
  ctrl.loadLesson(ctrl.activeSpeechLesson);

  if (ctrl.dom.editLinkModal) ctrl.dom.editLinkModal.classList.remove('active');
  ctrl.app?.showToast?.('✓ Đã cập nhật link bài giảng phát âm thành công!');
  return true;
}
