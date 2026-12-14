import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { ThreeAvatarRenderer } from '../../../src/avatar/threeAvatarRenderer.js';
import { SUPPORTED_POSE_KEYS, resolvePoseKey } from '../../../src/avatar/poses/poseKeyResolver.js';
import { AvatarHeroController, AVATAR_VOCAB_LIST } from '../../../src/ui/controllers/AvatarHeroController.js';
import { parseVietnameseToSignGloss } from '../../../src/conversation/vietnameseToSignParser.js';
import { GRAMMAR_RULES } from '../../../src/conversation/sentenceBuilder.js';
import { VSL_LEXICON } from '../../../src/conversation/vslGrammarEngine.js';
import { DEFAULT_CURRICULUM } from '../../../src/data/signCurriculum.js';
import { VSL_CORPUS_LESSONS } from '../../../src/data/curriculum/vslCorpusLessons.js';
import { GlobalEventBinder } from '../../../src/app/ui/globalEventBinder.js';
import { QualityGate4 } from '../../../src/recognition/evaluation/qualityGate4.ts';

const CORE_20_VSL_SIGNS = [
  // Zone 1: Head / Temple / Cheek
  'chao_ban', 'nghi_ngoi', 'dau_met', 'hieu_khong',
  // Zone 2: Chin / Mouth / Stomach
  'cam_on', 'uong_nuoc', 'an', 'doi_bung',
  // Zone 3: Chest / Heart
  'toi', 'xin_loi', 'yeu_thuong',
  // Zone 4: Forward Push / Hold / Emphatic
  'dung_lai', 'khong_dong_y', 'dong_y', 'tuyet_voi',
  // Zone 5: 2-Hand Symmetric / Interactive
  'giup_do', 'di_benh_vien', 'rat_vui', 'khoe_khong', 'muon'
];

function createHeadlessThreeAvatar() {
  const renderer = Object.create(ThreeAvatarRenderer.prototype);
  renderer.scene = new THREE.Scene();
  renderer.animDuration = 2.0;
  renderer.wordDuration = ThreeAvatarRenderer.DEFAULT_WORD_DURATION;
  renderer.speedMultiplier = 1.0;
  renderer.breathTime = 0;
  renderer.idleTime = 0;
  renderer.blinkTime = 0;
  renderer.isBlinking = false;
  renderer.liveMirrorEnabled = false;
  renderer._springVelocities = {};
  renderer.sequenceQueue = [];
  renderer.sequenceIndex = 0;
  renderer.sequenceTimer = 0;
  renderer.isPlaying = false;
  renderer.isRendering = false;
  renderer.rafId = null;
  renderer.currentPoseKey = null;
  renderer.startRenderLoop = vi.fn(() => { renderer.isRendering = true; });
  renderer.pauseRenderLoop = vi.fn(() => { renderer.isRendering = false; renderer.rafId = null; });
  renderer.renderSingleFrame = vi.fn();
  renderer._buildHumanoidSkeleton();
  return renderer;
}

function getFingerCurlVector(arm) {
  // _curlFinger sets phalanx.rotation.x = -curlFactor * 1.05
  return arm.fingers.map((f) => -(f.phalanxes[0]?.rotation.x || 0) / 1.05);
}

