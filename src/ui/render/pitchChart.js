/**
 * Pitch & Formant Visualizer Chart
 * Hiển thị thời gian thực tần số giọng nói (Hz) so với dải tần số mục tiêu của nguyên âm
 */

import { VIETNAMESE_TONES } from '../../speechTutor/pitchScorer.js';

export class PitchChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.history = new Array(50).fill(0);
    this.minHz = 80;
    this.maxHz = 400;
  }

  update(currentPitch, targetRange = [160, 240]) {
    this.history.push(currentPitch > 0 ? currentPitch : 0);
    if (this.history.length > 50) this.history.shift();

    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);

    const hzToY = (hz) => {
      const clamped = Math.max(this.minHz, Math.min(this.maxHz, hz));
      return h - ((clamped - this.minHz) / (this.maxHz - this.minHz)) * (h - 10) - 5;
    };

    // 1. Vẽ dải mục tiêu (Target Pitch Band)
    const yTop = hzToY(targetRange[1]);
    const yBottom = hzToY(targetRange[0]);
    ctx.fillStyle = 'rgba(78, 222, 163, 0.15)';
    ctx.fillRect(0, yTop, w, yBottom - yTop);
    ctx.strokeStyle = 'rgba(78, 222, 163, 0.4)';
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(0, yTop, w, yBottom - yTop);
    ctx.setLineDash([]);

    // 2. Nhãn dải tần số mục tiêu
    ctx.font = '10px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = '#4edea3';
    ctx.fillText(`Mục tiêu: ${targetRange[0]}-${targetRange[1]} Hz`, 8, yTop + 14);

    // 3. Vẽ đường tần số thực tế
    ctx.beginPath();
    const step = w / (this.history.length - 1);
    let hasPoints = false;

    for (let i = 0; i < this.history.length; i++) {
      const pitch = this.history[i];
      if (pitch > 0) {
        const x = i * step;
        const y = hzToY(pitch);
        if (!hasPoints) {
          ctx.moveTo(x, y);
          hasPoints = true;
        } else {
          ctx.lineTo(x, y);
        }
      } else {
        hasPoints = false;
      }
    }

    const inRange = currentPitch >= targetRange[0] && currentPitch <= targetRange[1];
    ctx.strokeStyle = inRange ? '#22D3EE' : '#ff7b72';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 4. Nhãn tần số hiện tại
    if (currentPitch > 0) {
      ctx.fillStyle = inRange ? '#22D3EE' : '#ff7b72';
      ctx.font = 'bold 12px "Be Vietnam Pro", sans-serif';
      ctx.fillText(`${currentPitch} Hz ${inRange ? '✓ Khớp' : ''}`, w - 75, 18);
    }
  }

  /**
   * Vẽ đường cong mẫu 6 thanh điệu tiếng Việt và so sánh với cao độ người dùng (Ý tưởng 22)
   * @param {string} targetToneKey - 'ngang' | 'huyen' | 'sac' | 'hoi' | 'nga' | 'nang'
   * @param {number} baseHz - Tần số cơ sở của người nói
   * @param {Object|null} toneEvaluation - Kết quả từ ToneScorer.scoreToneTrajectory
   */
  renderToneGuide(targetToneKey = 'sac', baseHz = 180, toneEvaluation = null) {
    if (!this.ctx || !this.canvas) return;
    const tone = VIETNAMESE_TONES[targetToneKey] || VIETNAMESE_TONES.ngang;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    const hzToY = (hz) => {
      const clamped = Math.max(this.minHz, Math.min(this.maxHz, hz));
      return h - ((clamped - this.minHz) / (this.maxHz - this.minHz)) * (h - 10) - 5;
    };

    // Vẽ đường cong mẫu màu xanh lá cây
    ctx.save();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    const K = tone.contour.length;
    for (let k = 0; k < K; k++) {
      const targetHz = tone.contour[k] * baseHz;
      const x = (k / (K - 1)) * (w - 20) + 10;
      const y = hzToY(targetHz);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Nhãn thanh điệu mẫu
    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(`Mẫu: ${tone.name} (${tone.example})`, 10, 22);

    if (toneEvaluation && toneEvaluation.score !== undefined) {
      ctx.fillStyle = toneEvaluation.score >= 80 ? '#22D3EE' : (toneEvaluation.score >= 60 ? '#F59E0B' : '#EF4444');
      ctx.fillText(`Điểm: ${toneEvaluation.score}% - ${toneEvaluation.status}`, w - 160, 22);
    }
    ctx.restore();
  }
}
