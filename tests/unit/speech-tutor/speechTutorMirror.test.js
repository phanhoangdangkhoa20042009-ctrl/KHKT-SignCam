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

  it('TabLifecycleManager onActivate SPEECH_TUTOR phai gan lai speechMirrorVideo sau khi camera khoi dong', () => {
    const main = readFileSync('src/main.js', 'utf8');

    // Tim activateWithCamera function
    const activateStart = main.indexOf('const activateWithCamera');
    expect(activateStart).toBeGreaterThan(-1);

    // Tim ket thuc cua activateWithCamera function (tim '};' dau tien SAU 'return _ensureCameraForMode' hoac gan cuoi)
    const ensureIdx = main.indexOf('_ensureCameraForMode', activateStart);
    expect(ensureIdx).toBeGreaterThan(-1);

    // Tim 'speechMirrorVideo' trong activateWithCamera
    const speechIdx = main.indexOf('speechMirrorVideo', activateStart);
    expect(speechIdx).toBeGreaterThan(-1);

    // _ensureCameraForMode phai xuat hien TRUOC speechMirrorVideo trong activateWithCamera
    expect(ensureIdx).toBeLessThan(speechIdx);

    // Kiem tra SPEECH_TUTOR mode su dung activateWithCamera
    const registerStart = main.indexOf('_registerModeLifecycles()');
    const registerEnd = main.indexOf('_disposeMode(modeId)', registerStart);
    const registerBody = main.slice(registerStart, registerEnd);
    expect(registerBody).toContain('SPEECH_TUTOR');
    expect(registerBody).toContain('activateWithCamera(UserModes.SPEECH_TUTOR)');
  });
});