function samplePoseGeometry(renderer, poseKey, phase = 0.5, includeKeyframe = true) {
  const t = phase * renderer.animDuration;
  renderer._resetToRestPose();
  renderer._applySignPose(poseKey, t);
  if (includeKeyframe) {
    renderer._applyMultiKeyframeMotion(poseKey, t);
  }
  renderer._enforceArmConstraints(renderer.rightArm, 1);
  renderer._enforceArmConstraints(renderer.leftArm, -1);
  renderer.rootGroup.updateMatrixWorld(true);

  const rightWrist = new THREE.Vector3();
  const leftWrist = new THREE.Vector3();
  const rightShoulder = new THREE.Vector3();
  const rightElbow = new THREE.Vector3();
  const leftShoulder = new THREE.Vector3();
  const leftElbow = new THREE.Vector3();
  renderer.rightArm.wristGroup.getWorldPosition(rightWrist);
  renderer.leftArm.wristGroup.getWorldPosition(leftWrist);
  renderer.rightArm.group.getWorldPosition(rightShoulder);
  renderer.rightArm.elbowGroup.getWorldPosition(rightElbow);
  renderer.leftArm.group.getWorldPosition(leftShoulder);
  renderer.leftArm.elbowGroup.getWorldPosition(leftElbow);

  const rightWristQuat = new THREE.Quaternion();
  const leftWristQuat = new THREE.Quaternion();
  const rightShoulderQuat = new THREE.Quaternion();
  const rightElbowQuat = new THREE.Quaternion();
  const leftShoulderQuat = new THREE.Quaternion();
  const leftElbowQuat = new THREE.Quaternion();
  renderer.rightArm.wristGroup.getWorldQuaternion(rightWristQuat);
  renderer.leftArm.wristGroup.getWorldQuaternion(leftWristQuat);
  renderer.rightArm.group.getWorldQuaternion(rightShoulderQuat);
  renderer.rightArm.elbowGroup.getWorldQuaternion(rightElbowQuat);
  renderer.leftArm.group.getWorldQuaternion(leftShoulderQuat);
  renderer.leftArm.elbowGroup.getWorldQuaternion(leftElbowQuat);

  const rightPalmNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(rightWristQuat).normalize();
  const leftPalmNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(leftWristQuat).normalize();

  const rightUpper = rightElbow.clone().sub(rightShoulder);
  const rightForearm = rightWrist.clone().sub(rightElbow);
  const rightElbowFlexionDeg = rightUpper.lengthSq() > 1e-8 && rightForearm.lengthSq() > 1e-8
    ? rightUpper.angleTo(rightForearm) * (180 / Math.PI)
    : 0;

  return {
    poseKey,
    phase,
    rightWrist,
    leftWrist,
    rightElbowX: renderer.rightArm.elbowGroup.rotation.x,
    leftElbowX: renderer.leftArm.elbowGroup.rotation.x,
    rightElbowRot: renderer.rightArm.elbowGroup.rotation.clone(),
    leftElbowRot: renderer.leftArm.elbowGroup.rotation.clone(),
    rightCurls: getFingerCurlVector(renderer.rightArm),
    leftCurls: getFingerCurlVector(renderer.leftArm),
    rightWristRot: renderer.rightArm.wristGroup.rotation.clone(),
    leftWristRot: renderer.leftArm.wristGroup.rotation.clone(),
    rightPalmNormal,
    leftPalmNormal,
    rightElbowFlexionDeg,
    jointPositions: [rightShoulder, rightElbow, rightWrist, leftShoulder, leftElbow, leftWrist],
    jointQuaternions: [rightShoulderQuat, rightElbowQuat, rightWristQuat, leftShoulderQuat, leftElbowQuat, leftWristQuat]
  };
}

function l1Delta(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.abs((a[i] || 0) - (b[i] || 0));
  }
  return sum;
}

function fmtVec(v) {
  return `[${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)}]`;
}

