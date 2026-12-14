import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi } from 'vitest';
import {
  CORPUS_VIDEO_INDEX,
  VSL_CORPUS_TOPICS,
  VSL_CORPUS_LESSONS,
  VslCorpusCurriculum
} from '@/data/curriculum/vslCorpusLessons.js';
import { VSL_THEMES, VslCurriculumMaster } from '@/data/curriculum/vslCurriculumMaster.js';
import { DEFAULT_CURRICULUM } from '@/data/signCurriculum.js';
import { SIGN_AVATAR_POSES } from '@/data/signLibrary.js';
import { ThreeAvatarRenderer } from '@/avatar/threeAvatarRenderer.js';
import { SignAvatarRenderer } from '@/ui/render/signAvatar.js';
import { TutorModeController } from '@/ui/controllers/TutorModeController.js';

const CAPTIONS_PATH = path.resolve(process.cwd(), 'data/processed/local_33_videos_captions.json');
const CAPTIONS_DATA = JSON.parse(fs.readFileSync(CAPTIONS_PATH, 'utf8'));
const WINDOW_BY_ID = new Map(CAPTIONS_DATA.windows.map(w => [w.global_id, w]));

describe('Standardized 33-Video VSL Corpus Curriculum', () => {
  it('bao phủ đầy đủ 15 chủ đề đời sống chuẩn hóa và toàn bộ 33/33 video thực tế', () => {
    const topics = VslCorpusCurriculum.getTopics();
    expect(topics).toHaveLength(15);
    expect(topics.every(t => t.lessonCount > 0)).toBe(true);

    const videoNumsCovered = new Set(VSL_CORPUS_LESSONS.map(l => l.sourceVideo.videoNum));
    expect(videoNumsCovered.size).toBe(33);
    for (let v = 1; v <= 33; v++) {
      expect(videoNumsCovered.has(v), `Video #${v} missing from curriculum`).toBe(true);
      expect(CORPUS_VIDEO_INDEX[v]).toBeDefined();
    }

    const stats = VslCorpusCurriculum.getStats();
    expect(stats.totalTopics).toBe(15);
    expect(stats.totalLessons).toBe(VSL_CORPUS_LESSONS.length);
    expect(stats.totalSourceVideos).toBe(33);
    expect(stats.totalSigners).toBe(11);
  });

  it('mỗi bài học có ID duy nhất, 3 bước hướng dẫn đầy đủ, độ khó hợp lệ và liên kết đúng chủ đề', () => {
    const validTopicIds = new Set(VSL_CORPUS_TOPICS.map(t => t.id));
    const validThemeIds = new Set(VSL_THEMES.map(t => t.id));
    const validLevels = new Set(['Cơ bản', 'Trung cấp', 'Nâng cao']);
    const seenIds = new Set();

    for (const lesson of VSL_CORPUS_LESSONS) {
      expect(seenIds.has(lesson.id), `Duplicate lesson id ${lesson.id}`).toBe(false);
      seenIds.add(lesson.id);

      expect(validTopicIds.has(lesson.topicId), lesson.id).toBe(true);
      expect(validThemeIds.has(lesson.themeId), lesson.id).toBe(true);
      expect(validLevels.has(lesson.difficulty), lesson.id).toBe(true);
      expect(lesson.title.length).toBeGreaterThan(0);
      expect(lesson.description.length).toBeGreaterThan(10);
      expect(lesson.instruction.length).toBeGreaterThan(10);
      expect(lesson.tips.length).toBeGreaterThan(10);

      expect(lesson.steps).toHaveLength(3);
      expect(lesson.steps.map(s => s.step)).toEqual([1, 2, 3]);
      for (const s of lesson.steps) {
        expect(s.text.length).toBeGreaterThan(10);
      }
    }
  });

  it('mọi metadata sourceVideo khớp chính xác 100% với data/processed/local_33_videos_captions.json', () => {
    for (const lesson of VSL_CORPUS_LESSONS) {
      const sv = lesson.sourceVideo;
      expect(sv, lesson.id).toBeDefined();
      const rawWin = WINDOW_BY_ID.get(sv.windowId);
      expect(rawWin, `${lesson.id} -> ${sv.windowId}`).toBeDefined();
      expect(sv.videoNum).toBe(rawWin.video_num);
      expect(sv.videoId).toBe(rawWin.video_id);
      expect(sv.filename).toBe(rawWin.filename);
      expect(sv.signerId).toBe(rawWin.signer_id);
      expect(sv.startSec).toBe(rawWin.start_sec);
      expect(sv.endSec).toBe(rawWin.end_sec);
      expect(sv.captionVi).toBe(rawWin.caption_vi);
      expect(sv.endSec).toBeGreaterThan(sv.startSec);
    }
  });

  it('100% bài học chuẩn hóa ánh xạ poseKey & poseSequence hợp lệ trên ThreeAvatarRenderer và signKey hợp lệ trên 2D fallback', () => {
    const threeRenderer = Object.create(ThreeAvatarRenderer.prototype);
    const twoDRenderer = Object.create(SignAvatarRenderer.prototype);

    for (const lesson of VSL_CORPUS_LESSONS) {
      const resolvedPose = threeRenderer._resolvePoseKey(lesson.poseKey);
      expect(resolvedPose, `${lesson.id} poseKey=${lesson.poseKey}`).toBeTruthy();

      expect(Array.isArray(lesson.poseSequence)).toBe(true);
      expect(lesson.poseSequence.length).toBeGreaterThanOrEqual(1);
      for (const token of lesson.poseSequence) {
        expect(threeRenderer._resolvePoseKey(token), `${lesson.id} token=${token}`).toBeTruthy();
      }

      const resolved2d = twoDRenderer._resolvePoseKey(lesson.signKey);
      expect(resolved2d, `${lesson.id} signKey=${lesson.signKey}`).toBeTruthy();
      expect(SIGN_AVATAR_POSES[resolved2d], `${lesson.id} SIGN_AVATAR_POSES[${resolved2d}]`).toBeDefined();
    }
  });

  it('hỗ trợ lọc theo chủ đề, độ khó, số video và tìm kiếm tiếng Việt không dấu', () => {
    const nature = VslCorpusCurriculum.getLessonsByTopic('thien_nhien');
    expect(nature).toHaveLength(5);
    expect(nature.map(l => l.title)).toContain('Mây / Đám mây');

    const v30Snacks = VslCorpusCurriculum.getLessonsByVideo(30);
    expect(v30Snacks.length).toBeGreaterThanOrEqual(6);
    expect(v30Snacks.every(l => l.topicId === 'an_vat')).toBe(true);

    const searchNoDiacritics = VslCorpusCurriculum.search('banh trung thu');
    expect(searchNoDiacritics.some(l => l.id === 'corpus_v26_banh_trung_thu')).toBe(true);

    const unified = VslCurriculumMaster.getUnifiedCurriculum(DEFAULT_CURRICULUM);
    expect(unified.length).toBe(DEFAULT_CURRICULUM.length + VSL_CORPUS_LESSONS.length);
    expect(unified[0].id).toBe(DEFAULT_CURRICULUM[0].id);
  });

  it('TutorModeController hợp nhất giáo trình, lọc theo chủ đề và phát poseSequence/poseKey trên 3D vrmEngine', () => {
    const playSign = vi.fn();
    const playSequence = vi.fn();
    const fallbackPlaySign = vi.fn();

    const mockDom = {
      tutorPoseBadge: { textContent: '' },
      lessonDescriptionText: { textContent: '' },
      tutorTipsBox: { textContent: '' },
      tutorStepsList: { innerHTML: '' },
      iconTutorPlay: { textContent: '' },
      textTutorPlay: { textContent: '' }
    };
    const mockApp = {
      dom: mockDom,
      gestureEvaluator: { resetLesson: vi.fn() },
      showToast: vi.fn()
    };

    const ctrl = new TutorModeController(mockApp);
    ctrl.tutorAvatarRenderer = {
      vrmEngine: { playSign, playSequence },
      playSign: fallbackPlaySign
    };

    const tabs = ctrl.getTopicTabs();
    expect(tabs[0].id).toBe('all');
    expect(tabs[1].id).toBe('core');
    expect(tabs.length).toBe(17); // all + core + 15 corpus topics

    ctrl.setTopicFilter('thien_nhien');
    expect(ctrl.getFilteredLessons()).toHaveLength(5);

    ctrl.setSearchQuery('cau vong');
    const filtered = ctrl.getFilteredLessons();
    expect(filtered).toHaveLength(1);
    expect(filtered[0].poseKey).toBe('cau_vong');

    // Single-pose corpus lesson dispatches playSign(poseKey) on 3D vrmEngine
    ctrl.loadTutorLesson(filtered[0]);
    expect(playSign).toHaveBeenCalledWith('cau_vong');
    expect(mockDom.lessonDescriptionText.textContent).toContain('Video #05');
    expect(mockDom.tutorStepsList.innerHTML).toContain('Bước 1');
    expect(mockDom.tutorStepsList.innerHTML).toContain('Bước 3');

    // Multi-word corpus lesson dispatches playSequence(poseSequence) on 3D vrmEngine
    const compoundLesson = VslCorpusCurriculum.getLessonById('corpus_v08_nha_ban_o_dau');
    expect(compoundLesson).toBeDefined();
    ctrl.loadTutorLesson(compoundLesson);
    expect(playSequence).toHaveBeenCalledWith(compoundLesson.poseSequence);

    // 2D fallback while vrmEngine is still loading, then auto-upgrades once _loadVRMEngine resolves
    const lazyPlaySequence = vi.fn();
    ctrl.tutorAvatarRenderer = {
      vrmEngine: null,
      playSign: fallbackPlaySign,
      _loadVRMEngine: () => Promise.resolve({ playSign: vi.fn(), playSequence: lazyPlaySequence })
    };
    ctrl.loadTutorLesson(compoundLesson);
    expect(fallbackPlaySign).toHaveBeenCalledWith(compoundLesson.signKey);
    return Promise.resolve().then(() => {
      expect(lazyPlaySequence).toHaveBeenCalledWith(compoundLesson.poseSequence);
    });
  });
});
