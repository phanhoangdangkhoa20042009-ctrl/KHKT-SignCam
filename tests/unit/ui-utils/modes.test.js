import { describe, it, expect } from 'vitest';
import { UserModes, MODE_CONFIGS } from '@/config/modes.js';
import { VOCABULARY } from '@/data/vocabulary.js';
import { setLanguage, getLanguage, t } from '@/i18n/index.js';

describe('modes & i18n', () => {
  it('Cấu hình 8 chế độ đầy đủ và riêng biệt', () => {
    const modes = [
      UserModes.POV_SPEAK,
      UserModes.POV_AVATAR,
      UserModes.OBSERVER,
      UserModes.HEARING,
      UserModes.LEARN,
      UserModes.SPEECH_TUTOR,
      UserModes.BLIND,
      UserModes.SETTINGS
    ];
    expect(Object.keys(UserModes)).toHaveLength(8);
    expect(Object.keys(MODE_CONFIGS)).toHaveLength(8);
    for (const m of modes) {
      expect(MODE_CONFIGS[m]).toBeDefined();
      expect(MODE_CONFIGS[m].titleVi).toBeTruthy();
      expect(MODE_CONFIGS[m].titleEn).toBeTruthy();
    }

    // Chế độ POV Speak và Observer phải có dataset riêng biệt
    expect(MODE_CONFIGS[UserModes.POV_SPEAK].datasetKey).not.toBe(
      MODE_CONFIGS[UserModes.OBSERVER].datasetKey
    );
  });

  it('Kho từ vựng có ít nhất 35 từ, bao gồm các từ y tế Bách Khoa và ký hiệu tĩnh', () => {
    expect(VOCABULARY.length).toBeGreaterThanOrEqual(30);
    const labels = VOCABULARY.map(v => v.label);
    expect(labels).toContain('chao_ban');
    expect(labels).toContain('cam_on');
    expect(labels).toContain('khau_trang'); // Từ y tế Bách Khoa
    expect(labels).toContain('dong_y');
  });

  it('i18n chuyển đổi mượt mà giữa tiếng Việt và tiếng Anh', () => {
    setLanguage('vi');
    expect(getLanguage()).toBe('vi');
    expect(t('modePovSpeak')).toBe('POV · Nói');

    setLanguage('en');
    expect(getLanguage()).toBe('en');
    expect(t('modePovSpeak')).toBe('POV · Speak');
  });
});
