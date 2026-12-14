/**
 * TutorModeController - Quản lý không gian học ký hiệu thủ ngữ (Sign Tutor & VSL Quiz)
 * Bao gồm: Avatar 3D mẫu, Lộ trình học 3 bước, So khớp cử chỉ AI Scorer, Video Youtube và Quiz tương tác
 */

import { VslProgressTracker, UnifiedDailyGoal } from '../../learning/progress/index.js';
import { VslGestureCoach } from '../../learning/coach/index.js';
import {
  DEAD_YOUTUBE_IDS,
  YOUTUBE_EMBED_ERROR_CODES,
  extractYoutubeVideoId,
  parseYoutubeStartSeconds,
  buildSafeYoutubeEmbedUrl,
  resolveLessonVideoInfo
} from './tutor/tutorYoutubeUtils.js';
import {
  getYoutubePlaceholderEl,
  getDirectYoutubeLinkEl,
  syncDirectYoutubeLink,
  showVideoFallback,
  handleYoutubeMessage,
  bindYoutubeErrorHandlers,
  detachIframeHandlers,
  unbindYoutubeErrorHandlers
} from './tutor/tutorVideoEmbed.js';
import {
  readCustomLinks,
  getAllLessons,
  getTopicTabs,
  getFilteredLessons,
  getLessonById,
  ensureFilterToolbar,
  renderCurriculumChips
} from './tutor/tutorCurriculumFilter.js';
import {
  attachAvatarPlaybackGuard,
  handleAvatarSequenceComplete,
  toggleAvatarPlayPause,
  playLessonOnAvatar,
  bindTutorControls,
  syncAvatarSpeedButtons,
  syncAvatarMirrorButton,
  setAvatarPlaybackSpeed,
  toggleAvatarMirrorMode
} from './tutor/tutorAvatarPlayback.js';
import {
  updateCoachFeedbackUi,
  selectMicroStep,
  renderCoachCard,
  getEffectivePassThreshold,
  syncEvaluatorPassThreshold,
  recordPracticeAttempt,
  recordLessonCompletion
} from './tutor/tutorCoach.js';
import {
  renderProgressBar,
  jumpToDueReviewLesson,
  jumpToNextRecommendedLesson,
  jumpToMatchingSpeechLesson,
  initQuizControls,
  updateQuizUi
} from './tutor/tutorProgressAndQuiz.js';
import {
  initTutorWorkspace,
  loadTutorLessonSession,
  openEditLinkModal,
  saveEditLessonLink
} from './tutor/tutorLessonSession.js';

export {
  DEAD_YOUTUBE_IDS,
  YOUTUBE_EMBED_ERROR_CODES,
  extractYoutubeVideoId,
  parseYoutubeStartSeconds,
  buildSafeYoutubeEmbedUrl,
  resolveLessonVideoInfo
};

