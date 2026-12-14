/**
 * Chức năng duy nhất: Gắn sự kiện điều hướng mobile/sidebar, giao diện/cỡ chữ,
 * điều khiển Robot Avatar Hero và Luyện phát âm (Speech Tutor).
 * Đầu vào: Instance `app` (SignCamApp) chứa `dom` và các controller/renderer liên quan.
 * Đầu ra: Các hàm `bind*` thuần để `GlobalEventBinder` ủy quyền theo từng nhóm sự kiện.
 * Phụ thuộc: API DOM/Window/localStorage chuẩn của trình duyệt.
 */

export function bindMobileAndNavigation(app) {
  if (app.dom.btnMobileMenuToggle) {
    app.dom.btnMobileMenuToggle.addEventListener('click', () => {
      const isOpen = app.dom.appSidebar && app.dom.appSidebar.classList.contains('mobile-open');
      if (isOpen) app._closeMobileDrawer();
      else app._openMobileDrawer();
    });
  }

  if (app.dom.btnCloseSidebarMobile) {
    app.dom.btnCloseSidebarMobile.addEventListener('click', () => {
      app._closeMobileDrawer();
    });
  }

  if (app.dom.mobileSidebarBackdrop) {
    app.dom.mobileSidebarBackdrop.addEventListener('click', () => {
      app._closeMobileDrawer();
    });
  }

  if (app.dom.btnMobileMenuMore) {
    app.dom.btnMobileMenuMore.addEventListener('click', () => {
      const isOpen = app.dom.appSidebar && app.dom.appSidebar.classList.contains('mobile-open');
      if (isOpen) app._closeMobileDrawer();
      else app._openMobileDrawer();
    });
  }

  if (app.dom.mobileNavBtns) {
    app.dom.mobileNavBtns.forEach(btn => {
      if (btn.dataset.mode) {
        btn.addEventListener('click', () => {
          app._navigateToMode(btn.dataset.mode);
        });
      }
    });
  }

  // Subtabs chuyển đổi chế độ xem trên điện thoại trong Chế độ Dịch
  const subtabBtns = document.querySelectorAll('#mobileTranslateSubtabs .mobile-subtab-btn');
  subtabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      subtabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      if (app.dom.workspaceTranslate) {
        app.dom.workspaceTranslate.classList.remove('subtab-chat-active', 'subtab-kinetic-active');
        if (tab === 'dialogue-chat') {
          app.dom.workspaceTranslate.classList.add('subtab-chat-active');
        } else if (tab === 'kinetic-flow') {
          app.dom.workspaceTranslate.classList.add('subtab-kinetic-active');
        }
      }
    });
  });

  // Chuyển đổi các chế độ từ Sidebar (Cố định, không kéo trượt)
  if (app.dom.sidebarNavItems) {
    app.dom.sidebarNavItems.forEach(btn => {
      btn.addEventListener('click', () => {
        app._navigateToMode(btn.dataset.mode);
      });
    });
  }

  // Chuyển đổi các chế độ segmented tabs nếu có
  if (app.dom.modeTabs) {
    app.dom.modeTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        app._navigateToMode(btn.dataset.mode);
      });
    });
  }
}

export function bindDisplayAndTheme(app) {
  if (app.dom.fontSizeBtns) {
    app.dom.fontSizeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        app._setFontSize(btn.dataset.size);
      });
    });
  }

  if (app.dom.btnToggleLang) {
    app.dom.btnToggleLang.addEventListener('click', () => {
      app.showToast('✓ Hệ thống SignCam đã được tối ưu hóa 100% Tiếng Việt bản địa chuẩn.');
    });
  }

  if (app.dom.btnThemeToggle) {
    app.dom.btnThemeToggle.addEventListener('click', () => {
      const currentTheme = localStorage.getItem('signcam_theme') || 'doodle';
      let nextTheme = 'bright';
      if (currentTheme === 'doodle') nextTheme = 'bright';
      else if (currentTheme === 'bright') nextTheme = 'dark';
      else nextTheme = 'doodle';
      app._setTheme(nextTheme);
    });
  }
}

