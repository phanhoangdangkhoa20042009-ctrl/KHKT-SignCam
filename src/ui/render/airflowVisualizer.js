/**
 * AirflowVisualizer
 * Bộ kết xuất Đồ họa Khí động học Thị giác (Zero-GC Canvas 2D Particle Visualizer)
 * 
 * Hiển thị luồng hơi thở ảo trực quan theo mã màu sư phạm:
 * - PLOSIVE_BURST: Hạt khí màu hổ phách/cam rực (#F59E0B) nổ tung về phía trước
 * - FRICATIVE_JET: Hạt khí màu lục lam (#06B6D4) phun thẳng thành tia hẹp áp lực cao
 * - NASAL_FLOW: Hạt khí màu tím pastel (#A855F7) tỏa nhẹ từ hai cánh mũi
 * - VOCALIC_PLUME: Hạt khí màu xanh ngọc (#10B981) tỏa rộng hình nón êm ái
 */

import { AirflowRegime } from '../../speechTutor/airflowSimulator.js';

const REGIME_COLORS = {
  [AirflowRegime.PLOSIVE_BURST]: { r: 245, g: 158, b: 11, baseRadius: 6.5 },
  [AirflowRegime.FRICATIVE_JET]: { r: 6, g: 182, b: 212, baseRadius: 4.5 },
  [AirflowRegime.NASAL_FLOW]:    { r: 168, g: 85, b: 247, baseRadius: 5.0 },
  [AirflowRegime.VOCALIC_PLUME]: { r: 16, g: 185, b: 129, baseRadius: 5.5 },
  [AirflowRegime.IDLE]:          { r: 156, g: 163, b: 175, baseRadius: 3.0 }
};

export class AirflowVisualizer {
  constructor(canvasElement = null) {
    this.canvas = canvasElement;
    this.ctx = canvasElement && typeof canvasElement.getContext === 'function' 
      ? canvasElement.getContext('2d') 
      : null;
  }

  setCanvas(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement && typeof canvasElement.getContext === 'function' 
      ? canvasElement.getContext('2d') 
      : null;
  }

  /**
   * Kết xuất các hạt khí động học lên Canvas 2D
   * Hoàn toàn không cấp phát object (Zero-GC Render Path)
   * @param {AirflowSimulator} simulator 
   */
  render(simulator) {
    if (!this.ctx || !this.canvas || !simulator) return;

    const width = this.canvas.width;
    const height = this.canvas.height;
    if (width === 0 || height === 0) return;

    const particles = simulator.particles;
    const count = simulator.activeParticleCount;
    if (count === 0) return;

    const config = REGIME_COLORS[simulator.currentRegime] || REGIME_COLORS[AirflowRegime.IDLE];
    const { r, g, b, baseRadius } = config;

    this.ctx.save();

    for (let i = 0; i < count; i++) {
      const idx = i * 6; // STRIDE = 6
      const px = particles[idx] * width;
      const py = particles[idx + 1] * height;
      const life = particles[idx + 4];
      const maxLife = particles[idx + 5] || 1;

      // Độ mờ alpha giảm dần theo thời gian sống
      const alpha = Math.max(0, Math.min(1.0, life / maxLife));
      const radius = baseRadius * (0.5 + 0.5 * alpha);

      this.ctx.beginPath();
      this.ctx.arc(px, py, radius, 0, Math.PI * 2);
      this.ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
      this.ctx.fill();
    }

    this.ctx.restore();
  }

  /**
   * Xóa sạch canvas
   */
  clear() {
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}