export class TutorModeController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
    this.tutorAvatarRenderer = null;
    this.activeLesson = null;
    this.activeTopicId = 'all';
    this.searchQuery = '';
    this.quizEngine = null;
    this.vslProgress = new VslProgressTracker();
    this.dailyGoal = app?.dailyGoal instanceof UnifiedDailyGoal
      ? app.dailyGoal
      : new UnifiedDailyGoal();
    if (app && !app.dailyGoal) {
      app.dailyGoal = this.dailyGoal;
    }
    this.gestureCoach = new VslGestureCoach();
    this.avatarPlaybackSpeed = 1.0;
    this.avatarMirrorMode = false;
    this._tutorControlsBound = false;
    this._tutorSpeedBarBound = false;
    this._avatarSequenceFinished = false;
    this._scaffoldToastLessonId = null;
    this._lastQuizScore = 0;
    this._quizCompletionRecorded = false;
    this._youtubeMessageBound = false;
    this._youtubeMessageHandler = null;
    this._youtubeErrorTarget = null;
    this._youtubeErrorHandler = null;
    this._youtubeLoadHandler = null;
    this._activeVideoDirectUrl = '';
    this._videoFallbackActive = false;
  }

  _getYoutubePlaceholderEl() {
    return getYoutubePlaceholderEl(this);
  }

  _getDirectYoutubeLinkEl() {
    return getDirectYoutubeLinkEl(this);
  }

  _syncDirectYoutubeLink(directUrl) {
    return syncDirectYoutubeLink(this, directUrl);
  }

  _showVideoFallback(reason = 'missing', options = {}) {
    return showVideoFallback(this, reason, options);
  }

  _handleYoutubeMessage(event) {
    return handleYoutubeMessage(this, event);
  }

  _bindYoutubeErrorHandlers(iframe) {
    return bindYoutubeErrorHandlers(this, iframe);
  }

  _detachIframeHandlers() {
    return detachIframeHandlers(this);
  }

  _unbindYoutubeErrorHandlers() {
    return unbindYoutubeErrorHandlers(this);
  }

  dispose() {
    this._unbindYoutubeErrorHandlers();
  }

  _readCustomLinks() {
    return readCustomLinks();
  }

  getAllLessons() {
    return getAllLessons(this);
  }

  getTopicTabs() {
    return getTopicTabs(this);
  }

  getFilteredLessons() {
    return getFilteredLessons(this);
  }

  getLessonById(id) {
    return getLessonById(this, id);
  }

  loadLessonById(lessonId) {
    const lesson = this.getLessonById(lessonId);
    if (!lesson) return null;
    if (this.activeTopicId !== 'all' && lesson.topicId && lesson.topicId !== this.activeTopicId) {
      this.activeTopicId = 'all';
    }
    if (this.searchQuery) {
      this.searchQuery = '';
    }
    this.loadTutorLesson(lesson);
    this.renderCurriculumChips();
    return lesson;
  }

  setTopicFilter(topicId) {
    this.activeTopicId = topicId || 'all';
    this.renderCurriculumChips();
  }

  setSearchQuery(query) {
    this.searchQuery = String(query || '');
    this.renderCurriculumChips();
  }

  _ensureFilterToolbar() {
    return ensureFilterToolbar(this);
  }

  _attachAvatarPlaybackGuard(renderer) {
    return attachAvatarPlaybackGuard(this, renderer);
  }

  _handleAvatarSequenceComplete(lesson, _engine) {
    return handleAvatarSequenceComplete(this, lesson, _engine);
  }

  toggleAvatarPlayPause() {
    return toggleAvatarPlayPause(this);
  }

  _playLessonOnAvatar(lesson) {
    return playLessonOnAvatar(this, lesson);
  }

  _bindTutorControls() {
    return bindTutorControls(this);
  }

  _syncAvatarSpeedButtons() {
    return syncAvatarSpeedButtons(this);
  }

  _syncAvatarMirrorButton() {
    return syncAvatarMirrorButton(this);
  }

  setAvatarPlaybackSpeed(speed) {
    return setAvatarPlaybackSpeed(this, speed);
  }

  toggleAvatarMirrorMode(forceState) {
    return toggleAvatarMirrorMode(this, forceState);
  }

  renderProgressBar() {
    return renderProgressBar(this);
  }

  jumpToDueReviewLesson() {
    return jumpToDueReviewLesson(this);
  }

  jumpToNextRecommendedLesson() {
    return jumpToNextRecommendedLesson(this);
  }

  jumpToMatchingSpeechLesson() {
    return jumpToMatchingSpeechLesson(this);
  }

  _updateCoachFeedbackUi(headline, tip, tone = 'encourage') {
    return updateCoachFeedbackUi(this, headline, tip, tone);
  }

  selectMicroStep(stepIndex) {
    return selectMicroStep(this, stepIndex);
  }

  renderCoachCard(lesson = this.activeLesson) {
    return renderCoachCard(this, lesson);
  }

  getEffectivePassThreshold(lesson = this.activeLesson) {
    return getEffectivePassThreshold(this, lesson);
  }

  _syncEvaluatorPassThreshold(lesson = this.activeLesson) {
    return syncEvaluatorPassThreshold(this, lesson);
  }

  recordPracticeAttempt(accuracy, breakdown = null, options = {}) {
    return recordPracticeAttempt(this, accuracy, breakdown, options);
  }

  _recordLessonCompletion(lesson, accuracy = 90, options = {}) {
    return recordLessonCompletion(this, lesson, accuracy, options);
  }

  completeCurrentPractice(accuracy = 90) {
    return this._recordLessonCompletion(this.activeLesson, accuracy, { speakTts: false });
  }

  initWorkspace() {
    return initTutorWorkspace(this);
  }

  initQuizControls() {
    return initQuizControls(this);
  }

  updateQuizUi() {
    return updateQuizUi(this);
  }

  renderCurriculumChips() {
    return renderCurriculumChips(this);
  }

  loadTutorLesson(lesson) {
    return loadTutorLessonSession(this, lesson);
  }

  openEditLinkModal() {
    return openEditLinkModal(this);
  }

  saveEditLessonLink() {
    return saveEditLessonLink(this);
  }
}
