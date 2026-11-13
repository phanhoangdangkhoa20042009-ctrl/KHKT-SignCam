import { describe, it, expect } from 'vitest';
import { PronunciationScorer, VOWEL_BENCHMARKS } from '@/domains/speech-tutor/pitchScorer.js';

describe('Vietnamese Vowel Benchmarks & Pronunciation Scorer (Full Phonetic Spectrum)', () => {
  const expectedVowels = ['A', 'Ă', 'Â', 'O', 'Ô', 'Ơ', 'U', 'Ư', 'E', 'Ê', 'I', 'IA', 'UA', 'ƯA'];

  it('Định nghĩa đầy đủ 14 nguyên âm đơn và nguyên âm đôi tiếng Việt', () => {
    expectedVowels.forEach(vowel => {
      expect(VOWEL_BENCHMARKS[vowel], `Thiếu định nghĩa cho nguyên âm ${vowel}`).toBeDefined();
      expect(VOWEL_BENCHMARKS[vowel].name).toBeTruthy();
      expect(VOWEL_BENCHMARKS[vowel].instruction).toBeTruthy();
      expect(VOWEL_BENCHMARKS[vowel].targetRatio).toHaveLength(2);
      expect(VOWEL_BENCHMARKS[vowel].targetRoundness).toHaveLength(2);
      expect(VOWEL_BENCHMARKS[vowel].minPitchHz).toBeGreaterThanOrEqual(80);
      expect(VOWEL_BENCHMARKS[vowel].maxPitchHz).toBeLessThanOrEqual(400);
    });
  });

  it('Chấm điểm chuẩn xác cho khẩu hình đạt chuẩn của nguyên âm Ă (ngắn, dứt khoát)', () => {
    const mouthData = {
      detected: true,
      openRatio: 0.45, // Nằm trong [0.30, 0.65]
      lipRoundness: 0.55 // Nằm trong [0.40, 0.70]
    };
    const audioData = {
      pitchHz: 210, // Nằm trong [120, 350]
      volumeDb: -20
    };

    const result = PronunciationScorer.evaluate('Ă', mouthData, audioData);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.mouthScore).toBeGreaterThanOrEqual(40);
    expect(result.pitchScore).toBeGreaterThanOrEqual(40);
    expect(result.status).toBe('excellent');
  });

  it('Chấm điểm chuẩn xác cho khẩu hình đạt chuẩn của nguyên âm Ô (tròn môi)', () => {
    const mouthData = {
      detected: true,
      openRatio: 0.32, // Nằm trong [0.20, 0.45]
      lipRoundness: 0.95 // Nằm trong [0.75, 1.25]
    };
    const audioData = {
      pitchHz: 190, // Nằm trong [100, 310]
      volumeDb: -20
    };

    const result = PronunciationScorer.evaluate('Ô', mouthData, audioData);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.status).toBe('excellent');
  });

  it('Chấm điểm chuẩn xác cho nguyên âm đôi ƯA khi khẩu hình chuyển tiếp đúng', () => {
    const mouthData = {
      detected: true,
      openRatio: 0.30, // Nằm trong [0.12, 0.48]
      lipRoundness: 0.45 // Nằm trong [0.25, 0.65]
    };
    const audioData = {
      pitchHz: 220, // Nằm trong [120, 340]
      volumeDb: -20
    };

    const result = PronunciationScorer.evaluate('ƯA', mouthData, audioData);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.status).toBe('excellent');
  });

  it('Cung cấp hướng dẫn sửa lỗi khi khẩu hình chưa mở đủ to', () => {
    const mouthData = {
      detected: true,
      openRatio: 0.15, // Quá nhỏ so với ngưỡng [0.35, 0.70] của âm A
      lipRoundness: 0.50
    };
    const audioData = {
      pitchHz: 90, // Hơi trầm < 100 Hz
      volumeDb: -20
    };

    const result = PronunciationScorer.evaluate('A', mouthData, audioData);
    expect(result.score).toBeLessThan(85);
    expect(result.feedback).toContain('Cần mở miệng to hơn');
  });
});
