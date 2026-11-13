import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HapticFeedback, HAPTIC_PATTERNS } from '@/blind/hapticFeedback.js';
import { SpatialSonarRadar } from '@/blind/spatialSonarRadar.js';
import { ObstacleAvoidanceSystem } from '@/modules/blind-assist/avoidance/ObstacleAvoidanceSystem.js';
import { ToneScorer, VIETNAMESE_TONES } from '@/speechTutor/pitchScorer.js';
import { spectralSubtraction, applyNoiseGate } from '@/audio/dsp.js';
import { VslQuizEngine } from '@/learning/vslQuizEngine.js';
import { PitchChart } from '@/ui/render/pitchChart.js';

describe('1. Haptic Sequences (Ý tưởng 23)', () => {
  it('định nghĩa chính xác 4 mẫu nhịp rung mới theo đặc tả', () => {
    expect(HAPTIC_PATTERNS.wordRecognized).toEqual([45]);
    expect(HAPTIC_PATTERNS.sentenceComplete).toEqual([45, 60, 45]);
    expect(HAPTIC_PATTERNS.boundaryWarning).toEqual([160, 50, 160]);
    expect(HAPTIC_PATTERNS.collisionDanger).toEqual([300, 100, 300]);
  });

  it('các helper trigger hoạt động không gây lỗi', () => {
    expect(HapticFeedback.triggerWordRecognized()).toBeDefined();
    expect(HapticFeedback.triggerSentenceComplete()).toBeDefined();
    expect(HapticFeedback.triggerBoundaryWarning()).toBeDefined();
    expect(HapticFeedback.triggerCollisionDanger()).toBeDefined();
  });
});

describe('2. Spatial Audio Sonar Radar 3D (Ý tưởng 21)', () => {
  let radar;
  beforeEach(() => {
    radar = new SpatialSonarRadar();
  });

  it('tính toán vị trí không gian 3D và góc stereo chính xác theo khoảng cách và tọa độ X', () => {
    // Vật thể lệch phải: centerX = 0.8, distance = 2.0m
    const posRight = radar.computeSpatialParameters(0.8, 2.0);
    expect(posRight.pan).toBeGreaterThan(0.4);
    expect(posRight.positionX).toBeCloseTo((0.8 - 0.5) * 4.5, 2);
    expect(posRight.positionZ).toBeLessThan(0); // Âm theo chiều sâu camera Web Audio

    // Vật thể lệch trái: centerX = 0.2, distance = 1.0m
    const posLeft = radar.computeSpatialParameters(0.2, 1.0);
    expect(posLeft.pan).toBeLessThan(-0.4);
    expect(posLeft.positionX).toBeCloseTo((0.2 - 0.5) * 4.5, 2);
  });

  it('chu kỳ xung Sonar dồn dập hơn khi khoảng cách tiến lại gần', () => {
    // 3.5 mét: xung thưa (~1200ms - 1500ms)
    const intervalFar = radar.computePulseInterval(3.5);
    // 0.4 mét: xung rất dồn dập (< 300ms)
    const intervalClose = radar.computePulseInterval(0.4);

    expect(intervalClose).toBeLessThan(intervalFar);
    expect(intervalClose).toBeLessThanOrEqual(300);
    expect(intervalFar).toBeGreaterThanOrEqual(1000);
  });

  it('dừng radar khi đối tượng mục tiêu null', () => {
    radar.start();
    expect(radar.isActive).toBe(true);
    radar.updateTarget(null);
    expect(radar.isActive).toBe(false);
  });
});

