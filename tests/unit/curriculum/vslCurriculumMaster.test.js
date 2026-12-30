import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import {
  VslCurriculumMaster,
  VSL_THEMES,
  VSL_MASTER_DICTIONARY,
  CURATED_VSL_CORE_VIDEOS
} from '@/data/curriculum/vslCurriculumMaster.js';
import { DEFAULT_CURRICULUM } from '@/data/signCurriculum.js';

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
    expect(stats.corpusTopics).toBe(15);
    expect(stats.corpusLessons).toBeGreaterThanOrEqual(100);
    expect(stats.corpusVideos).toBe(33);
  });

  it('tích hợp đầy đủ 15 chủ đề chuẩn hóa từ 33 video VSL và hỗ trợ tìm kiếm không dấu', () => {
    const corpusTopics = VslCurriculumMaster.getCorpusTopics();
    expect(corpusTopics).toHaveLength(15);
    expect(corpusTopics.every(t => t.lessonCount > 0)).toBe(true);

    const sunMatches = VslCurriculumMaster.search('mat troi');
    expect(sunMatches.some(item => item.glossVi === 'Mặt trời')).toBe(true);

    const theme8WithCorpus = VslCurriculumMaster.getLessonsByTheme('theme_8_animals_plants', { includeCorpus: true });
    expect(theme8WithCorpus.length).toBeGreaterThanOrEqual(15);
  });

  it('dong bo day du 7 bai core truoc day thieu video tu curated_lesson_videos.json, 0 ID chet 5m3lX_T6Bbg', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'data/processed/curated_lesson_videos.json'), 'utf8')
    );
    const syncedIds = [
      'lesson_giup_do',
      'lesson_xin_loi',
      'lesson_giup_toi',
      'lesson_cuu_toi',
      'lesson_can_bac_si',
      'lesson_uong_thuoc',
      'lesson_hen_gap_lai'
    ];

    for (const id of syncedIds) {
      const meta = CURATED_VSL_CORE_VIDEOS[id];
      const expected = manifest.vslCoreLessons[id];
      expect(meta, `${id} missing from CURATED_VSL_CORE_VIDEOS`).toBeDefined();
      expect(expected, `${id} missing from curated_lesson_videos.json`).toBeDefined();
      expect(meta.youtubeId).toBe(expected.youtubeId);
      expect(meta.youtubeId).not.toBe('5m3lX_T6Bbg');
      expect(['KHOP_NOI_DUNG', 'CAN_TIMESTAMP']).toContain(meta.videoStatus);
      expect(meta.youtubeUrl).toContain(expected.youtubeId);
      expect(meta.youtubeUrl).not.toContain('5m3lX_T6Bbg');
    }

    const unified = VslCurriculumMaster.getUnifiedCurriculum(DEFAULT_CURRICULUM);
    const coreUnified = unified.filter(l => l.topicId === 'core');
    expect(coreUnified).toHaveLength(24);
    expect(coreUnified.every(l => ['KHOP_NOI_DUNG', 'CAN_TIMESTAMP'].includes(l.videoStatus) && Boolean(l.youtubeUrl))).toBe(true);

    // Phase 1 (KI-04): Video tong hop chua gan startSec/endSec phai bi cach ly bang CAN_TIMESTAMP (khong gia vo KHOP_NOI_DUNG)
    expect(CURATED_VSL_CORE_VIDEOS.lesson_chao.youtubeId).toBe('YSPRe4TeTxw');
    expect(CURATED_VSL_CORE_VIDEOS.lesson_chao.videoStatus).toBe('CAN_TIMESTAMP');
  });
});
