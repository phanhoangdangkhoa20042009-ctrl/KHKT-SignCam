import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { CURATED_VSL_CORE_VIDEOS } from '../../../src/data/curriculum/vslCurriculumMaster.js';
import { AVATAR_VOCAB_LIST } from '../../../src/ui/controllers/AvatarHeroController.js';

describe('Curriculum & Quick-Phrase Parity Guard (Phase 3 / KI-03, KI-04)', () => {
  it('marks un-timestamped compilation videos as CAN_TIMESTAMP, never falsely KHOP_NOI_DUNG', () => {
    const unTimestampedKeys = [
      'lesson_chao',
      'lesson_nuoc',
      'lesson_dong_y',
      'lesson_tuyet_voi',
      'lesson_ve_sinh',
      'lesson_dau_bung',
      'lesson_hen_gap_lai'
    ];
    for (const key of unTimestampedKeys) {
      const meta = CURATED_VSL_CORE_VIDEOS[key];
      expect(meta, `${key} missing`).toBeDefined();
      expect(meta.isCompilationWithTimestamp, `${key} has no verified timestamp`).toBe(false);
      expect(meta.videoStatus, `${key} must be isolated as CAN_TIMESTAMP`).toBe('CAN_TIMESTAMP');
    }
  });

  it('audits AVATAR_VOCAB_LIST (27 buttons) against vsl_robot_motion_library.json honestly', () => {
    const lib = JSON.parse(fs.readFileSync(path.resolve('public/models/vsl_robot_motion_library.json'), 'utf8'));
    const signs = lib.signs || {};
    const missing = AVATAR_VOCAB_LIST.filter((v) => !signs[v.id]).map((v) => v.id);
    // Do not allow coverage to silently regress beyond the 4 documented gaps pending human review
    expect(AVATAR_VOCAB_LIST).toHaveLength(27);
    expect(missing.length).toBeLessThanOrEqual(4);
    for (const id of Object.keys(signs)) {
      if (signs[id]?.verifiedCanonical === true) {
        expect(signs[id].keyframes.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