export function bindAvatarHeroControls(app) {
  if (app.dom.heroSpeedBtns) {
    app.dom.heroSpeedBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        app.dom.heroSpeedBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const spd = parseFloat(btn.dataset.speed);
        if (app.heroAvatarRenderer) app.heroAvatarRenderer.setSpeed(spd);
      });
    });
  }

  if (app.dom.btnHeroPlayPause) {
    app.dom.btnHeroPlayPause.addEventListener('click', () => {
      if (!app.heroAvatarRenderer) return;
      if (app.heroAvatarRenderer.isPlaying) {
        app.heroAvatarRenderer.pause();
        if (app.dom.iconHeroPlay) app.dom.iconHeroPlay.textContent = 'play_arrow';
        if (app.dom.textHeroPlay) app.dom.textHeroPlay.textContent = 'Tiếp Tục';
      } else if (!app.heroAvatarRenderer.currentPoseKey && !(app.heroAvatarRenderer.sequenceQueue?.length > 0)) {
        if (app.avatarCtrl && typeof app.avatarCtrl.replayLastSentence === 'function') {
          app.avatarCtrl.replayLastSentence();
        } else {
          app.heroAvatarRenderer.playSign('chao_ban');
        }
        if (app.dom.iconHeroPlay) app.dom.iconHeroPlay.textContent = 'pause';
        if (app.dom.textHeroPlay) app.dom.textHeroPlay.textContent = 'Tạm Dừng';
      } else {
        app.heroAvatarRenderer.resume();
        if (app.dom.iconHeroPlay) app.dom.iconHeroPlay.textContent = 'pause';
        if (app.dom.textHeroPlay) app.dom.textHeroPlay.textContent = 'Tạm Dừng';
      }
    });
  }

  if (app.dom.btnHeroPrevStep) {
    app.dom.btnHeroPrevStep.addEventListener('click', () => {
      if (app.heroAvatarRenderer) app.heroAvatarRenderer.stepBackward();
    });
  }

  if (app.dom.btnHeroNextStep) {
    app.dom.btnHeroNextStep.addEventListener('click', () => {
      if (app.heroAvatarRenderer) app.heroAvatarRenderer.stepForward();
    });
  }

  if (app.dom.btnHeroReplay) {
    app.dom.btnHeroReplay.addEventListener('click', () => {
      if (app.avatarCtrl && typeof app.avatarCtrl.replayLastSentence === 'function') {
        app.avatarCtrl.replayLastSentence();
      } else if (app.heroAvatarRenderer) {
        const pose = app.heroAvatarRenderer.currentPoseKey || 'chao_ban';
        app.heroAvatarRenderer.playSign(pose);
      }
    });
  }
}

export function bindSpeechTutorControls(app) {
  if (app.dom.btnEditSpeechLessonLink) {
    app.dom.btnEditSpeechLessonLink.addEventListener('click', () => {
      app._openEditSpeechLinkModal();
    });
  }

  if (app.dom.btnPlayPhonemeAudio) {
    app.dom.btnPlayPhonemeAudio.addEventListener('click', () => {
      if (app.speechCtrl && typeof app.speechCtrl.playSampleAudio === 'function') {
        if (app.speechCtrl.playSampleAudio(1.0)) return;
      }
      if (app.activeSpeechLesson) {
        const text = app.activeSpeechLesson.sampleWord || app.activeSpeechLesson.phoneme || app.activeSpeechLesson.title;
        app.tts.speak(text, 'vi', true);
      }
    });
  }

  if (app.dom.btnToggleSpeechPractice) {
    app.dom.btnToggleSpeechPractice.addEventListener('click', () => {
      app._toggleSpeechPractice();
    });
  }
}