describe('3. Monocular Proximity & Time-To-Collision TTC (Ý tưởng 24)', () => {
  it('tính toán chính xác TTC khi vật thể lao tới nhanh và phát cảnh báo nguy cấp', () => {
    const avoidance = new ObstacleAvoidanceSystem({ audioSpeechEnabled: false });

    // Khung hình t = 0ms: Vật cản người ở xa, diện tích nhỏ
    const detT0 = [
      { label: 'person', vietnameseName: 'Người đi bộ', icon: '🚶', categoryType: 'human', score: 90, box: { x: 0.4, y: 0.3, w: 0.2, h: 0.4, centerX: 0.5, centerY: 0.5 } }
    ];
    avoidance.evaluateObstacles(detT0, 640, 480, 1000);

    // Khung hình t = 300ms: Bounding box nở to gấp đôi (người lao tới rất nhanh)
    const detT1 = [
      { label: 'person', vietnameseName: 'Người đi bộ', icon: '🚶', categoryType: 'human', score: 95, box: { x: 0.2, y: 0.1, w: 0.6, h: 0.8, centerX: 0.5, centerY: 0.5 } }
    ];
    const res1 = avoidance.evaluateObstacles(detT1, 640, 480, 1300);

    expect(res1.primaryThreat).toBeDefined();
    expect(res1.primaryThreat.ttcSeconds).toBeDefined();
    expect(res1.primaryThreat.ttcSeconds).toBeLessThan(1.5);
    expect(res1.safetyStatus).toBe('DANGER');
    expect(res1.recommendedAction).toContain('lao tới');
  });

  it('không phát cảnh báo DANGER khi vật cản đứng yên hoặc lùi ra xa (deltaArea <= 0)', () => {
    const avoidance = new ObstacleAvoidanceSystem({ audioSpeechEnabled: false });

    // Khung hình t = 0ms: Vật cản ở gần
    const detT0 = [
      { label: 'chair', vietnameseName: 'Ghế ngồi', icon: '🪑', categoryType: 'furniture', score: 90, box: { x: 0.2, y: 0.1, w: 0.6, h: 0.8, centerX: 0.5, centerY: 0.5 } }
    ];
    avoidance.evaluateObstacles(detT0, 640, 480, 1000);

    // Khung hình t = 300ms: Bounding box nhỏ lại (vật thể lùi ra xa)
    const detT1 = [
      { label: 'chair', vietnameseName: 'Ghế ngồi', icon: '🪑', categoryType: 'furniture', score: 90, box: { x: 0.3, y: 0.2, w: 0.3, h: 0.4, centerX: 0.5, centerY: 0.5 } }
    ];
    const res = avoidance.evaluateObstacles(detT1, 640, 480, 1300);

    expect(res.safetyStatus).not.toBe('DANGER');
    if (res.primaryThreat) {
      expect(res.primaryThreat.isImminentCollision).toBe(false);
      expect(res.primaryThreat.ttcSeconds).toBeNull();
    }
  });
});

describe('4. YIN Pitch Visualizer & 6 Vietnamese Tones (Ý tưởng 22)', () => {
  it('định nghĩa đầy đủ cấu trúc quỹ đạo 6 thanh điệu tiếng Việt', () => {
    expect(VIETNAMESE_TONES.ngang).toBeDefined();
    expect(VIETNAMESE_TONES.huyen).toBeDefined();
    expect(VIETNAMESE_TONES.sac).toBeDefined();
    expect(VIETNAMESE_TONES.hoi).toBeDefined();
    expect(VIETNAMESE_TONES.nga).toBeDefined();
    expect(VIETNAMESE_TONES.nang).toBeDefined();
  });

  it('chấm điểm quỹ đạo thanh Sắc (Rising) đạt điểm cao khi cao độ tăng dần chuẩn', () => {
    // Quỹ đạo tăng từ 180Hz lên 245Hz
    const pitchCurve = [180, 185, 195, 210, 225, 240, 245];
    const result = ToneScorer.scoreToneTrajectory(pitchCurve, 'sac', 180);

    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.status).toBe('excellent');
    expect(result.toneName).toBe('Thanh Sắc');
  });

  it('phát hiện đúng khi phát âm sai thanh điệu (lệch sang thanh Huyền)', () => {
    // Quỹ đạo giảm từ 180Hz xuống 140Hz nhưng yêu cầu thanh Sắc
    const fallingCurve = [180, 175, 168, 160, 150, 142];
    const result = ToneScorer.scoreToneTrajectory(fallingCurve, 'sac', 180);

    expect(result.score).toBeLessThan(60);
    expect(result.advice).toContain('cao độ');
  });

  it('trả về status no_voice và score 0 khi chuỗi cao độ không đủ mẫu (validPitches < 3)', () => {
    const result = ToneScorer.scoreToneTrajectory([180, 185], 'sac', 180);
    expect(result.score).toBe(0);
    expect(result.status).toBe('no_voice');
  });

  it('chấm điểm thanh Ngang (Flat) đạt điểm cao khi cao độ ổn định không đổi', () => {
    const flatCurve = [180, 180, 181, 179, 180, 180];
    const result = ToneScorer.scoreToneTrajectory(flatCurve, 'ngang', 180);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.status).toBe('excellent');
  });

  it('PitchChart renderToneGuide vẽ đường cong mẫu 6 thanh điệu không gây lỗi', () => {
    const mockCtx = {
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fillText: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      setLineDash: vi.fn()
    };
    const mockCanvas = { getContext: () => mockCtx, width: 300, height: 150 };
    const chart = new PitchChart(mockCanvas);

    expect(() => {
      chart.renderToneGuide('sac', 180, { score: 92, status: 'excellent' });
    }).not.toThrow();

    expect(mockCtx.stroke).toHaveBeenCalled();
    expect(mockCtx.fillText).toHaveBeenCalledWith(expect.stringContaining('Thanh Sắc'), 10, 22);
  });
});

