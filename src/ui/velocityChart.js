/**
 * Velocity Chart: Biểu đồ thời gian thực trực quan hóa Năng lượng động học (Kinematic Energy)
 * Hiển thị rõ các ngưỡng Start/Stop và giúp người dùng nhìn thấy rõ
 * sự khác biệt khi làm động tác nhanh, chậm, hoặc đang ở tư thế nghỉ.
 */

export class VelocityChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.history = new Array(80).fill(0);
    this.startThreshold = 0.022;
    this.stopThreshold = 0.009;
    this.currentState = 'IDLE';
    this.currentEnergy = 0;
  }

  setThresholds(start, stop) {
    this.startThreshold = start;
    this.stopThreshold = stop;
  }

  update(energy, state) {
    this.currentEnergy = energy;
    this.currentState = state;
    this.history.push(energy);
    this.history.shift();
    this.render();
  }

  render() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);

    // Nền tối mờ
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillRect(0, 0, w, h);

    const maxScale = 0.08; // Thang đo tối đa của năng lượng

    // 1. Vẽ vạch ngưỡng bắt đầu (Vàng cam)
    const yStart = h - (this.startThreshold / maxScale) * h;
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, yStart);
    ctx.lineTo(w, yStart);
    ctx.stroke();

    // 2. Vẽ vạch ngưỡng kết thúc (Xanh lam)
    const yStop = h - (this.stopThreshold / maxScale) * h;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(0, yStop);
    ctx.lineTo(w, yStop);
    ctx.stroke();
    ctx.restore();

    // 3. Vẽ đường cong năng lượng
    const stepX = w / (this.history.length - 1);
    ctx.beginPath();
    for (let i = 0; i < this.history.length; i++) {
      const val = Math.min(maxScale, this.history[i]);
      const y = h - (val / maxScale) * h;
      const x = i * stepX;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    // Gradient phủ dưới đường cong
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (this.currentState === 'GESTURING') {
      grad.addColorStop(0, 'rgba(0, 242, 254, 0.55)');
      grad.addColorStop(1, 'rgba(0, 242, 254, 0.05)');
      ctx.strokeStyle = '#00f2fe';
      ctx.lineWidth = 2.5;
    } else {
      grad.addColorStop(0, 'rgba(56, 239, 125, 0.35)');
      grad.addColorStop(1, 'rgba(56, 239, 125, 0.02)');
      ctx.strokeStyle = '#38ef7d';
      ctx.lineWidth = 1.8;
    }

    ctx.stroke();

    // Fill đáy biểu đồ
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 4. Chú thích trạng thái góc biểu đồ
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillStyle = this.currentState === 'GESTURING' ? '#00f2fe' : '#94a3b8';
    const stateLabel = this.currentState === 'GESTURING'
      ? '● ĐANG NHẬN DIỆN CỬ ĐỘNG'
      : (this.currentState === 'COOLDOWN' ? '✓ ĐÃ PHÂN TÍCH' : '○ ĐỢI CỬ CHỈ');
    ctx.fillText(stateLabel, 10, 16);

    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`Năng lượng: ${(this.currentEnergy * 100).toFixed(1)}%`, w - 105, 16);
  }
}
