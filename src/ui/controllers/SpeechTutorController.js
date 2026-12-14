/**
 * SpeechTutorController - Điều khiển không gian làm việc Luyện phát âm cho người Điếc/Khiếm thính
 * Bao gồm: Bộ so khớp sóng âm Waveform, Khẩu hình Viseme SVG, Giáo trình 29 chữ cái và Phân tích cao độ Pitch
 *
 * Thin façade delegating to cohesive submodules under ./speech-tutor/.
 */

import { SpeechPracticeEngine } from '../../speechTutor/speechPracticeEngine.js';
import {
  SpeechLearnerCoach,
  VisualBreathingPacer
} from '../../speechTutor/pedagogy/index.js';
import { SpeechRewardSystem } from '../../speechTutor/gamification/index.js';
import { UnifiedDailyGoal } from '../../learning/progress/index.js';
import { SpeechWaveformChart } from '../render/speechWaveformChart.js';
import { renderRealisticMouthSvg } from '../render/realisticMouthRenderer.js';
import {
  getYoutubePlaceholderEl,
  getDirectYoutubeLinkEl,
  syncDirectYoutubeLink,
  showVideoFallback,
  handleYoutubeMessage,
  bindYoutubeErrorHandlers,
  detachIframeHandlers,
  unbindYoutubeErrorHandlers
} from './speech-tutor/speechVideoEmbed.js';
import {
  bindMouthControls,
  ensureMouth3d,
  resolveLessonSpeechText,
  updateMouthLiveBadge,
  handleLipSyncSyllableChange,
  handleLipSyncStateChange,
  playSampleAudio,
  playSilentSlowMouth,
  setMouthViewMode,
  activateMouth3d,
  deactivateMouth3d,
  resizeMouth3d,
  getMouthDebugState
} from './speech-tutor/speechMouthAudioBridge.js';
import {
  syncPacerToggleUi,
  handlePacerTick,
  handlePacerPhaseChange,
  startBreathingPacer,
  stopBreathingPacer,
  toggleBreathingPacer,
  setBreathingPacerPreset
} from './speech-tutor/speechBreathingPacerUi.js';
import {
  handlePracticeProgress,
  recordPracticeAttempt,
  handlePracticeSuccess,
  updateBreakdownUI,
  updateCoachMessage,
  togglePractice,
  updateSpeechMicUi
} from './speech-tutor/speechPracticeFeedbackUi.js';
import {
  renderGamificationBar,
  jumpToRecommendedLesson,
  selectMicroStep,
  renderMicroSteps,
  renderPedagogyCues,
  jumpToMatchingSignLesson
} from './speech-tutor/speechPedagogyGamificationUi.js';
import {
  loadLessonById,
  renderLessons,
  loadLesson,
  openEditModal,
  saveEditModal
} from './speech-tutor/speechLessonManager.js';

export {
  DEAD_YOUTUBE_IDS,
  YOUTUBE_EMBED_ERROR_CODES,
  extractYoutubeVideoId,
  parseYoutubeStartSeconds,
  buildSafeYoutubeEmbedUrl,
  resolveSpeechVideoInfo
} from './speech-tutor/speechYoutubeUtils.js';

