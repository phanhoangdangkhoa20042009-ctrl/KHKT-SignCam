import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { DEFAULT_CURRICULUM, SignCurriculumManager } from '@/data/signCurriculum.js';
import {
  CORPUS_VIDEO_INDEX,
  VSL_CORPUS_LESSONS
} from '@/data/curriculum/vslCorpusLessons.js';
import {
  VslCurriculumMaster,
  CURATED_VSL_CORE_VIDEOS,
  CURATED_VSL_THEME_VIDEOS
} from '@/data/curriculum/vslCurriculumMaster.js';
import {
  SPEECH_LESSONS,
  CURATED_SPEECH_VIDEOS
} from '@/speechTutor/speechCurriculum.js';
import { EXTENDED_SPEECH_LESSONS } from '@/speechTutor/curriculum/extendedLessons.js';
import {
  TutorModeController,
  buildSafeYoutubeEmbedUrl as buildTutorEmbedUrl,
  resolveLessonVideoInfo
} from '@/ui/controllers/TutorModeController.js';
import {
  SpeechTutorController,
  buildSafeYoutubeEmbedUrl as buildSpeechEmbedUrl,
  resolveSpeechVideoInfo
} from '@/ui/controllers/SpeechTutorController.js';

const ROOT_DIR = process.cwd();
const MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(ROOT_DIR, 'data/processed/curated_lesson_videos.json'), 'utf8')
);

const DEAD_IDS = new Set([
  '5m3lX_T6Bbg',
  'tgbNymZ7vqY',
  'dQw4w9WgXcQ',
  '5a4G7163c4Y',
  'a7Gsz802Vq4',
  'dKeqqR32_Yk',
  '4p11yDffzC0'
]);

const ALLOWED_STATUSES = new Set([
  'KHOP_NOI_DUNG',
  'CHO_VIDEO_CHUAN',
  'CHUA_CO_VIDEO',
  'LECH_CHU_DE',
  'LOI_NHUNG_HOAC_HONG'
]);

const FORBIDDEN_STATUSES = new Set(['LECH_CHU_DE', 'LOI_NHUNG_HOAC_HONG']);

const EMBED_RE = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})\?autoplay=0&rel=0(&start=\d+)?$/;
const WATCH_RE = /^https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})(&t=\d+s)?$/;