describe('Gate 4: Quantitative 3D VSL Pose Divergence, Anatomical Zone Placement & Sentence Flow', () => {
  it('20 core VSL signs have 0 clipping across phases [0, 0.25, 0.5, 0.75], hit true anatomical body zones, median pairwise separation >= 0.18m, and 0 near-identical pairs', () => {
    const renderer = createHeadlessThreeAvatar();
    expect(CORE_20_VSL_SIGNS).toHaveLength(20);

    // 1. Multi-phase safety check (0 torso clipping, 0 inverted elbows across full animation cycle)
    let multiPhaseMinZ = Infinity;
    for (const poseKey of CORE_20_VSL_SIGNS) {
      for (const ph of [0.0, 0.25, 0.5, 0.75]) {
        const sp = samplePoseGeometry(renderer, poseKey, ph, true);
        multiPhaseMinZ = Math.min(multiPhaseMinZ, sp.rightWrist.z, sp.leftWrist.z);
        expect(sp.rightWrist.z, `${poseKey}@${ph} rightWrist.z`).toBeGreaterThan(0.12);
        expect(sp.leftWrist.z, `${poseKey}@${ph} leftWrist.z`).toBeGreaterThan(0.12);
        expect(sp.rightElbowX, `${poseKey}@${ph} rightElbowX`).toBeLessThan(0);
        expect(sp.leftElbowX, `${poseKey}@${ph} leftElbowX`).toBeLessThan(0);
      }
    }

    // 2. Sample mid-motion (phase=0.5) geometry & print world wrist coords for inspection
    const samples = CORE_20_VSL_SIGNS.map((poseKey) => samplePoseGeometry(renderer, poseKey, 0.5, true));
    const byKey = Object.fromEntries(samples.map((s) => [s.poseKey, s]));

    const coordLines = samples.map((s) => `  ${s.poseKey.padEnd(14)} RW=${fmtVec(s.rightWrist)} LW=${fmtVec(s.leftWrist)}`);
    console.log(`[GATE 4 WORLD COORDS @ phase=0.5]\n${coordLines.join('\n')}`);

    // 3. True anatomical body-zone placement assertions
    // Centerline face/mouth/chest/stomach signs MUST reach body centerline (|RW.x| <= 0.14m)
    for (const centerKey of ['toi', 'xin_loi', 'an', 'uong_nuoc', 'dau_met', 'doi_bung']) {
      expect(Math.abs(byKey[centerKey].rightWrist.x), `${centerKey} |RW.x|`).toBeLessThanOrEqual(0.14);
    }

    // Vertical body-zone hierarchy: Forehead > Mouth > Chest > Stomach
    expect(byKey.dau_met.rightWrist.y, 'dau_met forehead Y').toBeGreaterThanOrEqual(0.56);
    expect(byKey.uong_nuoc.rightWrist.y, 'uong_nuoc mouth Y').toBeGreaterThanOrEqual(0.44);
    expect(byKey.doi_bung.rightWrist.y, 'doi_bung stomach Y').toBeLessThanOrEqual(0.16);
    expect(byKey.dau_met.rightWrist.y).toBeGreaterThan(byKey.toi.rightWrist.y + 0.18);
    expect(byKey.toi.rightWrist.y).toBeGreaterThan(byKey.doi_bung.rightWrist.y + 0.12);

    // Zone 1 high wide right wave & temple
    expect(byKey.chao_ban.rightWrist.x, 'chao_ban wide right X').toBeGreaterThanOrEqual(0.35);
    expect(byKey.chao_ban.rightWrist.y, 'chao_ban high Y').toBeGreaterThanOrEqual(0.55);
    expect(byKey.hieu_khong.rightWrist.y, 'hieu_khong temple Y').toBeGreaterThanOrEqual(0.56);

    // Zone 2 cam_on starts near chin (phase=0) and sweeps forward (phase=0.5)
    const camOnStart = samplePoseGeometry(renderer, 'cam_on', 0.0, false);
    expect(Math.abs(camOnStart.rightWrist.x), 'cam_on start chin |X|').toBeLessThanOrEqual(0.14);
    expect(camOnStart.rightWrist.y, 'cam_on start chin Y').toBeGreaterThanOrEqual(0.40);
    expect(byKey.cam_on.rightWrist.z, 'cam_on mid forward Z').toBeGreaterThan(camOnStart.rightWrist.z + 0.10);

    // Zone 4 forward STOP push
    expect(byKey.dung_lai.rightWrist.z, 'dung_lai forward push Z').toBeGreaterThanOrEqual(0.50);

    // Zone 5 2-hand interactive contact poses: hands actually MEET!
    const giupDist = byKey.giup_do.rightWrist.distanceTo(byKey.giup_do.leftWrist);
    expect(giupDist, 'giup_do hands meet distance').toBeLessThanOrEqual(0.22);
    expect(byKey.giup_do.rightWrist.y, 'giup_do right above left').toBeGreaterThan(byKey.giup_do.leftWrist.y);

    const nghiDist = byKey.nghi_ngoi.rightWrist.distanceTo(byKey.nghi_ngoi.leftWrist);
    expect(nghiDist, 'nghi_ngoi hands meet at cheek').toBeLessThanOrEqual(0.22);
    expect(byKey.nghi_ngoi.rightWrist.y, 'nghi_ngoi cheek height').toBeGreaterThanOrEqual(0.45);

    // di_benh_vien: right hand crosses over to LEFT side of body (RW.x < 0) near left arm
    expect(byKey.di_benh_vien.rightWrist.x, 'di_benh_vien RW crosses to left').toBeLessThan(-0.02);

    // yeu_thuong: left hand warmly over heart (|LW.x| <= 0.14), right hand raised ILY (+X)
    expect(Math.abs(byKey.yeu_thuong.leftWrist.x), 'yeu_thuong left hand on heart |X|').toBeLessThanOrEqual(0.14);
    expect(byKey.yeu_thuong.rightWrist.x, 'yeu_thuong right ILY +X').toBeGreaterThanOrEqual(0.25);

    // Wide symmetric 2-hand poses
    expect(byKey.rat_vui.rightWrist.x).toBeGreaterThanOrEqual(0.32);
    expect(byKey.rat_vui.leftWrist.x).toBeLessThanOrEqual(-0.32);
    expect(byKey.khoe_khong.rightWrist.x).toBeGreaterThanOrEqual(0.30);
    expect(byKey.khoe_khong.leftWrist.x).toBeLessThanOrEqual(-0.30);

    // 4. Pairwise divergence across all 190 pairs
    const pairDists = [];
    const nearIdenticalPairs = [];

    for (let i = 0; i < samples.length; i++) {
      for (let j = i + 1; j < samples.length; j++) {
        const a = samples[i];
        const b = samples[j];
        const rwDist = a.rightWrist.distanceTo(b.rightWrist);
        const lwDist = a.leftWrist.distanceTo(b.leftWrist);
        const wristDist = Math.max(rwDist, lwDist);
        const fingerL1 = Math.max(
          l1Delta(a.rightCurls, b.rightCurls),
          l1Delta(a.leftCurls, b.leftCurls)
        );
        pairDists.push(wristDist);

        if (wristDist < 0.14 && fingerL1 < 0.85) {
          nearIdenticalPairs.push({
            pair: `${a.poseKey} vs ${b.poseKey}`,
            wristDist: Number(wristDist.toFixed(4)),
            fingerL1: Number(fingerL1.toFixed(4))
          });
        }
      }
    }

    expect(pairDists).toHaveLength((20 * 19) / 2); // 190 pairs
    const sorted = [...pairDists].sort((x, y) => x - y);
    const minPairDist = sorted[0];
    const medianPairDist = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;

    console.log(
      `[GATE 4 METRICS] 20 core VSL signs (190 pairs): multiPhaseMinWristZ=${multiPhaseMinZ.toFixed(4)}m | minPairDist=${minPairDist.toFixed(4)}m | medianPairDist=${medianPairDist.toFixed(4)}m | giupDist=${giupDist.toFixed(3)}m | nghiDist=${nghiDist.toFixed(3)}m | nearIdentical=${nearIdenticalPairs.length}`
    );

    expect(multiPhaseMinZ).toBeGreaterThan(0.12);
    expect(medianPairDist).toBeGreaterThanOrEqual(0.18);
    expect(nearIdenticalPairs).toEqual([]);
  });

  it('Zone 6 fingerspelling (letter_a..letter_z) has 26/26 unique handshapes/orientations, zero torso clipping, and animates SignCam without freezing', () => {
    const renderer = createHeadlessThreeAvatar();
    const alphabet = 'abcdefghijklmnopqrstuvwxyz'.split('');
    const letterSamples = alphabet.map((ch) => samplePoseGeometry(renderer, `letter_${ch}`, 0.5, true));

    const signatures = new Set();
    for (const s of letterSamples) {
      expect(s.rightWrist.z, `${s.poseKey} rightWrist.z`).toBeGreaterThan(0.12);
      expect(s.rightElbowX, `${s.poseKey} rightElbowX`).toBeLessThan(0);
      const sig = [
        ...s.rightCurls.map((v) => v.toFixed(2)),
        s.rightWristRot.x.toFixed(2),
        s.rightWristRot.y.toFixed(2),
        s.rightWristRot.z.toFixed(2)
      ].join('|');
      signatures.add(sig);
    }
    expect(signatures.size).toBe(26);

    const signCamLetters = ['letter_s', 'letter_i', 'letter_g', 'letter_n', 'letter_c', 'letter_a', 'letter_m'];
    for (let i = 0; i < signCamLetters.length - 1; i++) {
      const curr = samplePoseGeometry(renderer, signCamLetters[i], 0.5, true);
      const next = samplePoseGeometry(renderer, signCamLetters[i + 1], 0.5, true);
      const curlDiff = l1Delta(curr.rightCurls, next.rightCurls);
      const wristRotDiff =
        Math.abs(curr.rightWristRot.x - next.rightWristRot.x) +
        Math.abs(curr.rightWristRot.y - next.rightWristRot.y) +
        Math.abs(curr.rightWristRot.z - next.rightWristRot.z);
      expect(curlDiff + wristRotDiff, `${signCamLetters[i]} -> ${signCamLetters[i + 1]}`).toBeGreaterThan(0.5);
    }
  });

  it('sequence completion pauses 60fps RAF loop (no idle GPU burn) and resume() on empty pose is a safe no-op', () => {
    const renderer = createHeadlessThreeAvatar();
    const onDone = vi.fn();
    renderer.playSequence(['chao_ban'], null, onDone);
    expect(renderer.isRendering).toBe(true);
    expect(renderer.isPlaying).toBe(true);

    let fakeNow = 1000;
    const origNow = performance.now;
    performance.now = () => fakeNow;
    try {
      renderer.lastFrameTime = fakeNow;
      for (let i = 0; i < 35; i++) {
        fakeNow += 50;
        renderer._updateFrame();
      }
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(renderer.isPlaying).toBe(false);
      expect(renderer.currentPoseKey).toBeNull();
      expect(renderer.pauseRenderLoop).toHaveBeenCalled();
      expect(renderer.isRendering).toBe(false);

      // Calling resume() after completion with no active pose must NOT spin a blank RAF loop
      renderer.startRenderLoop.mockClear();
      renderer.resume();
      expect(renderer.isPlaying).toBe(false);
      expect(renderer.isRendering).toBe(false);
      expect(renderer.startRenderLoop).not.toHaveBeenCalled();
    } finally {
      performance.now = origNow;
    }
  });

  it('full sentences + long unknown words (>12 chars) expand with real 3D wrist transitions and correct nmmTag', () => {
    const renderer = createHeadlessThreeAvatar();

    // 1. "Xin chào, tôi muốn uống nước"
    const s1 = parseVietnameseToSignGloss('Xin chào, tôi muốn uống nước');
    expect(s1.tokens).toEqual(['chao_ban', 'toi', 'muon', 'uong_nuoc']);
    expect(s1.isSequence).toBe(true);

    const s1Steps = [];
    renderer.playSequence(s1.tokens, (pose, idx, total) => s1Steps.push({ pose, idx, total }), null, { nmmTag: s1.nmmTag });
    expect(renderer.sequenceQueue).toEqual(['chao_ban', 'toi', 'muon', 'uong_nuoc']);
    expect(s1Steps[0]).toEqual({ pose: 'chao_ban', idx: 0, total: 4 });

    for (let i = 0; i < renderer.sequenceQueue.length - 1; i++) {
      const pA = samplePoseGeometry(renderer, renderer.sequenceQueue[i], 0.5, true);
      const pB = samplePoseGeometry(renderer, renderer.sequenceQueue[i + 1], 0.5, true);
      const transitionDist = Math.max(pA.rightWrist.distanceTo(pB.rightWrist), pA.leftWrist.distanceTo(pB.leftWrist));
      expect(transitionDist, `${pA.poseKey} -> ${pB.poseKey}`).toBeGreaterThan(0.18);
    }

    // 2. "Bạn khỏe không? Tôi không ăn" (question) & "Tôi không ăn" (negation)
    const s2 = parseVietnameseToSignGloss('Bạn khỏe không? Tôi không ăn');
    expect(s2.tokens).toEqual(['khoe_khong', 'toi', 'khong_dong_y', 'an']);
    expect(s2.nmmTag).toBe('question');
    renderer.playSequence(s2.tokens, null, null, { nmmTag: s2.nmmTag });
    expect(renderer.currentNmmTag).toBe('question');
    expect(renderer.sequenceNmmOverride).toBe('question');

    const sNeg = parseVietnameseToSignGloss('Tôi không ăn');
    expect(sNeg.tokens).toEqual(['toi', 'khong_dong_y', 'an']);
    expect(sNeg.nmmTag).toBe('negation');
    renderer.playSequence(sNeg.tokens, null, null, { nmmTag: sNeg.nmmTag });
    expect(renderer.currentNmmTag).toBe('negation');

    // 3. Unknown short ("SignCam") & long (>12 chars: "Xin chào Antigravity2026") words expand to letter_*
    const sUnknown = parseVietnameseToSignGloss('SignCam');
    expect(sUnknown.tokens).toEqual([
      'letter_s', 'letter_i', 'letter_g', 'letter_n', 'letter_c', 'letter_a', 'letter_m'
    ]);
    const sLongUnknown = parseVietnameseToSignGloss('Xin chào Antigravity2026');
    expect(sLongUnknown.tokens[0]).toBe('chao_ban');
    expect(sLongUnknown.tokens.slice(1)).toEqual(
      'antigravity2026'.split('').map((c) => `letter_${c}`)
    );
  });

  it('AvatarHeroController passes rawTokens + nmmTag, avoids duplicate Replay listeners, updates stale pose text, and drives live word chips', () => {
    const renderer = createHeadlessThreeAvatar();
    const fakeHeader = {
      children: [],
      insertBefore(el) {
        this.children.push(el);
        el.isConnected = true;
      }
    };
    const posePill = { parentElement: fakeHeader, nextSibling: null };
    const currentPoseEl = { textContent: '', parentElement: posePill };
    const phraseHintEl = { textContent: '', parentElement: fakeHeader };
    const iconHeroPlay = { textContent: '' };
    const textHeroPlay = { textContent: '' };

    const createdEls = [];
    const origDoc = globalThis.document;
    const makeEl = (tag) => {
      const el = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        textContent: '',
        _innerHTML: '',
        get innerHTML() { return this._innerHTML; },
        set innerHTML(v) {
          this._innerHTML = v;
          if (v === '') this.children = [];
        },
        dataset: {},
        attrs: {},
        style: { cssText: '' },
        children: [],
        isConnected: false,
        setAttribute(k, v) { this.attrs[k] = v; },
        appendChild(child) { this.children.push(child); return child; }
      };
      createdEls.push(el);
      return el;
    };
    if (typeof globalThis.document === 'undefined') {
      globalThis.document = {
        getElementById: (id) => createdEls.find((e) => e.id === id) || null,
        createElement: makeEl
      };
    }

    try {
      const speakSpy = vi.fn();
      const replayAddListenerSpy = vi.fn();
      const mockApp = {
        dom: {
          heroAvatarCurrentPose: currentPoseEl,
          heroPhraseHintText: phraseHintEl,
          iconHeroPlay,
          textHeroPlay,
          btnHeroReplay: { addEventListener: replayAddListenerSpy }
        },
        tts: { speak: speakSpy },
        showToast: vi.fn(),
        _manualAvatarActiveUntil: 0
      };
      const ctrl = new AvatarHeroController(mockApp);
      ctrl.heroAvatarRenderer = renderer;
      ctrl.initWorkspace();

      // Must NOT register duplicate click listener on btnHeroReplay (main.js already delegates to replayLastSentence)
      expect(replayAddListenerSpy).not.toHaveBeenCalled();

      // 1. Multi-word Vietnamese sentence
      ctrl.executeAvatarSign('Xin chào, tôi muốn uống nước', 'Xin chào, tôi muốn uống nước');
      expect(mockApp._manualAvatarActiveUntil).toBeGreaterThan(performance.now());
      expect(ctrl.lastSentenceTokens).toEqual(['chao_ban', 'toi', 'muon', 'uong_nuoc']);
      expect(ctrl.lastSentenceNmm).toBe('neutral');
      expect(renderer.sequenceQueue).toEqual(['chao_ban', 'toi', 'muon', 'uong_nuoc']);
      expect(currentPoseEl.textContent).toBe('Xin chào, tôi muốn uống nước [1/4]');

      const strip = ctrl._chipStripEl;
      expect(strip).not.toBeNull();
      const chips = strip.children.filter((c) => c.className?.includes('hero-sentence-chip'));
      expect(chips.map((c) => c.textContent)).toEqual(['Xin chào', 'Tôi', 'Muốn', 'Uống nước']);
      expect(chips[0].dataset.active).toBe('true');

      // Advance playback to step 2 via onWordChange and verify highlight moves live
      renderer.onWordChange('muon', 2, 4);
      expect(currentPoseEl.textContent).toBe('Xin chào, tôi muốn uống nước [3/4]');
      const updatedChips = strip.children.filter((c) => c.className?.includes('hero-sentence-chip'));
      expect(updatedChips[2].dataset.active).toBe('true');

      // 2. replayLastSentence() replays the ENTIRE 4-word sentence from step 1/4
      renderer.stop();
      expect(ctrl.replayLastSentence()).toBe(true);
      expect(renderer.sequenceQueue).toEqual(['chao_ban', 'toi', 'muon', 'uong_nuoc']);
      expect(currentPoseEl.textContent).toBe('Xin chào, tôi muốn uống nước [1/4]');

      // 3. Stale '[' in heroAvatarCurrentPose must NOT block updating when a custom renderer defers onStep
      currentPoseEl.textContent = 'Old sentence [2/4]';
      const asyncRenderer = {
        sequenceQueue: ['chao_ban', 'cam_on'],
        playSequence: vi.fn()
      };
      ctrl.heroAvatarRenderer = asyncRenderer;
      ctrl._playTokenSequence(['chao_ban', 'cam_on'], 'New sentence', 'neutral');
      expect(currentPoseEl.textContent).toBe('New sentence [1/2]');
      ctrl.heroAvatarRenderer = renderer;

      // 4. Question sentence propagates nmmTag='question'
      ctrl.executeAvatarSign('Bạn khỏe không? Tôi không ăn', 'Bạn khỏe không? Tôi không ăn');
      expect(ctrl.lastSentenceNmm).toBe('question');
      expect(renderer.sequenceNmmOverride).toBe('question');
      expect(renderer.sequenceQueue).toEqual(['khoe_khong', 'toi', 'khong_dong_y', 'an']);

      // 5. Unknown word "SignCam" expands via playSequence; direct 1-touch vocab ID loops smoothly via playSign
      ctrl.executeAvatarSign('SignCam', 'SignCam');
      expect(renderer.sequenceQueue).toEqual([
        'letter_s', 'letter_i', 'letter_g', 'letter_n', 'letter_c', 'letter_a', 'letter_m'
      ]);
      expect(currentPoseEl.textContent).toBe('SignCam [1/7]');

      ctrl.executeAvatarSign('di_benh_vien', 'Đi bệnh viện');
      expect(renderer.currentPoseKey).toBe('di_benh_vien');
      expect(renderer.isPlaying).toBe(true);
      expect(currentPoseEl.textContent).toBe('Đi bệnh viện [1/1]');
      expect(mockApp._manualAvatarActiveUntil).toBeGreaterThan(performance.now());
    } finally {
      if (typeof origDoc === 'undefined') {
        delete globalThis.document;
      } else {
        globalThis.document = origDoc;
      }
    }
  });

  it('100% gesture coverage & zero collisions across SUPPORTED_POSE_KEYS, 36 letters, AVATAR_VOCAB_LIST, DEFAULT_CURRICULUM, 139 VSL_CORPUS_LESSONS, GRAMMAR_RULES, and VSL_LEXICON', () => {
    expect(SUPPORTED_POSE_KEYS.has('uong_nuoc')).toBe(true);
    expect(resolvePoseKey('uong_nuoc')).toBe('uong_nuoc');

    // Dead-code bug fix (check clean instead of combined k)
    expect(resolvePoseKey('ok')).toBe('tuyet_voi');
    expect(resolvePoseKey('yes')).toBe('dong_y');
    expect(resolvePoseKey('no')).toBe('khong_dong_y');
    expect(resolvePoseKey('hi')).toBe('chao_ban');

    // Zero dangerous substring collisions (none may resolve to nghi_ngoi!)
    expect(resolvePoseKey('nguy_hiem')).toBe('cuu_toi');
    expect(resolvePoseKey('nguy_hiem')).not.toBe('nghi_ngoi');
    expect(resolvePoseKey('suy_nghi')).toBe('hieu_khong');
    expect(resolvePoseKey('suy_nghi')).not.toBe('nghi_ngoi');
    expect(resolvePoseKey('kinh_nghiem')).toBe('hoc_tap');
    expect(resolvePoseKey('kinh_nghiem')).not.toBe('nghi_ngoi');
    expect(resolvePoseKey('nghien_cuu')).toBe('hoc_tap');
    expect(resolvePoseKey('nghien_cuu')).not.toBe('nghi_ngoi');

    const isValidResolved = (val) => Boolean(val) && (SUPPORTED_POSE_KEYS.has(val) || /^letter_[a-z0-9]$/.test(val));

    // 1. 36 fingerspelling letters (a-z, 0-9)
    for (const ch of 'abcdefghijklmnopqrstuvwxyz0123456789') {
      const r = resolvePoseKey(`letter_${ch}`);
      expect(r, `letter_${ch}`).toBe(`letter_${ch}`);
    }

    // 2. 27 AVATAR_VOCAB_LIST items
    expect(AVATAR_VOCAB_LIST).toHaveLength(27);
    for (const item of AVATAR_VOCAB_LIST) {
      const r = resolvePoseKey(item.id);
      expect(isValidResolved(r), `AVATAR_VOCAB_LIST ${item.id} -> ${r}`).toBe(true);
    }

    // 3. 24 DEFAULT_CURRICULUM lessons
    expect(DEFAULT_CURRICULUM).toHaveLength(24);
    for (const lesson of DEFAULT_CURRICULUM) {
      const r = resolvePoseKey(lesson.signKey);
      expect(isValidResolved(r), `DEFAULT_CURRICULUM ${lesson.id} (${lesson.signKey}) -> ${r}`).toBe(true);
    }

    // 4. All 139 VSL_CORPUS_LESSONS + 9 newly wired dedicated corpus poses
    expect(VSL_CORPUS_LESSONS.length).toBeGreaterThanOrEqual(139);
    const corpusBySlug = new Map(VSL_CORPUS_LESSONS.map((l) => [l.sourceVideo?.canonicalSlug, l]));
    for (const wiredSlug of ['them', 'hieu_khong', 'doi_dien', 'nguoi_yeu', 'lam_quen', 'hom_qua', 'mua_xuan', 'mua_thu', 'mua_dong']) {
      const lesson = corpusBySlug.get(wiredSlug);
      expect(lesson, `missing corpus lesson ${wiredSlug}`).toBeDefined();
      expect(lesson.poseKey, `corpus ${wiredSlug} poseKey`).toBe(wiredSlug);
      expect(lesson.poseSequence, `corpus ${wiredSlug} poseSequence`).toEqual([wiredSlug]);
    }
    for (const lesson of VSL_CORPUS_LESSONS) {
      expect(isValidResolved(resolvePoseKey(lesson.poseKey)), `corpus ${lesson.id} poseKey=${lesson.poseKey}`).toBe(true);
      for (const tok of lesson.poseSequence) {
        expect(isValidResolved(resolvePoseKey(tok)), `corpus ${lesson.id} seq=${tok}`).toBe(true);
      }
    }

    // 5. 100% of GRAMMAR_RULES tokens (0 unmapped!)
    const grammarTokens = new Set();
    for (const rule of GRAMMAR_RULES) {
      for (const tok of rule.tokens || []) grammarTokens.add(tok);
    }
    const unmappedGrammar = [];
    for (const tok of grammarTokens) {
      const r = resolvePoseKey(tok);
      if (!isValidResolved(r)) unmappedGrammar.push(tok);
    }
    expect(unmappedGrammar, `unmapped GRAMMAR_RULES tokens: ${unmappedGrammar.join(', ')}`).toEqual([]);

    // 6. 100% of VSL_LEXICON tokens (0 unmapped!)
    const unmappedLexicon = [];
    for (const tok of new Set(VSL_LEXICON.values())) {
      const r = resolvePoseKey(tok);
      if (!isValidResolved(r)) unmappedLexicon.push(tok);
    }
    expect(unmappedLexicon, `unmapped VSL_LEXICON tokens: ${unmappedLexicon.join(', ')}`).toEqual([]);
  });

  it('Upgraded Quality Gate 4: 100% of vslPoseCatalog + 36 letters pass real kinematic evaluation (0 NaN, |elbow.z|<1e-3, |wrist.x|<=1.25, |wrist.z|<=0.60, palmNormal.z>0.25, smooth raised elbow [25°,145°])', () => {
    const renderer = createHeadlessThreeAvatar();
    const allLetters = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('').map((c) => `letter_${c}`);
    const allPoses = [...SUPPORTED_POSE_KEYS, ...allLetters];
    const viewerFacingSet = new Set([
      'chao_ban', 'dung_lai', 'yeu_thuong', 'tuyet_voi', 'tam_biet', ...allLetters
    ]);
    const raisedSignCheckSet = new Set([
      'chao_ban', 'cam_on', 'uong_nuoc', 'dung_lai', 'yeu_thuong', 'tuyet_voi', 'tam_biet',
      'khoe_khong', 'ten_gi', 'cuu_toi', 'dong_y', 'khong_dong_y', 'giup_do', ...allLetters
    ]);

    const samples = [];
    for (const poseKey of allPoses) {
      for (const phase of [0.0, 0.25, 0.5, 0.75]) {
        const sp = samplePoseGeometry(renderer, poseKey, phase, true);
        samples.push({
          poseKey,
          phase,
          rightWrist: sp.rightWrist,
          leftWrist: sp.leftWrist,
          rightElbowRot: sp.rightElbowRot,
          leftElbowRot: sp.leftElbowRot,
          rightWristRot: sp.rightWristRot,
          leftWristRot: sp.leftWristRot,
          rightPalmNormal: sp.rightPalmNormal,
          leftPalmNormal: sp.leftPalmNormal,
          rightElbowFlexionDeg: sp.rightElbowFlexionDeg,
          jointPositions: sp.jointPositions,
          jointQuaternions: sp.jointQuaternions,
          requiresViewerFacingPalm: viewerFacingSet.has(poseKey) && phase === 0.5,
          isRaisedSign: raisedSignCheckSet.has(poseKey) && phase === 0.5
        });
      }
    }

    // Sample a real animated trajectory over a multi-word sequence for jerk / LDLJV verification
    const trajPositions = [];
    const dt = 1 / 30;
    renderer.playSequence(['chao_ban', 'toi', 'muon', 'uong_nuoc']);
    let fakeNow = 1000;
    const origNow = performance.now;
    performance.now = () => fakeNow;
    try {
      renderer.lastFrameTime = fakeNow;
      for (let i = 0; i < 60; i++) {
        fakeNow += dt * 1000;
        renderer._updateFrame();
        renderer.rootGroup.updateMatrixWorld(true);
        const wPos = new THREE.Vector3();
        renderer.rightArm.wristGroup.getWorldPosition(wPos);
        trajPositions.push({ x: wPos.x, y: wPos.y, z: wPos.z });
      }
    } finally {
      performance.now = origNow;
    }

    const gate4 = new QualityGate4();
    const res = gate4.evaluateKinematics(samples, {}, { positions: trajPositions, dt });

    console.log(
      `[UPGRADED GATE 4] poses=${allPoses.length} samples=${res.totalSamples} nan=${res.nanCount} elbowZ=${res.elbowZViolations.length} wristX=${res.wristXViolations.length} wristZ=${res.wristZViolations.length} palmN=${res.palmNormalViolations.length} elbowFlex=${res.elbowFlexViolations.length} clips=${res.torsoClipViolations.length} jerk=${res.meanJerk.toFixed(2)} ldlv=${res.ldlv.toFixed(2)}`
    );

    expect(res.nanCount).toBe(0);
    expect(res.elbowZViolations).toEqual([]);
    expect(res.wristXViolations).toEqual([]);
    expect(res.wristZViolations).toEqual([]);
    expect(res.torsoClipViolations).toEqual([]);
    expect(res.palmNormalViolations).toEqual([]);
    expect(res.elbowFlexViolations).toEqual([]);
    expect(res.passed, res.warnings.join(' | ')).toBe(true);
    expect(Number.isFinite(res.meanJerk)).toBe(true);
    expect(Number.isFinite(res.ldlv)).toBe(true);
  });

  it('GlobalEventBinder scopes .speed-btn strictly away from #heroCategoryTabs and replays activeLesson via tutorCtrl._playLessonOnAvatar', () => {
    const origDoc = globalThis.document;
    const queries = [];
    const clickHandlers = new Map();
    const makeBtn = (id) => ({
      id,
      dataset: {},
      classList: { remove: vi.fn(), add: vi.fn() },
      addEventListener: (evt, fn) => { clickHandlers.set(`${id}:${evt}`, fn); }
    });

    globalThis.document = {
      querySelectorAll: (sel) => {
        queries.push(sel);
        return [];
      }
    };

    try {
      const playLessonSpy = vi.fn();
      const resumeSpy = vi.fn();
      const lesson = { id: 'corpus_v06_hieu_khong', poseKey: 'hieu_khong', poseSequence: ['hieu_khong'], signKey: 'khoe_khong' };
      const btnTutorPlayPause = makeBtn('btnTutorPlayPause');
      const btnTutorReplay = makeBtn('btnTutorReplay');
      const iconTutorPlay = { textContent: '' };
      const textTutorPlay = { textContent: '' };

      const app = {
        dom: { btnTutorPlayPause, btnTutorReplay, iconTutorPlay, textTutorPlay },
        activeLesson: lesson,
        tutorCtrl: { _playLessonOnAvatar: playLessonSpy },
        tutorAvatarRenderer: { isPlaying: false, currentPoseKey: null, sequenceQueue: [], pause: vi.fn(), resume: resumeSpy }
      };

      const binder = new GlobalEventBinder(app);
      binder._bindModalsAndTutorControls();

      // Selector must NOT be unscoped '.speed-btn'
      expect(queries.includes('.speed-btn')).toBe(false);
      expect(queries.some((s) => s.includes('#workspaceTutor') && s.includes('.tutor-speed-btn'))).toBe(true);

      // Replay calls tutorCtrl._playLessonOnAvatar(app.activeLesson) (NOT raw signKey)
      clickHandlers.get('btnTutorReplay:click')();
      expect(playLessonSpy).toHaveBeenCalledWith(lesson);

      // Play/Pause when sequence completed (currentPoseKey === null) replays activeLesson cleanly instead of silent no-op
      playLessonSpy.mockClear();
      clickHandlers.get('btnTutorPlayPause:click')();
      expect(playLessonSpy).toHaveBeenCalledWith(lesson);
      expect(resumeSpy).not.toHaveBeenCalled();
    } finally {
      if (typeof origDoc === 'undefined') delete globalThis.document;
      else globalThis.document = origDoc;
    }
  });
});
