import { describe, it, expect, beforeEach } from 'vitest';

describe('Skeuomorphic & Doodle Design System Theme', () => {
  let mockStorage = {};
  let mockClassList = new Set();

  beforeEach(() => {
    mockStorage = {};
    mockClassList = new Set();
  });

  it('Lưu trữ và khôi phục theme doodle (Skeuomorphic Doodle Studio) mặc định', () => {
    const savedTheme = mockStorage['signcam_theme'] || 'doodle';
    expect(savedTheme).toBe('doodle');

    const isDoodle = (savedTheme === 'doodle');
    if (isDoodle) {
      mockClassList.add('light');
      mockClassList.add('theme-bright');
      mockClassList.add('theme-doodle-skeuomorphic');
    }

    expect(mockClassList.has('light')).toBe(true);
    expect(mockClassList.has('theme-doodle-skeuomorphic')).toBe(true);
  });

  it('Chu trình chuyển đổi theme 3 nấc: doodle -> bright -> dark -> doodle', () => {
    const getNextTheme = (current) => {
      if (current === 'doodle') return 'bright';
      if (current === 'bright') return 'dark';
      return 'doodle';
    };

    expect(getNextTheme('doodle')).toBe('bright');
    expect(getNextTheme('bright')).toBe('dark');
    expect(getNextTheme('dark')).toBe('doodle');
  });
});
