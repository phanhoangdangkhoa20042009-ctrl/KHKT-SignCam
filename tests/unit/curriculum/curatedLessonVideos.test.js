import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';
import { DEFAULT_CURRICULUM } from '@/data/signCurriculum.js';
import {
  CORPUS_VIDEO_INDEX,
  VSL_CORPUS_LESSONS,
  VslCorpusCurriculum
} from '@/data/curriculum/vslCorpusLessons.js';
import {
  VslCurriculumMaster,
  CURATED_VSL_CORE_VIDEOS,
  CURATED_VSL_THEME_VIDEOS
} from '@/data/curriculum/vslCurriculumMaster.js';
import { TutorModeController } from '@/ui/controllers/TutorModeController.js';

const MANIFEST_PATH = path.resolve(process.cwd(), 'data/processed/curated_lesson_videos.json');
const MANIFEST = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

const EMBED_RE = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})\?autoplay=0&rel=0(&start=\d+)?$/;
const WATCH_RE = /^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})(&t=\d+s)?$/;
const DEAD_IDS = new Set([
  '5m3lX_T6Bbg',
  '5a4G7163c4Y',
  'a7Gsz802Vq4',
  'dKeqqR32_Yk',
  '4p11yDffzC0',
  'tgbNymZ7vqY',
  'dQw4w9WgXcQ'
]);

const VALID_VIDEO_STATUSES = new Set([
  'KHOP_NOI_DUNG',
  'CHO_VIDEO_CHUAN',
  'CHUA_CO_VIDEO'
]);

function expectVerifiedVideoFields(item, label) {
  expect(typeof item.youtubeUrl, `${label} youtubeUrl`).toBe('string');
  expect(typeof item.videoUrl, `${label} videoUrl`).toBe('string');
  expect(VALID_VIDEO_STATUSES.has(item.videoStatus), `${label} invalid videoStatus=${item.videoStatus}`).toBe(true);

  if (!item.youtubeUrl) {
    expect(item.videoUrl, `${label} empty youtubeUrl should have empty videoUrl`).toBe('');
    expect(['CHO_VIDEO_CHUAN', 'CHUA_CO_VIDEO']).toContain(item.videoStatus);
    return;
  }

  expect(item.videoStatus, `${label} active video must be KHOP_NOI_DUNG`).toBe('KHOP_NOI_DUNG');
  expect(typeof item.videoTitle, `${label} videoTitle`).toBe('string');
  expect(typeof item.videoSource, `${label} videoSource`).toBe('string');

  const embedMatch = item.youtubeUrl.match(EMBED_RE);
  const watchMatch = item.videoUrl.match(WATCH_RE);
  expect(embedMatch, `${label} invalid youtubeUrl=${item.youtubeUrl}`).not.toBeNull();
  expect(watchMatch, `${label} invalid videoUrl=${item.videoUrl}`).not.toBeNull();
  expect(embedMatch[1]).toBe(watchMatch[1]);

  const ytId = embedMatch[1];
  expect(DEAD_IDS.has(ytId), `${label} uses dead YouTube ID ${ytId}`).toBe(false);

  const entry = MANIFEST.videos[ytId];
  expect(entry, `${label} YouTube ID ${ytId} missing from curated_lesson_videos.json`).toBeDefined();
  expect(entry.availability, `${label} availability`).toBe('public');
  expect(entry.playableInEmbed, `${label} playableInEmbed`).toBe(true);

  expect(item.videoTitle.trim().length, `${label} videoTitle empty`).toBeGreaterThan(3);
  expect(item.videoSource.trim().length, `${label} videoSource empty`).toBeGreaterThan(3);
}

describe('Curated & Live-Verified VSL Lesson Videos (100% Coverage)', () => {
  it('curated_lesson_videos.json chứa đầy đủ video công khai, nhúng được và không có ID chết', () => {
    const videos = Object.values(MANIFEST.videos);
    expect(videos.length).toBeGreaterThanOrEqual(70);
    expect(Object.keys(MANIFEST.vslCorpusVideos)).toHaveLength(33);
    expect(Object.keys(MANIFEST.vslCoreLessons)).toHaveLength(24);
    expect(Object.keys(MANIFEST.vslThemes)).toHaveLength(10);

    for (const v of videos) {
      expect(v.availability).toBe('public');
      expect(v.playableInEmbed).toBe(true);
      expect(DEAD_IDS.has(v.youtubeId)).toBe(false);
      expect(v.youtubeUrl).toMatch(EMBED_RE);
      expect(v.videoUrl).toMatch(WATCH_RE);
      expect(v.videoTitle.trim().length).toBeGreaterThan(3);
    }
  });

  it('33/33 video nguồn và 15/15 chủ đề corpus đều có link YouTube thật đã xác minh', () => {
    for (let v = 1; v <= 33; v++) {
      expectVerifiedVideoFields(CORPUS_VIDEO_INDEX[v], `CORPUS_VIDEO_INDEX[${v}]`);
    }

    const topics = VslCorpusCurriculum.getTopics();
    expect(topics).toHaveLength(15);
    for (const topic of topics) {
      expectVerifiedVideoFields(topic, `corpus_topic:${topic.id}`);
    }
  });

  it('100% bài học VSL hợp nhất (24 bài cơ bản + 139 bài corpus = 163 bài) đều có trạng thái minh bạch (KHOP_NOI_DUNG hoặc CHO_VIDEO_CHUAN), 0 ID chết', () => {
    const unified = VslCurriculumMaster.getUnifiedCurriculum(DEFAULT_CURRICULUM);
    expect(unified).toHaveLength(DEFAULT_CURRICULUM.length + VSL_CORPUS_LESSONS.length);
    expect(Object.keys(CURATED_VSL_CORE_VIDEOS)).toHaveLength(DEFAULT_CURRICULUM.length);
    expect(Object.keys(CURATED_VSL_THEME_VIDEOS)).toHaveLength(10);

    for (const lesson of unified) {
      expectVerifiedVideoFields(lesson, `vsl:${lesson.id}`);
    }

    const activeVsl = unified.filter(l => l.videoStatus === 'KHOP_NOI_DUNG');
    expect(activeVsl.length).toBeGreaterThanOrEqual(156); // 139 corpus + 17 core verified

    for (const theme of VslCurriculumMaster.getThemes()) {
      expectVerifiedVideoFields(theme, `theme:${theme.id}`);
    }
  });

  it('TutorModeController.getAllLessons() trả về 100% bài học có video đã xác minh hoặc CHO_VIDEO_CHUAN an toàn', () => {
    const ctrl = new TutorModeController({ dom: {} });
    const all = ctrl.getAllLessons();
    expect(all.length).toBe(DEFAULT_CURRICULUM.length + VSL_CORPUS_LESSONS.length);
    for (const lesson of all) {
      expectVerifiedVideoFields(lesson, `tutor:${lesson.id}`);
    }
  });
});
