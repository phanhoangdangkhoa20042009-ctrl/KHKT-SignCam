import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  CORE_CALIBRATED_PROCEDURAL_KEYS,
  isCoreCalibratedPoseKey,
  loadVslMotionLibrary,
  setVslMotionLibrary,
  clearVslMotionLibrary,
  getVslMotionClip,
  hasMotionClip,
  getMotionSourceForPose,
  applyVslMotionClip
} from '../../../src/avatar/motion/vslMotionLibrary.js';
import { ThreeAvatarRenderer } from '../../../src/avatar/threeAvatarRenderer.js';
import { buildRobotTeachingPlan } from '../../../src/conversation/vietnameseToSignParser.js';
import { SignNetInference } from '../../../src/domains/sign-recognition/signNetInference.js';

function makeValidClip(extra = {}) {
  const arm = {
    shoulderQ: [0, 0, 0, 1],
    elbowQ: [0, 0, 0, 1],
    forearmTwistY: 0,
    wristQ: [0, 0, 0, 1],
    fingers: [0.1, 0.1, 0.1, 0.1, 0.1]
  };
  return {
    durationSec: 1.4,
    twoHanded: false,
    keyframes: [
      { t: 0, rightArm: arm, leftArm: null },
      { t: 1, rightArm: arm, leftArm: null }
    ],
    ...extra
  };
}

