/**
 * TutorModeController - Quản lý không gian học ký hiệu thủ ngữ (Sign Tutor & VSL Quiz)
 * Bao gồm: Avatar 3D mẫu, Lộ trình học 3 bước, So khớp cử chỉ AI Scorer, Video Youtube và Quiz tương tác
 */

import { DEFAULT_CURRICULUM, SignCurriculumManager } from '../../data/signCurriculum.js';
import { VslCurriculumMaster, VSL_CORPUS_TOPICS } from '../../data/curriculum/vslCurriculumMaster.js';
import { VslQuizEngine } from '../../learning/vslQuizEngine.js';
import {
  VslProgressTracker,
  UnifiedDailyGoal,
  findMatchingSpeechLesson
} from '../../learning/progress/index.js';
import { VslGestureCoach } from '../../learning/coach/index.js';
import { SpeechCurriculumManager } from '../../speechTutor/speechCurriculum.js';
import { fireCelebrationConfetti } from '../effects/confettiCelebration.js';
import {
  escapeHtml,
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl
} from '../../utils/securitySanitizer.js';

const CUSTOM_LINKS_STORAGE_KEY = 'signcam_custom_curriculum_links';

function formatVslStars(count) {
  const n = Math.max(0, Math.min(3, Math.floor(Number(count) || 0)));
  return n > 0 ? '★'.repeat(n) : '';
}

