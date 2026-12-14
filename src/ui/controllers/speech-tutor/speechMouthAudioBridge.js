/**
 * SpeechTutorController 3D mouth renderer, lip-sync playback, and TTS slow-audio bridge.
 */

import {
  Mouth3DRenderer,
  LipSyncPlayer,
  getRestPoseForLesson
} from '../../../speechTutor/mouth3d/index.js';

export function bindMouthControls(ctrl) {
  if (ctrl._mouthControlsBound) return;
  if (!ctrl.dom?.btnMouthViewFront && !ctrl.dom?.btnMouthViewSide35 && !ctrl.dom?.btnSpeechWatchSlow) {
    return;
  }
  ctrl._mouthControlsBound = true;

  if (ctrl.dom.btnMouthViewFront) {
    ctrl.dom.btnMouthViewFront.addEventListener('click', () => {
      ctrl.setMouthViewMode('front');
    });
  }
  if (ctrl.dom.btnMouthViewSide35) {
    ctrl.dom.btnMouthViewSide35.addEventListener('click', () => {
      ctrl.setMouthViewMode('side35');
    });
  }
  if (ctrl.dom.btnSpeechWatchSlow) {
    ctrl.dom.btnSpeechWatchSlow.addEventListener('click', () => {
      ctrl.playSilentSlowMouth(0.5);
    });
  }
}

export function ensureMouth3d(ctrl) {
  const host = ctrl.dom?.speechMouth3dHost || ctrl.dom?.visemeMouthContainer || null;

  if (!ctrl.mouth3dRenderer) {
    try {
      const initialPose = ctrl.activeSpeechLesson
        ? getRestPoseForLesson(ctrl.activeSpeechLesson)
        : undefined;
      ctrl.mouth3dRenderer = new Mouth3DRenderer(host, {
        viewMode: ctrl._mouthViewMode,
        initialPose
      });
    } catch (err) {
      console.warn('[SpeechTutor] Mouth3DRenderer init fallback:', err);
      ctrl.mouth3dRenderer = null;
    }
  }

  const renderMode = ctrl.mouth3dRenderer?.getRenderMode?.();
  if (renderMode === 'webgl' || renderMode === 'canvas2d') {
    ctrl.dom?.visemeMouthContainer?.classList?.add?.('has-3d-mouth');
    if (ctrl.dom?.speechVisemeSvg?.style) {
      ctrl.dom.speechVisemeSvg.style.display = 'none';
    }
    ctrl.resizeMouth3d();
  }

  if (!ctrl.lipSyncPlayer) {
    ctrl.lipSyncPlayer = new LipSyncPlayer({
      renderer: ctrl.mouth3dRenderer,
      tts: ctrl.app?.tts || null,
      onStateChange: (state) => ctrl._handleLipSyncStateChange(state),
      onSyllableChange: (syllable, frame) => ctrl._handleLipSyncSyllableChange(syllable, frame)
    });
  } else {
    ctrl.lipSyncPlayer.renderer = ctrl.mouth3dRenderer;
    ctrl.lipSyncPlayer.tts = ctrl.app?.tts || null;
  }

  return {
    renderer: ctrl.mouth3dRenderer,
    player: ctrl.lipSyncPlayer
  };
}

