import { describe, it, expect } from 'vitest';
import { DEFAULT_CURRICULUM } from '@/data/signCurriculum.js';
import { SIGN_AVATAR_POSES } from '@/data/signLibrary.js';
import { SignAvatarRenderer } from '@/ui/render/signAvatar.js';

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
