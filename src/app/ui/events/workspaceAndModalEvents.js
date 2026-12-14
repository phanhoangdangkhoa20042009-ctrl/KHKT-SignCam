/**
 * Chức năng duy nhất: Gắn sự kiện điều khiển dịch/hội thoại, các hộp thoại Studio/Chip/Cài đặt/Link bài học
 * và nhóm nút phát lại Tutor Avatar.
 * Đầu vào: Instance `app` (SignCamApp) chứa `dom` và các controller/renderer liên quan.
 * Đầu ra: Các hàm `bindTranslationAndDialogueControls` và `bindModalsAndTutorControls`.
 * Phụ thuộc: API DOM chuẩn của trình duyệt.
 */

export function bindTranslationAndDialogueControls(app) {
  if (app.dom.btnToggleTranslating) {
    app.dom.btnToggleTranslating.addEventListener('click', () => {
      app.isTranslating = !app.isTranslating;
      if (app.dom.translateBtnText) {
        app.dom.translateBtnText.textContent = app.isTranslating ? 'Đang Dịch Trực Tiếp' : 'Tạm Dừng Dịch';
      }
      const icon = document.getElementById('translateIcon');
      if (icon) icon.textContent = app.isTranslating ? 'pause' : 'play_arrow';
      app.dom.btnToggleTranslating.style.opacity = app.isTranslating ? '1' : '0.6';
      app.showToast(app.isTranslating ? 'Đã tiếp tục dịch thủ ngữ trực tiếp' : 'Đã tạm dừng dịch');
    });
  }

  if (app.dom.btnSpeakCurrent) {
    app.dom.btnSpeakCurrent.addEventListener('click', () => {
      const text = app.dom.detectedText ? app.dom.detectedText.textContent.trim() : 'Xin chào bạn';
      if (text) {
        app.tts.speak(text, 'vi', true);
        app.showToast(`🔊 Đang phát âm thanh Tiếng Việt: "${text}"`);
      }
    });
  }

  if (app.dom.btnClearHistory) {
    app.dom.btnClearHistory.addEventListener('click', () => {
      if (app.dom.dialogueList) app.dom.dialogueList.innerHTML = '';
    });
  }

  if (app.dom.btnRecalibrate) {
    app.dom.btnRecalibrate.addEventListener('click', () => {
      app._recalibrateSensors();
    });
  }
}

export function bindModalsAndTutorControls(app) {
  // Studio Recording Modal
  if (app.dom.btnRecordStudio) app.dom.btnRecordStudio.addEventListener('click', () => app._openStudioModal());
  if (app.dom.btnCloseStudio) app.dom.btnCloseStudio.addEventListener('click', () => app._closeStudioModal());
  if (app.dom.btnStartStudioRecord) app.dom.btnStartStudioRecord.addEventListener('click', () => app._startStudioRecording());

  // Custom Phrase Chip Modal
  if (app.dom.btnCloseCustomChip) {
    app.dom.btnCloseCustomChip.addEventListener('click', () => {
      if (app.dom.customChipModal) app.dom.customChipModal.classList.remove('active');
    });
  }
  if (app.dom.btnCancelCustomChip) {
    app.dom.btnCancelCustomChip.addEventListener('click', () => {
      if (app.dom.customChipModal) app.dom.customChipModal.classList.remove('active');
    });
  }
  if (app.dom.btnSaveCustomChip) {
    app.dom.btnSaveCustomChip.addEventListener('click', () => app._saveCustomChip());
  }
  if (app.dom.customChipInput) {
    app.dom.customChipInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        app._saveCustomChip();
      }
    });
  }

  // Edit Lesson Link Modal
  if (app.dom.btnEditLessonLink) app.dom.btnEditLessonLink.addEventListener('click', () => app._openEditLinkModal());
  if (app.dom.btnCloseEditLink) {
    app.dom.btnCloseEditLink.addEventListener('click', () => app.dom.editLinkModal?.classList.remove('active'));
  }
  if (app.dom.btnCancelEditLink) {
    app.dom.btnCancelEditLink.addEventListener('click', () => app.dom.editLinkModal?.classList.remove('active'));
  }
  if (app.dom.btnSaveEditLink) app.dom.btnSaveEditLink.addEventListener('click', () => app._saveEditLessonLink());

  // Tutor Avatar Controls (Speed & Step) — khoanh vùng chặt để KHÔNG chiếm #heroCategoryTabs/.hero-speed-btn và KHÔNG double-bind nút Tutor
  const tutorExtraSpeedSelector = '#workspaceTutor .tutor-speed-btn[data-speed]:not(#btnTutorSpeedSlow):not(#btnTutorSpeedMid):not(#btnTutorSpeedNormal)';
  const tutorExtraSpeedBtns = document.querySelectorAll(tutorExtraSpeedSelector);
  tutorExtraSpeedBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const spd = parseFloat(btn.dataset.speed);
      if (!Number.isFinite(spd)) return;
      document.querySelectorAll('#workspaceTutor .tutor-speed-btn[data-speed]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (app.tutorAvatarRenderer) app.tutorAvatarRenderer.setSpeed(spd);
    });
  });

  if (app.dom.btnTutorPlayPause) {
    app.dom.btnTutorPlayPause.addEventListener('click', () => {
      if (!app.tutorAvatarRenderer) return;
      if (app.tutorAvatarRenderer.isPlaying) {
        app.tutorAvatarRenderer.pause();
        if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'play_arrow';
        if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tiếp Tục';
      } else if (!app.tutorAvatarRenderer.currentPoseKey && !(app.tutorAvatarRenderer.sequenceQueue?.length > 0) && app.activeLesson) {
        if (app.tutorCtrl && typeof app.tutorCtrl._playLessonOnAvatar === 'function') {
          app.tutorCtrl._playLessonOnAvatar(app.activeLesson);
        } else {
          app.tutorAvatarRenderer.playSign(app.activeLesson.poseKey || app.activeLesson.signKey);
        }
        if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'pause';
        if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tạm Dừng';
      } else {
        app.tutorAvatarRenderer.resume();
        if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'pause';
        if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tạm Dừng';
      }
    });
  }
  if (app.dom.btnTutorPrevStep) {
    app.dom.btnTutorPrevStep.addEventListener('click', () => app.tutorAvatarRenderer?.stepBackward());
  }
  if (app.dom.btnTutorNextStep) {
    app.dom.btnTutorNextStep.addEventListener('click', () => app.tutorAvatarRenderer?.stepForward());
  }
  if (app.dom.btnTutorReplay) {
    app.dom.btnTutorReplay.addEventListener('click', () => {
      if (app.tutorAvatarRenderer && app.activeLesson) {
        if (app.tutorCtrl && typeof app.tutorCtrl._playLessonOnAvatar === 'function') {
          app.tutorCtrl._playLessonOnAvatar(app.activeLesson);
        } else {
          app.tutorAvatarRenderer.playSign(app.activeLesson.poseKey || app.activeLesson.signKey);
        }
        if (app.dom.iconTutorPlay) app.dom.iconTutorPlay.textContent = 'pause';
        if (app.dom.textTutorPlay) app.dom.textTutorPlay.textContent = 'Tạm Dừng';
      }
    });
  }

  // Settings Modal
  if (app.dom.btnOpenSettings) {
    app.dom.btnOpenSettings.addEventListener('click', () => {
      app._populateVoiceSelect();
      app.dom.settingsModal?.classList.add('active');
    });
  }
  if (app.dom.btnCloseSettings) {
    app.dom.btnCloseSettings.addEventListener('click', () => {
      app.dom.settingsModal?.classList.remove('active');
    });
  }
}
