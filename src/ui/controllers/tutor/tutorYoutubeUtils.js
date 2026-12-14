/**
 * tutorYoutubeUtils - Pure YouTube URL parsing, safe embed building,
 * error code decoding, and lesson video resolution for TutorModeController.
 */

import {
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl
} from '../../../utils/securitySanitizer.js';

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

export function resolveSafeHttpOrigin(explicitOrigin) {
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

export function parseYoutubeErrorCode(data) {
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

export function isNavigatorOffline() {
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
