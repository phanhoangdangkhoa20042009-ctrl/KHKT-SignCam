import { describe, it, expect } from 'vitest';
import { DEFAULT_CURRICULUM } from '@/data/signCurriculum.js';
import { VSL_CORPUS_LESSONS } from '@/data/curriculum/vslCorpusLessons.js';
import { SIGN_AVATAR_POSES } from '@/data/signLibrary.js';
import { SignAvatarRenderer } from '@/ui/render/signAvatar.js';
import { ThreeAvatarRenderer } from '@/avatar/threeAvatarRenderer.js';

describe('Curriculum - moi bai hoc phai co pose dung cua chinh bai', () => {
  it('khong trung id va khong trung signKey', () => {
    const ids = DEFAULT_CURRICULUM.map(l => l.id);
    const keys = DEFAULT_CURRICULUM.map(l => l.signKey);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(DEFAULT_CURRICULUM.map(l => [l.id, l.signKey]))('bai %s co pose truc tiep cho signKey %s', (id, signKey) => {
    expect(SIGN_AVATAR_POSES[signKey]).toBeDefined();
    const renderer = Object.create(SignAvatarRenderer.prototype);
    expect(renderer._resolvePoseKey(signKey)).toBe(signKey);
  });

  it('moi pose cua bai hoc co toi thieu 2 frames hop le', () => {
    for (const lesson of DEFAULT_CURRICULUM) {
      const pose = SIGN_AVATAR_POSES[lesson.signKey];
      expect(pose, lesson.id).toBeDefined();
      if (!pose) continue;
      expect(pose.frames.length).toBeGreaterThanOrEqual(2);
      for (const frame of pose.frames) {
        expect(frame.duration).toBeGreaterThan(0);
        expect(frame.lHand).toBeDefined();
        expect(frame.rHand).toBeDefined();
      }
    }
  });
});

describe('33-Video Corpus Curriculum - moi bai hoc phai map pose hop le tren Robot 3D va 2D fallback', () => {
  const threeRenderer = Object.create(ThreeAvatarRenderer.prototype);
  const twoDRenderer = Object.create(SignAvatarRenderer.prototype);

  it('khong trung id va bao phu du 33 video nguon', () => {
    const ids = VSL_CORPUS_LESSONS.map(l => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    const videos = new Set(VSL_CORPUS_LESSONS.map(l => l.sourceVideo.videoNum));
    expect(videos.size).toBe(33);
  });

  it('moi bai hoc 33-video resolve poseKey va moi token poseSequence tren ThreeAvatarRenderer', () => {
    for (const lesson of VSL_CORPUS_LESSONS) {
      expect(threeRenderer._resolvePoseKey(lesson.poseKey), `${lesson.id} poseKey=${lesson.poseKey}`).toBeTruthy();
      expect(lesson.poseSequence.length).toBeGreaterThanOrEqual(1);
      for (const token of lesson.poseSequence) {
        expect(threeRenderer._resolvePoseKey(token), `${lesson.id} sequence token=${token}`).toBeTruthy();
      }
    }
  });

  it('moi bai hoc 33-video co 2D signKey hop le trong SIGN_AVATAR_POSES', () => {
    for (const lesson of VSL_CORPUS_LESSONS) {
      const resolved = twoDRenderer._resolvePoseKey(lesson.signKey);
      expect(resolved, lesson.id).toBeTruthy();
      const pose = SIGN_AVATAR_POSES[resolved];
      expect(pose, `${lesson.id} -> ${resolved}`).toBeDefined();
      expect(pose.frames.length).toBeGreaterThanOrEqual(1);
    }
  });
});
