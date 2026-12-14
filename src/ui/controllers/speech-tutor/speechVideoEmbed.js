/**
 * SpeechTutorController video iframe lifecycle, fallback UI, and strict YouTube postMessage handling.
 */

import {
  sanitizeHttpUrl,
  sanitizeYouTubeEmbedUrl
} from '../../../utils/securitySanitizer.js';
import {
  isNavigatorOffline,
  parseYoutubeErrorCode,
  resolveSpeechVideoInfo
} from './speechYoutubeUtils.js';

export function getYoutubePlaceholderEl(ctrl) {
  return (
    ctrl.dom?.speechYoutubePlaceholder ||
    (typeof document !== 'undefined' ? document.getElementById('speechYoutubePlaceholder') : null)
  );
}

export function getDirectYoutubeLinkEl(ctrl) {
  return (
    ctrl.dom?.speechLinkDirectYoutube ||
    (typeof document !== 'undefined' ? document.getElementById('speechLinkDirectYoutube') : null)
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

export function showVideoFallback(ctrl, reason = 'missing', { directUrl = '', errorCode = null } = {}) {
  ctrl._videoFallbackActive = true;
  const iframe = ctrl.dom?.speechYoutubeIframe;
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

  ctrl._syncDirectYoutubeLink(directUrl);
}

export function handleYoutubeMessage(ctrl, event) {
  if (!event || ctrl._videoFallbackActive) return;
  if (event.origin && !/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com$/i.test(String(event.origin))) {
    return;
  }
  const iframe = ctrl.dom?.speechYoutubeIframe;
  if (!iframe || !iframe.src) return;
  if (event.source && iframe.contentWindow && event.source !== iframe.contentWindow) {
    return;
  }
  const errorCode = parseYoutubeErrorCode(event.data);
  if (errorCode === null) return;
  ctrl._showVideoFallback('embed_error', {
    directUrl: ctrl._activeVideoDirectUrl,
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
        directUrl: ctrl._activeVideoDirectUrl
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
  const videoInfo = resolveSpeechVideoInfo(lesson);
  const safeEmbedUrl = sanitizeYouTubeEmbedUrl(videoInfo.embedUrl);
  const safeDirectUrl = sanitizeHttpUrl(videoInfo.directUrl, '');
  ctrl._activeVideoDirectUrl = safeDirectUrl;

  if (!videoInfo.hasVideo || !safeEmbedUrl) {
    ctrl._showVideoFallback('missing', { directUrl: '' });
  } else if (isNavigatorOffline()) {
    ctrl._showVideoFallback('offline', { directUrl: safeDirectUrl });
  } else {
    ctrl._videoFallbackActive = false;
    if (ctrl.dom.speechYoutubeIframe) {
      ctrl.dom.speechYoutubeIframe.src = safeEmbedUrl;
      ctrl.dom.speechYoutubeIframe.title = videoInfo.videoTitle
        ? `Video bài giảng phát âm: ${videoInfo.videoTitle}`
        : `Video bài giảng phát âm ${lesson.title || ''}`;
      if (ctrl.dom.speechYoutubeIframe.style) {
        ctrl.dom.speechYoutubeIframe.style.display = '';
      }
      ctrl.dom.speechYoutubeIframe.hidden = false;
      ctrl.dom.speechYoutubeIframe.removeAttribute?.('aria-hidden');
      ctrl.dom.speechYoutubeIframe.setAttribute?.('referrerpolicy', 'strict-origin-when-cross-origin');
      ctrl._bindYoutubeErrorHandlers(ctrl.dom.speechYoutubeIframe);
    }
    const speechYtPlaceholder = ctrl._getYoutubePlaceholderEl();
    if (speechYtPlaceholder) {
      if (speechYtPlaceholder.style) speechYtPlaceholder.style.display = 'none';
      speechYtPlaceholder.hidden = true;
    }
    ctrl._syncDirectYoutubeLink(safeDirectUrl);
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

  if (ctrl.dom.speechLinkExternalCourse) {
    ctrl.dom.speechLinkExternalCourse.href = sanitizeHttpUrl(lesson.courseUrl, '') || safeDirectUrl || '#';
  }
}
