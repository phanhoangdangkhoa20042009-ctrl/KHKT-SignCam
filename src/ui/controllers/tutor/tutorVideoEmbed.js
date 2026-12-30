/**
 * tutorVideoEmbed - YouTube iframe lifecycle, strict postMessage origin guard,
 * fallback placeholder UI, and lesson video DOM synchronization.
 */

import {
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl
} from '../../../utils/securitySanitizer.js';
import {
  isNavigatorOffline,
  parseYoutubeErrorCode,
  resolveLessonVideoInfo
} from './tutorYoutubeUtils.js';

export function getYoutubePlaceholderEl(ctrl) {
  return (
    ctrl.dom?.lessonYoutubePlaceholder ||
    (typeof document !== 'undefined' ? document.getElementById('lessonYoutubePlaceholder') : null)
  );
}

export function getDirectYoutubeLinkEl(ctrl) {
  return (
    ctrl.dom?.linkDirectYoutube ||
    (typeof document !== 'undefined' ? document.getElementById('linkDirectYoutube') : null)
  );
}

export function syncDirectYoutubeLink(ctrl, directUrl) {
  const directYtLink = ctrl._getDirectYoutubeLinkEl();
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

export function showVideoFallback(
  ctrl,
  reason = 'missing',
  { directUrl = '', lesson = ctrl.activeLesson, errorCode = null } = {}
) {
  ctrl._videoFallbackActive = true;
  const iframe = ctrl.dom?.lessonYoutubeIframe;
  if (iframe) {
    iframe.src = '';
    if (iframe.style) iframe.style.display = 'none';
    iframe.hidden = true;
    iframe.setAttribute?.('aria-hidden', 'true');
  }

  const ytPlaceholder = ctrl._getYoutubePlaceholderEl();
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
    } else if (reason === 'needs_timestamp') {
      titleText = 'Video tổng hợp chưa xác định đoạn thời gian cho bài này';
      subText = directUrl
        ? 'Đã tạm cách ly tự động phát để tránh hiển thị sai ký hiệu. Bấm "Mở YouTube" để xem video gốc.'
        : 'Video bài giảng đang chờ gắn đúng mốc thời gian.';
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

  ctrl._syncDirectYoutubeLink(directUrl);
}

export function handleYoutubeMessage(ctrl, event) {
  if (!event || ctrl._videoFallbackActive) return;
  if (event.origin && !/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com$/i.test(String(event.origin))) {
    return;
  }
  const iframe = ctrl.dom?.lessonYoutubeIframe;
  if (!iframe || !iframe.src) return;
  if (event.source && iframe.contentWindow && event.source !== iframe.contentWindow) {
    return;
  }
  const errorCode = parseYoutubeErrorCode(event.data);
  if (errorCode === null) return;
  ctrl._showVideoFallback('embed_error', {
    directUrl: ctrl._activeVideoDirectUrl,
    lesson: ctrl.activeLesson,
    errorCode
  });
}

export function bindYoutubeErrorHandlers(ctrl, iframe) {
  if (!iframe) return;

  if (ctrl._youtubeErrorTarget && ctrl._youtubeErrorTarget !== iframe) {
    ctrl._detachIframeHandlers();
  }

  if (ctrl._youtubeErrorTarget !== iframe) {
    const onIframeError = () => {
      if (ctrl._videoFallbackActive) return;
      ctrl._showVideoFallback('embed_error', {
        directUrl: ctrl._activeVideoDirectUrl,
        lesson: ctrl.activeLesson
      });
    };
    const onIframeLoad = () => {
      if (!iframe.src || ctrl._videoFallbackActive) return;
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
    ctrl._youtubeErrorTarget = iframe;
    ctrl._youtubeErrorHandler = onIframeError;
    ctrl._youtubeLoadHandler = onIframeLoad;
  }

  if (!ctrl._youtubeMessageBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    ctrl._youtubeMessageHandler = (event) => ctrl._handleYoutubeMessage(event);
    window.addEventListener('message', ctrl._youtubeMessageHandler);
    ctrl._youtubeMessageBound = true;
  }
}

export function detachIframeHandlers(ctrl) {
  const target = ctrl._youtubeErrorTarget;
  if (target) {
    if (target.onerror === ctrl._youtubeErrorHandler) {
      target.onerror = null;
    }
    if (ctrl._youtubeErrorHandler) {
      target.removeEventListener?.('error', ctrl._youtubeErrorHandler);
    }
    if (ctrl._youtubeLoadHandler) {
      target.removeEventListener?.('load', ctrl._youtubeLoadHandler);
    }
  }
  ctrl._youtubeErrorTarget = null;
  ctrl._youtubeErrorHandler = null;
  ctrl._youtubeLoadHandler = null;
}

export function unbindYoutubeErrorHandlers(ctrl) {
  ctrl._detachIframeHandlers();
  if (
    ctrl._youtubeMessageBound &&
    ctrl._youtubeMessageHandler &&
    typeof window !== 'undefined' &&
    typeof window.removeEventListener === 'function'
  ) {
    window.removeEventListener('message', ctrl._youtubeMessageHandler);
  }
  ctrl._youtubeMessageBound = false;
  ctrl._youtubeMessageHandler = null;
}

export function applyLessonVideoUi(ctrl, lesson) {
  const videoInfo = resolveLessonVideoInfo(lesson);
  const safeEmbedUrl = sanitizeYouTubeEmbedUrl(videoInfo.embedUrl);
  const safeDirectUrl = sanitizeHttpUrl(videoInfo.directUrl, '');
  ctrl._activeVideoDirectUrl = safeDirectUrl;

  if (!videoInfo.hasVideo || !safeEmbedUrl) {
    ctrl._showVideoFallback('missing', { directUrl: '', lesson });
  } else if (lesson?.videoStatus === 'CAN_TIMESTAMP') {
    ctrl._showVideoFallback('needs_timestamp', { directUrl: safeDirectUrl, lesson });
  } else if (isNavigatorOffline()) {
    ctrl._showVideoFallback('offline', { directUrl: safeDirectUrl, lesson });
  } else {
    ctrl._videoFallbackActive = false;
    if (ctrl.dom.lessonYoutubeIframe) {
      ctrl.dom.lessonYoutubeIframe.src = safeEmbedUrl;
      ctrl.dom.lessonYoutubeIframe.title = videoInfo.videoTitle
        ? `Video bài giảng VSL: ${videoInfo.videoTitle}`
        : `Video bài giảng ký hiệu ${lesson.title || ''}`;
      if (ctrl.dom.lessonYoutubeIframe.style) {
        ctrl.dom.lessonYoutubeIframe.style.display = '';
      }
      ctrl.dom.lessonYoutubeIframe.hidden = false;
      ctrl.dom.lessonYoutubeIframe.removeAttribute?.('aria-hidden');
      ctrl.dom.lessonYoutubeIframe.setAttribute?.('referrerpolicy', 'strict-origin-when-cross-origin');
      ctrl._bindYoutubeErrorHandlers(ctrl.dom.lessonYoutubeIframe);
    }
    const ytPlaceholder = ctrl._getYoutubePlaceholderEl();
    if (ytPlaceholder) {
      if (ytPlaceholder.style) ytPlaceholder.style.display = 'none';
      ytPlaceholder.hidden = true;
    }
    ctrl._syncDirectYoutubeLink(safeDirectUrl);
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
  if (ctrl.dom.linkExternalCourse) {
    const courseHref = sanitizeHttpUrl(lesson.courseUrl, '') || safeDirectUrl || '#';
    ctrl.dom.linkExternalCourse.href = courseHref;
  }
}
