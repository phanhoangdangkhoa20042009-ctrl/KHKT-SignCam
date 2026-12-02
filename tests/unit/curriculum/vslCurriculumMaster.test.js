import { describe, it, expect } from 'vitest';
import { VslCurriculumMaster, VSL_THEMES, VSL_MASTER_DICTIONARY } from '@/data/curriculum/vslCurriculumMaster.js';

describe('VSL Master Curriculum - Giáo trình Ngôn ngữ ký hiệu thực hành (PGS.TS Trần Thị Thiệp)', () => {
  it('cung cấp đầy đủ 10 chủ đề chuẩn theo giáo trình thực hành', () => {
    const themes = VslCurriculumMaster.getThemes();
    expect(themes).toHaveLength(10);
    expect(themes.map(t => t.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(themes[0].id).toBe('theme_1_alphabet_numbers');
    expect(themes[9].id).toBe('theme_10_homeland_social');
  });

  it('mỗi bài học trong từ điển liên kết chính xác với một chủ đề hợp lệ', () => {
    const validThemeIds = new Set(VSL_THEMES.map(t => t.id));
    for (const item of VSL_MASTER_DICTIONARY) {
      expect(validThemeIds.has(item.themeId)).toBe(true);
      expect(item.signKey).toBeDefined();
      expect(item.glossVi).toBeDefined();
    }
  });

  it('hỗ trợ tìm kiếm từ khóa tiếng Việt và tiếng Anh linh hoạt', () => {
    const resVi = VslCurriculumMaster.search('Bác sĩ');
    expect(resVi.length).toBeGreaterThan(0);
    expect(resVi[0].signKey).toBe('bac_si');

    const resEn = VslCurriculumMaster.search('hospital');
    expect(resEn.length).toBeGreaterThan(0);
    expect(resEn[0].signKey).toBe('di_benh_vien');
  });

  it('báo cáo thống kê tổng thể đúng nguồn chuẩn Trần Thị Thiệp', () => {
    const stats = VslCurriculumMaster.getStats();
    expect(stats.totalThemes).toBe(10);
    expect(stats.totalVocabulary).toBeGreaterThanOrEqual(40);
    expect(stats.standardSource).toContain('Trần Thị Thiệp');
  });
});
