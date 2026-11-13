/**
 * StudioRecordingController - Điều khiển phòng thu & ghi mẫu cử chỉ Dataset Studio
 * Hỗ trợ thu thập dữ liệu MediaPipe, resample chuẩn 35 timesteps x 162 dims và tăng cường Data Augmentation
 */

import { UserModes } from '../../core/config/modes.js';
import { resampleSequence } from '../../domains/sign-recognition/resampler.js';

export class StudioRecordingController {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
    this.isStudioRecording = false;
    this.studioBuffer = [];
    this.studioTimestamps = [];
    this.studioCountdownTimer = null;
    this.studioRecordTimer = null;
  }

  openStudioModal() {
    const isObs = this.app.currentMode === UserModes.OBSERVER;
    const store = isObs ? this.app.obsDatasetStore : this.app.povDatasetStore;
    const modeKey = isObs ? 'dataset_observer' : 'dataset_pov';

    if (this.dom.studioModeBadge) {
      this.dom.studioModeBadge.textContent = `Chế độ: ${modeKey}`;
    }
    if (this.dom.studioSampleCount && store) {
      this.dom.studioSampleCount.textContent = `Tổng số mẫu: ${store.getSamples().length}`;
    }
    if (this.dom.studioCountdown) {
      this.dom.studioCountdown.textContent = 'Sẵn sàng ghi hình';
      this.dom.studioCountdown.style.color = 'var(--primary-cyan)';
    }
    if (this.dom.studioProgressFill) {
      this.dom.studioProgressFill.style.width = '0%';
    }
    if (this.dom.studioStatusMessage) {
      this.dom.studioStatusMessage.textContent = 'Nhấn nút bên dưới để đếm ngược 3 giây và thực hiện cử chỉ trong 2.5 giây.';
    }
    if (this.dom.btnStartStudioRecord) {
      this.dom.btnStartStudioRecord.disabled = false;
      this.dom.btnStartStudioRecord.textContent = 'Bắt đầu Ghi (3s)';
    }
    if (this.dom.studioModal) {
      this.dom.studioModal.classList.add('active');
    }
  }

  closeStudioModal() {
    this.stopStudioRecording(true);
    if (this.dom.studioModal) {
      this.dom.studioModal.classList.remove('active');
    }
  }

  startStudioRecording() {
    const vi = this.dom.studioPhraseVi ? this.dom.studioPhraseVi.value.trim() : '';
    if (!vi) {
      this.app.showToast('Vui lòng nhập tên cử chỉ (Tiếng Việt) trước khi ghi!');
      if (this.dom.studioPhraseVi) this.dom.studioPhraseVi.focus();
      return;
    }

    if (!this.app.cameraMgr || !this.app.cameraMgr.isStreaming) {
      this.app.showToast('Vui lòng bật camera trước khi ghi hình cử chỉ!');
      return;
    }

    this.stopStudioRecording(false);

    if (this.dom.btnStartStudioRecord) {
      this.dom.btnStartStudioRecord.disabled = true;
    }

    let countdown = 3;
    if (this.dom.studioCountdown) {
      this.dom.studioCountdown.textContent = `Bắt đầu sau ${countdown}...`;
      this.dom.studioCountdown.style.color = '#F59E0B';
    }
    if (this.dom.studioStatusMessage) {
      this.dom.studioStatusMessage.textContent = 'Chuẩn bị tư thế tay trước ống kính camera...';
    }
    if (this.dom.studioProgressFill) {
      this.dom.studioProgressFill.style.width = '0%';
    }

    this.studioCountdownTimer = setInterval(() => {
      countdown -= 1;
      if (countdown > 0) {
        if (this.dom.studioCountdown) {
          this.dom.studioCountdown.textContent = `Bắt đầu sau ${countdown}...`;
        }
      } else {
        clearInterval(this.studioCountdownTimer);
        this.studioCountdownTimer = null;
        this.beginStudioCapture(vi);
      }
    }, 1000);
  }

  beginStudioCapture(phraseVi) {
    this.studioBuffer = [];
    if (this.app.studioRingBuffer) this.app.studioRingBuffer.clear();
    this.studioTimestamps = [];
    this.isStudioRecording = true;
    this.app.isStudioRecording = true;

    if (this.dom.studioCountdown) {
      this.dom.studioCountdown.textContent = '● ĐANG GHI HÌNH...';
      this.dom.studioCountdown.style.color = '#EF4444';
    }
    if (this.dom.studioStatusMessage) {
      this.dom.studioStatusMessage.textContent = 'Thực hiện cử chỉ chuẩn xác và dứt khoát...';
    }

    const durationMs = 2500;
    const startTime = performance.now();

    const progressInterval = setInterval(() => {
      const elapsed = performance.now() - startTime;
      const progress = Math.min(100, (elapsed / durationMs) * 100);
      if (this.dom.studioProgressFill) {
        this.dom.studioProgressFill.style.width = `${progress}%`;
      }
    }, 50);

    this.studioRecordTimer = setTimeout(() => {
      clearInterval(progressInterval);
      this.studioRecordTimer = null;
      this.finishStudioRecording(phraseVi);
    }, durationMs);
  }

  finishStudioRecording(phraseVi) {
    this.isStudioRecording = false;
    this.app.isStudioRecording = false;

    // Lấy buffer ghi hình từ app nếu có
    const buffer = (this.app.studioBuffer && this.app.studioBuffer.length > 0) ? this.app.studioBuffer : this.studioBuffer;
    const timestamps = (this.app.studioTimestamps && this.app.studioTimestamps.length > 0) ? this.app.studioTimestamps : this.studioTimestamps;

    if (buffer.length < 10) {
      if (this.dom.studioCountdown) {
        this.dom.studioCountdown.textContent = 'MẪU QUÁ NGẮN!';
        this.dom.studioCountdown.style.color = '#EF4444';
      }
      if (this.dom.studioStatusMessage) {
        this.dom.studioStatusMessage.textContent = 'Không bắt đủ số khung hình (bàn tay nằm ngoài camera). Vui lòng thử lại!';
      }
      if (this.dom.btnStartStudioRecord) {
        this.dom.btnStartStudioRecord.disabled = false;
        this.dom.btnStartStudioRecord.textContent = 'Thử lại';
      }
      this.app.showToast('Không bắt đủ cử chỉ tay, vui lòng thử lại.');
      return;
    }

    try {
      const resampled = resampleSequence(buffer, timestamps, 35);
      const isObs = this.app.currentMode === UserModes.OBSERVER;
      const store = isObs ? this.app.obsDatasetStore : this.app.povDatasetStore;

      const slug = phraseVi.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .replace(/[^a-z0-9]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '') || (`sign_${Date.now()}`);

      const phraseEn = this.dom.studioPhraseEn?.value?.trim() || phraseVi;

      store.addSampleWithAugmentation(slug, phraseVi, resampled, {
        spokenVi: phraseVi,
        spokenEn: phraseEn
      });

      if (this.app.povPipeline) this.app.povPipeline.refresh();
      if (this.app.observerPipeline) this.app.observerPipeline.refresh();

      if (this.dom.studioSampleCount) {
        this.dom.studioSampleCount.textContent = `Tổng số mẫu: ${store.getSamples().length}`;
      }
      if (this.dom.studioCountdown) {
        this.dom.studioCountdown.textContent = '✓ GHI THÀNH CÔNG!';
        this.dom.studioCountdown.style.color = '#22C55E';
      }
      if (this.dom.studioStatusMessage) {
        this.dom.studioStatusMessage.textContent = `Đã bổ sung và tăng cường dữ liệu cử chỉ "${phraseVi}" thành công.`;
      }
      if (this.dom.btnStartStudioRecord) {
        this.dom.btnStartStudioRecord.disabled = false;
        this.dom.btnStartStudioRecord.textContent = 'Ghi mẫu tiếp theo';
      }
      this.app.showToast(`✓ Đã lưu mẫu cử chỉ "${phraseVi}" (+4 mẫu tăng cường Data Augmentation)!`);
    } catch (err) {
      console.error('Lỗi lưu mẫu studio:', err);
      this.app.showToast('Lỗi khi xử lý lưu mẫu cử chỉ.');
      if (this.dom.btnStartStudioRecord) {
        this.dom.btnStartStudioRecord.disabled = false;
      }
    }
  }

  stopStudioRecording(canceled = true) {
    if (this.studioCountdownTimer) {
      clearInterval(this.studioCountdownTimer);
      this.studioCountdownTimer = null;
    }
    if (this.studioRecordTimer) {
      clearTimeout(this.studioRecordTimer);
      this.studioRecordTimer = null;
    }
    this.isStudioRecording = false;
    this.app.isStudioRecording = false;
    this.studioBuffer = [];
    this.studioTimestamps = [];
    this.app.studioBuffer = [];
    this.app.studioTimestamps = [];
    if (canceled && this.dom.btnStartStudioRecord) {
      this.dom.btnStartStudioRecord.disabled = false;
      this.dom.btnStartStudioRecord.textContent = 'Bắt đầu Ghi (3s)';
    }
  }
}