function normalizeSearch(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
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

const LEGACY_DEAD_YT_IDS = DEAD_YOUTUBE_IDS;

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

export function resolveLessonVideoInfo(lesson, origin) {
  const rawUrl = String(lesson?.youtubeUrl || lesson?.videoUrl || '').trim();
  const rawWatchUrl = String(lesson?.videoUrl || '').trim();
  const videoTitle = String(lesson?.videoTitle || lesson?.sourceVideo?.captionVi || '').trim();
  const videoSource = String(
    lesson?.videoSource || (lesson?.sourceVideo ? '33-Video VSL Corpus' : '')
  ).trim();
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
      videoSource: videoSource || 'YouTube VSL',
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
    return (
      this.dom?.lessonYoutubePlaceholder ||
      (typeof document !== 'undefined' ? document.getElementById('lessonYoutubePlaceholder') : null)
    );
  }

  _getDirectYoutubeLinkEl() {
    return (
      this.dom?.linkDirectYoutube ||
      (typeof document !== 'undefined' ? document.getElementById('linkDirectYoutube') : null)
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

  _showVideoFallback(reason = 'missing', { directUrl = '', lesson = this.activeLesson, errorCode = null } = {}) {
    this._videoFallbackActive = true;
    const iframe = this.dom?.lessonYoutubeIframe;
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
      let subText = 'Video bài giảng đang chờ cập nhật chuẩn — hãy luyện cùng Avatar 3D & hướng dẫn từng bước bên cạnh.';

      if (reason === 'offline') {
        titleText = 'Đang ngoại tuyến — không thể tải video YouTube';
        subText = 'Bạn vẫn có thể luyện cùng Avatar 3D & hướng dẫn từng bước bên cạnh mà không cần kết nối mạng.';
      } else if (reason === 'embed_error') {
        titleText = `Video YouTube tạm không phát được trong khung nhúng${errorCode ? ` (Mã lỗi ${errorCode})` : ''}`;
        subText = directUrl
          ? 'Hãy luyện cùng Avatar 3D & hướng dẫn từng bước bên cạnh, hoặc bấm "Mở YouTube" để xem trực tiếp.'
          : 'Video bài giảng đang chờ cập nhật chuẩn — hãy luyện cùng Avatar 3D & hướng dẫn từng bước bên cạnh.';
      } else if (lesson?.sourceVideo && !lesson?.videoStatus) {
        const sv = lesson.sourceVideo;
        titleText = `Video mẫu #${String(sv.videoNum).padStart(2, '0')}: ${sv.captionVi} (${sv.startSec}s–${sv.endSec}s)`;
        subText = 'Hãy luyện cùng Avatar 3D & hướng dẫn từng bước bên cạnh, hoặc bấm Gắn Link Video để liên kết YouTube.';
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
    const iframe = this.dom?.lessonYoutubeIframe;
    if (!iframe || !iframe.src) return;
    if (event.source && iframe.contentWindow && event.source !== iframe.contentWindow) {
      return;
    }
    const errorCode = parseYoutubeErrorCode(event.data);
    if (errorCode === null) return;
    this._showVideoFallback('embed_error', {
      directUrl: this._activeVideoDirectUrl,
      lesson: this.activeLesson,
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
          directUrl: this._activeVideoDirectUrl,
          lesson: this.activeLesson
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
  }

  _readCustomLinks() {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_LINKS_STORAGE_KEY) : null;
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  }

  getAllLessons() {
    const core = typeof localStorage !== 'undefined'
      ? SignCurriculumManager.getCurriculum()
      : DEFAULT_CURRICULUM;
    const customLinks = this._readCustomLinks();
    return VslCurriculumMaster.getUnifiedCurriculum(core).map(lesson => {
      const savedCustomYt = String(customLinks[lesson.id]?.youtubeUrl || '').trim();
      const savedYtId = extractYoutubeVideoId(savedCustomYt);
      const validCustomYt = savedYtId && !LEGACY_DEAD_YT_IDS.has(savedYtId) ? sanitizeHttpUrl(savedCustomYt, '') : '';
      const mergedYoutube = validCustomYt || lesson.youtubeUrl || lesson.videoUrl || '';
      const safeCustomCourse = sanitizeHttpUrl(customLinks[lesson.id]?.courseUrl, '');
      return {
        ...lesson,
        youtubeUrl: mergedYoutube,
        videoUrl: validCustomYt ? validCustomYt : (lesson.videoUrl || mergedYoutube),
        videoTitle: lesson.videoTitle || '',
        videoSource: lesson.videoSource || '',
        courseUrl: safeCustomCourse || sanitizeHttpUrl(lesson.courseUrl, ''),
        ...(validCustomYt ? { isCustomVideo: true } : {})
      };
    });
  }

  getTopicTabs() {
    const all = this.getAllLessons();
    const coreCount = all.filter(l => l.topicId === 'core').length;
    const corpusTabs = VSL_CORPUS_TOPICS.map(topic => ({
      id: topic.id,
      titleVi: topic.titleVi,
      count: all.filter(l => l.topicId === topic.id).length
    }));
    return [
      { id: 'all', titleVi: 'Tất cả', count: all.length },
      { id: 'core', titleVi: 'Cơ bản chuẩn', count: coreCount },
      ...corpusTabs
    ];
  }

  getFilteredLessons() {
    let list = this.getAllLessons();
    if (this.activeTopicId && this.activeTopicId !== 'all') {
      list = list.filter(l => l.topicId === this.activeTopicId);
    }
    const q = normalizeSearch(this.searchQuery);
    if (q) {
      list = list.filter(l =>
        normalizeSearch(l.title).includes(q) ||
        normalizeSearch(l.category).includes(q) ||
        normalizeSearch(l.glossEn).includes(q) ||
        normalizeSearch(l.difficulty || l.level).includes(q) ||
        normalizeSearch(l.sourceVideo?.captionVi).includes(q)
      );
    }
    return list;
  }

  getLessonById(id) {
    const all = this.getAllLessons();
    return all.find(l => l.id === id) || all[0] || null;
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
    const chipsEl = this.dom.curriculumChipsList;
    if (!chipsEl || !chipsEl.parentElement || typeof document === 'undefined') return null;

    let toolbar = document.getElementById('curriculumTopicFilterBar');
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.id = 'curriculumTopicFilterBar';
      toolbar.className = 'tutor-filter-bar';

      const searchRow = document.createElement('div');
      searchRow.className = 'tutor-search-row';

      const searchInput = document.createElement('input');
      searchInput.id = 'curriculumSearchInput';
      searchInput.className = 'tutor-search-input';
      searchInput.type = 'search';
      searchInput.placeholder = 'Tìm bài học VSL (vd: Mặt trời, Con gà, Bún đậu, Bệnh viện...)';
      searchInput.setAttribute('aria-label', 'Tìm bài học ký hiệu VSL');
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value || '';
        this.renderCurriculumChips();
      });

      const countBadge = document.createElement('span');
      countBadge.id = 'curriculumCountBadge';
      countBadge.className = 'tutor-count-badge';

      searchRow.appendChild(searchInput);
      searchRow.appendChild(countBadge);

      const topicsRow = document.createElement('div');
      topicsRow.id = 'curriculumTopicTabs';
      topicsRow.className = 'tutor-topic-tabs';
      topicsRow.setAttribute('role', 'tablist');
      topicsRow.setAttribute('aria-label', 'Chủ đề ký hiệu VSL');

      toolbar.appendChild(searchRow);
      toolbar.appendChild(topicsRow);
      chipsEl.parentElement.insertBefore(toolbar, chipsEl);
    }

    const topicsRow = document.getElementById('curriculumTopicTabs');
    if (topicsRow) {
      const tabs = this.getTopicTabs();
      topicsRow.innerHTML = tabs.map(tab => `
        <button type="button" role="tab" aria-selected="${this.activeTopicId === tab.id ? 'true' : 'false'}" class="phrase-chip-btn tutor-topic-pill ${this.activeTopicId === tab.id ? 'active' : ''}" data-topic-id="${escapeHtml(tab.id)}">
          ${escapeHtml(tab.titleVi)} (${tab.count})
        </button>
      `).join('');

      topicsRow.querySelectorAll('[data-topic-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.activeTopicId = btn.dataset.topicId || 'all';
          this.renderCurriculumChips();
        });
      });
    }

    const searchInput = document.getElementById('curriculumSearchInput');
    if (searchInput && searchInput.value !== this.searchQuery) {
      searchInput.value = this.searchQuery;
    }

    return toolbar;
  }

  _attachAvatarPlaybackGuard(renderer) {
    if (!renderer || typeof renderer !== 'object') return;
    const attachOnEngine = (engine) => {
      if (!engine || typeof engine.resume !== 'function' || engine._tutorReplayGuarded) return;
      const origResume = engine.resume.bind(engine);
      engine.resume = () => {
        const isEmpty =
          !engine.currentPoseKey &&
          (!Array.isArray(engine.sequenceQueue) || engine.sequenceQueue.length === 0);
        if ((isEmpty || this._avatarSequenceFinished) && this.activeLesson) {
          this._playLessonOnAvatar(this.activeLesson);
          return;
        }
        origResume();
      };
      engine._tutorReplayGuarded = true;
    };

    attachOnEngine(renderer);
    if (renderer.vrmEngine) {
      attachOnEngine(renderer.vrmEngine);
    }
  }

  _handleAvatarSequenceComplete(lesson, _engine) {
    if (!lesson || this.activeLesson?.id !== lesson.id) return;
    this._avatarSequenceFinished = true;
    if (this.dom.iconTutorPlay) this.dom.iconTutorPlay.textContent = 'play_arrow';
    if (this.dom.textTutorPlay) this.dom.textTutorPlay.textContent = 'Phát Lại';
  }

  toggleAvatarPlayPause() {
    const renderer = this.tutorAvatarRenderer;
    if (!renderer) return false;
    const engine = renderer.vrmEngine || renderer;
    if (engine.isPlaying) {
      if (typeof engine.pause === 'function') engine.pause();
      if (this.dom.iconTutorPlay) this.dom.iconTutorPlay.textContent = 'play_arrow';
      if (this.dom.textTutorPlay) this.dom.textTutorPlay.textContent = 'Tiếp Tục';
      return false;
    }

    const isEmpty =
      !engine.currentPoseKey &&
      (!Array.isArray(engine.sequenceQueue) || engine.sequenceQueue.length === 0);
    if ((this._avatarSequenceFinished || isEmpty) && this.activeLesson) {
      this._playLessonOnAvatar(this.activeLesson);
      return true;
    }

    if (typeof engine.resume === 'function') {
      engine.resume();
    } else if (this.activeLesson) {
      this._playLessonOnAvatar(this.activeLesson);
    }
    if (this.dom.iconTutorPlay) this.dom.iconTutorPlay.textContent = 'pause';
    if (this.dom.textTutorPlay) this.dom.textTutorPlay.textContent = 'Tạm Dừng';
    return true;
  }

  _playLessonOnAvatar(lesson) {
    if (!this.tutorAvatarRenderer || !lesson) return;
    this._avatarSequenceFinished = false;
    this._attachAvatarPlaybackGuard(this.tutorAvatarRenderer);

    const poseKey = lesson.poseKey || lesson.signKey;
    const sequence = Array.isArray(lesson.poseSequence) && lesson.poseSequence.length > 0
      ? lesson.poseSequence
      : [poseKey];

    const hookSequenceComplete = (engine) => {
      if (!engine || typeof engine !== 'object') return;
      if ('onSequenceComplete' in engine || typeof engine.resume === 'function') {
        engine.onSequenceComplete = () => {
          this._handleAvatarSequenceComplete(lesson, engine);
        };
      }
    };

    const syncPlayingUi = () => {
      if (this.dom.iconTutorPlay) this.dom.iconTutorPlay.textContent = 'pause';
      if (this.dom.textTutorPlay) this.dom.textTutorPlay.textContent = 'Tạm Dừng';
    };

    const playOnEngine = (engine) => {
      if (!engine) return false;
      this._attachAvatarPlaybackGuard(engine);
      if (sequence.length > 1 && typeof engine.playSequence === 'function') {
        engine.playSequence(sequence);
        hookSequenceComplete(engine);
        syncPlayingUi();
        return true;
      }
      if (typeof engine.playSign === 'function') {
        engine.playSign(poseKey);
        syncPlayingUi();
        return true;
      }
      return false;
    };

    if (this.tutorAvatarRenderer.vrmEngine) {
      playOnEngine(this.tutorAvatarRenderer.vrmEngine);
      return;
    }

    if (typeof this.tutorAvatarRenderer._loadVRMEngine === 'function') {
      // Fallback dong bo cho mock/che do 2D trong luc engine dang nap nen
      this.tutorAvatarRenderer.playSign?.(lesson.signKey);
      const targetLessonId = lesson.id;
      this.tutorAvatarRenderer._loadVRMEngine().then((engine) => {
        if (engine && this.activeLesson?.id === targetLessonId) {
          playOnEngine(engine);
        }
      }).catch(() => {});
      return;
    }

    // ThreeAvatarRenderer truc tiep (hoac mock don gian trong unit test)
    if (sequence.length > 1 && typeof this.tutorAvatarRenderer.playSequence === 'function') {
      this.tutorAvatarRenderer.playSequence(sequence);
      hookSequenceComplete(this.tutorAvatarRenderer);
      syncPlayingUi();
    } else if (typeof this.tutorAvatarRenderer.playSign === 'function') {
      this.tutorAvatarRenderer.playSign(poseKey);
      syncPlayingUi();
    }
  }

  _bindTutorControls() {
    if (this._tutorControlsBound) return;
    this._tutorControlsBound = true;

    // Chặn trùng lặp listener `.speed-btn` từ globalEventBinder ở pha capture của thanh tốc độ Tutor
    if (this.dom.tutorAvatarSpeedBar && !this._tutorSpeedBarBound && typeof this.dom.tutorAvatarSpeedBar.addEventListener === 'function') {
      this._tutorSpeedBarBound = true;
      this.dom.tutorAvatarSpeedBar.addEventListener('click', (event) => {
        const btn = event?.target?.closest?.('.tutor-speed-btn, [data-speed]');
        if (!btn) return;
        const speed = Number(btn.dataset?.speed);
        if (!Number.isFinite(speed) || speed <= 0) return;
        event.stopPropagation?.();
        this.setAvatarPlaybackSpeed(speed);
      }, true);
    }

    const speedPairs = [
      [this.dom.btnTutorSpeedSlow, 0.5],
      [this.dom.btnTutorSpeedMid, 0.75],
      [this.dom.btnTutorSpeedNormal, 1.0]
    ];
    for (const [btn, speed] of speedPairs) {
      if (!btn || btn.dataset?.tutorSpeedBound === 'true') continue;
      if (btn.dataset) {
        btn.dataset.tutorSpeedBound = 'true';
        btn.dataset.speedOwner = 'tutor-controller';
      }
      btn.addEventListener('click', (event) => {
        event?.stopImmediatePropagation?.();
        this.setAvatarPlaybackSpeed(speed);
      });
    }

    if (this.dom.btnTutorMirrorToggle) {
      this.dom.btnTutorMirrorToggle.addEventListener('click', () => {
        this.toggleAvatarMirrorMode();
      });
    }

    if (this.dom.btnTutorReviewDue) {
      this.dom.btnTutorReviewDue.addEventListener('click', () => {
        this.jumpToDueReviewLesson();
      });
    }

    if (this.dom.btnTutorNextRecommended) {
      this.dom.btnTutorNextRecommended.addEventListener('click', () => {
        this.jumpToNextRecommendedLesson();
      });
    }

    if (this.dom.btnTutorJumpToSpeech) {
      this.dom.btnTutorJumpToSpeech.addEventListener('click', () => {
        this.jumpToMatchingSpeechLesson();
      });
    }

    if (this.dom.btnTutorCompletePractice) {
      this.dom.btnTutorCompletePractice.addEventListener('click', () => {
        this.completeCurrentPractice(90);
      });
    }
  }

  _syncAvatarSpeedButtons() {
    const map = [
      [this.dom.btnTutorSpeedSlow, 0.5],
      [this.dom.btnTutorSpeedMid, 0.75],
      [this.dom.btnTutorSpeedNormal, 1.0]
    ];
    for (const [btn, speed] of map) {
      if (!btn) continue;
      const isActive = Math.abs(this.avatarPlaybackSpeed - speed) < 0.01;
      btn.classList?.toggle('active', isActive);
      btn.setAttribute?.('aria-pressed', String(isActive));
    }
  }

  _syncAvatarMirrorButton() {
    const btn = this.dom.btnTutorMirrorToggle;
    if (!btn) return;
    btn.textContent = this.avatarMirrorMode ? '🪞 Lật gương: BẬT' : '🪞 Lật gương: TẮT';
    btn.classList?.toggle('active', this.avatarMirrorMode);
    btn.setAttribute?.('aria-pressed', String(this.avatarMirrorMode));
  }

  setAvatarPlaybackSpeed(speed) {
    const parsed = Number(speed);
    const validSpeed = Number.isFinite(parsed) && parsed > 0 ? parsed : 1.0;
    this.avatarPlaybackSpeed = validSpeed;
    if (this.tutorAvatarRenderer) {
      if (typeof this.tutorAvatarRenderer.setPlaybackSpeed === 'function') {
        this.tutorAvatarRenderer.setPlaybackSpeed(validSpeed);
      } else if (typeof this.tutorAvatarRenderer.setSpeed === 'function') {
        this.tutorAvatarRenderer.setSpeed(validSpeed);
      }
    }
    this._syncAvatarSpeedButtons();
    return this.avatarPlaybackSpeed;
  }

  toggleAvatarMirrorMode(forceState) {
    this.avatarMirrorMode = typeof forceState === 'boolean' ? forceState : !this.avatarMirrorMode;
    if (this.tutorAvatarRenderer && typeof this.tutorAvatarRenderer.setMirrorMode === 'function') {
      this.tutorAvatarRenderer.setMirrorMode(this.avatarMirrorMode);
    }
    this._syncAvatarMirrorButton();
    return this.avatarMirrorMode;
  }

  renderProgressBar() {
    const summary = this.vslProgress.getSummary();
    const goalStatus = this.dailyGoal.getStatus();
    const dueLessons = this.vslProgress.getDueReviewLessons(this.getAllLessons());

    if (this.dom.tutorLevelBadge) {
      this.dom.tutorLevelBadge.textContent = `Lv.${summary.level.level} ${summary.level.title} · ${summary.totalXp} XP`;
    }
    if (this.dom.tutorStreakBadge) {
      this.dom.tutorStreakBadge.textContent = `🔥 ${summary.streak} ngày`;
    }
    if (this.dom.tutorDailyGoalBadge) {
      this.dom.tutorDailyGoalBadge.textContent = `🎯 Hôm nay: ${goalStatus.completedToday}/${goalStatus.target} bài`;
    }
    const dueLabel = `🔁 Ôn lại (${dueLessons.length} bài)`;
    if (this.dom.tutorReviewDueBadge) {
      this.dom.tutorReviewDueBadge.textContent = dueLabel;
    } else if (this.dom.btnTutorReviewDue) {
      this.dom.btnTutorReviewDue.textContent = dueLabel;
    }
    if (this.dom.btnTutorReviewDue && this.dom.btnTutorReviewDue.dataset) {
      this.dom.btnTutorReviewDue.dataset.dueCount = String(dueLessons.length);
    }

    return { summary, goalStatus, dueCount: dueLessons.length };
  }

  jumpToDueReviewLesson() {
    const due = this.vslProgress.getDueReviewLessons(this.getAllLessons());
    if (due.length === 0) {
      if (typeof this.app?.showToast === 'function') {
        this.app.showToast('✓ Hiện chưa có bài nào đến hạn ôn tập — bạn đang giữ phong độ rất tốt!');
      }
      return null;
    }
    const target = this.loadLessonById(due[0].id);
    if (target && typeof this.app?.showToast === 'function') {
      this.app.showToast(`🔁 Ôn tập giãn cách: ${target.title}`);
    }
    return target;
  }

  jumpToNextRecommendedLesson() {
    const next = this.vslProgress.getRecommendedNextLesson(this.getAllLessons());
    if (!next) return null;
    const loaded = this.loadLessonById(next.id);
    if (loaded && typeof this.app?.showToast === 'function') {
      this.app.showToast(`✨ Bài tiếp theo gợi ý: ${loaded.title}`);
    }
    return loaded;
  }

  jumpToMatchingSpeechLesson() {
    const speechLessons = SpeechCurriculumManager.getLessons();
    const matched = findMatchingSpeechLesson(this.activeLesson, speechLessons);
    if (!matched) return null;

    this.vslProgress.markDualLearner();
    this.renderProgressBar();

    const applySpeechLesson = () => {
      if (this.app?.speechCtrl && typeof this.app.speechCtrl.loadLessonById === 'function') {
        this.app.speechCtrl.loadLessonById(matched.id);
      } else if (this.app?.speechCtrl && typeof this.app.speechCtrl.loadLesson === 'function') {
        this.app.speechCtrl.loadLesson(matched);
      }
    };

    let switchResult = null;
    if (typeof this.app?.switchMode === 'function') {
      switchResult = this.app.switchMode('speech-tutor');
    } else if (typeof this.app?._navigateToMode === 'function') {
      switchResult = this.app._navigateToMode('speech-tutor');
    } else if (typeof this.app?._switchMode === 'function') {
      switchResult = this.app._switchMode('speech-tutor', false);
    } else if (typeof document !== 'undefined') {
      document.getElementById('navHubSpeechTutor')?.click();
    }

    if (switchResult && typeof switchResult.then === 'function') {
      switchResult.then(applySpeechLesson).catch(() => {});
    } else {
      applySpeechLesson();
    }

    if (typeof this.app?.showToast === 'function') {
      this.app.showToast(`🗣️ Luyện phát âm từ tương ứng: ${matched.title}`);
    }
    return matched;
  }

  _updateCoachFeedbackUi(headline, tip, tone = 'encourage') {
    if (this.dom.tutorCoachHeadline && headline) {
      this.dom.tutorCoachHeadline.textContent = headline;
      if (this.dom.tutorCoachHeadline.dataset) {
        this.dom.tutorCoachHeadline.dataset.tone = tone;
      }
      if (this.dom.tutorCoachHeadline.style) {
        this.dom.tutorCoachHeadline.style.color = '';
      }
    }
    if (this.dom.tutorCoachTip && tip) {
      this.dom.tutorCoachTip.textContent = tip;
    }
  }

  selectMicroStep(stepIndex) {
    const lesson = this.activeLesson;
    this.gestureCoach.setStep(stepIndex, lesson?.id);
    const steps = this.renderCoachCard(lesson);
    const current = steps[this.gestureCoach.getCurrentStepIndex(lesson?.id)] || steps[0];
    if (current) {
      this._updateCoachFeedbackUi(
        `${current.title}${lesson?.title ? ` — ${lesson.title}` : ''}`,
        current.instruction,
        'encourage'
      );
    }
    return current || null;
  }

  renderCoachCard(lesson = this.activeLesson) {
    const container = this.dom.tutorMicroStepsList;
    const steps = this.gestureCoach.getMicroSteps(lesson);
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
          this.selectMicroStep(step.index);
        });
        container.appendChild(btn);
      }
    }

    return steps;
  }

  getEffectivePassThreshold(lesson = this.activeLesson) {
    const targetLesson = lesson || this.activeLesson;
    return this.gestureCoach.getEffectiveThreshold(targetLesson?.id, targetLesson);
  }

  _syncEvaluatorPassThreshold(lesson = this.activeLesson) {
    const evaluator = this.app?.gestureEvaluator;
    if (!evaluator) return this.getEffectivePassThreshold(lesson);
    const threshold = this.getEffectivePassThreshold(lesson);
    if (typeof evaluator.setEffectiveThreshold === 'function') {
      evaluator.setEffectiveThreshold(threshold);
    } else if (typeof evaluator.setPassThreshold === 'function') {
      evaluator.setPassThreshold(threshold);
    }
    return threshold;
  }

  recordPracticeAttempt(accuracy, breakdown = null, { lesson = this.activeLesson, autoApplySlowSpeed = true } = {}) {
    const targetLesson = lesson || this.activeLesson;
    if (!targetLesson) return null;

    const score = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)));
    const coachFeedback = this.gestureCoach.recordAttempt(targetLesson.id, score, targetLesson, breakdown);

    const displayTip = coachFeedback.jointTip
      ? `${coachFeedback.jointTip} (${coachFeedback.handTip})`
      : coachFeedback.handTip;
    this._updateCoachFeedbackUi(coachFeedback.headline, displayTip, coachFeedback.tone);

    const effectiveThreshold = this._syncEvaluatorPassThreshold(targetLesson);

    if (coachFeedback.suggestSlowSpeed) {
      if (autoApplySlowSpeed && this.avatarPlaybackSpeed > 0.5) {
        this.setAvatarPlaybackSpeed(0.5);
      }
      if (this._scaffoldToastLessonId !== targetLesson.id) {
        this._scaffoldToastLessonId = targetLesson.id;
        if (typeof this.app?.showToast === 'function') {
          this.app.showToast(
            `💡 Đã gợi ý tốc độ chậm 0.5x và hạ ngưỡng khích lệ xuống ${effectiveThreshold}% để bạn luyện thật thoải mái nhé!`
          );
        }
      }
    }

    return coachFeedback;
  }

  _recordLessonCompletion(lesson, accuracy = 90, { speakTts = true, breakdown = null } = {}) {
    const targetLesson = lesson || this.activeLesson;
    if (!targetLesson) return null;

    const score = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)));
    const coachFeedback = this.gestureCoach.recordAttempt(targetLesson.id, score, targetLesson, breakdown);
    if (this.app) {
      this.app._tutorPracticeWindow = null;
    }
    const progressResult = this.vslProgress.recordSignPractice({
      lesson: targetLesson,
      accuracy: score,
      attempts: coachFeedback.attemptCount
    });
    const dailyGoalStatus = this.dailyGoal.recordCompletion({
      source: 'sign',
      lessonId: targetLesson.id
    });

    this._updateCoachFeedbackUi(
      coachFeedback.headline,
      coachFeedback.jointTip || coachFeedback.handTip,
      coachFeedback.tone
    );
    this.renderProgressBar();
    this.renderCurriculumChips();
    if (this.app?.speechCtrl && typeof this.app.speechCtrl.renderGamificationBar === 'function') {
      this.app.speechCtrl.renderGamificationBar();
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
    if (typeof this.app?.showToast === 'function') {
      this.app.showToast(
        `🎉 Xuất sắc! Bạn đã đạt ${score}% ${starsText} +${progressResult.xpGained} XP — "${targetLesson.title}"${badgesText}`
      );
    }

    if (this.dom.tutorCelebrationOverlay) {
      const overlayTextEl = this.dom.tutorCelebrationOverlay.querySelector?.('div');
      if (overlayTextEl) overlayTextEl.textContent = `XUẤT SẮC! ĐẠT ${score}%`;
      this.dom.tutorCelebrationOverlay.style.display = 'flex';
      setTimeout(() => {
        if (this.dom.tutorCelebrationOverlay) {
          this.dom.tutorCelebrationOverlay.style.display = 'none';
        }
      }, 2600);
    }

    if (speakTts && this.app?.tts && typeof this.app.tts.speak === 'function') {
      this.app.tts.speak(`Xuất sắc! Bạn đã hoàn thành chính xác cử chỉ ${targetLesson.title}`, 'vi', true);
    }

    return { progressResult, dailyGoalStatus, coachFeedback };
  }

  completeCurrentPractice(accuracy = 90) {
    return this._recordLessonCompletion(this.activeLesson, accuracy, { speakTts: false });
  }

  initWorkspace() {
    this.app.vslProgress = this.vslProgress;
    this.app.dailyGoal = this.dailyGoal;
    this.app.vslGestureCoach = this.gestureCoach;

    if (this.app.tutorAvatarRenderer && this.tutorAvatarRenderer !== this.app.tutorAvatarRenderer) {
      this.tutorAvatarRenderer = this.app.tutorAvatarRenderer;
      this._attachAvatarPlaybackGuard(this.tutorAvatarRenderer);
    } else if (!this.tutorAvatarRenderer && this.dom.tutorAvatarCanvas) {
      const targetCanvas = this.dom.tutorAvatarCanvas;
      if (typeof this.app._ensureAvatarRenderer === 'function') {
        void this.app._ensureAvatarRenderer('tutor').then((renderer) => {
          if (renderer) {
            this.tutorAvatarRenderer = renderer;
            this._attachAvatarPlaybackGuard(renderer);
            this.setAvatarPlaybackSpeed(this.avatarPlaybackSpeed);
            if (this.activeLesson) this._playLessonOnAvatar(this.activeLesson);
          }
        }).catch(() => {});
      } else {
        void import('../../avatar/threeAvatarRenderer.js').then(({ ThreeAvatarRenderer }) => {
          if (this.tutorAvatarRenderer || this.dom.tutorAvatarCanvas !== targetCanvas) return;
          const renderer = new ThreeAvatarRenderer(targetCanvas);
          this.tutorAvatarRenderer = renderer;
          this._attachAvatarPlaybackGuard(renderer);
          if (this.app) this.app.tutorAvatarRenderer = renderer;
          void renderer.initialize?.().then(() => {
            if (this.activeLesson) this._playLessonOnAvatar(this.activeLesson);
          }).catch(() => {});
        }).catch(() => {});
      }
    }

    if (this.dom.tutorVideo && this.app.cameraMgr && this.app.cameraMgr.stream) {
      if (this.dom.tutorVideo.srcObject !== this.app.cameraMgr.stream) {
        this.dom.tutorVideo.srcObject = this.app.cameraMgr.stream;
        this.dom.tutorVideo.play().catch(() => {});
      }
    }

    this._bindTutorControls();
    this._syncAvatarSpeedButtons();
    this._syncAvatarMirrorButton();

    const curriculum = this.getAllLessons();
    if (!this.activeLesson) {
      this.activeLesson = curriculum[0];
      this.app.activeLesson = this.activeLesson;
    }

    this.renderProgressBar();
    this.renderCurriculumChips();
    this.loadTutorLesson(this.activeLesson);

    if (this.app.gestureEvaluator) {
      this.app.gestureEvaluator.onSuccess = (lesson, score, breakdown) => {
        this._recordLessonCompletion(lesson, score, { speakTts: true, breakdown });
      };
    }

    if (!this.quizEngine) {
      this.quizEngine = new VslQuizEngine({
        onStateChange: () => this.updateQuizUi()
      });
      this.app.quizEngine = this.quizEngine;
      this.initQuizControls();
      this.updateQuizUi();
    }
  }

  initQuizControls() {
    const btnSkip = document.getElementById('btnQuizSkip');
    const btnRestart = document.getElementById('btnQuizRestart');

    if (btnSkip) {
      btnSkip.addEventListener('click', () => {
        if (this.quizEngine) {
          this.quizEngine.skipQuestion();
          this.updateQuizUi();
          this.app.showToast('Đã bỏ qua câu hỏi.');
        }
      });
    }

    if (btnRestart) {
      btnRestart.addEventListener('click', () => {
        if (this.quizEngine) {
          this._lastQuizScore = 0;
          this._quizCompletionRecorded = false;
          this.quizEngine.restartQuiz();
          this.updateQuizUi();
          this.app.showToast('✓ Đã khởi động lại bài kiểm tra Quiz VSL.');
        }
      });
    }
  }

  updateQuizUi() {
    if (!this.quizEngine) return;
    const progress = this.quizEngine.getProgress();
    const q = this.quizEngine.getCurrentQuestion();

    if (progress.score > this._lastQuizScore) {
      this._lastQuizScore = progress.score;
      const quizLesson = this.activeLesson || this.getAllLessons()[0];
      if (quizLesson) {
        this.vslProgress.recordSignPractice({ lesson: quizLesson, accuracy: 85, attempts: 1 });
        this.dailyGoal.recordCompletion({ source: 'sign', lessonId: quizLesson.id });
        this.renderProgressBar();
        this.renderCurriculumChips();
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
      if (!this._quizCompletionRecorded) {
        this._quizCompletionRecorded = true;
        const quizLesson = this.activeLesson || this.getAllLessons()[0];
        if (quizLesson) {
          this.vslProgress.recordSignPractice({ lesson: quizLesson, accuracy: 90, attempts: 1 });
          this.dailyGoal.recordCompletion({ source: 'sign', lessonId: quizLesson.id });
          this.renderProgressBar();
          this.renderCurriculumChips();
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

  renderCurriculumChips() {
    if (!this.dom.curriculumChipsList) return;
    this._ensureFilterToolbar();
    const curriculum = this.getFilteredLessons();
    const countBadge = typeof document !== 'undefined' ? document.getElementById('curriculumCountBadge') : null;
    if (countBadge) {
      countBadge.textContent = `${curriculum.length} bài học`;
    }

    if (curriculum.length === 0) {
      this.dom.curriculumChipsList.innerHTML = `
        <span style="font-size:0.75rem; color:var(--text-muted, #94a3b8); padding:0.35rem 0.5rem;">
          Không tìm thấy bài học phù hợp. Hãy thử từ khóa khác hoặc chọn chủ đề "Tất cả".
        </span>
      `;
      return;
    }

    const progressMap = this.vslProgress.getSummary().lessonProgress || {};

    this.dom.curriculumChipsList.innerHTML = curriculum.map(lesson => {
      const stars = progressMap[lesson.id]?.bestStars || 0;
      const starsStr = formatVslStars(stars);
      return `
      <button type="button" class="curriculum-chip-btn ${this.activeLesson?.id === lesson.id ? 'active' : ''}" data-id="${escapeHtml(lesson.id)}" data-stars="${stars}" title="${escapeHtml(lesson.category || '')} · ${escapeHtml(lesson.difficulty || lesson.level || 'Cơ bản')}">
        ${escapeHtml(lesson.badge)}: ${escapeHtml(lesson.title)}${starsStr ? ` ${starsStr}` : ''}
      </button>
    `;
    }).join('');

    this.dom.curriculumChipsList.querySelectorAll('.curriculum-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const lesson = this.getLessonById(id);
        if (lesson) {
          this.loadTutorLesson(lesson);
          this.renderCurriculumChips();
        }
      });
    });
  }

  loadTutorLesson(lesson) {
    if (!lesson) return;
    this.activeLesson = lesson;
    this.app.activeLesson = lesson;
    if (this.dom.tutorPoseBadge) {
      const levelTag = lesson.difficulty || lesson.level;
      this.dom.tutorPoseBadge.textContent = levelTag ? `${lesson.title} · ${levelTag}` : lesson.title;
    }
    if (this.dom.lessonDescriptionText) {
      const sv = lesson.sourceVideo;
      const sourceNote = sv
        ? ` | Nguồn 33-Video VSL: Video #${String(sv.videoNum).padStart(2, '0')} (${sv.windowId}, ${sv.startSec}s–${sv.endSec}s)`
        : '';
      this.dom.lessonDescriptionText.textContent = `${lesson.description}${sourceNote}`;
    }

    const videoInfo = resolveLessonVideoInfo(lesson);
    const safeEmbedUrl = sanitizeYouTubeEmbedUrl(videoInfo.embedUrl);
    const safeDirectUrl = sanitizeHttpUrl(videoInfo.directUrl, '');
    this._activeVideoDirectUrl = safeDirectUrl;

    if (!videoInfo.hasVideo || !safeEmbedUrl) {
      this._showVideoFallback('missing', { directUrl: '', lesson });
    } else if (isNavigatorOffline()) {
      this._showVideoFallback('offline', { directUrl: safeDirectUrl, lesson });
    } else {
      this._videoFallbackActive = false;
      if (this.dom.lessonYoutubeIframe) {
        this.dom.lessonYoutubeIframe.src = safeEmbedUrl;
        this.dom.lessonYoutubeIframe.title = videoInfo.videoTitle
          ? `Video bài giảng VSL: ${videoInfo.videoTitle}`
          : `Video bài giảng ký hiệu ${lesson.title || ''}`;
        if (this.dom.lessonYoutubeIframe.style) {
          this.dom.lessonYoutubeIframe.style.display = '';
        }
        this.dom.lessonYoutubeIframe.hidden = false;
        this.dom.lessonYoutubeIframe.removeAttribute?.('aria-hidden');
        this.dom.lessonYoutubeIframe.setAttribute?.('referrerpolicy', 'strict-origin-when-cross-origin');
        this._bindYoutubeErrorHandlers(this.dom.lessonYoutubeIframe);
      }
      const ytPlaceholder = this._getYoutubePlaceholderEl();
      if (ytPlaceholder) {
        if (ytPlaceholder.style) ytPlaceholder.style.display = 'none';
        ytPlaceholder.hidden = true;
      }
      this._syncDirectYoutubeLink(safeDirectUrl);
    }

    const videoMetaEl = typeof document !== 'undefined' ? document.getElementById('lessonVideoMetaCaption') : null;
    if (videoMetaEl) {
      const metaParts = [];
      if (videoInfo.videoTitle) metaParts.push(`🎬 ${videoInfo.videoTitle}`);
      if (videoInfo.videoSource) metaParts.push(`Nguồn: ${videoInfo.videoSource}`);
      if (metaParts.length > 0 && videoInfo.hasVideo) {
        videoMetaEl.textContent = metaParts.join(' · ');
        videoMetaEl.style.display = 'block';
      } else {
        videoMetaEl.textContent = '';
        videoMetaEl.style.display = 'none';
      }
    }
    if (this.dom.linkExternalCourse) {
      const courseHref = sanitizeHttpUrl(lesson.courseUrl, '') || safeDirectUrl || '#';
      this.dom.linkExternalCourse.href = courseHref;
    }

    if (this.dom.tutorStepsList && lesson.steps) {
      this.dom.tutorStepsList.innerHTML = lesson.steps.map(s => `
        <div class="tutor-step-row">
          <span class="tutor-step-badge">Bước ${escapeHtml(s.step)}</span>
          <span>${escapeHtml(s.text)}</span>
        </div>
      `).join('');
    }

    if (this.dom.tutorTipsBox && lesson.tips) {
      this.dom.tutorTipsBox.textContent = `💡 Mẹo: ${lesson.tips}`;
    }

    const microSteps = this.gestureCoach.startLesson(lesson);
    this.renderCoachCard(lesson);
    const firstStep = microSteps[0];
    this._updateCoachFeedbackUi(
      `${firstStep?.title || '1. Quan sát chậm 0.5x'} — ${lesson.title}`,
      firstStep?.instruction || lesson.tips || 'Hãy quan sát chậm 0.5x để ghi nhớ hình bàn tay và hướng di chuyển nhé.',
      'encourage'
    );

    if (this.tutorAvatarRenderer) {
      this._playLessonOnAvatar(lesson);
      if (this.dom.iconTutorPlay) this.dom.iconTutorPlay.textContent = 'pause';
      if (this.dom.textTutorPlay) this.dom.textTutorPlay.textContent = 'Tạm Dừng';
    }

    if (this.app.gestureEvaluator && typeof this.app.gestureEvaluator.resetLesson === 'function') {
      this.app.gestureEvaluator.resetLesson(lesson.id);
    }
    this._scaffoldToastLessonId = null;
    if (this.app) {
      this.app._tutorPracticeWindow = null;
      this.app._cachedTutorEvalRes = null;
    }
    this._syncEvaluatorPassThreshold(lesson);
    this.app._lastLessonCelebrated = false;
  }

  openEditLinkModal() {
    if (!this.activeLesson || !this.dom.editLinkModal) return;
    this.app._editingModalType = 'sign';
    if (this.dom.modalLessonTitle) this.dom.modalLessonTitle.textContent = this.activeLesson.title;
    if (this.dom.inputYoutubeLink) this.dom.inputYoutubeLink.value = this.activeLesson.youtubeUrl || '';
    if (this.dom.inputCourseLink) this.dom.inputCourseLink.value = this.activeLesson.courseUrl || '';
    this.dom.editLinkModal.classList.add('active');
  }

  saveEditLessonLink() {
    if (this.app._editingModalType === 'speech') {
      if (this.app.speechCtrl) this.app.speechCtrl.saveEditModal();
      return;
    }
    if (!this.activeLesson) return;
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

    SignCurriculumManager.saveCustomLinks(this.activeLesson.id, ytLink, safeCourseLink);
    this.activeLesson = this.getLessonById(this.activeLesson.id);
    this.loadTutorLesson(this.activeLesson);

    if (this.dom.editLinkModal) this.dom.editLinkModal.classList.remove('active');
    this.app?.showToast?.('✓ Đã cập nhật link video YouTube & khóa học thành công!');
    return true;
  }
}