export function resolveLessonSpeechText(lesson) {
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

export function updateMouthLiveBadge(ctrl, text) {
  const badge = ctrl.dom?.speechMouthLiveBadge;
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

export function handleLipSyncSyllableChange(ctrl, syllable, frame) {
  if (!syllable) return;
  const labelSuffix = frame?.label && frame.label !== 'pause' ? ` (${frame.label})` : '';
  ctrl._updateMouthLiveBadge(`👄 Đang phát: "${syllable}"${labelSuffix}`);
}

export function handleLipSyncStateChange(ctrl, state) {
  const isPlaying = Boolean(state?.playing);
  if (!isPlaying) {
    ctrl._updateMouthLiveBadge('');
    ctrl.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');
    return;
  }
  if (!state.withAudio) {
    ctrl.dom?.btnSpeechWatchSlow?.classList?.add?.('playing');
  } else {
    ctrl.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');
  }
  if (state.activeSyllable) {
    const labelSuffix =
      state.activeLabel && state.activeLabel !== 'pause' ? ` (${state.activeLabel})` : '';
    ctrl._updateMouthLiveBadge(`👄 Đang phát: "${state.activeSyllable}"${labelSuffix}`);
  }
}

export function playSampleAudio(ctrl, rate = 1.0, options = {}) {
  const lesson = ctrl.activeSpeechLesson;
  const text = ctrl._resolveLessonAudioText(lesson);
  if (!lesson || !text) return false;

  const { preserveRate = false, minimalProsody = false } = options || {};
  const tts = ctrl.app?.tts;
  const hasTts = Boolean(tts && typeof tts.speak === 'function');

  if (preserveRate && !hasTts) {
    return false;
  }

  ctrl._ensureMouth3d();
  ctrl.mouth3dRenderer?.startLoop?.();

  if (minimalProsody && hasTts) {
    // Đồng bộ khẩu hình 3D ở tốc độ chậm + bảo toàn hợp đồng rate-restore & prosody { rate } của TTS
    ctrl.lipSyncPlayer?.play({
      text,
      lesson,
      rate,
      withAudio: false
    });

    const prevRate = typeof tts.rate === 'number' && Number.isFinite(tts.rate) ? tts.rate : 0.95;
    const restoreRate = () => {
      ctrl._manualSlowAudioActive = false;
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

    ctrl._manualSlowAudioActive = true;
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

  if (ctrl.lipSyncPlayer) {
    ctrl.lipSyncPlayer.play({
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

export function playSilentSlowMouth(ctrl, rate = 0.5) {
  const lesson = ctrl.activeSpeechLesson;
  const text = ctrl._resolveLessonAudioText(lesson);
  if (!lesson || !text) return false;

  ctrl._ensureMouth3d();
  ctrl.mouth3dRenderer?.startLoop?.();
  if (!ctrl.lipSyncPlayer) return false;

  ctrl.lipSyncPlayer.playSilentSlow({
    text,
    lesson,
    rate
  });
  return true;
}

export function setMouthViewMode(ctrl, mode) {
  const nextMode = mode === 'side35' ? 'side35' : 'front';
  ctrl._mouthViewMode = nextMode;
  ctrl._ensureMouth3d();
  ctrl.mouth3dRenderer?.setViewMode?.(nextMode);

  const isFront = nextMode === 'front';
  if (ctrl.dom?.btnMouthViewFront) {
    ctrl.dom.btnMouthViewFront.classList?.toggle?.('active', isFront);
    ctrl.dom.btnMouthViewFront.setAttribute?.('aria-pressed', String(isFront));
  }
  if (ctrl.dom?.btnMouthViewSide35) {
    ctrl.dom.btnMouthViewSide35.classList?.toggle?.('active', !isFront);
    ctrl.dom.btnMouthViewSide35.setAttribute?.('aria-pressed', String(!isFront));
  }
  return nextMode;
}

export function activateMouth3d(ctrl) {
  ctrl._bindMouthControls();
  ctrl._ensureMouth3d();
  ctrl.mouth3dRenderer?.startLoop?.();

  const scheduleResize = () => {
    ctrl.resizeMouth3d();
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(scheduleResize);
  } else {
    scheduleResize();
  }

  if (ctrl.activeSpeechLesson && ctrl.mouth3dRenderer) {
    const restPose = getRestPoseForLesson(ctrl.activeSpeechLesson);
    ctrl.mouth3dRenderer.setPose(restPose, { immediate: true });
  }
}

export function deactivateMouth3d(ctrl) {
  ctrl.lipSyncPlayer?.stop?.({ resetToRest: true });
  if (ctrl._manualSlowAudioActive) {
    ctrl._manualSlowAudioActive = false;
    try {
      ctrl.app?.tts?.stop?.();
    } catch {}
  }
  ctrl.mouth3dRenderer?.stopLoop?.();
  ctrl._updateMouthLiveBadge('');
  ctrl.dom?.btnSpeechWatchSlow?.classList?.remove?.('playing');
}

export function resizeMouth3d(ctrl) {
  if (!ctrl.mouth3dRenderer) return;
  const host = ctrl.dom?.speechMouth3dHost || ctrl.dom?.visemeMouthContainer || null;
  const rect = host?.getBoundingClientRect?.();
  const w = Math.round(rect?.width || host?.clientWidth || 0);
  const h = Math.round(rect?.height || host?.clientHeight || 0);
  if (w > 0 && h > 0) {
    ctrl.mouth3dRenderer.resize(w, h);
  } else {
    ctrl.mouth3dRenderer.resize();
  }
}

export function getMouthDebugState(ctrl) {
  return {
    viewMode: ctrl.mouth3dRenderer?.getViewMode?.() || ctrl._mouthViewMode,
    renderMode: ctrl.mouth3dRenderer?.getRenderMode?.() || 'uninitialized',
    loopRunning: Boolean(ctrl.mouth3dRenderer?.isLoopRunning?.()),
    lipSync: ctrl.lipSyncPlayer?.getDebugState?.() || null,
    currentPose: ctrl.mouth3dRenderer?.getCurrentPose?.() || null
  };
}
