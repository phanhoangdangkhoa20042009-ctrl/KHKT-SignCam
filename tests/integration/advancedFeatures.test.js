import { describe, it, expect } from 'vitest';
import { HapticFeedback, HAPTIC_PATTERNS } from '@/blind/hapticFeedback.js';
import { analyzeMouthShape } from '@/speechTutor/mouthAnalyzer.js';
import { PronunciationScorer, VOWEL_BENCHMARKS } from '@/speechTutor/pitchScorer.js';
import { IoTTester } from '@/hardware/iotTester.js';
import { UserModes, MODE_CONFIGS } from '@/config/modes.js';

describe('HapticFeedback Engine', () => {
  it('định nghĩa đầy đủ các mẫu rung đặc thù', () => {
    expect(HAPTIC_PATTERNS.emergency).toBeDefined();
    expect(HAPTIC_PATTERNS.greeting).toBeDefined();
    expect(HAPTIC_PATTERNS.gratitude).toBeDefined();
    expect(HAPTIC_PATTERNS.medical).toBeDefined();
    expect(HAPTIC_PATTERNS.success).toBeDefined();
  });
});

describe('Mouth Shape & Pronunciation Scoring', () => {
  it('tính toán chính xác độ mở hàm và độ tròn môi', () => {
    // Giả lập 468 điểm mốc khuôn mặt
    const mockFace = new Array(468).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
    // 13 (Inner Upper Lip) và 14 (Inner Lower Lip)
    mockFace[13] = { x: 0.5, y: 0.45, z: 0 };
    mockFace[14] = { x: 0.5, y: 0.55, z: 0 };
    // 61 (Left Corner) và 291 (Right Corner)
    mockFace[61] = { x: 0.40, y: 0.5, z: 0 };
    mockFace[291] = { x: 0.60, y: 0.5, z: 0 };

    const metrics = analyzeMouthShape(mockFace);
    expect(metrics.detected).toBe(true);
    expect(metrics.jawOpening).toBeCloseTo(0.10, 2);
    expect(metrics.lipWidth).toBeCloseTo(0.20, 2);
    expect(metrics.openRatio).toBeCloseTo(0.50, 2);
  });

  it('chấm điểm phát âm nguyên âm A đạt điểm cao khi khẩu hình và cao độ chuẩn', () => {
    const mouthData = {
      detected: true,
      openRatio: 0.50, // Nằm trong dải chuẩn [0.35, 0.70]
      lipRoundness: 0.60 // Nằm trong dải chuẩn [0.40, 0.75]
    };
    const audioData = {
      pitchHz: 180, // Nằm trong [100, 320] Hz
      volumeDb: -20
    };

    const result = PronunciationScorer.evaluate('A', mouthData, audioData);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.status).toBe('excellent');
  });
});

describe('IoT Tester & 6 Modes Ecosystem', () => {
  it('hỗ trợ chế độ giả lập IoT hoạt động chuẩn xác', () => {
    const mockHub = {
      state: {
        batteryPercent: 50,
        espConnected: false,
        bleConnected: false,
        irDuty: 128
      },
      _notify: () => {}
    };
    const tester = new IoTTester(mockHub);
    const active = tester.toggleSimulator(true);
    expect(active).toBe(true);
    expect(mockHub.state.espConnected).toBe(true);
    expect(mockHub.state.batteryPercent).toBe(92);

    tester.toggleSimulator(false);
    expect(mockHub.state.espConnected).toBe(false);
  });

  it('chế độ thứ 6 BLIND (Trợ Năng Khiếm Thị) được cấu hình chuẩn', () => {
    expect(UserModes.BLIND).toBe('blind');
    const blindCfg = MODE_CONFIGS[UserModes.BLIND];
    expect(blindCfg).toBeDefined();
    expect(blindCfg.useHaptic).toBe(true);
    expect(blindCfg.useAudioDescription).toBe(true);
    expect(blindCfg.useHands).toBe(true);
  });
});
