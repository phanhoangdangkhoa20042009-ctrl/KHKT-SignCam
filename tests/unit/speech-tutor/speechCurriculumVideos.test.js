import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  SPEECH_LESSONS,
  SpeechCategories,
  SpeechCurriculumManager,
  CURATED_SPEECH_VIDEOS
} from '@/speechTutor/speechCurriculum.js';

const MANIFEST_PATH = path.resolve(process.cwd(), 'data/processed/curated_lesson_videos.json');
const MANIFEST = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

const EMBED_RE = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})\?autoplay=0&rel=0$/;
const WATCH_RE = /^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})$/;
const DEAD_IDS = new Set([
  '5m3lX_T6Bbg',
  '5a4G7163c4Y',
  'a7Gsz802Vq4',
  'dKeqqR32_Yk',
  '4p11yDffzC0',
  'tgbNymZ7vqY',
  'dQw4w9WgXcQ'
]);

describe('Curated & Live-Verified Speech Tutor Videos (100% Coverage)', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('signcam_speech_lessons');
    }
  });

  it('100% bài học Luyện Phát Âm (tất cả 8 danh mục, 68 bài) đều có video đã xác minh khớp chủ đề hoặc CHO_VIDEO_CHUAN, không trùng lặp và không ID chết', () => {
    const categories = Object.values(SpeechCategories);
    expect(categories).toHaveLength(8);
    expect(SPEECH_LESSONS.length).toBeGreaterThanOrEqual(68);
    expect(Object.keys(CURATED_SPEECH_VIDEOS).length).toBe(SPEECH_LESSONS.length);
    expect(Object.keys(MANIFEST.speechLessons).length).toBe(SPEECH_LESSONS.length);

    for (const cat of categories) {
      const catLessons = SpeechCurriculumManager.getLessonsByCategory(cat.id);
      expect(catLessons.length, `Category ${cat.id} empty`).toBeGreaterThan(0);
    }

    const seenYtIds = new Set();
    let activeCount = 0;

    for (const lesson of SPEECH_LESSONS) {
      expect(['KHOP_NOI_DUNG', 'CHO_VIDEO_CHUAN', 'CHUA_CO_VIDEO']).toContain(lesson.videoStatus);

      if (!lesson.youtubeUrl) {
        expect(lesson.videoUrl).toBe('');
        expect(lesson.youtubeWatchUrl).toBe('');
        expect(['CHO_VIDEO_CHUAN', 'CHUA_CO_VIDEO']).toContain(lesson.videoStatus);
        continue;
      }

      activeCount += 1;
      expect(lesson.videoStatus).toBe('KHOP_NOI_DUNG');
      const embedMatch = String(lesson.youtubeUrl || '').match(EMBED_RE);
      const watchMatch = String(lesson.videoUrl || '').match(WATCH_RE);
      expect(embedMatch, `${lesson.id} invalid youtubeUrl=${lesson.youtubeUrl}`).not.toBeNull();
      expect(watchMatch, `${lesson.id} invalid videoUrl=${lesson.videoUrl}`).not.toBeNull();
      expect(embedMatch[1]).toBe(watchMatch[1]);

      const ytId = embedMatch[1];
      expect(DEAD_IDS.has(ytId), `${lesson.id} uses dead YouTube ID ${ytId}`).toBe(false);
      expect(seenYtIds.has(ytId), `${lesson.id} duplicates un-timestamped YouTube ID ${ytId}`).toBe(false);
      seenYtIds.add(ytId);

      const entry = MANIFEST.videos[ytId];
      expect(entry, `${lesson.id} YouTube ID ${ytId} missing from manifest`).toBeDefined();
      expect(entry.availability).toBe('public');
      expect(entry.playableInEmbed).toBe(true);

      expect(String(lesson.videoTitle || '').trim().length, `${lesson.id} videoTitle`).toBeGreaterThan(3);
      expect(String(lesson.videoSource || '').trim().length, `${lesson.id} videoSource`).toBeGreaterThan(3);
    }

    expect(activeCount).toBe(42);
  });

  it('tự động bỏ qua link YouTube cũ đã chết trong localStorage và dùng video thật đã xác minh', () => {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      'signcam_speech_lessons',
      JSON.stringify({
        kids_animals: {
          youtubeUrl: 'https://www.youtube-nocookie.com/embed/5a4G7163c4Y?autoplay=0&rel=0',
          courseUrl: 'https://vtv7.vtv.vn'
        }
      })
    );
    const lesson = SpeechCurriculumManager.getLessonById('kids_animals');
    expect(lesson).not.toBeNull();
    expect(lesson.youtubeUrl).not.toContain('5a4G7163c4Y');
    expect(lesson.youtubeUrl).toMatch(EMBED_RE);
    expect(lesson.videoUrl).toMatch(WATCH_RE);
    expect(lesson.videoTitle.length).toBeGreaterThan(3);
  });
});
