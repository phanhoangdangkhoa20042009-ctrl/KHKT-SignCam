/**
 * SpeechTutorController - Điều khiển không gian làm việc Luyện phát âm cho người Điếc/Khiếm thính
 * Bao gồm: Bộ so khớp sóng âm Waveform, Khẩu hình Viseme SVG, Giáo trình 29 chữ cái và Phân tích cao độ Pitch
 */

import { SpeechCurriculumManager, SpeechCategories } from '../../speechTutor/speechCurriculum.js';
import { SpeechPracticeEngine } from '../../speechTutor/speechPracticeEngine.js';
import {
  SpeechLearnerCoach,
  VisualBreathingPacer,
  DEFAULT_PASS_SCORE,
  SCAFFOLD_PASS_SCORE
} from '../../speechTutor/pedagogy/index.js';
import {
  SpeechRewardSystem,
  SPEECH_BADGES
} from '../../speechTutor/gamification/index.js';
import {
  UnifiedDailyGoal,
  findMatchingVslLesson
} from '../../learning/progress/index.js';
import { DEFAULT_CURRICULUM, SignCurriculumManager } from '../../data/signCurriculum.js';
import { VslCurriculumMaster } from '../../data/curriculum/vslCurriculumMaster.js';
import { SpeechWaveformChart } from '../render/speechWaveformChart.js';
import { renderRealisticMouthSvg } from '../render/realisticMouthRenderer.js';
import { fireCelebrationConfetti } from '../effects/confettiCelebration.js';
import {
  Mouth3DRenderer,
  LipSyncPlayer,
  getRestPoseForLesson
} from '../../speechTutor/mouth3d/index.js';
import {
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl
} from '../../utils/securitySanitizer.js';

const DIFFICULTY_LABELS = Object.freeze({
  1: 'Dễ',
  2: 'Vừa',
  3: 'Khó'
});

function formatStars(count) {
  const n = Math.max(0, Math.min(3, Math.floor(Number(count) || 0)));
  return n > 0 ? '★'.repeat(n) : '';
}

function getDifficultyLabel(difficulty) {
  return DIFFICULTY_LABELS[Number(difficulty)] || 'Dễ';
}

export const DEAD_YOUTUBE_IDS = new Set([
  '5m3lX_T6Bbg',
  'tgbNymZ7vqY',
  'dQw4w9WgXcQ',
  '5a4G7163c4Y',
  'a7Gsz802Vq4',
  'dKeqqR32_Yk',
  '4p11yDffzC0'
]);

export const YOUTUBE_EMBED_ERROR_CODES = new Set([2, 5, 100, 101, 150, 153]);

