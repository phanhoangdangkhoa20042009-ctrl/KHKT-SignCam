/**
 * SpeechWaveformChart
 * Biểu đồ sóng âm thanh trực quan hóa thời gian thực hỗ trợ người khiếm thính/câm tập nói
 * So sánh dải sóng âm chuẩn mẫu (Target Waveform) với dải sóng phát âm thực tế của học viên (User Live Waveform).
 */

export class SpeechWaveformChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.historySize = 120;
    this.userWaveBuffer = new Array(this.historySize).fill(0);
    this.targetWaveEnvelope = this._generateDefaultEnvelope('ba');
    this.similarityScore = 0;
    this.animPhase = 0;
  }

  resize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /**
   * Tạo phong bì sóng âm tham chiếu mẫu dựa theo âm tiết tiếng Việt
   */
  _generateDefaultEnvelope(word = 'a') {
    const env = new Array(this.historySize).fill(0);
    const mid = Math.floor(this.historySize * 0.45);
    const width = Math.floor(this.historySize * 0.35);

    for (let i = 0; i < this.historySize; i++) {
      const dist = Math.abs(i - mid);
      if (dist < width) {
        // Hàm Gaussian Envelope mô phỏng âm tiết chuẩn
        const normalized = 1 - dist / width;
        const envelope = Math.sin((normalized * Math.PI) / 2);
        // Thêm hài âm nhẹ
        const harmonic = 0.15 * Math.sin((i / 4) * Math.PI);
        env[i] = Math.max(0, Math.min(1, envelope * 0.85 + harmonic));
      }
    }
    return env;
  }

  /**
   * Thiết lập bài phát âm mục tiêu
   */
  setTargetLesson(lessonId = 'a') {
    this.targetWaveEnvelope = this._generateDefaultEnvelope(lessonId);
    this.userWaveBuffer.fill(0);
    this.similarityScore = 0;
  }

  /**
   * Cập nhật khung hình dữ liệu âm thanh từ Microphone (TimeDomainData hoặc biên độ)
   * @param {Uint8Array|Float32Array|number} audioInput
   * @param {number} currentRms
   */
  update(audioInput, currentRms = 0) {
    this.animPhase = (this.animPhase + 0.1) % (Math.PI * 2);

    // Tính biên độ tức thời
    let amp = currentRms;
    if (audioInput && audioInput.length) {
      let sum = 0;
      for (let i = 0; i < audioInput.length; i += 4) {
        const val = typeof audioInput[0] === 'number' && audioInput[0] > 1 ? (audioInput[i] - 128) / 128 : audioInput[i];
        sum += val * val;
      }
      amp = Math.min(1, Math.sqrt(sum / (audioInput.length / 4)) * 3.5);
    }

    this.userWaveBuffer.push(amp);
    if (this.userWaveBuffer.length > this.historySize) {
      this.userWaveBuffer.shift();
    }

    // Tính điểm tương quan sóng âm (Cosine Similarity / Cross correlation)
    let dot = 0, normUser = 0, normTarget = 0;
    for (let i = 0; i < this.historySize; i++) {
      const u = this.userWaveBuffer[i];
      const t = this.targetWaveEnvelope[i];
      dot += u * t;
      normUser += u * u;
      normTarget += t * t;
    }

    if (normUser > 0.05 && normTarget > 0) {
      const cosine = dot / (Math.sqrt(normUser) * Math.sqrt(normTarget));
      this.similarityScore = Math.min(100, Math.round(Math.max(0, cosine) * 100));
    } else {
      this.similarityScore = 0;
    }

    this.render();
  }

  render() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    const centerY = h * 0.52;

    ctx.clearRect(0, 0, w, h);

    // 1. Nền lưới âm học (Acoustic Grid)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, centerY);
    ctx.lineTo(w, centerY);
    ctx.moveTo(0, centerY - h * 0.35);
    ctx.lineTo(w, centerY - h * 0.35);
    ctx.moveTo(0, centerY + h * 0.35);
    ctx.lineTo(w, centerY + h * 0.35);
    ctx.stroke();
    ctx.restore();

    const stepX = w / (this.historySize - 1);
    const maxWaveHeight = h * 0.42;

    // 2. VẼ DẢI SÓNG ÂM CHUẨN MẪU (TARGET REFERENCE WAVEFORM - MINT GREEN)
    ctx.save();
    ctx.beginPath();
    // Nửa trên
    for (let i = 0; i < this.historySize; i++) {
      const x = i * stepX;
      const y = centerY - this.targetWaveEnvelope[i] * maxWaveHeight;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // Nửa dưới đối xứng
    for (let i = this.historySize - 1; i >= 0; i--) {
      const x = i * stepX;
      const y = centerY + this.targetWaveEnvelope[i] * maxWaveHeight;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 3. VẼ DẢI SÓNG ÂM THỰC TẾ HỌC VIÊN (LIVE VOCAL WAVEFORM - NEON CYAN)
    ctx.save();
    ctx.beginPath();
    // Nửa trên với hiệu ứng gợn sóng hài
    for (let i = 0; i < this.historySize; i++) {
      const x = i * stepX;
      const waveVal = this.userWaveBuffer[i];
      const ripple = waveVal > 0.05 ? Math.sin(this.animPhase + i * 0.35) * 4 : 0;
      const y = centerY - (waveVal * maxWaveHeight + ripple);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // Nửa dưới đối xứng
    for (let i = this.historySize - 1; i >= 0; i--) {
      const x = i * stepX;
      const waveVal = this.userWaveBuffer[i];
      const ripple = waveVal > 0.05 ? Math.sin(this.animPhase + i * 0.35) * 4 : 0;
      const y = centerY + (waveVal * maxWaveHeight + ripple);
      ctx.lineTo(x, y);
    }
    ctx.closePath();

    const isGood = this.similarityScore >= 75;
    const waveColor = isGood ? '#22C55E' : '#22D3EE';
    const waveFill = isGood ? 'rgba(34, 197, 94, 0.28)' : 'rgba(34, 211, 238, 0.24)';

    ctx.fillStyle = waveFill;
    ctx.shadowColor = waveColor;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.strokeStyle = waveColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // 4. CHỈ SỐ HUD & HUY HIỆU TƯƠNG ĐỒNG SÓNG ÂM
    ctx.save();
    ctx.font = 'bold 11px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = '#10B981';
    ctx.fillText('--- SÓNG ÂM CHUẨN MẪU', 12, 18);

    ctx.fillStyle = waveColor;
    ctx.fillText('— SÓNG PHÁT ÂM CỦA BẠN', 12, 34);

    // Điểm % khớp dạng sóng
    const scoreText = `Độ khớp sóng âm: ${this.similarityScore}%`;
    ctx.font = 'bold 13px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = isGood ? '#22C55E' : (this.similarityScore >= 45 ? '#F59E0B' : '#94A3B8');
    ctx.fillText(scoreText, w - 185, 20);

    // Khuyên nhủ học viên
    let advice = '⏳ Hãy phát âm to theo khẩu hình mẫu';
    if (this.similarityScore >= 80) {
      advice = '✓ SÓNG ÂM RẤT CHUẨN! Tròn vành rõ chữ';
    } else if (this.similarityScore >= 50) {
      advice = '⚠️ Sóng âm đang hình thành, hãy phát âm dài hơi hơn';
    }
    ctx.font = '10px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = isGood ? '#86EFAC' : '#CBD5E1';
    ctx.fillText(advice, w - 240, 36);

    ctx.restore();
  }
}