function extractYtId(url) {
  if (!url) return '';
  const m = String(url).match(/(?:youtube(?:-nocookie)?\.com\/embed\/|youtube\.com\/watch\?(?:[^#]*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : '';
}

function assertNoDeadIds(list, sourceLabel) {
  for (const item of list) {
    const urls = [item.youtubeUrl, item.videoUrl, item.youtubeWatchUrl, item.youtubeId].filter(Boolean);
    for (const u of urls) {
      for (const dead of DEAD_IDS) {
        expect(String(u).includes(dead), `${sourceLabel}:${item.id} contains dead ID ${dead}`).toBe(false);
      }
    }
  }
}

function assertVerifiedManifestUrl(item, label) {
  if (!item.youtubeUrl) {
    expect(item.videoUrl || '', `${label} empty youtubeUrl must have empty videoUrl`).toBe('');
    expect(item.youtubeWatchUrl || '', `${label} empty youtubeUrl must have empty youtubeWatchUrl`).toBe('');
    return;
  }
  const embedMatch = String(item.youtubeUrl).match(EMBED_RE);
  expect(embedMatch, `${label} invalid embed URL: ${item.youtubeUrl}`).not.toBeNull();
  const ytId = embedMatch[1];
  expect(DEAD_IDS.has(ytId), `${label} dead ID ${ytId}`).toBe(false);

  const watchUrl = item.youtubeWatchUrl || item.videoUrl || '';
  const watchMatch = String(watchUrl).match(WATCH_RE);
  expect(watchMatch, `${label} invalid watch URL: ${watchUrl}`).not.toBeNull();
  expect(watchMatch[1], `${label} embed vs watch ID mismatch`).toBe(ytId);

  const manifestEntry = MANIFEST.videos[ytId];
  expect(manifestEntry, `${label} ${ytId} missing from curated_lesson_videos.json`).toBeDefined();
  expect(manifestEntry.availability, `${label} availability`).toBe('public');
  expect(manifestEntry.playableInEmbed, `${label} playableInEmbed`).toBe(true);

  if (item.isCompilationWithTimestamp) {
    expect(typeof item.startSec, `${label} startSec`).toBe('number');
    expect(typeof item.endSec, `${label} endSec`).toBe('number');
    expect(item.startSec, `${label} startSec >= 0`).toBeGreaterThanOrEqual(0);
    expect(item.endSec, `${label} endSec > startSec`).toBeGreaterThan(item.startSec);
    expect(
      item.endSec,
      `${label} endSec (${item.endSec}) exceeds durationSec (${manifestEntry.durationSec}) + 2`
    ).toBeLessThanOrEqual(manifestEntry.durationSec + 2);
  }
}

describe('Pillar 2: 100% Curriculum <-> Lecture Video Integrity Gate', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('(a) Zero dead/placeholder YouTube IDs across raw DEFAULT_CURRICULUM, unified VSL, Corpus, Speech, Extended, and Themes', () => {
    const unifiedVsl = VslCurriculumMaster.getUnifiedCurriculum(DEFAULT_CURRICULUM);
    const themes = VslCurriculumMaster.getThemes();

    assertNoDeadIds(DEFAULT_CURRICULUM, 'DEFAULT_CURRICULUM');
    assertNoDeadIds(unifiedVsl, 'unifiedVsl');
    assertNoDeadIds(VSL_CORPUS_LESSONS, 'VSL_CORPUS_LESSONS');
    assertNoDeadIds(SPEECH_LESSONS, 'SPEECH_LESSONS');
    assertNoDeadIds(EXTENDED_SPEECH_LESSONS, 'EXTENDED_SPEECH_LESSONS');
    assertNoDeadIds(themes, 'VSL_THEMES');
    assertNoDeadIds(Object.values(CORPUS_VIDEO_INDEX), 'CORPUS_VIDEO_INDEX');

    // Verify raw source file signCurriculum.js has zero hardcoded 5m3lX_T6Bbg URLs on lessons
    for (const lesson of DEFAULT_CURRICULUM) {
      expect(lesson.youtubeUrl, `raw ${lesson.id} should not contain placeholder URL`).toBe('');
      expect(lesson.videoStatus).toBe('CHUA_CO_VIDEO');
    }

    // Verify SignCurriculumManager purges 5m3lX_T6Bbg from localStorage if present
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        'signcam_custom_curriculum_links',
        JSON.stringify({
          lesson_cam_on: {
            youtubeUrl: 'https://www.youtube-nocookie.com/embed/5m3lX_T6Bbg?autoplay=0&rel=0',
            courseUrl: 'https://ced.org.vn'
          }
        })
      );
      const cleaned = SignCurriculumManager.getCurriculum();
      const camOn = cleaned.find(l => l.id === 'lesson_cam_on');
      expect(camOn.youtubeUrl).toBe('');
      localStorage.removeItem('signcam_custom_curriculum_links');
    }
  });

  it('(b) Zero un-timestamped duplicate video URLs/IDs across lessons with different signKey / phoneme', () => {
    const unifiedVsl = VslCurriculumMaster.getUnifiedCurriculum(DEFAULT_CURRICULUM);

    // Check unified VSL (24 core + 139 corpus = 163 lessons)
    const vslByYtId = new Map();
    for (const lesson of unifiedVsl) {
      const ytId = extractYtId(lesson.youtubeUrl);
      if (!ytId) continue;
      if (!vslByYtId.has(ytId)) vslByYtId.set(ytId, []);
      vslByYtId.get(ytId).push(lesson);
    }

    for (const [ytId, group] of vslByYtId.entries()) {
      const distinctSignKeys = new Set(group.map(l => l.signKey));
      if (group.length > 1 && distinctSignKeys.size > 1) {
        for (const lesson of group) {
          expect(
            lesson.isCompilationWithTimestamp,
            `VSL duplicate ytId=${ytId} across distinct signKeys requires isCompilationWithTimestamp=true on ${lesson.id}`
          ).toBe(true);
          expect(typeof lesson.startSec, `${lesson.id} startSec`).toBe('number');
          expect(typeof lesson.endSec, `${lesson.id} endSec`).toBe('number');
          expect(lesson.endSec, `${lesson.id} endSec > startSec`).toBeGreaterThan(lesson.startSec);
        }
      }
    }

    // Check Speech Tutor (68 lessons)
    const speechByYtId = new Map();
    for (const lesson of SPEECH_LESSONS) {
      const ytId = extractYtId(lesson.youtubeUrl);
      if (!ytId) continue;
      if (!speechByYtId.has(ytId)) speechByYtId.set(ytId, []);
      speechByYtId.get(ytId).push(lesson);
    }

    for (const [ytId, group] of speechByYtId.entries()) {
      const distinctPhonemes = new Set(group.map(l => l.phoneme || l.targetText));
      if (group.length > 1 && distinctPhonemes.size > 1) {
        for (const lesson of group) {
          expect(
            lesson.isCompilationWithTimestamp,
            `Speech duplicate ytId=${ytId} across distinct phonemes requires isCompilationWithTimestamp=true on ${lesson.id}`
          ).toBe(true);
          expect(typeof lesson.startSec, `${lesson.id} startSec`).toBe('number');
          expect(typeof lesson.endSec, `${lesson.id} endSec`).toBe('number');
          expect(lesson.endSec, `${lesson.id} endSec > startSec`).toBeGreaterThan(lesson.startSec);
        }
      }
    }

    // Corpus lessons must have 139 unique full embed URLs (0 exact URL duplicates)
    const corpusUrls = new Set(VSL_CORPUS_LESSONS.map(l => l.youtubeUrl));
    expect(corpusUrls.size).toBe(VSL_CORPUS_LESSONS.length);
  });

  it('(c) Every lesson across VSL, Corpus, and Speech has required metadata and zero LECH_CHU_DE / LOI_NHUNG_HOAC_HONG', () => {
    const unifiedVsl = VslCurriculumMaster.getUnifiedCurriculum(DEFAULT_CURRICULUM);
    for (const lesson of [...DEFAULT_CURRICULUM, ...unifiedVsl, ...VSL_CORPUS_LESSONS]) {
      expect(typeof lesson.id === 'string' && lesson.id.length > 0).toBe(true);
      expect(typeof lesson.title === 'string' && lesson.title.length > 0).toBe(true);
      expect(Boolean(lesson.category || lesson.topic), `${lesson.id} missing category/topic`).toBe(true);
      expect(Boolean(lesson.signKey), `${lesson.id} missing signKey`).toBe(true);
      expect(ALLOWED_STATUSES.has(lesson.videoStatus), `${lesson.id} invalid videoStatus=${lesson.videoStatus}`).toBe(true);
      expect(FORBIDDEN_STATUSES.has(lesson.videoStatus), `${lesson.id} forbidden status=${lesson.videoStatus}`).toBe(false);
    }

    for (const lesson of [...SPEECH_LESSONS, ...EXTENDED_SPEECH_LESSONS]) {
      expect(typeof lesson.id === 'string' && lesson.id.length > 0).toBe(true);
      expect(typeof lesson.title === 'string' && lesson.title.length > 0).toBe(true);
      expect(Boolean(lesson.category || lesson.topic), `${lesson.id} missing category/topic`).toBe(true);
      expect(Boolean(lesson.phoneme || lesson.targetText), `${lesson.id} missing phoneme/targetText`).toBe(true);
      expect(ALLOWED_STATUSES.has(lesson.videoStatus), `${lesson.id} invalid videoStatus=${lesson.videoStatus}`).toBe(true);
      expect(FORBIDDEN_STATUSES.has(lesson.videoStatus), `${lesson.id} forbidden status=${lesson.videoStatus}`).toBe(false);
    }

    // Specific fixed / cleaned lessons check
    const choMotChut = CURATED_VSL_CORE_VIDEOS.lesson_cho_mot_chut;
    expect(choMotChut.youtubeId).toBe('TPU17Hl-GWw');
    expect(choMotChut.isCompilationWithTimestamp).toBe(true);
    expect(choMotChut.startSec).toBe(50);
    expect(choMotChut.endSec).toBe(58);
    expect(choMotChut.videoStatus).toBe('KHOP_NOI_DUNG');

    for (const syncedCoreId of [
      'lesson_giup_do',
      'lesson_xin_loi',
      'lesson_giup_toi',
      'lesson_cuu_toi',
      'lesson_can_bac_si',
      'lesson_uong_thuoc',
      'lesson_hen_gap_lai'
    ]) {
      expect(CURATED_VSL_CORE_VIDEOS[syncedCoreId].youtubeUrl, `${syncedCoreId} should be synced`).not.toBe('');
      expect(CURATED_VSL_CORE_VIDEOS[syncedCoreId].videoStatus, `${syncedCoreId} status`).toBe('KHOP_NOI_DUNG');
    }
    expect(CURATED_VSL_THEME_VIDEOS.theme_5_occupations_society.youtubeUrl).toBe('');
    expect(CURATED_VSL_THEME_VIDEOS.theme_5_occupations_society.videoStatus).toBe('CHO_VIDEO_CHUAN');

    for (const clearedSpeechId of [
      'word_benh_vien',
      'sent_hom_nay_vui',
      'survival_ask_way',
      'sent_can_giup_do',
      'survival_school_question',
      'survival_medical_pain',
      'survival_emergency_help'
    ]) {
      expect(CURATED_SPEECH_VIDEOS[clearedSpeechId].youtubeUrl).toBe('');
      expect(CURATED_SPEECH_VIDEOS[clearedSpeechId].videoStatus).toBe('CHO_VIDEO_CHUAN');
    }
  });

  it('(d) Every non-empty video URL is youtube-nocookie embed + verified public & embeddable in curated_lesson_videos.json', () => {
    const unifiedVsl = VslCurriculumMaster.getUnifiedCurriculum(DEFAULT_CURRICULUM);
    const themes = VslCurriculumMaster.getThemes();

    for (const lesson of unifiedVsl) {
      assertVerifiedManifestUrl(lesson, `vsl:${lesson.id}`);
    }
    for (const theme of themes) {
      assertVerifiedManifestUrl(theme, `theme:${theme.id}`);
    }
    for (const lesson of SPEECH_LESSONS) {
      assertVerifiedManifestUrl(lesson, `speech:${lesson.id}`);
    }
  });

  it('(e) Error 153 prevention contract: HTML referrer meta, iframe referrerpolicy, firebase.json headers, origin param & controller fallback', () => {
    // 1. HTML entrypoints must NOT use no-referrer; iframes must carry strict-origin-when-cross-origin
    for (const htmlName of ['index.html', 'app.html', 'spa.html']) {
      const html = fs.readFileSync(path.resolve(ROOT_DIR, htmlName), 'utf8');
      expect(html, `${htmlName} must not set no-referrer`).not.toMatch(/<meta\s+name="referrer"\s+content="no-referrer"/i);
      expect(html, `${htmlName} must set strict-origin-when-cross-origin`).toMatch(
        /<meta\s+name="referrer"\s+content="strict-origin-when-cross-origin"/i
      );
      if (htmlName !== 'index.html') {
        const iframes = html.match(/<iframe[^>]*YoutubeIframe[^>]*>/gi) || [];
        expect(iframes.length, `${htmlName} should have 2 YouTube iframes`).toBe(2);
        for (const tag of iframes) {
          expect(tag, `${htmlName} iframe missing referrerpolicy`).toContain('referrerpolicy="strict-origin-when-cross-origin"');
        }
      }
    }

    // 2. firebase.json must send Referrer-Policy: strict-origin-when-cross-origin
    const firebaseConfig = JSON.parse(fs.readFileSync(path.resolve(ROOT_DIR, 'firebase.json'), 'utf8'));
    const allHeaders = (firebaseConfig.hosting?.headers || []).flatMap(rule => rule.headers || []);
    const hasReferrerPolicy = allHeaders.some(
      h => h.key === 'Referrer-Policy' && h.value === 'strict-origin-when-cross-origin'
    );
    expect(hasReferrerPolicy, 'firebase.json missing Referrer-Policy: strict-origin-when-cross-origin').toBe(true);

    // 3. Both controllers append &origin= under https:// and reject dead IDs
    const origin = 'https://suachuadanhda-bnh.web.app';
    for (const buildFn of [buildTutorEmbedUrl, buildSpeechEmbedUrl]) {
      const embed = buildFn('https://www.youtube.com/watch?v=RBnMJKW9PnQ&t=42s', origin);
      expect(embed).toContain('https://www.youtube-nocookie.com/embed/RBnMJKW9PnQ');
      expect(embed).toContain('enablejsapi=1');
      expect(embed).toContain('start=42');
      expect(embed).toContain(`origin=${encodeURIComponent(origin)}`);
      expect(buildFn('https://www.youtube-nocookie.com/embed/5m3lX_T6Bbg?autoplay=0&rel=0', origin)).toBe('');
    }

    // 4. CHO_VIDEO_CHUAN lessons resolve cleanly to hasVideo=false (fallback to 3D Avatar / 3D Mouth + step guide)
    const pendingVsl = resolveLessonVideoInfo({
      id: 'lesson_cuu_toi',
      youtubeUrl: '',
      videoUrl: '',
      videoStatus: 'CHO_VIDEO_CHUAN'
    });
    expect(pendingVsl.hasVideo).toBe(false);

    const pendingSpeech = resolveSpeechVideoInfo({
      id: 'word_benh_vien',
      youtubeUrl: '',
      videoUrl: '',
      videoStatus: 'CHO_VIDEO_CHUAN'
    });
    expect(pendingSpeech.hasVideo).toBe(false);

    // 5. Controllers expose dispose() for Error 153 listener cleanup
    const tutorCtrl = new TutorModeController({ dom: {} });
    const speechCtrl = new SpeechTutorController({ dom: {} });
    expect(typeof tutorCtrl.dispose).toBe('function');
    expect(typeof speechCtrl.dispose).toBe('function');
    tutorCtrl.dispose();
    speechCtrl.dispose();
  });
});
