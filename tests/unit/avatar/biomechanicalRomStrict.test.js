import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { BIOMECHANICAL_LIMITS } from '../../../src/avatar/motion/biomechanicalConstraints.js';

describe('Biomechanical ROM strict human bounds (KI-02)', () => {
  it('locks forearmTwistY to realistic human pronation/supination (~±80°), never 180°', () => {
    expect(BIOMECHANICAL_LIMITS.forearmTwistY[0]).toBeGreaterThanOrEqual(-1.45);
    expect(BIOMECHANICAL_LIMITS.forearmTwistY[1]).toBeLessThanOrEqual(1.45);
    expect(BIOMECHANICAL_LIMITS.elbowZ).toEqual([0, 0]);
  });

  it('has zero hardcoded twist() calls exceeding ±1.40 rad in procedural pose files', () => {
    const poseFiles = ['corpusPoses.js', 'dailyNeedsPoses.js', 'greetingsPoses.js', 'medicalSosPoses.js'];
    for (const file of poseFiles) {
      const txt = fs.readFileSync(path.resolve('src/avatar/poses', file), 'utf8');
      const matches = [...txt.matchAll(/twist\([^,]+,\s*(-?[0-9.]+)\)/g)];
      for (const m of matches) {
        const val = parseFloat(m[1]);
        expect(Math.abs(val), `${file} twist=${val}`).toBeLessThanOrEqual(1.40 + 1e-6);
      }
    }
  });

  it('has zero keyframes in vsl_robot_motion_library.json exceeding ±1.40 rad forearmTwistY', () => {
    const lib = JSON.parse(fs.readFileSync(path.resolve('public/models/vsl_robot_motion_library.json'), 'utf8'));
    for (const poolName of ['signs', 'sentences']) {
      for (const [key, clip] of Object.entries(lib[poolName] || {})) {
        for (const kf of clip.keyframes || []) {
          for (const side of ['rightArm', 'leftArm']) {
            const arm = kf[side];
            if (!arm) continue;
            expect(Number.isFinite(arm.forearmTwistY), `${poolName}.${key}.${side}`).toBe(true);
            expect(Math.abs(arm.forearmTwistY), `${poolName}.${key}.${side}`).toBeLessThanOrEqual(1.40 + 1e-6);
          }
        }
      }
    }
  });
});
