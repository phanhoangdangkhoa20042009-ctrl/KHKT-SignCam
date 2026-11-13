import { describe, it, expect } from 'vitest';
import { resampleSequence } from '@/recognition/resampler.js';
import { TIME_STEPS } from '@/config/constants.js';

describe('resampler - Temporal Speed Normalization', () => {
  it('Chuẩn hóa chuỗi ngắn (10 frames) về đúng 35 timesteps chuẩn Bách Khoa', () => {
    const rawFrames = Array.from({ length: 10 }, (_, i) => [i, i * 2]);
    const timestamps = Array.from({ length: 10 }, (_, i) => i * 40);

    const resampled = resampleSequence(rawFrames, timestamps, TIME_STEPS);
    expect(resampled).toHaveLength(35);
    expect(resampled[0][0]).toBeCloseTo(0, 4);
    expect(resampled[34][0]).toBeCloseTo(9, 4);
  });

  it('Chuẩn hóa chuỗi dài (80 frames) về đúng 35 timesteps chuẩn Bách Khoa', () => {
    const rawFrames = Array.from({ length: 80 }, (_, i) => [i, i * 3]);
    const timestamps = Array.from({ length: 80 }, (_, i) => i * 33);

    const resampled = resampleSequence(rawFrames, timestamps, TIME_STEPS);
    expect(resampled).toHaveLength(35);
    expect(resampled[0][0]).toBeCloseTo(0, 4);
    expect(resampled[34][0]).toBeCloseTo(79, 4);
  });

  it('Chuỗi rỗng sẽ ném ra ngoại lệ', () => {
    expect(() => resampleSequence([], [])).toThrow();
  });
});