export class SpeechTutorController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
    this.speechPracticeEngine = null;
    this.speechWaveformChart = null;
    this.mouth3dRenderer = null;
    this.lipSyncPlayer = null;
    this._mouthViewMode = 'front';
    this._mouthControlsBound = false;
    this._manualSlowAudioActive = false;
    this.learnerCoach = new SpeechLearnerCoach();
    this.rewardSystem = new SpeechRewardSystem();
    this.dailyGoal = app?.dailyGoal instanceof UnifiedDailyGoal
      ? app.dailyGoal
      : new UnifiedDailyGoal();
    if (app && !app.dailyGoal) {
      app.dailyGoal = this.dailyGoal;
    }
    this.breathingPacer = new VisualBreathingPacer({
      preset: 'normal',
      onTick: (snapshot) => this._handlePacerTick(snapshot),
      onPhaseChange: (snapshot) => this._handlePacerPhaseChange(snapshot)
    });
    this.activeSpeechCategory = 'alphabet';
    this.activeSpeechLesson = null;
    this.isSpeechPracticing = false;
    this._speechCatsBound = false;
    this._nextRecommendedBound = false;
    this._pacerBound = false;
    this._playSlowBound = false;
    this._jumpToSignBound = false;
    this._inUtterance = false;
    this._utterancePeakScore = 0;
    this._utterancePeakBreakdown = null;
    this._utteranceSucceeded = false;
    this._youtubeMessageBound = false;
    this._youtubeMessageHandler = null;
    this._youtubeErrorTarget = null;
    this._youtubeErrorHandler = null;
    this._youtubeLoadHandler = null;
    this._activeVideoDirectUrl = '';
    this._videoFallbackActive = false;
  }

  _getYoutubePlaceholderEl() { return getYoutubePlaceholderEl(this); }
  _getDirectYoutubeLinkEl() { return getDirectYoutubeLinkEl(this); }
  _syncDirectYoutubeLink(directUrl) { return syncDirectYoutubeLink(this, directUrl); }
  _showVideoFallback(reason = 'missing', options = {}) { return showVideoFallback(this, reason, options); }
  _handleYoutubeMessage(event) { return handleYoutubeMessage(this, event); }
  _bindYoutubeErrorHandlers(iframe) { return bindYoutubeErrorHandlers(this, iframe); }
  _detachIframeHandlers() { return detachIframeHandlers(this); }
  _unbindYoutubeErrorHandlers() { return unbindYoutubeErrorHandlers(this); }

  dispose() {
    this._unbindYoutubeErrorHandlers();
    this.onDeactivate();
  }

  initWorkspace() {
    this.app.speechLearnerCoach = this.learnerCoach;
    this.app.speechRewardSystem = this.rewardSystem;
    this.app.dailyGoal = this.dailyGoal;
    this.app.breathingPacer = this.breathingPacer;

    if (!this.speechPracticeEngine) {
      this.speechPracticeEngine = new SpeechPracticeEngine({
        onProgress: (data) => this._handlePracticeProgress(data),
        onSuccess: (lesson, score) => this._handlePracticeSuccess(lesson, score)
      });
      this.app.speechPracticeEngine = this.speechPracticeEngine;
    }

    if (!this.speechWaveformChart && this.dom.speechWaveformCanvas) {
      this.speechWaveformChart = new SpeechWaveformChart(this.dom.speechWaveformCanvas);
      this.app.speechWaveformChart = this.speechWaveformChart;
    }

    // Category Card switching (đủ 8 danh mục: 5 cũ + 3 trị liệu mới)
    if (this.dom.speechCatCards && !this._speechCatsBound) {
      this._speechCatsBound = true;
      this.dom.speechCatCards.forEach(card => {
        const activateCard = () => {
          this.dom.speechCatCards.forEach(c => {
            c.classList.remove('active');
            c.setAttribute?.('aria-pressed', 'false');
          });
          card.classList.add('active');
          card.setAttribute?.('aria-pressed', 'true');
          this.activeSpeechCategory = card.dataset.cat;
          this.renderLessons(this.activeSpeechCategory);
        };
        card.addEventListener('click', activateCard);
        card.addEventListener('keydown', (e) => {
          if (e?.key === 'Enter' || e?.key === ' ') {
            e.preventDefault?.();
            activateCard();
          }
        });
      });
    }

    // Nút nhảy thẳng tới bài gợi ý tiếp theo
    if (this.dom.btnSpeechNextRecommended && !this._nextRecommendedBound) {
      this._nextRecommendedBound = true;
      this.dom.btnSpeechNextRecommended.addEventListener('click', () => {
        this.jumpToRecommendedLesson();
      });
    }

    // Bộ Dẫn Nhịp Thở Trực Quan (VisualBreathingPacer)
    if (!this._pacerBound) {
      this._pacerBound = true;
      if (this.dom.btnSpeechPacerToggle) {
        this.dom.btnSpeechPacerToggle.addEventListener('click', () => {
          this.toggleBreathingPacer();
        });
      }
      if (this.dom.selectSpeechPacerPreset) {
        this.dom.selectSpeechPacerPreset.addEventListener('change', (e) => {
          this.setBreathingPacerPreset(e?.target?.value || this.dom.selectSpeechPacerPreset.value);
        });
      }
    }

    // Nghe đọc mẫu chậm 0.7x (khôi phục rate gốc sau khi đọc)
    if (this.dom.btnSpeechPlaySlow && !this._playSlowBound) {
      this._playSlowBound = true;
      this.dom.btnSpeechPlaySlow.addEventListener('click', () => {
        this.playSlowSampleAudio();
      });
    }

    // Điều khiển góc nhìn 3D (Chính diện / Nghiêng 35°) & Xem miệng chậm 0.5x không tiếng
    this._bindMouthControls();

    // Cầu nối Song Thức: Luyện Phát Âm -> Học Ký Hiệu VSL tương ứng
    if (this.dom.btnSpeechJumpToSign && !this._jumpToSignBound) {
      this._jumpToSignBound = true;
      this.dom.btnSpeechJumpToSign.addEventListener('click', () => {
        this.jumpToMatchingSignLesson();
      });
    }

    this._ensureMouth3d();
    this._syncPacerToggleUi();
    this.renderGamificationBar();
    this.renderLessons(this.activeSpeechCategory || 'alphabet');
  }

  _bindMouthControls() { return bindMouthControls(this); }
  _ensureMouth3d() { return ensureMouth3d(this); }
  _resolveLessonSpeechText(lesson = this.activeSpeechLesson) { return resolveLessonSpeechText(lesson); }
  _resolveLessonAudioText(lesson = this.activeSpeechLesson) { return this._resolveLessonSpeechText(lesson); }
  _updateMouthLiveBadge(text) { return updateMouthLiveBadge(this, text); }
  _handleLipSyncSyllableChange(syllable, frame) { return handleLipSyncSyllableChange(this, syllable, frame); }
  _handleLipSyncStateChange(state) { return handleLipSyncStateChange(this, state); }
  playSampleAudio(rate = 1.0, options = {}) { return playSampleAudio(this, rate, options); }
  playSilentSlowMouth(rate = 0.5) { return playSilentSlowMouth(this, rate); }
  setMouthViewMode(mode) { return setMouthViewMode(this, mode); }
  onActivate() { return activateMouth3d(this); }
  onDeactivate() { return deactivateMouth3d(this); }
  resizeMouth3d() { return resizeMouth3d(this); }
  getMouthDebugState() { return getMouthDebugState(this); }

  _syncPacerToggleUi() { return syncPacerToggleUi(this); }
  _handlePacerTick(snapshot) { return handlePacerTick(this, snapshot); }
  _handlePacerPhaseChange(snapshot) { return handlePacerPhaseChange(this, snapshot); }
  startBreathingPacer() { return startBreathingPacer(this); }
  stopBreathingPacer() { return stopBreathingPacer(this); }
  toggleBreathingPacer() { return toggleBreathingPacer(this); }
  setBreathingPacerPreset(preset) { return setBreathingPacerPreset(this, preset); }

  playSlowSampleAudio() {
    return this.playSampleAudio(0.7, {
      preserveRate: true,
      minimalProsody: true
    });
  }

  loadLessonById(lessonId) { return loadLessonById(this, lessonId); }
  jumpToMatchingSignLesson() { return jumpToMatchingSignLesson(this); }

  _handlePracticeProgress(data = {}) { return handlePracticeProgress(this, data); }
  recordPracticeAttempt(score, breakdown = null) { return recordPracticeAttempt(this, score, breakdown); }
  _handlePracticeSuccess(lesson, score) { return handlePracticeSuccess(this, lesson, score); }
  _updateBreakdownUI(breakdown = {}) { return updateBreakdownUI(this, breakdown); }
  _updateCoachMessage(headline, tip, tone = 'encourage') { return updateCoachMessage(this, headline, tip, tone); }

  renderGamificationBar() { return renderGamificationBar(this); }
  jumpToRecommendedLesson() { return jumpToRecommendedLesson(this); }
  selectMicroStep(stepIndex) { return selectMicroStep(this, stepIndex); }
  renderMicroSteps(lesson = this.activeSpeechLesson) { return renderMicroSteps(this, lesson); }
  renderPedagogyCues(lesson = this.activeSpeechLesson) { return renderPedagogyCues(this, lesson); }
  renderLessons(category, options = {}) { return renderLessons(this, category, options); }
  loadLesson(lesson) { return loadLesson(this, lesson); }

  drawVisemeSvg(lessonOrVisemeType) {
    if (!this.dom.speechVisemeSvg) return null;
    return renderRealisticMouthSvg(this.dom.speechVisemeSvg, lessonOrVisemeType || 'OPEN_WIDE');
  }

  async togglePractice() { return togglePractice(this); }
  updateSpeechMicUi() { return updateSpeechMicUi(this); }
  openEditModal() { return openEditModal(this); }
  saveEditModal() { return saveEditModal(this); }
}