export function extractYoutubeVideoId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  const patterns = [
    /(?:youtube(?:-nocookie)?\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/watch\?(?:[^#]*&)?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

export function parseYoutubeStartSeconds(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return 0;

  const rawParam = url.match(/[?&](?:start|t)=([^&#]+)/i)?.[1];
  if (!rawParam) return 0;

  if (/^\d+s?$/i.test(rawParam)) {
    const sec = Number.parseInt(rawParam, 10);
    return Number.isFinite(sec) && sec > 0 ? sec : 0;
  }

  const compound = rawParam.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (compound && (compound[1] || compound[2] || compound[3])) {
    const total =
      Number(compound[1] || 0) * 3600 +
      Number(compound[2] || 0) * 60 +
      Number(compound[3] || 0);
    return Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  }

  return 0;
}

function resolveSafeHttpOrigin(explicitOrigin) {
  const candidate =
    explicitOrigin !== undefined
      ? String(explicitOrigin || '').trim()
      : (typeof window !== 'undefined' && window?.location && typeof window.location.origin === 'string'
        ? window.location.origin.trim()
        : '');
  return /^https?:\/\//i.test(candidate) ? candidate : '';
}

export function buildSafeYoutubeEmbedUrl(rawUrl, origin) {
  const ytId = extractYoutubeVideoId(rawUrl);
  if (!ytId || DEAD_YOUTUBE_IDS.has(ytId)) return '';
  const startSec = parseYoutubeStartSeconds(rawUrl);
  const startQuery = startSec > 0 ? `&start=${startSec}` : '';
  const safeOrigin = resolveSafeHttpOrigin(origin);
  const originQuery = safeOrigin ? `&origin=${encodeURIComponent(safeOrigin)}` : '';
  return `https://www.youtube-nocookie.com/embed/${ytId}?enablejsapi=1&rel=0&modestbranding=1${startQuery}${originQuery}`;
}

function parseYoutubeErrorCode(data) {
  let payload = data;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed.startsWith('{')) return null;
    try {
      payload = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== 'object') return null;

  let code = null;
  if (payload.event === 'onError' || payload.event === 'error') {
    code = Number(payload.info ?? payload.errorCode ?? payload.data);
  } else if (payload.event === 'infoDelivery' && payload.info && typeof payload.info === 'object') {
    code = Number(payload.info.errorCode ?? payload.info.playerError ?? payload.info.error);
  } else if (payload.errorCode !== undefined) {
    code = Number(payload.errorCode);
  }

  return Number.isFinite(code) && YOUTUBE_EMBED_ERROR_CODES.has(code) ? code : null;
}

function isNavigatorOffline() {
  return typeof navigator !== 'undefined' && navigator !== null && navigator.onLine === false;
}

export function resolveSpeechVideoInfo(lesson, origin) {
  const rawUrl = String(lesson?.youtubeUrl || lesson?.videoUrl || '').trim();
  const rawWatchUrl = String(lesson?.videoUrl || '').trim();
  const videoTitle = String(lesson?.videoTitle || '').trim();
  const videoSource = String(lesson?.videoSource || '').trim();
  const videoStatus = String(lesson?.videoStatus || '').trim();

  if (
    !rawUrl ||
    ((videoStatus === 'CHO_VIDEO_CHUAN' || videoStatus === 'CHUA_CO_VIDEO') && !lesson?.isCustomVideo)
  ) {
    return {
      hasVideo: false,
      isYoutube: false,
      embedUrl: '',
      directUrl: '',
      videoTitle,
      videoSource,
      videoStatus: videoStatus || 'CHUA_CO_VIDEO'
    };
  }

  const ytId = extractYoutubeVideoId(rawUrl);
  if (ytId) {
    if (DEAD_YOUTUBE_IDS.has(ytId)) {
      return {
        hasVideo: false,
        isYoutube: false,
        embedUrl: '',
        directUrl: '',
        videoTitle,
        videoSource,
        videoStatus: 'LOI_NHUNG_HOAC_HONG'
      };
    }

    const parsedStart = parseYoutubeStartSeconds(rawUrl);
    const fallbackStart =
      parsedStart === 0 && lesson?.isCompilationWithTimestamp && Number(lesson?.startSec) > 0
        ? Math.floor(Number(lesson.startSec))
        : 0;
    const effectiveRaw =
      fallbackStart > 0 ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}start=${fallbackStart}` : rawUrl;
    const startSec = parsedStart > 0 ? parsedStart : fallbackStart;
    const embedUrl = sanitizeYouTubeEmbedUrl(buildSafeYoutubeEmbedUrl(effectiveRaw, origin));
    const tQuery = startSec > 0 ? `&t=${startSec}s` : '';
    const safeWatchUrl = sanitizeHttpUrl(rawWatchUrl, '');
    const watchMatchesId =
      safeWatchUrl.includes('youtube.com/watch') && extractYoutubeVideoId(safeWatchUrl) === ytId;
    return {
      hasVideo: Boolean(embedUrl),
      isYoutube: true,
      embedUrl,
      directUrl: watchMatchesId ? safeWatchUrl : `https://www.youtube.com/watch?v=${ytId}${tQuery}`,
      videoTitle,
      videoSource: videoSource || 'YouTube Phát Âm Tiếng Việt',
      videoStatus: videoStatus || 'KHOP_NOI_DUNG'
    };
  }

  return {
    hasVideo: false,
    isYoutube: false,
    embedUrl: '',
    directUrl: '',
    videoTitle,
    videoSource,
    videoStatus: 'CHUA_CO_VIDEO'
  };
}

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

  _getYoutubePlaceholderEl() {
    return (
      this.dom?.speechYoutubePlaceholder ||
      (typeof document !== 'undefined' ? document.getElementById('speechYoutubePlaceholder') : null)
    );
  }

  _getDirectYoutubeLinkEl() {
    return (
      this.dom?.speechLinkDirectYoutube ||
      (typeof document !== 'undefined' ? document.getElementById('speechLinkDirectYoutube') : null)
    );
  }

  _syncDirectYoutubeLink(directUrl) {
    const directYtLink = this._getDirectYoutubeLinkEl();
    if (!directYtLink) return;
    const safeDirectUrl = sanitizeHttpUrl(directUrl, '');
    if (safeDirectUrl) {
      directYtLink.href = safeDirectUrl;
      if (directYtLink.style) {
        directYtLink.style.opacity = '';
        directYtLink.style.pointerEvents = '';
      }
      directYtLink.removeAttribute?.('aria-disabled');
    } else {
      directYtLink.href = '#';
      if (directYtLink.style) {
        directYtLink.style.opacity = '0.5';
        directYtLink.style.pointerEvents = 'none';
      }
      directYtLink.setAttribute?.('aria-disabled', 'true');
    }
  }

  _showVideoFallback(reason = 'missing', { directUrl = '', errorCode = null } = {}) {
    this._videoFallbackActive = true;
    const iframe = this.dom?.speechYoutubeIframe;
    if (iframe) {
      iframe.src = '';
      if (iframe.style) iframe.style.display = 'none';
      iframe.hidden = true;
      iframe.setAttribute?.('aria-hidden', 'true');
    }

    const ytPlaceholder = this._getYoutubePlaceholderEl();
    if (ytPlaceholder) {
      if (ytPlaceholder.style) ytPlaceholder.style.display = 'flex';
      ytPlaceholder.hidden = false;
      if (ytPlaceholder.dataset) {
        ytPlaceholder.dataset.fallbackReason = reason;
        if (errorCode !== null && errorCode !== undefined) {
          ytPlaceholder.dataset.errorCode = String(errorCode);
        } else {
          delete ytPlaceholder.dataset.errorCode;
        }
      }

      let titleText = 'Video bài giảng đang chờ cập nhật chuẩn';
      let subText = 'Video bài giảng đang chờ cập nhật chuẩn — hãy luyện cùng Khẩu hình 3D & hướng dẫn từng bước bên cạnh.';

      if (reason === 'offline') {
        titleText = 'Đang ngoại tuyến — không thể tải video YouTube';
        subText = 'Bạn vẫn có thể luyện cùng Khẩu hình 3D & hướng dẫn từng bước bên cạnh mà không cần kết nối mạng.';
      } else if (reason === 'embed_error') {
        titleText = `Video YouTube tạm không phát được trong khung nhúng${errorCode ? ` (Mã lỗi ${errorCode})` : ''}`;
        subText = directUrl
          ? 'Hãy luyện cùng Khẩu hình 3D & hướng dẫn từng bước bên cạnh, hoặc bấm "Mở YouTube" để xem trực tiếp.'
          : 'Video bài giảng đang chờ cập nhật chuẩn — hãy luyện cùng Khẩu hình 3D & hướng dẫn từng bước bên cạnh.';
      }

      const titleEl = ytPlaceholder.querySelector?.('.video-placeholder-title');
      const subEl = ytPlaceholder.querySelector?.('.video-placeholder-sub');
      if (titleEl || subEl) {
        if (titleEl) titleEl.textContent = titleText;
        if (subEl) subEl.textContent = subText;
      } else {
        const textDivs = ytPlaceholder.querySelectorAll?.('div') || [];
        if (textDivs.length > 0) {
          if (textDivs[0]) textDivs[0].textContent = titleText;
          if (textDivs[1]) textDivs[1].textContent = subText;
        } else {
          ytPlaceholder.textContent = `${titleText} — ${subText}`;
        }
      }
    }

    this._syncDirectYoutubeLink(directUrl);
  }

  _handleYoutubeMessage(event) {
    if (!event || this._videoFallbackActive) return;
    if (event.origin && !/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com$/i.test(String(event.origin))) {
      return;
    }
    const iframe = this.dom?.speechYoutubeIframe;
    if (!iframe || !iframe.src) return;
    if (event.source && iframe.contentWindow && event.source !== iframe.contentWindow) {
      return;
    }
    const errorCode = parseYoutubeErrorCode(event.data);
    if (errorCode === null) return;
    this._showVideoFallback('embed_error', {
      directUrl: this._activeVideoDirectUrl,
      errorCode
    });
  }

  _bindYoutubeErrorHandlers(iframe) {
    if (!iframe) return;

    if (this._youtubeErrorTarget && this._youtubeErrorTarget !== iframe) {
      this._detachIframeHandlers();
    }

    if (this._youtubeErrorTarget !== iframe) {
      const onIframeError = () => {
        if (this._videoFallbackActive) return;
        this._showVideoFallback('embed_error', {
          directUrl: this._activeVideoDirectUrl
        });
      };
      const onIframeLoad = () => {
        if (!iframe.src || this._videoFallbackActive) return;
        try {
          const safeSrc = sanitizeYouTubeEmbedUrl(iframe.src);
          if (!safeSrc) return;
          const targetOrigin = safeSrc.startsWith('https://www.youtube-nocookie.com/')
            ? 'https://www.youtube-nocookie.com'
            : 'https://www.youtube.com';
          iframe.contentWindow?.postMessage?.(JSON.stringify({ event: 'listening' }), targetOrigin);
        } catch {}
      };

      iframe.onerror = onIframeError;
      iframe.addEventListener?.('error', onIframeError);
      iframe.addEventListener?.('load', onIframeLoad);
      this._youtubeErrorTarget = iframe;
      this._youtubeErrorHandler = onIframeError;
      this._youtubeLoadHandler = onIframeLoad;
    }

    if (!this._youtubeMessageBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this._youtubeMessageHandler = (event) => this._handleYoutubeMessage(event);
      window.addEventListener('message', this._youtubeMessageHandler);
      this._youtubeMessageBound = true;
    }
  }

  _detachIframeHandlers() {
    const target = this._youtubeErrorTarget;
    if (target) {
      if (target.onerror === this._youtubeErrorHandler) {
        target.onerror = null;
      }
      if (this._youtubeErrorHandler) {
        target.removeEventListener?.('error', this._youtubeErrorHandler);
      }
      if (this._youtubeLoadHandler) {
        target.removeEventListener?.('load', this._youtubeLoadHandler);
      }
    }
    this._youtubeErrorTarget = null;
    this._youtubeErrorHandler = null;
    this._youtubeLoadHandler = null;
  }

  _unbindYoutubeErrorHandlers() {
    this._detachIframeHandlers();
    if (
      this._youtubeMessageBound &&
      this._youtubeMessageHandler &&
      typeof window !== 'undefined' &&
      typeof window.removeEventListener === 'function'
    ) {
      window.removeEventListener('message', this._youtubeMessageHandler);
    }
    this._youtubeMessageBound = false;
    this._youtubeMessageHandler = null;
  }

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

  _bindMouthControls() {
    if (this._mouthControlsBound) return;
    if (!this.dom?.btnMouthViewFront && !this.dom?.btnMouthViewSide35 && !this.dom?.btnSpeechWatchSlow) {
      return;
    }
    this._mouthControlsBound = true;

    if (this.dom.btnMouthViewFront) {
      this.dom.btnMouthViewFront.addEventListener('click', () => {
        this.setMouthViewMode('front');
      });
    }
    if (this.dom.btnMouthViewSide35) {
      this.dom.btnMouthViewSide35.addEventListener('click', () => {
        this.setMouthViewMode('side35');
      });
    }
    if (this.dom.btnSpeechWatchSlow) {
      this.dom.btnSpeechWatchSlow.addEventListener('click', () => {
        this.playSilentSlowMouth(0.5);
      });
    }
  }

  _ensureMouth3d() {
    const host = this.dom?.speechMouth3dHost || this.dom?.visemeMouthContainer || null;

    if (!this.mouth3dRenderer) {
      try {
        const initialPose = this.activeSpeechLesson
          ? getRestPoseForLesson(this.activeSpeechLesson)
          : undefined;
        this.mouth3dRenderer = new Mouth3DRenderer(host, {
          viewMode: this._mouthViewMode,
          initialPose
        });
      } catch (err) {
        console.warn('[SpeechTutor] Mouth3DRenderer init fallback:', err);
        this.mouth3dRenderer = null;
      }
    }

    const renderMode = this.mouth3dRenderer?.getRenderMode?.();
    if (renderMode === 'webgl' || renderMode === 'canvas2d') {
      this.dom?.visemeMouthContainer?.classList?.add?.('has-3d-mouth');
      if (this.dom?.speechVisemeSvg?.style) {
        this.dom.speechVisemeSvg.style.display = 'none';
      }
      this.resizeMouth3d();
    }

    if (!this.lipSyncPlayer) {
      this.lipSyncPlayer = new LipSyncPlayer({
        renderer: this.mouth3dRenderer,
        tts: this.app?.tts || null,
        onStateChange: (state) => this._handleLipSyncStateChange(state),
        onSyllableChange: (syllable, frame) => this._handleLipSyncSyllableChange(syllable, frame)
      });
    } else {
      this.lipSyncPlayer.renderer = this.mouth3dRenderer;
      this.lipSyncPlayer.tts = this.app?.tts || null;
    }

    return {
      renderer: this.mouth3dRenderer,
      player: this.lipSyncPlayer
    };
  }

  _resolveLessonSpeechText(lesson = this.activeSpeechLesson) {
    if (!lesson) return '';
    const phoneme = String(lesson.phoneme || '').trim();
    const category = String(lesson.category || '').trim();
    const preferPhoneme =
      category === 'sentences' ||
      category === 'daily_survival' ||
      category === 'kids' ||
      phoneme.includes(' ');
    if (preferPhoneme && phoneme) {
      return phoneme;
    }
    return lesson.sampleWord || lesson.phoneme || lesson.title || '';
  }

  _resolveLessonAudioText(lesson = this.activeSpeechLesson) {
    return this._resolveLessonSpeechText(lesson);
  }

  _updateMouthLiveBadge(text) {
    const badge = this.dom?.speechMouthLiveBadge;
    if (!badge) return;
    if (text) {
      badge.textContent = text;
      badge.hidden = false;
      badge.removeAttribute?.('hidden');
    } else {
      badge.textContent = '';
      badge.hidden = true;
      badge.setAttribute?.('hidden', '');
    }
  }

  _handleLipSyncSyllableChange(syllable, frame) {
    if (!syllable) return;
    const labelSuffix = frame?.label && frame.label !== 'pause' ? ` (${frame.label})` : '';
    this._updateMouthLiveBadge(`👄 Đang phát: "${syllable}"${labelSuffix}`);
  }

  _handleLipSyncStateChange(state) {
    const isPlaying = Boolean(state?.playing);
    if (!isPlaying) {
      this._updateMouthLiveBadge('');
      this.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');
      return;
    }
    if (!state.withAudio) {
      this.dom?.btnSpeechWatchSlow?.classList?.add?.('playing');
    } else {
      this.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');
    }
    if (state.activeSyllable) {
      const labelSuffix =
        state.activeLabel && state.activeLabel !== 'pause' ? ` (${state.activeLabel})` : '';
      this._updateMouthLiveBadge(`👄 Đang phát: "${state.activeSyllable}"${labelSuffix}`);
    }
  }

  playSampleAudio(rate = 1.0, options = {}) {
    const lesson = this.activeSpeechLesson;
    const text = this._resolveLessonAudioText(lesson);
    if (!lesson || !text) return false;

    const { preserveRate = false, minimalProsody = false } = options || {};
    const tts = this.app?.tts;
    const hasTts = Boolean(tts && typeof tts.speak === 'function');

    if (preserveRate && !hasTts) {
      return false;
    }

    this._ensureMouth3d();
    this.mouth3dRenderer?.startLoop?.();

    if (minimalProsody && hasTts) {
      // Đồng bộ khẩu hình 3D ở tốc độ chậm + bảo toàn hợp đồng rate-restore & prosody { rate } của TTS
      this.lipSyncPlayer?.play({
        text,
        lesson,
        rate,
        withAudio: false
      });

      const prevRate = typeof tts.rate === 'number' && Number.isFinite(tts.rate) ? tts.rate : 0.95;
      const restoreRate = () => {
        this._manualSlowAudioActive = false;
        if (typeof tts.setRate === 'function') {
          tts.setRate(prevRate);
        } else {
          tts.rate = prevRate;
        }
      };

      if (typeof tts.setRate === 'function') {
        tts.setRate(rate);
      } else {
        tts.rate = rate;
      }

      this._manualSlowAudioActive = true;
      try {
        const maybePromise = tts.speak(text, 'vi', true, { rate });
        if (maybePromise && typeof maybePromise.finally === 'function') {
          maybePromise.finally(restoreRate);
        } else {
          restoreRate();
        }
        return true;
      } catch {
        restoreRate();
        return false;
      }
    }

    if (this.lipSyncPlayer) {
      this.lipSyncPlayer.play({
        text,
        lesson,
        rate,
        withAudio: true
      });
      return true;
    }

    if (hasTts) {
      tts.speak(text, 'vi', true, { rate });
      return true;
    }

    return false;
  }

  playSilentSlowMouth(rate = 0.5) {
    const lesson = this.activeSpeechLesson;
    const text = this._resolveLessonAudioText(lesson);
    if (!lesson || !text) return false;

    this._ensureMouth3d();
    this.mouth3dRenderer?.startLoop?.();
    if (!this.lipSyncPlayer) return false;

    this.lipSyncPlayer.playSilentSlow({
      text,
      lesson,
      rate
    });
    return true;
  }

  setMouthViewMode(mode) {
    const nextMode = mode === 'side35' ? 'side35' : 'front';
    this._mouthViewMode = nextMode;
    this._ensureMouth3d();
    this.mouth3dRenderer?.setViewMode?.(nextMode);

    const isFront = nextMode === 'front';
    if (this.dom?.btnMouthViewFront) {
      this.dom.btnMouthViewFront.classList?.toggle?.('active', isFront);
      this.dom.btnMouthViewFront.setAttribute?.('aria-pressed', String(isFront));
    }
    if (this.dom?.btnMouthViewSide35) {
      this.dom.btnMouthViewSide35.classList?.toggle?.('active', !isFront);
      this.dom.btnMouthViewSide35.setAttribute?.('aria-pressed', String(!isFront));
    }
    return nextMode;
  }

  onActivate() {
    this._bindMouthControls();
    this._ensureMouth3d();
    this.mouth3dRenderer?.startLoop?.();

    const scheduleResize = () => {
      this.resizeMouth3d();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(scheduleResize);
    } else {
      scheduleResize();
    }

    if (this.activeSpeechLesson && this.mouth3dRenderer) {
      const restPose = getRestPoseForLesson(this.activeSpeechLesson);
      this.mouth3dRenderer.setPose(restPose, { immediate: true });
    }
  }

  onDeactivate() {
    this.lipSyncPlayer?.stop?.({ resetToRest: true });
    if (this._manualSlowAudioActive) {
      this._manualSlowAudioActive = false;
      try {
        this.app?.tts?.stop?.();
      } catch {}
    }
    this.mouth3dRenderer?.stopLoop?.();
    this._updateMouthLiveBadge('');
    this.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');
  }

  resizeMouth3d() {
    if (!this.mouth3dRenderer) return;
    const host = this.dom?.speechMouth3dHost || this.dom?.visemeMouthContainer || null;
    const rect = host?.getBoundingClientRect?.();
    const w = Math.round(rect?.width || host?.clientWidth || 0);
    const h = Math.round(rect?.height || host?.clientHeight || 0);
    if (w > 0 && h > 0) {
      this.mouth3dRenderer.resize(w, h);
    } else {
      this.mouth3dRenderer.resize();
    }
  }

  getMouthDebugState() {
    return {
      viewMode: this.mouth3dRenderer?.getViewMode?.() || this._mouthViewMode,
      renderMode: this.mouth3dRenderer?.getRenderMode?.() || 'uninitialized',
      loopRunning: Boolean(this.mouth3dRenderer?.isLoopRunning?.()),
      lipSync: this.lipSyncPlayer?.getDebugState?.() || null,
      currentPose: this.mouth3dRenderer?.getCurrentPose?.() || null
    };
  }

  _syncPacerToggleUi() {
    const running = Boolean(this.breathingPacer?.isRunning());
    if (this.dom.btnSpeechPacerToggle) {
      this.dom.btnSpeechPacerToggle.textContent = running
        ? '⏹ Dừng Nhịp Thở'
        : '🌬️ Bật Nhịp Thở Trực Quan';
      this.dom.btnSpeechPacerToggle.setAttribute?.('aria-pressed', String(running));
      this.dom.btnSpeechPacerToggle.classList?.toggle('active', running);
    }
    if (!running && this.dom.speechPacerOrb) {
      if (this.dom.speechPacerOrb.style) {
        this.dom.speechPacerOrb.style.transform = 'scale(0.65)';
      }
      if (this.dom.speechPacerOrb.dataset) {
        this.dom.speechPacerOrb.dataset.phase = 'idle';
      }
    }
  }

  _handlePacerTick(snapshot) {
    if (!snapshot) return;
    if (this.dom.speechPacerOrb?.style) {
      this.dom.speechPacerOrb.style.transform = `scale(${snapshot.visualScale})`;
    }
    if (this.dom.speechPacerPhaseLabel && snapshot.labelVi) {
      this.dom.speechPacerPhaseLabel.textContent = snapshot.labelVi;
    }
    if (this.dom.speechPacerCueText && snapshot.cueVi) {
      this.dom.speechPacerCueText.textContent = snapshot.cueVi;
    }
  }

  _handlePacerPhaseChange(snapshot) {
    if (!snapshot) return;
    const phaseColors = {
      inhale: '#38BDF8',
      hold: '#F59E0B',
      exhale_speak: '#10B981',
      rest: '#94A3B8'
    };
    if (this.dom.speechPacerOrb) {
      if (this.dom.speechPacerOrb.dataset) {
        this.dom.speechPacerOrb.dataset.phase = snapshot.phase;
      }
      if (this.dom.speechPacerOrb.style) {
        this.dom.speechPacerOrb.style.borderColor = phaseColors[snapshot.phase] || '#38BDF8';
      }
    }
    if (snapshot.hapticMs > 0) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(snapshot.hapticMs);
        }
      } catch {}
    }
  }

  startBreathingPacer() {
    if (!this.breathingPacer) return null;
    if (this.dom.selectSpeechPacerPreset?.value) {
      this.breathingPacer.setPreset(this.dom.selectSpeechPacerPreset.value);
    }
    const snap = this.breathingPacer.start();
    this._syncPacerToggleUi();
    return snap;
  }

  stopBreathingPacer() {
    if (!this.breathingPacer) return null;
    const state = this.breathingPacer.stop();
    this._syncPacerToggleUi();
    return state;
  }

  toggleBreathingPacer() {
    if (this.breathingPacer?.isRunning()) {
      return this.stopBreathingPacer();
    }
    return this.startBreathingPacer();
  }

  setBreathingPacerPreset(preset) {
    if (!this.breathingPacer) return null;
    const state = this.breathingPacer.setPreset(preset);
    if (this.dom.selectSpeechPacerPreset && state?.preset) {
      this.dom.selectSpeechPacerPreset.value = state.preset;
    }
    return state;
  }

  playSlowSampleAudio() {
    return this.playSampleAudio(0.7, {
      preserveRate: true,
      minimalProsody: true
    });
  }

  loadLessonById(lessonId) {
    const allLessons = SpeechCurriculumManager.getLessons();
    const target = allLessons.find((l) => l.id === lessonId) || allLessons[0] || null;
    if (!target) return null;

    this.activeSpeechCategory = target.category || 'alphabet';
    if (this.dom.speechCatCards) {
      this.dom.speechCatCards.forEach((card) => {
        card.classList?.toggle('active', card.dataset?.cat === this.activeSpeechCategory);
      });
    }

    this.activeSpeechLesson = target;
    this.app.activeSpeechLesson = target;
    this.renderLessons(this.activeSpeechCategory, { skipReloadLesson: true });
    this.loadLesson(target);
    return target;
  }

  jumpToMatchingSignLesson() {
    if (this.breathingPacer?.isRunning()) {
      this.stopBreathingPacer();
    }

    const tutorLessons =
      typeof this.app?.tutorCtrl?.getAllLessons === 'function'
        ? this.app.tutorCtrl.getAllLessons()
        : VslCurriculumMaster.getUnifiedCurriculum(
            typeof localStorage !== 'undefined'
              ? SignCurriculumManager.getCurriculum()
              : DEFAULT_CURRICULUM
          );

    const matched = findMatchingVslLesson(this.activeSpeechLesson, tutorLessons);
    if (!matched) return null;

    const applyTutorLesson = () => {
      if (this.app?.tutorCtrl?.vslProgress?.markDualLearner) {
        this.app.tutorCtrl.vslProgress.markDualLearner();
      }
      if (this.app?.tutorCtrl && typeof this.app.tutorCtrl.loadLessonById === 'function') {
        this.app.tutorCtrl.loadLessonById(matched.id);
      } else if (this.app?.tutorCtrl && typeof this.app.tutorCtrl.loadTutorLesson === 'function') {
        this.app.tutorCtrl.loadTutorLesson(matched);
      }
      if (this.app?.tutorCtrl && typeof this.app.tutorCtrl.renderProgressBar === 'function') {
        this.app.tutorCtrl.renderProgressBar();
      }
    };

    let switchResult = null;
    if (typeof this.app?.switchMode === 'function') {
      switchResult = this.app.switchMode('learn');
    } else if (typeof this.app?._navigateToMode === 'function') {
      switchResult = this.app._navigateToMode('learn');
    } else if (typeof this.app?._switchMode === 'function') {
      switchResult = this.app._switchMode('learn', false);
    } else if (typeof document !== 'undefined') {
      document.getElementById('navHubPractice')?.click();
    }

    if (switchResult && typeof switchResult.then === 'function') {
      switchResult.then(applyTutorLesson).catch(() => {});
    } else {
      applyTutorLesson();
    }

    if (typeof this.app?.showToast === 'function') {
      this.app.showToast(`🤟 Chuyển sang ký hiệu VSL tương ứng: ${matched.title}`);
    }
    return matched;
  }

  _handlePracticeProgress(data = {}) {
    const score = Math.round(Number(data.score) || 0);
    const effectiveThreshold = this.speechPracticeEngine?.passThreshold || DEFAULT_PASS_SCORE;

    if (this.dom.speechLiveScoreVal) this.dom.speechLiveScoreVal.textContent = `${score}%`;
    if (this.dom.speechScoreCircle) {
      this.dom.speechScoreCircle.textContent = `${score}%`;
      this.dom.speechScoreCircle.style.borderColor = score >= effectiveThreshold ? 'var(--accent-green)' : (score >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)');
      this.dom.speechScoreCircle.style.color = score >= effectiveThreshold ? 'var(--accent-green)' : (score >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)');
    }
    if (this.dom.speechScoreFill) {
      this.dom.speechScoreFill.style.width = `${score}%`;
    }
    if (this.dom.speechLivePitchHz) {
      this.dom.speechLivePitchHz.textContent = `${data.pitch || 0} Hz`;
    }
    if (this.dom.speechFeedbackMessage && data.feedback) {
      this.dom.speechFeedbackMessage.textContent = data.feedback;
    }

    // Cập nhật 3 thanh điểm thành phần + thanh giữ ổn định 450ms
    const breakdown = data.breakdown || {};
    this._updateBreakdownUI(breakdown);

    // Theo dõi chu kỳ phát âm để ghi nhận attempt khi người học thử nhưng chưa đạt
    const isSpeakingFrame = (Number(data.volume) || 0) > 8 || score > 0;
    if (isSpeakingFrame) {
      this._inUtterance = true;
      if (score >= this._utterancePeakScore) {
        this._utterancePeakScore = score;
        this._utterancePeakBreakdown = { ...breakdown };
      }
    } else if (this._inUtterance) {
      this._inUtterance = false;
      if (!this._utteranceSucceeded && this.activeSpeechLesson && this._utterancePeakScore > 0) {
        this.recordPracticeAttempt(this._utterancePeakScore, this._utterancePeakBreakdown);
      }
      this._utterancePeakScore = 0;
      this._utterancePeakBreakdown = null;
      this._utteranceSucceeded = false;
    }

    // Cập nhật phản hồi tâm lý cảm thông + tự động kích hoạt scaffolding (68%) khi attempt >= 3
    if (this.activeSpeechLesson && (isSpeakingFrame || typeof data.attemptCount === 'number')) {
      const coaching = this.learnerCoach.generateCoachingFeedback({
        lesson: this.activeSpeechLesson,
        scores: {
          total: score,
          mouth: breakdown.mouth,
          breath: breakdown.breath,
          pitch: breakdown.pitch
        },
        attemptCount: typeof data.attemptCount === 'number' ? data.attemptCount : undefined
      });
      if (coaching.needsBreakHint || coaching.effectivePassScore <= SCAFFOLD_PASS_SCORE) {
        this.speechPracticeEngine?.setPassThreshold(SCAFFOLD_PASS_SCORE);
      }
      this._updateCoachMessage(coaching.headline, coaching.singleActionTip, coaching.tone);
    }

    // Cập nhật biểu đồ sóng âm thời gian thực
    if (this.speechWaveformChart && data.waveformBuffer) {
      this.speechWaveformChart.update(data.waveformBuffer, data.rms);
      if (this.dom.waveformMatchStatus) {
        this.dom.waveformMatchStatus.textContent = score >= effectiveThreshold ? '✓ Sóng âm khớp xuất sắc' : (score >= 50 ? 'Đang so khớp sóng âm...' : 'Dải sóng mục tiêu');
        this.dom.waveformMatchStatus.style.color = score >= effectiveThreshold ? 'var(--accent-green)' : (score >= 50 ? 'var(--primary-cyan)' : 'var(--text-muted)');
      }
    }
  }

  recordPracticeAttempt(score, breakdown = null) {
    if (!this.activeSpeechLesson) return null;
    const attemptRes = this.learnerCoach.recordAttempt(
      this.activeSpeechLesson.id,
      score,
      this.activeSpeechLesson
    );

    if (attemptRes.needsBreakHint || attemptRes.effectivePassScore <= SCAFFOLD_PASS_SCORE) {
      this.speechPracticeEngine?.setPassThreshold(SCAFFOLD_PASS_SCORE);
    }

    let headline = attemptRes.headline;
    let tip = attemptRes.singleActionTip;
    if (breakdown && typeof breakdown === 'object') {
      const coaching = this.learnerCoach.generateCoachingFeedback({
        lesson: this.activeSpeechLesson,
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

    this._updateCoachMessage(headline, tip, attemptRes.tone);
    return attemptRes;
  }

  _handlePracticeSuccess(lesson, score) {
    const activeLesson = lesson || this.activeSpeechLesson;
    if (!activeLesson) return null;

    this._utteranceSucceeded = true;
    this._inUtterance = false;
    this._utterancePeakScore = 0;
    this._utterancePeakBreakdown = null;

    const coachRes = this.learnerCoach.recordAttempt(activeLesson.id, score, activeLesson);
    const result = this.rewardSystem.recordPracticeResult({
      lesson: activeLesson,
      score,
      attempts: coachRes.attemptCount
    });
    this.dailyGoal.recordCompletion({
      source: 'speech',
      lessonId: activeLesson.id
    });

    this._updateCoachMessage(coachRes.headline, coachRes.singleActionTip, 'celebrate');
    this.renderGamificationBar();
    if (this.app?.tutorCtrl && typeof this.app.tutorCtrl.renderProgressBar === 'function') {
      this.app.tutorCtrl.renderProgressBar();
    }
    this.renderLessons(this.activeSpeechCategory || activeLesson.category || 'alphabet', {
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
    this.app.showToast(
      `🎉 Xuất sắc ${score}%! ${starsText} +${result.xpGained} XP — "${activeLesson.title}"${badgesText}`
    );

    return result;
  }

  _updateBreakdownUI(breakdown = {}) {
    const hasMouth = typeof breakdown.mouth === 'number' && Number.isFinite(breakdown.mouth);
    const mouthVal = hasMouth ? Math.max(0, Math.min(100, Math.round(breakdown.mouth))) : 0;
    const breathVal = Math.max(0, Math.min(100, Math.round(Number(breakdown.breath) || 0)));
    const pitchVal = Math.max(0, Math.min(100, Math.round(Number(breakdown.pitch) || 0)));
    const holdRatio = Math.max(0, Math.min(1, Number(breakdown.holdProgress) || 0));
    const holdPct = Math.round(holdRatio * 100);

    if (this.dom.speechPillarMouthVal) {
      this.dom.speechPillarMouthVal.textContent = hasMouth ? `${mouthVal}%` : '--';
    }
    if (this.dom.speechPillarMouthBar) {
      this.dom.speechPillarMouthBar.style.width = `${hasMouth ? mouthVal : 0}%`;
    }
    if (this.dom.speechPillarBreathVal) {
      this.dom.speechPillarBreathVal.textContent = `${breathVal}%`;
    }
    if (this.dom.speechPillarBreathBar) {
      this.dom.speechPillarBreathBar.style.width = `${breathVal}%`;
    }
    if (this.dom.speechPillarPitchVal) {
      this.dom.speechPillarPitchVal.textContent = `${pitchVal}%`;
    }
    if (this.dom.speechPillarPitchBar) {
      this.dom.speechPillarPitchBar.style.width = `${pitchVal}%`;
    }
    if (this.dom.speechHoldProgressBar) {
      this.dom.speechHoldProgressBar.style.width = `${holdPct}%`;
      this.dom.speechHoldProgressBar.setAttribute?.('aria-valuenow', String(holdPct));
    }
    if (this.dom.speechHoldProgressVal) {
      this.dom.speechHoldProgressVal.textContent = `${holdPct}%`;
    }
  }

  _updateCoachMessage(headline, tip, tone = 'encourage') {
    if (this.dom.speechCoachHeadline && headline) {
      this.dom.speechCoachHeadline.textContent = headline;
      if (this.dom.speechCoachHeadline.dataset) {
        this.dom.speechCoachHeadline.dataset.tone = tone;
      }
      if (this.dom.speechCoachHeadline.style) {
        this.dom.speechCoachHeadline.style.color = '';
      }
    }
    if (this.dom.speechCoachTip && tip) {
      this.dom.speechCoachTip.textContent = tip;
    }
  }

  renderGamificationBar() {
    const summary = this.rewardSystem.getSummary();
    const goalStatus = this.dailyGoal.getStatus();
    if (this.dom.speechLevelBadge) {
      this.dom.speechLevelBadge.textContent = `Lv.${summary.level.level} ${summary.level.title} · ${summary.totalXp} XP`;
    }
    if (this.dom.speechStreakBadge) {
      this.dom.speechStreakBadge.textContent = `🔥 ${summary.streak} ngày`;
    }
    if (this.dom.speechDailyGoalBadge) {
      this.dom.speechDailyGoalBadge.textContent = `🎯 Hôm nay: ${goalStatus.completedToday}/${goalStatus.target} bài`;
    }
    if (this.dom.speechBadgesCount) {
      this.dom.speechBadgesCount.textContent = `🏅 ${summary.unlockedBadges.length}/${SPEECH_BADGES.length} huy hiệu`;
    }

    const tray = this.dom.speechBadgesTray;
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

  jumpToRecommendedLesson() {
    const allLessons = SpeechCurriculumManager.getLessons();
    const recommended = this.rewardSystem.getRecommendedNextLesson(allLessons);
    if (!recommended) return null;

    this.activeSpeechCategory = recommended.category || 'breath';
    if (this.dom.speechCatCards) {
      this.dom.speechCatCards.forEach((card) => {
        card.classList.toggle('active', card.dataset.cat === this.activeSpeechCategory);
      });
    }

    this.activeSpeechLesson = recommended;
    this.app.activeSpeechLesson = recommended;
    this.renderLessons(this.activeSpeechCategory, { skipReloadLesson: true });
    this.loadLesson(recommended);

    if (typeof this.app.showToast === 'function') {
      this.app.showToast(`✨ Bài gợi ý tiếp theo: ${recommended.title}`);
    }
    return recommended;
  }

  selectMicroStep(stepIndex) {
    const info = this.learnerCoach.setStep(stepIndex);
    this.renderMicroSteps(this.activeSpeechLesson);
    if (info && info.instruction) {
      this._updateCoachMessage(
        `Bước ${info.index + 1}/3: ${info.title}`,
        info.instruction,
        'encourage'
      );
    }
    return info;
  }

  renderMicroSteps(lesson = this.activeSpeechLesson) {
    const container = this.dom.speechMicroStepsList;
    if (!container) return [];
    const steps = this.learnerCoach.getMicroSteps(lesson);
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
          this.selectMicroStep(step.index);
        });
        container.appendChild(btn);
      }
    }

    return steps;
  }

  renderPedagogyCues(lesson = this.activeSpeechLesson) {
    const container = this.dom.speechPedagogyCues;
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

  renderLessons(category, { skipReloadLesson = false } = {}) {
    if (!this.dom.speechLessonChipsList) return;
    const allLessons = SpeechCurriculumManager.getLessons();
    const filtered = allLessons.filter(l => l.category === category);
    const lessonsToDisplay = filtered.length > 0 ? filtered : allLessons;
    const progressMap = this.rewardSystem.getSummary().lessonProgress || {};

    if (!this.activeSpeechLesson || !lessonsToDisplay.find(l => l.id === this.activeSpeechLesson.id)) {
      this.activeSpeechLesson = lessonsToDisplay[0];
      this.app.activeSpeechLesson = this.activeSpeechLesson;
    }

    const listEl = this.dom.speechLessonChipsList;
    listEl.textContent = '';

    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      for (const l of lessonsToDisplay) {
        const entry = progressMap[l.id];
        const stars = entry ? (entry.bestStars || 0) : 0;
        const starsStr = formatStars(stars);
        const diffLabel = getDifficultyLabel(l.difficulty);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `curriculum-chip-btn${this.activeSpeechLesson?.id === l.id ? ' active' : ''}`;
        btn.dataset.id = l.id;
        btn.dataset.difficulty = String(l.difficulty || 1);
        btn.dataset.stars = String(stars);

        const baseTitle = `${l.phoneme ? `[${l.phoneme}] ` : ''}${l.title}`;
        const metaParts = [diffLabel];
        if (starsStr) metaParts.push(starsStr);
        btn.textContent = `${baseTitle} · ${metaParts.join(' ')}`;

        btn.addEventListener('click', () => {
          this.loadLesson(l);
          this.renderLessons(category, { skipReloadLesson: true });
        });
        listEl.appendChild(btn);
      }
    }

    if (!skipReloadLesson && this.activeSpeechLesson) {
      this.loadLesson(this.activeSpeechLesson);
    }
  }

  loadLesson(lesson) {
    if (this.breathingPacer?.isRunning()) {
      this.stopBreathingPacer();
    }
    this.lipSyncPlayer?.stop?.({ resetToRest: false });
    this._updateMouthLiveBadge('');
    this.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');

    this.activeSpeechLesson = lesson;
    this.app.activeSpeechLesson = lesson;
    this._inUtterance = false;
    this._utterancePeakScore = 0;
    this._utterancePeakBreakdown = null;
    this._utteranceSucceeded = false;

    if (this.dom.speechActiveLessonTitle) {
      this.dom.speechActiveLessonTitle.textContent = lesson.title;
    }
    const heroBadgeEl = typeof document !== 'undefined' ? document.getElementById('speechHeroPhonemeBadge') : null;
    if (heroBadgeEl) {
      const heroLabel = String(lesson.phoneme || lesson.sampleWord || lesson.title || 'A')
        .split('/')[0]
        .trim();
      heroBadgeEl.textContent = heroLabel.length > 14 ? `${heroLabel.slice(0, 14)}…` : heroLabel;
      heroBadgeEl.dataset.len = heroLabel.length > 4 ? 'long' : 'short';
    }
    if (this.dom.speechActiveSampleWord) {
      this.dom.speechActiveSampleWord.textContent = `Từ mẫu: ${lesson.sampleWord || lesson.phoneme || ''}`;
    }
    if (this.dom.speechTargetPitchHz) {
      this.dom.speechTargetPitchHz.textContent = `${lesson.targetPitchHz || 180} Hz`;
    }
    if (this.dom.speechMouthShapeText) {
      this.dom.speechMouthShapeText.textContent = lesson.mouthShape || 'Mở rộng vừa phải theo phát âm chuẩn.';
    }
    if (this.dom.speechTonguePositionText) {
      this.dom.speechTonguePositionText.textContent = lesson.tonguePosition || 'Thân lưỡi thả lỏng tự nhiên.';
    }
    if (this.dom.speechVibrationNoteText) {
      this.dom.speechVibrationNoteText.textContent = lesson.vibrationNote || 'Dây thanh quản rung nhẹ khi đẩy luồng hơi.';
    }

    // Khởi tạo 3 bước vi mô, thông tin sư phạm & đồng bộ ngưỡng scaffolding cho bài học
    const steps = this.learnerCoach.startLesson(lesson);
    const effectiveThreshold = this.learnerCoach.getEffectivePassScore(lesson.id);
    if (this.speechPracticeEngine && typeof this.speechPracticeEngine.setPassThreshold === 'function') {
      this.speechPracticeEngine.setPassThreshold(effectiveThreshold);
    }
    this.renderMicroSteps(lesson);
    this.renderPedagogyCues(lesson);
    const firstStep = steps[0];
    this._updateCoachMessage(
      `Bước 1/3: ${firstStep?.title || 'Khởi động hơi thở'} — ${lesson.title}`,
      firstStep?.instruction || lesson.breathCue || 'Thả lỏng vai và quan sát khẩu hình trong gương nhé!',
      'encourage'
    );
    this._updateBreakdownUI({ mouth: null, breath: 0, pitch: 0, holdProgress: 0 });

    // Video & external link - hỗ trợ cả youtubeUrl & videoUrl đã kiểm chứng, chuẩn hóa sang youtube-nocookie embed + fallback an toàn
    const videoInfo = resolveSpeechVideoInfo(lesson);
    const safeEmbedUrl = sanitizeYouTubeEmbedUrl(videoInfo.embedUrl);
    const safeDirectUrl = sanitizeHttpUrl(videoInfo.directUrl, '');
    this._activeVideoDirectUrl = safeDirectUrl;

    if (!videoInfo.hasVideo || !safeEmbedUrl) {
      this._showVideoFallback('missing', { directUrl: '' });
    } else if (isNavigatorOffline()) {
      this._showVideoFallback('offline', { directUrl: safeDirectUrl });
    } else {
      this._videoFallbackActive = false;
      if (this.dom.speechYoutubeIframe) {
        this.dom.speechYoutubeIframe.src = safeEmbedUrl;
        this.dom.speechYoutubeIframe.title = videoInfo.videoTitle
          ? `Video bài giảng phát âm: ${videoInfo.videoTitle}`
          : `Video bài giảng phát âm ${lesson.title || ''}`;
        if (this.dom.speechYoutubeIframe.style) {
          this.dom.speechYoutubeIframe.style.display = '';
        }
        this.dom.speechYoutubeIframe.hidden = false;
        this.dom.speechYoutubeIframe.removeAttribute?.('aria-hidden');
        this.dom.speechYoutubeIframe.setAttribute?.('referrerpolicy', 'strict-origin-when-cross-origin');
        this._bindYoutubeErrorHandlers(this.dom.speechYoutubeIframe);
      }
      const speechYtPlaceholder = this._getYoutubePlaceholderEl();
      if (speechYtPlaceholder) {
        if (speechYtPlaceholder.style) speechYtPlaceholder.style.display = 'none';
        speechYtPlaceholder.hidden = true;
      }
      this._syncDirectYoutubeLink(safeDirectUrl);
    }

    const speechVideoCaptionEl = typeof document !== 'undefined' ? document.getElementById('speechVideoTitleCaption') : null;
    if (speechVideoCaptionEl) {
      const metaParts = [];
      if (videoInfo.videoTitle) metaParts.push(`🎬 ${videoInfo.videoTitle}`);
      if (videoInfo.videoSource) metaParts.push(`Nguồn: ${videoInfo.videoSource}`);
      if (metaParts.length > 0 && videoInfo.hasVideo) {
        speechVideoCaptionEl.textContent = metaParts.join(' · ');
        speechVideoCaptionEl.style.display = 'block';
      } else {
        speechVideoCaptionEl.textContent = '';
        speechVideoCaptionEl.style.display = 'none';
      }
    }

    if (this.dom.speechLinkExternalCourse) {
      this.dom.speechLinkExternalCourse.href = sanitizeHttpUrl(lesson.courseUrl, '') || safeDirectUrl || '#';
    }

    // Cập nhật mô hình miệng 3D ngay sang rest pose chuẩn của bài học mới
    if (this.mouth3dRenderer) {
      const restPose = getRestPoseForLesson(lesson);
      this.mouth3dRenderer.setPose(restPose, { immediate: true });
    }

    // Render realistic anatomical Viseme SVG mouth model (passes full lesson for phoneme precision)
    this.drawVisemeSvg(lesson);

    // Cập nhật sóng âm mục tiêu của bài học
    if (this.speechWaveformChart) {
      this.speechWaveformChart.setTargetLesson(lesson.id || lesson.targetPhoneme || 'a');
    }

    // Reset practice state for new lesson
    if (this.isSpeechPracticing && this.speechPracticeEngine) {
      this.speechPracticeEngine.stop();
      this.speechPracticeEngine.start(lesson);
    }
  }

  drawVisemeSvg(lessonOrVisemeType) {
    if (!this.dom.speechVisemeSvg) return null;
    return renderRealisticMouthSvg(this.dom.speechVisemeSvg, lessonOrVisemeType || 'OPEN_WIDE');
  }

  async togglePractice() {
    if (!this.speechPracticeEngine) return;

    if (this.isSpeechPracticing) {
      if (this._inUtterance && !this._utteranceSucceeded && this._utterancePeakScore > 0) {
        this.recordPracticeAttempt(this._utterancePeakScore, this._utterancePeakBreakdown);
      }
      this._inUtterance = false;
      this._utterancePeakScore = 0;
      this._utterancePeakBreakdown = null;
      this._utteranceSucceeded = false;

      this.speechPracticeEngine.stop();
      if (this.breathingPacer?.isRunning()) {
        this.stopBreathingPacer();
      }
      this.isSpeechPracticing = false;
      this.app.isSpeechPracticing = false;
      this.updateSpeechMicUi();
      this.app.showToast('Đã dừng luyện âm.');
    } else {
      const ok = await this.speechPracticeEngine.start(this.activeSpeechLesson);
      if (ok) {
        this.isSpeechPracticing = true;
        this.app.isSpeechPracticing = true;
        this.updateSpeechMicUi();
        this.app.showToast('🎤 Microphone đang lắng nghe! Hãy phát âm to rõ ràng.');
      } else {
        this.app.showToast('⚠️ Không thể kích hoạt microphone. Vui lòng cấp quyền truy cập mic.');
      }
    }
  }

  updateSpeechMicUi() {
    if (this.dom.speechMicStatusBadge) {
      this.dom.speechMicStatusBadge.textContent = this.isSpeechPracticing ? 'Đang Lắng Nghe...' : 'Sẵn Sàng';
      this.dom.speechMicStatusBadge.style.color = this.isSpeechPracticing ? 'var(--accent-green)' : 'var(--text-muted)';
    }
    if (this.dom.speechMicActionIcon) {
      this.dom.speechMicActionIcon.textContent = this.isSpeechPracticing ? 'stop' : 'mic';
    }
    if (this.dom.speechMicActionText) {
      this.dom.speechMicActionText.textContent = this.isSpeechPracticing ? 'Dừng Luyện Âm' : 'Bắt Đầu Luyện Âm';
    }
    if (this.dom.btnToggleSpeechPractice) {
      this.dom.btnToggleSpeechPractice.classList.toggle('primary', !this.isSpeechPracticing);
    }
  }

  openEditModal() {
    if (!this.activeSpeechLesson || !this.dom.editLinkModal) return;
    this.app._editingModalType = 'speech';
    if (this.dom.modalLessonTitle) this.dom.modalLessonTitle.textContent = this.activeSpeechLesson.title;
    if (this.dom.inputYoutubeLink) this.dom.inputYoutubeLink.value = this.activeSpeechLesson.youtubeUrl || this.activeSpeechLesson.videoUrl || '';
    if (this.dom.inputCourseLink) this.dom.inputCourseLink.value = this.activeSpeechLesson.courseUrl || '';
    this.dom.editLinkModal.classList.add('active');
  }

  saveEditModal() {
    if (!this.activeSpeechLesson) return;
    let ytLink = String(this.dom.inputYoutubeLink?.value || '').trim();
    const rawCourseLink = String(this.dom.inputCourseLink?.value || '').trim();
    let safeCourseLink = '';

    if (ytLink) {
      const vidId = extractYoutubeVideoId(ytLink);
      if (!vidId) {
        this.app?.showToast?.('⚠️ Chỉ hỗ trợ link video YouTube hợp lệ (youtube.com hoặc youtu.be).');
        return false;
      }
      if (DEAD_YOUTUBE_IDS.has(vidId)) {
        this.app?.showToast?.('⚠️ Link video YouTube này đã hỏng hoặc không hỗ trợ nhúng. Vui lòng chọn video khác.');
        return false;
      }
      const startSec = parseYoutubeStartSeconds(ytLink);
      ytLink = sanitizeYouTubeEmbedUrl(
        `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=0&rel=0${startSec > 0 ? `&start=${startSec}` : ''}`
      );
      if (!ytLink) {
        this.app?.showToast?.('⚠️ Link nhúng YouTube không hợp lệ.');
        return false;
      }
    }

    if (rawCourseLink) {
      safeCourseLink = sanitizeHttpUrl(rawCourseLink, '');
      if (!safeCourseLink) {
        this.app?.showToast?.('⚠️ Link khóa học không hợp lệ (chỉ chấp nhận http:// hoặc https://).');
        return false;
      }
    }

    SpeechCurriculumManager.saveCustomLessonLink(this.activeSpeechLesson.id, ytLink, safeCourseLink);
    const all = SpeechCurriculumManager.getLessons();
    const updated = all.find(l => l.id === this.activeSpeechLesson.id) || this.activeSpeechLesson;
    this.activeSpeechLesson = ytLink ? { ...updated, isCustomVideo: true } : updated;
    this.loadLesson(this.activeSpeechLesson);

    if (this.dom.editLinkModal) this.dom.editLinkModal.classList.remove('active');
    this.app?.showToast?.('✓ Đã cập nhật link bài giảng phát âm thành công!');
    return true;
  }
}