describe('5. Audio DSP Noise Gate & Spectral Subtraction (Ý tưởng 26)', () => {
  it('thuật toán trừ phổ triệt tiêu nền nhiễu hiệu quả', () => {
    // Giả lập phổ raw gồm tín hiệu + tạp âm quạt máy
    const rawSpectrum = new Float32Array([1.0, 1.2, 0.8, 0.4, 0.3]);
    const noiseProfile = new Float32Array([0.4, 0.5, 0.3, 0.15, 0.1]);

    const clean = spectralSubtraction(rawSpectrum, noiseProfile, 2.0, 0.05);

    expect(clean.length).toBe(rawSpectrum.length);
    // Sau khi trừ, năng lượng phổ giảm rõ rệt nhưng không bị âm
    for (let i = 0; i < clean.length; i++) {
      expect(clean[i]).toBeGreaterThanOrEqual(rawSpectrum[i] * 0.05);
      expect(clean[i]).toBeLessThanOrEqual(rawSpectrum[i]);
    }
  });

  it('cổng lọc nhiễu noise gate triệt tiêu âm thanh dưới ngưỡng -45dB', () => {
    // Mẫu âm thanh cực nhỏ (nhiễu nền < -45dB)
    const quietSamples = new Float32Array(128).fill(0.001);
    const gatedQuiet = applyNoiseGate(quietSamples, -45);

    // Bị triệt tiêu gần như hoàn toàn
    expect(Math.abs(gatedQuiet[0])).toBeLessThan(0.0002);

    // Mẫu giọng nói rõ ràng (> -30dB)
    const loudSamples = new Float32Array(128).fill(0.25);
    const gatedLoud = applyNoiseGate(loudSamples, -45);

    // Giữ nguyên độ lớn
    expect(gatedLoud[0]).toBeCloseTo(0.25, 2);
  });
});

describe('6. Gamification VSL Quiz Engine & Dynamic Motion Scoring (Ý tưởng 30)', () => {
  it('tính điểm tương đồng cử chỉ theo hàm DTW Score = max(0, 100 - 15 * DTW)', () => {
    const engine = new VslQuizEngine();

    // Hai chuỗi hoàn toàn trùng khớp
    const seqA = [[0.1, 0.2], [0.15, 0.25], [0.2, 0.3]];
    const scoreExact = engine.scoreDtwMotion(seqA, seqA);
    expect(scoreExact).toBe(100);

    // Hai chuỗi lệch vừa phải
    const seqB = [[0.12, 0.22], [0.18, 0.27], [0.22, 0.32]];
    const scoreClose = engine.scoreDtwMotion(seqA, seqB);
    expect(scoreClose).toBeGreaterThanOrEqual(80);
    expect(scoreClose).toBeLessThanOrEqual(100);

    // Hai chuỗi hoàn toàn khác biệt
    const seqFar = [[0.9, 0.9], [0.8, 0.8], [0.7, 0.7]];
    const scoreFar = engine.scoreDtwMotion(seqA, seqFar);
    expect(scoreFar).toBeLessThan(50);
  });

  it('trả về điểm 0 khi một trong hai chuỗi rỗng', () => {
    const engine = new VslQuizEngine();
    expect(engine.scoreDtwMotion([], [[0.1, 0.2]])).toBe(0);
    expect(engine.scoreDtwMotion([[0.1, 0.2]], [])).toBe(0);
    expect(engine.scoreDtwMotion([], [])).toBe(0);
  });
});
