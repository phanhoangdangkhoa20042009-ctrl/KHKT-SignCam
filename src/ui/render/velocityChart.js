/**
 * Velocity Chart: Biểu đồ dạng sóng năng lượng động học (Kinetic Energy Waveform)
 * Hiển thị real-time nhịp độ cử chỉ và ngưỡng kích hoạt start/stop
 */

export class VelocityChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.history = new Array(70).fill(0);
    this.maxVal = 0.045;
  }

  update(energy, state) {
    this.history.push(energy);
    if (this.history.length > 70) this.history.shift();

    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);

    // Vẽ nền lưới tinh tế
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    // Vẽ sóng năng lượng
    ctx.beginPath();
    const step = w / (this.history.length - 1);

    for (let i = 0; i < this.history.length; i++) {
      const val = Math.min(this.maxVal, this.history[i]);
      const normY = h - (val / this.maxVal) * (h - 6) - 3;
      const x = i * step;

      if (i === 0) {
        ctx.moveTo(x, normY);
      } else {
        ctx.lineTo(x, normY);
      }
    }

    const strokeColor = state === 'GESTURING' ? '#22D3EE' : 'rgba(139, 92, 246, 0.6)';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Đổ bóng vùng dưới sóng
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, state === 'GESTURING' ? 'rgba(34, 211, 238, 0.25)' : 'rgba(139, 92, 246, 0.15)');
    grad.addColorStop(1, 'rgba(7, 11, 20, 0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }
}