describe('vslMotionLibrary core calibrated priority & content-type guards', () => {
  const realCorpusPath = path.resolve(process.cwd(), 'public/models/vsl_robot_motion_library.json');
  const realCorpusData = JSON.parse(fs.readFileSync(realCorpusPath, 'utf8'));

  beforeEach(() => {
    clearVslMotionLibrary();
  });

  afterEach(() => {
    clearVslMotionLibrary();
    vi.unstubAllGlobals();
  });

  it('defines all 20 CORE_CALIBRATED_PROCEDURAL_KEYS and treats letter_* as core calibrated', () => {
    const expectedCore = [
      'chao_ban', 'cam_on', 'xin_loi', 'tam_biet', 'yeu_thuong',
      'giup_do', 'giup_toi', 'cuu_toi', 'uong_nuoc', 'can_nuoc',
      'doi_bung', 'dau_met', 'nha_ve_sinh', 'dong_y', 'khong_dong_y',
      'dung_lai', 'tuyet_voi', 'khoe_khong', 'me_oi', 'bo_oi'
    ];
    expect(CORE_CALIBRATED_PROCEDURAL_KEYS.size).toBe(20);
    for (const key of expectedCore) {
      expect(CORE_CALIBRATED_PROCEDURAL_KEYS.has(key)).toBe(true);
      expect(isCoreCalibratedPoseKey(key)).toBe(true);
    }
    expect(isCoreCalibratedPoseKey('letter_a')).toBe(true);
    expect(isCoreCalibratedPoseKey('letter_z')).toBe(true);
    expect(isCoreCalibratedPoseKey('mua_xuan')).toBe(false);
    expect(isCoreCalibratedPoseKey('gia_dinh')).toBe(false);
  });

  it('auto-loaded real corpus JSON does NOT override chao_ban, cam_on, giup_do, yeu_thuong or letter_* unless verifiedCanonical: true', async () => {
    const corpusClone = {
      ...realCorpusData,
      signs: {
        ...realCorpusData.signs,
        letter_a: makeValidClip()
      }
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) },
      json: async () => corpusClone
    }));

    const loaded = await loadVslMotionLibrary();
    expect(loaded).not.toBeNull();

    // Core keys present in corpus JSON must stay on Gate-4 calibrated procedural
    for (const coreKey of ['chao_ban', 'cam_on', 'giup_do', 'yeu_thuong', 'letter_a']) {
      expect(corpusClone.signs[coreKey]).toBeDefined();
      expect(getVslMotionClip(coreKey)).toBeNull();
      expect(hasMotionClip(coreKey)).toBe(false);
      expect(getMotionSourceForPose(coreKey)).toBe('procedural');
      // Caller opting in explicitly can still access the raw clip
      expect(getVslMotionClip(coreKey, { includeCoreVideoOverride: true })).not.toBeNull();
      expect(getMotionSourceForPose(coreKey, { includeCoreVideoOverride: true })).toBe('video_3d');
    }

    // Verified canonical clip IS allowed to play via video_3d even for a core key
    clearVslMotionLibrary();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({
        signs: {
          chao_ban: makeValidClip({ verifiedCanonical: true }),
          cam_on: makeValidClip()
        }
      })
    }));
    await loadVslMotionLibrary();
    expect(getVslMotionClip('chao_ban')).not.toBeNull();
    expect(hasMotionClip('chao_ban')).toBe(true);
    expect(getMotionSourceForPose('chao_ban')).toBe('video_3d');
    expect(getVslMotionClip('cam_on')).toBeNull();
    expect(getMotionSourceForPose('cam_on')).toBe('procedural');
  });

  it('auto-loaded real corpus JSON DOES play non-core corpus clips (mua_xuan, gia_dinh, ban_hang, etc.) via video_3d', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json; charset=utf-8' },
      json: async () => realCorpusData
    }));

    const loaded = await loadVslMotionLibrary();
    expect(loaded).not.toBeNull();

    for (const corpusKey of ['mua_xuan', 'gia_dinh', 'ban_hang', 'anh_trai']) {
      expect(realCorpusData.signs[corpusKey]).toBeDefined();
      expect(getVslMotionClip(corpusKey)).not.toBeNull();
      expect(hasMotionClip(corpusKey)).toBe(true);
      expect(getMotionSourceForPose(corpusKey)).toBe('video_3d');
    }
  });

  it('explicit setVslMotionLibrary(...) test injection allows video_3d for any key including core keys', () => {
    setVslMotionLibrary({
      signs: {
        chao_ban: makeValidClip(),
        cam_on: makeValidClip(),
        giup_do: makeValidClip(),
        yeu_thuong: makeValidClip(),
        letter_a: makeValidClip(),
        mua_xuan: makeValidClip()
      }
    });

    for (const key of ['chao_ban', 'cam_on', 'giup_do', 'yeu_thuong', 'letter_a', 'mua_xuan']) {
      expect(getVslMotionClip(key)).not.toBeNull();
      expect(hasMotionClip(key)).toBe(true);
      expect(getMotionSourceForPose(key)).toBe('video_3d');
    }
  });

  it('rejects Vite SPA HTML fallback responses (text/html) in loadVslMotionLibrary and SignNetInference.loadManifest without calling json()', async () => {
    const motionJsonSpy = vi.fn().mockRejectedValue(new SyntaxError('Unexpected token <'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'text/html; charset=utf-8' },
      json: motionJsonSpy
    }));

    const motionLib = await loadVslMotionLibrary('/models/vsl_robot_motion_library.json');
    expect(motionLib).toBeNull();
    expect(motionJsonSpy).not.toHaveBeenCalled();

    const manifestJsonSpy = vi.fn().mockRejectedValue(new SyntaxError('Unexpected token <'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'text/html; charset=utf-8' },
      json: manifestJsonSpy
    }));

    const signNet = new SignNetInference({ modelPath: '/models/signnet_int8.onnx' });
    const ok = await signNet.loadManifest('/models/signnet_int8.manifest.json');
    expect(ok).toBe(false);
    expect(manifestJsonSpy).not.toHaveBeenCalled();
  });

  it('Gate 4 regression: cua_ai motion clip keeps wrist in front of torso (z >= 0.145) with elbow.z === 0', () => {
    setVslMotionLibrary(realCorpusData);
    const rig = Object.create(ThreeAvatarRenderer.prototype);
    rig.scene = new THREE.Scene();
    rig._buildHumanoidSkeleton();

    for (const t of [0.0, 0.35, 0.714, 1.0, 1.35]) {
      const ok = applyVslMotionClip(rig, 'cua_ai', t, { duration: 1.4 });
      expect(ok).toBe(true);
      rig.rootGroup.updateMatrixWorld(true);
      const wristWorld = new THREE.Vector3();
      rig.rightArm.wristGroup.getWorldPosition(wristWorld);
      expect(wristWorld.z).toBeGreaterThanOrEqual(0.145);
      expect(rig.rightArm.elbowGroup.rotation.z).toBe(0);
    }
  });

  it('buildRobotTeachingPlan bridges Vietnamese sentences to 3D Robot poseKeys with zero letter_* hijack on known VSL vocab', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => realCorpusData
    }));
    await loadVslMotionLibrary();

    const plan = buildRobotTeachingPlan('Xin chào, gia đình bạn khỏe không?', { vslGrammar: true });
    expect(plan.poseKeys.length).toBeGreaterThanOrEqual(3);
    expect(plan.hasFingerspelling).toBe(false);
    expect(plan.poseKeys.some((k) => k.startsWith('letter_'))).toBe(false);
    expect(plan.nmmTag).toBe('question');
    const giaDinhStep = plan.steps.find((s) => s.poseKey === 'gia_dinh');
    expect(giaDinhStep).toBeDefined();
    expect(giaDinhStep.motionSource).toBe('video_3d');
  });
});
