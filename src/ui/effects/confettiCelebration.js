/**
 * confettiCelebration
 * Hiệu ứng tương tác pháo hoa hạt giấy (Confetti) tươi vui, trẻ trung
 * Kích hoạt khi người dùng đạt điểm cao VSL (>85%) hoặc hoàn thành bài luyện tập.
 */
import confetti from 'canvas-confetti';

export function fireCelebrationConfetti() {
  try {
    // Bắn đợt 1: Cụm pháo hoa chính giữa tươi sáng
    confetti({
      particleCount: 60,
      spread: 70,
      origin: { y: 0.65 },
      colors: ['#FF5376', '#8B5CF6', '#10B981', '#FBBF24', '#0EA5E9']
    });

    // Bắn đợt 2: Hai bên cánh gà sau 180ms
    setTimeout(() => {
      confetti({
        particleCount: 35,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.7 },
        colors: ['#FF758C', '#FEF08A', '#A7F3D0']
      });
      confetti({
        particleCount: 35,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.7 },
        colors: ['#8B5CF6', '#38BDF8', '#F472B6']
      });
    }, 180);
  } catch (e) {
    console.log('[confettiCelebration] Canvas confetti trigger skipped:', e);
  }
}
