import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MODE_CONFIGS, UserModes } from '@/config/modes.js';

describe('Speech Tutor mirror - Phase 4', () => {
  it('SPEECH_TUTOR phai bat camera truoc va Face de guong khau hinh chay', () => {
    const cfg = MODE_CONFIGS[UserModes.SPEECH_TUTOR];
    expect(cfg.cameraFacing).toBe('user');
    expect(cfg.useFace).toBe(true);
    expect(cfg.mirrored).toBe(true);
  });

  it('_switchMode phai gan lai speechMirrorVideo sau khi camera khoi dong', () => {
    const main = readFileSync('src/main.js', 'utf8');
    const start = main.indexOf('async _switchMode');
    const end = main.indexOf('_initRouter()', start);
    const body = main.slice(start, end);
    expect(body).toContain('speechMirrorVideo');
    expect(body.indexOf('_ensureCameraForMode')).toBeLessThan(body.indexOf('speechMirrorVideo'));
  });
});
