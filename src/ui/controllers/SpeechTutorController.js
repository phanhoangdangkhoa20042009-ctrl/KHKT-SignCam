/**
 * SpeechTutorController - Điều khiển không gian làm việc Luyện phát âm cho người Điếc/Khiếm thính
 * Bao gồm: Bộ so khớp sóng âm Waveform, Khẩu hình Viseme SVG, Giáo trình 29 chữ cái và Phân tích cao độ Pitch
 */

import { SpeechCurriculumManager, SpeechCategories } from '../../domains/speech-tutor/speechCurriculum.js';
import { SpeechPracticeEngine } from '../../domains/speech-tutor/speechPracticeEngine.js';
import { SpeechWaveformChart } from '../render/speechWaveformChart.js';
import { fireCelebrationConfetti } from '../effects/confettiCelebration.js';

export class SpeechTutorController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
    this.speechPracticeEngine = null;
    this.speechWaveformChart = null;
    this.activeSpeechCategory = 'alphabet';
    this.activeSpeechLesson = null;
    this.isSpeechPracticing = false;
    this._speechCatsBound = false;
  }

  initWorkspace() {
    if (!this.speechPracticeEngine) {
      this.speechPracticeEngine = new SpeechPracticeEngine({
        onProgress: (data) => {
          if (this.dom.speechLiveScoreVal) this.dom.speechLiveScoreVal.textContent = `${data.score}%`;
          if (this.dom.speechScoreCircle) {
            this.dom.speechScoreCircle.textContent = `${data.score}%`;
            this.dom.speechScoreCircle.style.borderColor = data.score >= 80 ? 'var(--accent-green)' : (data.score >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)');
            this.dom.speechScoreCircle.style.color = data.score >= 80 ? 'var(--accent-green)' : (data.score >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)');
          }
          if (this.dom.speechScoreFill) {
            this.dom.speechScoreFill.style.width = `${data.score}%`;
          }
          if (this.dom.speechLivePitchHz) {
            this.dom.speechLivePitchHz.textContent = `${data.pitch} Hz`;
          }
          if (this.dom.speechFeedbackMessage) {
            this.dom.speechFeedbackMessage.textContent = data.feedback;
          }

          // Cập nhật biểu đồ sóng âm thời gian thực
          if (this.speechWaveformChart && data.waveformBuffer) {
            this.speechWaveformChart.update(data.waveformBuffer, data.rms);
            if (this.dom.waveformMatchStatus) {
              this.dom.waveformMatchStatus.textContent = data.score >= 80 ? '✓ Sóng âm khớp xuất sắc' : (data.score >= 50 ? 'Đang so khớp sóng âm...' : 'Dải sóng mục tiêu');
              this.dom.waveformMatchStatus.style.color = data.score >= 80 ? 'var(--accent-green)' : (data.score >= 50 ? 'var(--primary-cyan)' : 'var(--text-muted)');
            }
          }
        },
        onSuccess: (lesson, score) => {
          this.app.showToast(`🎉 Xuất sắc! Phát âm chuẩn xác ${score}%: "${lesson.title}"!`);
          fireCelebrationConfetti();
        }
      });
      this.app.speechPracticeEngine = this.speechPracticeEngine;
    }

    if (!this.speechWaveformChart && this.dom.speechWaveformCanvas) {
      this.speechWaveformChart = new SpeechWaveformChart(this.dom.speechWaveformCanvas);
      this.app.speechWaveformChart = this.speechWaveformChart;
    }

    // Category Card switching
    if (this.dom.speechCatCards && !this._speechCatsBound) {
      this._speechCatsBound = true;
      this.dom.speechCatCards.forEach(card => {
        card.addEventListener('click', () => {
          this.dom.speechCatCards.forEach(c => c.classList.remove('active'));
          card.classList.add('active');
          this.activeSpeechCategory = card.dataset.cat;
          this.renderLessons(this.activeSpeechCategory);
        });
      });
    }

    this.renderLessons(this.activeSpeechCategory || 'alphabet');
  }

  renderLessons(category) {
    if (!this.dom.speechLessonChipsList) return;
    const allLessons = SpeechCurriculumManager.getLessons();
    const filtered = allLessons.filter(l => l.category === category);
    const lessonsToDisplay = filtered.length > 0 ? filtered : allLessons;

    if (!this.activeSpeechLesson || !lessonsToDisplay.find(l => l.id === this.activeSpeechLesson.id)) {
      this.activeSpeechLesson = lessonsToDisplay[0];
      this.app.activeSpeechLesson = this.activeSpeechLesson;
    }

    this.dom.speechLessonChipsList.innerHTML = lessonsToDisplay.map(l => `
      <button class="curriculum-chip-btn ${this.activeSpeechLesson?.id === l.id ? 'active' : ''}" data-id="${l.id}">
        ${l.phoneme ? `[${l.phoneme}] ` : ''}${l.title}
      </button>
    `).join('');

    this.dom.speechLessonChipsList.querySelectorAll('.curriculum-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const lesson = allLessons.find(l => l.id === id);
        if (lesson) {
          this.loadLesson(lesson);
          this.renderLessons(category);
        }
      });
    });

    if (this.activeSpeechLesson) {
      this.loadLesson(this.activeSpeechLesson);
    }
  }

  loadLesson(lesson) {
    this.activeSpeechLesson = lesson;
    this.app.activeSpeechLesson = lesson;
    if (this.dom.speechActiveLessonTitle) {
      this.dom.speechActiveLessonTitle.textContent = lesson.title;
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

    // Video & external link - neu khong co youtubeUrl thi an iframe, hien placeholder, khong nap video chet
    const hasSpeechVideo = Boolean(lesson.youtubeUrl);
    if (this.dom.speechYoutubeIframe) {
      if (hasSpeechVideo) {
        this.dom.speechYoutubeIframe.src = lesson.youtubeUrl;
        this.dom.speechYoutubeIframe.style.display = '';
      } else {
        this.dom.speechYoutubeIframe.src = '';
        this.dom.speechYoutubeIframe.style.display = 'none';
      }
    }
    const speechYtPlaceholder = document.getElementById('speechYoutubePlaceholder');
    if (speechYtPlaceholder) speechYtPlaceholder.style.display = hasSpeechVideo ? 'none' : 'flex';
    if (this.dom.speechLinkExternalCourse) {
      this.dom.speechLinkExternalCourse.href = lesson.courseUrl || '#';
    }

    // Render Viseme SVG mouth animation
    this.drawVisemeSvg(lesson.visemeType || 'OPEN_WIDE');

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

  drawVisemeSvg(visemeType) {
    if (!this.dom.speechVisemeSvg) return;
    const svg = this.dom.speechVisemeSvg;
    let mouthPath = '';
    let tongueEl = '';
    let teethEl = '';

    switch (visemeType) {
      case 'OPEN_WIDE':
        mouthPath = '<ellipse cx="120" cy="90" rx="48" ry="42" fill="#7f1d1d" stroke="#f43f5e" stroke-width="6"/>';
        teethEl = '<path d="M 85 68 Q 120 74 155 68 L 155 76 Q 120 82 85 76 Z" fill="#ffffff" opacity="0.95"/>';
        tongueEl = '<ellipse cx="120" cy="115" rx="32" ry="16" fill="#f43f5e"/>';
        break;
      case 'ROUND_O':
        mouthPath = '<ellipse cx="120" cy="90" rx="30" ry="34" fill="#7f1d1d" stroke="#f43f5e" stroke-width="8"/>';
        teethEl = '<ellipse cx="120" cy="90" rx="14" ry="18" fill="#1e1b4b"/>';
        tongueEl = '<circle cx="120" cy="95" r="8" fill="#f43f5e" opacity="0.8"/>';
        break;
      case 'SPREAD_SMILE':
        mouthPath = '<path d="M 60 90 Q 120 60 180 90 Q 120 120 60 90 Z" fill="#7f1d1d" stroke="#f43f5e" stroke-width="6"/>';
        teethEl = '<path d="M 75 87 L 165 87" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>';
        tongueEl = '<ellipse cx="120" cy="94" rx="35" ry="8" fill="#f43f5e"/>';
        break;
      case 'LIP_CLOSED':
        mouthPath = '<path d="M 65 90 Q 120 84 175 90" stroke="#f43f5e" stroke-width="12" stroke-linecap="round" fill="none"/>';
        teethEl = '';
        tongueEl = '';
        break;
      case 'CARTOON_CAT':
        mouthPath = `
          <polygon points="120,68 114,60 126,60" fill="#f43f5e"/>
          <path d="M 120 68 L 120 74" stroke="#f43f5e" stroke-width="2"/>
          <path d="M 85 64 L 60 60 M 85 70 L 55 72 M 155 64 L 180 60 M 155 70 L 185 72" stroke="#94a3b8" stroke-width="2"/>
          <ellipse cx="80" cy="45" rx="10" ry="12" fill="#0f172a"/>
          <circle cx="77" cy="42" r="4" fill="#ffffff"/>
          <ellipse cx="160" cy="45" rx="10" ry="12" fill="#0f172a"/>
          <circle cx="157" cy="42" r="4" fill="#ffffff"/>
          <path d="M 95 76 Q 108 88 120 76 Q 132 88 145 76 Q 120 115 95 76 Z" fill="#e11d48" stroke="#f43f5e" stroke-width="4"/>
        `;
        teethEl = '<path d="M 104 78 L 108 84 L 112 78 M 128 78 L 132 84 L 136 78" stroke="#ffffff" stroke-width="3" fill="#ffffff"/>';
        tongueEl = '<ellipse cx="120" cy="94" rx="16" ry="10" fill="#fb7185"/>';
        break;
      case 'CARTOON_BOUNCE':
        mouthPath = `
          <path d="M 70 45 Q 85 35 100 45" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" fill="none"/>
          <path d="M 140 45 Q 155 35 170 45" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" fill="none"/>
          <ellipse cx="120" cy="92" rx="46" ry="38" fill="#78350f" stroke="#f59e0b" stroke-width="6"/>
          <text x="60" y="30" font-size="20" fill="#f59e0b">♪</text>
          <text x="170" y="32" font-size="24" fill="#8b5cf6">♫</text>
        `;
        teethEl = '<rect x="92" y="68" width="56" height="12" rx="4" fill="#ffffff"/>';
        tongueEl = '<ellipse cx="120" cy="110" rx="30" ry="14" fill="#f43f5e"/>';
        break;
      default:
        mouthPath = '<ellipse cx="120" cy="90" rx="40" ry="26" fill="#7f1d1d" stroke="#f43f5e" stroke-width="6"/>';
        teethEl = '<rect x="95" y="74" width="50" height="8" rx="3" fill="#ffffff"/>';
        tongueEl = '<ellipse cx="120" cy="102" rx="24" ry="12" fill="#f43f5e"/>';
    }

    svg.innerHTML = `
      <g>
        <ellipse cx="120" cy="90" rx="80" ry="65" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2" stroke-dasharray="4 4"/>
        ${mouthPath}
        ${teethEl}
        ${tongueEl}
        <circle cx="120" cy="90" r="54" fill="none" stroke="var(--primary-cyan)" stroke-width="2" opacity="0.3">
          <animate attributeName="r" values="50;62;50" dur="2s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0.4;0.05;0.4" dur="2s" repeatCount="indefinite"/>
        </circle>
      </g>
    `;
  }

  async togglePractice() {
    if (!this.speechPracticeEngine) return;

    if (this.isSpeechPracticing) {
      this.speechPracticeEngine.stop();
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
    if (this.dom.inputYoutubeLink) this.dom.inputYoutubeLink.value = this.activeSpeechLesson.youtubeUrl || '';
    if (this.dom.inputCourseLink) this.dom.inputCourseLink.value = this.activeSpeechLesson.courseUrl || '';
    this.dom.editLinkModal.classList.add('active');
  }

  saveEditModal() {
    if (!this.activeSpeechLesson) return;
    let ytLink = this.dom.inputYoutubeLink.value.trim();
    const courseLink = this.dom.inputCourseLink.value.trim();

    if (ytLink.includes('watch?v=')) {
      const vidId = ytLink.split('watch?v=')[1]?.split('&')[0];
      if (vidId) ytLink = `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=0&rel=0`;
    } else if (ytLink.includes('youtu.be/')) {
      const vidId = ytLink.split('youtu.be/')[1]?.split('?')[0];
      if (vidId) ytLink = `https://www.youtube-nocookie.com/embed/${vidId}?autoplay=0&rel=0`;
    }

    SpeechCurriculumManager.saveCustomLessonLink(this.activeSpeechLesson.id, ytLink, courseLink);
    const all = SpeechCurriculumManager.getLessons();
    this.activeSpeechLesson = all.find(l => l.id === this.activeSpeechLesson.id) || this.activeSpeechLesson;
    this.loadLesson(this.activeSpeechLesson);

    if (this.dom.editLinkModal) this.dom.editLinkModal.classList.remove('active');
    this.app.showToast('✓ Đã cập nhật link bài giảng phát âm thành công!');
  }
}
