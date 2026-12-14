/**
 * tutorAvatarPlayback - 3D/2D avatar playback guard, sequence completion,
 * play/pause toggle, speed & mirror controls, and idempotent tutor control binding.
 */

export function attachAvatarPlaybackGuard(ctrl, renderer) {
  if (!renderer || typeof renderer !== 'object') return;
  const attachOnEngine = (engine) => {
    if (!engine || typeof engine.resume !== 'function' || engine._tutorReplayGuarded) return;
    const origResume = engine.resume.bind(engine);
    engine.resume = () => {
      const isEmpty =
        !engine.currentPoseKey &&
        (!Array.isArray(engine.sequenceQueue) || engine.sequenceQueue.length === 0);
      if ((isEmpty || ctrl._avatarSequenceFinished) && ctrl.activeLesson) {
        ctrl._playLessonOnAvatar(ctrl.activeLesson);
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

export function handleAvatarSequenceComplete(ctrl, lesson, _engine) {
  if (!lesson || ctrl.activeLesson?.id !== lesson.id) return;
  ctrl._avatarSequenceFinished = true;
  if (ctrl.dom.iconTutorPlay) ctrl.dom.iconTutorPlay.textContent = 'play_arrow';
  if (ctrl.dom.textTutorPlay) ctrl.dom.textTutorPlay.textContent = 'Phát Lại';
}

export function toggleAvatarPlayPause(ctrl) {
  const renderer = ctrl.tutorAvatarRenderer;
  if (!renderer) return false;
  const engine = renderer.vrmEngine || renderer;
  if (engine.isPlaying) {
    if (typeof engine.pause === 'function') engine.pause();
    if (ctrl.dom.iconTutorPlay) ctrl.dom.iconTutorPlay.textContent = 'play_arrow';
    if (ctrl.dom.textTutorPlay) ctrl.dom.textTutorPlay.textContent = 'Tiếp Tục';
    return false;
  }

  const isEmpty =
    !engine.currentPoseKey &&
    (!Array.isArray(engine.sequenceQueue) || engine.sequenceQueue.length === 0);
  if ((ctrl._avatarSequenceFinished || isEmpty) && ctrl.activeLesson) {
    ctrl._playLessonOnAvatar(ctrl.activeLesson);
    return true;
  }

  if (typeof engine.resume === 'function') {
    engine.resume();
  } else if (ctrl.activeLesson) {
    ctrl._playLessonOnAvatar(ctrl.activeLesson);
  }
  if (ctrl.dom.iconTutorPlay) ctrl.dom.iconTutorPlay.textContent = 'pause';
  if (ctrl.dom.textTutorPlay) ctrl.dom.textTutorPlay.textContent = 'Tạm Dừng';
  return true;
}

export function playLessonOnAvatar(ctrl, lesson) {
  if (!ctrl.tutorAvatarRenderer || !lesson) return;
  ctrl._avatarSequenceFinished = false;
  ctrl._attachAvatarPlaybackGuard(ctrl.tutorAvatarRenderer);

  const poseKey = lesson.poseKey || lesson.signKey;
  const sequence = Array.isArray(lesson.poseSequence) && lesson.poseSequence.length > 0
    ? lesson.poseSequence
    : [poseKey];

  const hookSequenceComplete = (engine) => {
    if (!engine || typeof engine !== 'object') return;
    if ('onSequenceComplete' in engine || typeof engine.resume === 'function') {
      engine.onSequenceComplete = () => {
        ctrl._handleAvatarSequenceComplete(lesson, engine);
      };
    }
  };

  const syncPlayingUi = () => {
    if (ctrl.dom.iconTutorPlay) ctrl.dom.iconTutorPlay.textContent = 'pause';
    if (ctrl.dom.textTutorPlay) ctrl.dom.textTutorPlay.textContent = 'Tạm Dừng';
  };

  const playOnEngine = (engine) => {
    if (!engine) return false;
    ctrl._attachAvatarPlaybackGuard(engine);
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

  if (ctrl.tutorAvatarRenderer.vrmEngine) {
    playOnEngine(ctrl.tutorAvatarRenderer.vrmEngine);
    return;
  }

  if (typeof ctrl.tutorAvatarRenderer._loadVRMEngine === 'function') {
    // Fallback dong bo cho mock/che do 2D trong luc engine dang nap nen
    ctrl.tutorAvatarRenderer.playSign?.(lesson.signKey);
    const targetLessonId = lesson.id;
    ctrl.tutorAvatarRenderer._loadVRMEngine().then((engine) => {
      if (engine && ctrl.activeLesson?.id === targetLessonId) {
        playOnEngine(engine);
      }
    }).catch(() => {});
    return;
  }

  // ThreeAvatarRenderer truc tiep (hoac mock don gian trong unit test)
  if (sequence.length > 1 && typeof ctrl.tutorAvatarRenderer.playSequence === 'function') {
    ctrl.tutorAvatarRenderer.playSequence(sequence);
    hookSequenceComplete(ctrl.tutorAvatarRenderer);
    syncPlayingUi();
  } else if (typeof ctrl.tutorAvatarRenderer.playSign === 'function') {
    ctrl.tutorAvatarRenderer.playSign(poseKey);
    syncPlayingUi();
  }
}

export function bindTutorControls(ctrl) {
  if (ctrl._tutorControlsBound) return;
  ctrl._tutorControlsBound = true;

  // Chặn trùng lặp listener `.speed-btn` từ globalEventBinder ở pha capture của thanh tốc độ Tutor
  if (ctrl.dom.tutorAvatarSpeedBar && !ctrl._tutorSpeedBarBound && typeof ctrl.dom.tutorAvatarSpeedBar.addEventListener === 'function') {
    ctrl._tutorSpeedBarBound = true;
    ctrl.dom.tutorAvatarSpeedBar.addEventListener('click', (event) => {
      const btn = event?.target?.closest?.('.tutor-speed-btn, [data-speed]');
      if (!btn) return;
      const speed = Number(btn.dataset?.speed);
      if (!Number.isFinite(speed) || speed <= 0) return;
      event.stopPropagation?.();
      ctrl.setAvatarPlaybackSpeed(speed);
    }, true);
  }

  const speedPairs = [
    [ctrl.dom.btnTutorSpeedSlow, 0.5],
    [ctrl.dom.btnTutorSpeedMid, 0.75],
    [ctrl.dom.btnTutorSpeedNormal, 1.0]
  ];
  for (const [btn, speed] of speedPairs) {
    if (!btn || btn.dataset?.tutorSpeedBound === 'true') continue;
    if (btn.dataset) {
      btn.dataset.tutorSpeedBound = 'true';
      btn.dataset.speedOwner = 'tutor-controller';
    }
    btn.addEventListener('click', (event) => {
      event?.stopImmediatePropagation?.();
      ctrl.setAvatarPlaybackSpeed(speed);
    });
  }

  if (ctrl.dom.btnTutorMirrorToggle) {
    ctrl.dom.btnTutorMirrorToggle.addEventListener('click', () => {
      ctrl.toggleAvatarMirrorMode();
    });
  }

  if (ctrl.dom.btnTutorReviewDue) {
    ctrl.dom.btnTutorReviewDue.addEventListener('click', () => {
      ctrl.jumpToDueReviewLesson();
    });
  }

  if (ctrl.dom.btnTutorNextRecommended) {
    ctrl.dom.btnTutorNextRecommended.addEventListener('click', () => {
      ctrl.jumpToNextRecommendedLesson();
    });
  }

  if (ctrl.dom.btnTutorJumpToSpeech) {
    ctrl.dom.btnTutorJumpToSpeech.addEventListener('click', () => {
      ctrl.jumpToMatchingSpeechLesson();
    });
  }

  if (ctrl.dom.btnTutorCompletePractice) {
    ctrl.dom.btnTutorCompletePractice.addEventListener('click', () => {
      ctrl.completeCurrentPractice(90);
    });
  }
}

export function syncAvatarSpeedButtons(ctrl) {
  const map = [
    [ctrl.dom.btnTutorSpeedSlow, 0.5],
    [ctrl.dom.btnTutorSpeedMid, 0.75],
    [ctrl.dom.btnTutorSpeedNormal, 1.0]
  ];
  for (const [btn, speed] of map) {
    if (!btn) continue;
    const isActive = Math.abs(ctrl.avatarPlaybackSpeed - speed) < 0.01;
    btn.classList?.toggle('active', isActive);
    btn.setAttribute?.('aria-pressed', String(isActive));
  }
}

export function syncAvatarMirrorButton(ctrl) {
  const btn = ctrl.dom.btnTutorMirrorToggle;
  if (!btn) return;
  btn.textContent = ctrl.avatarMirrorMode ? '🪞 Lật gương: BẬT' : '🪞 Lật gương: TẮT';
  btn.classList?.toggle('active', ctrl.avatarMirrorMode);
  btn.setAttribute?.('aria-pressed', String(ctrl.avatarMirrorMode));
}

export function setAvatarPlaybackSpeed(ctrl, speed) {
  const parsed = Number(speed);
  const validSpeed = Number.isFinite(parsed) && parsed > 0 ? parsed : 1.0;
  ctrl.avatarPlaybackSpeed = validSpeed;
  if (ctrl.tutorAvatarRenderer) {
    if (typeof ctrl.tutorAvatarRenderer.setPlaybackSpeed === 'function') {
      ctrl.tutorAvatarRenderer.setPlaybackSpeed(validSpeed);
    } else if (typeof ctrl.tutorAvatarRenderer.setSpeed === 'function') {
      ctrl.tutorAvatarRenderer.setSpeed(validSpeed);
    }
  }
  ctrl._syncAvatarSpeedButtons();
  return ctrl.avatarPlaybackSpeed;
}

export function toggleAvatarMirrorMode(ctrl, forceState) {
  ctrl.avatarMirrorMode = typeof forceState === 'boolean' ? forceState : !ctrl.avatarMirrorMode;
  if (ctrl.tutorAvatarRenderer && typeof ctrl.tutorAvatarRenderer.setMirrorMode === 'function') {
    ctrl.tutorAvatarRenderer.setMirrorMode(ctrl.avatarMirrorMode);
  }
  ctrl._syncAvatarMirrorButton();
  return ctrl.avatarMirrorMode;
}
