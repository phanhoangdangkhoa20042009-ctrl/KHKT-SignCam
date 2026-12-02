/**
 * TutorModeController - Quản lý không gian học ký hiệu thủ ngữ (Sign Tutor & VSL Quiz)
 * Bao gồm: Avatar 3D mẫu, Lộ trình học 3 bước, So khớp cử chỉ AI Scorer, Video Youtube và Quiz tương tác
 */

import { SignAvatarRenderer } from '../render/signAvatar.js';
import { SignCurriculumManager } from '../../data/signCurriculum.js';
import { VslQuizEngine } from '../../learning/vslQuizEngine.js';
import { fireCelebrationConfetti } from '../effects/confettiCelebration.js';

export class TutorModeController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
    this.tutorAvatarRenderer = null;
    this.activeLesson = null;
    this.quizEngine = null;
  }

  initWorkspace() {
    if (!this.tutorAvatarRenderer && this.dom.tutorAvatarCanvas) {
      // Phase 6: dung lai renderer main.js da tao o _initRenderers, tranh 2 wrapper/2 engine Three tren cung 1 canvas.
      this.tutorAvatarRenderer = this.app.tutorAvatarRenderer || new SignAvatarRenderer(this.dom.tutorAvatarCanvas);
      this.app.tutorAvatarRenderer = this.tutorAvatarRenderer;
    }

    if (this.dom.tutorVideo && this.app.cameraMgr && this.app.cameraMgr.stream) {
      if (this.dom.tutorVideo.srcObject !== this.app.cameraMgr.stream) {
        this.dom.tutorVideo.srcObject = this.app.cameraMgr.stream;
        this.dom.tutorVideo.play().catch(() => {});
      }
    }

    const curriculum = SignCurriculumManager.getCurriculum();
    if (!this.activeLesson) {
      this.activeLesson = curriculum[0];
      this.app.activeLesson = this.activeLesson;
    }

    this.renderCurriculumChips();
    this.loadTutorLesson(this.activeLesson);

    if (this.app.gestureEvaluator) {
      this.app.gestureEvaluator.onSuccess = (lesson, score) => {
        this.app.showToast(`🎉 Xuất sắc! Bạn đã đạt ${score}% bài học "${lesson.title}"!`);
        fireCelebrationConfetti();
        if (this.dom.tutorCelebrationOverlay) {
          // Phase 2: overlay phai hien score that, khong hard-code 100%
          const overlayTextEl = this.dom.tutorCelebrationOverlay.querySelector('div');
          if (overlayTextEl) overlayTextEl.textContent = `XUẤT SẮC! ĐẠT ${score}%`;
          this.dom.tutorCelebrationOverlay.style.display = 'flex';
          setTimeout(() => {
            this.dom.tutorCelebrationOverlay.style.display = 'none';
          }, 2600);
        }
        if (this.app.tts) {
          this.app.tts.speak(`Xuất sắc! Bạn đã hoàn thành chính xác cử chỉ ${lesson.title}`, 'vi', true);
        }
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
    const curriculum = SignCurriculumManager.getCurriculum();

    this.dom.curriculumChipsList.innerHTML = curriculum.map(lesson => `
      <button class="curriculum-chip-btn ${this.activeLesson?.id === lesson.id ? 'active' : ''}" data-id="${lesson.id}">
        ${lesson.badge}: ${lesson.title}
      </button>
    `).join('');

    this.dom.curriculumChipsList.querySelectorAll('.curriculum-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const lesson = SignCurriculumManager.getLessonById(id);
        if (lesson) {
          this.loadTutorLesson(lesson);
          this.renderCurriculumChips();
        }
      });
    });
  }

  loadTutorLesson(lesson) {
    this.activeLesson = lesson;
    this.app.activeLesson = lesson;
    if (this.dom.tutorPoseBadge) this.dom.tutorPoseBadge.textContent = lesson.title;
    if (this.dom.lessonDescriptionText) this.dom.lessonDescriptionText.textContent = lesson.description;

    const hasVideo = Boolean(lesson.youtubeUrl);
    if (this.dom.lessonYoutubeIframe) {
      if (hasVideo) {
        let ytUrl = lesson.youtubeUrl;
        if (!ytUrl.includes('enablejsapi=1')) {
          ytUrl += (ytUrl.includes('?') ? '&' : '?') + 'enablejsapi=1&rel=0&modestbranding=1';
        }
        this.dom.lessonYoutubeIframe.src = ytUrl;
        this.dom.lessonYoutubeIframe.style.display = '';
      } else {
        this.dom.lessonYoutubeIframe.src = '';
        this.dom.lessonYoutubeIframe.style.display = 'none';
      }
    }
    const ytPlaceholder = document.getElementById('lessonYoutubePlaceholder');
    if (ytPlaceholder) ytPlaceholder.style.display = hasVideo ? 'none' : 'flex';
    const directYtLink = document.getElementById('linkDirectYoutube');
    if (directYtLink) {
      if (hasVideo) {
        const match = lesson.youtubeUrl.match(/embed\/([a-zA-Z0-9_-]+)/);
        directYtLink.href = match ? `https://www.youtube.com/watch?v=${match[1]}` : lesson.youtubeUrl;
        directYtLink.style.opacity = '';
        directYtLink.style.pointerEvents = '';
      } else {
        directYtLink.href = '#';
        directYtLink.style.opacity = '0.5';
        directYtLink.style.pointerEvents = 'none';
      }
    }
    if (this.dom.linkExternalCourse) {
      this.dom.linkExternalCourse.href = lesson.courseUrl || '#';
    }

    if (this.dom.tutorStepsList && lesson.steps) {
      this.dom.tutorStepsList.innerHTML = lesson.steps.map(s => `
        <div class="tutor-step-row">
          <span class="tutor-step-badge">Bước ${s.step}</span>
          <span>${s.text}</span>
        </div>
      `).join('');
    }

    if (this.dom.tutorTipsBox && lesson.tips) {
      this.dom.tutorTipsBox.textContent = `💡 Mẹo: ${lesson.tips}`;
    }

    if (this.tutorAvatarRenderer) {
      this.tutorAvatarRenderer.playSign(lesson.signKey);
      if (this.dom.iconTutorPlay) this.dom.iconTutorPlay.textContent = 'pause';
      if (this.dom.textTutorPlay) this.dom.textTutorPlay.textContent = 'Tạm Dừng';
    }

    if (this.app.gestureEvaluator) {
      this.app.gestureEvaluator.resetLesson(lesson.id);
    }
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
    let ytLink = this.dom.inputYoutubeLink.value.trim();
    const courseLink = this.dom.inputCourseLink.value.trim();

    if (ytLink.includes('watch?v=')) {
      const vidId = ytLink.split('watch?v=')[1]?.split('&')[0];
      if (vidId) ytLink = `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=0&rel=0`;
    } else if (ytLink.includes('youtu.be/')) {
      const vidId = ytLink.split('youtu.be/')[1]?.split('?')[0];
      if (vidId) ytLink = `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=0&rel=0`;
    }

    SignCurriculumManager.saveCustomLinks(this.activeLesson.id, ytLink, courseLink);
    this.activeLesson = SignCurriculumManager.getLessonById(this.activeLesson.id);
    this.loadTutorLesson(this.activeLesson);

    if (this.dom.editLinkModal) this.dom.editLinkModal.classList.remove('active');
    this.app.showToast('✓ Đã cập nhật link video YouTube & khóa học thành công!');
  }
}
