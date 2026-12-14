import { describe, it, expect } from 'vitest';
import {
  POSE_KEYS,
  NEUTRAL_POSE,
  normalizePose,
  interpolatePose,
  getPoseForPhoneme,
  getRestPoseForLesson,
  textToVisemeTimeline
} from '@/speechTutor/mouth3d/vietnameseLipSync.js';

function expectValidPose(pose) {
  expect(pose).toBeTruthy();
  for (const key of POSE_KEYS) {
    expect(typeof pose[key]).toBe('number');
    expect(Number.isFinite(pose[key])).toBe(true);
    expect(pose[key]).toBeGreaterThanOrEqual(0);
    expect(pose[key]).toBeLessThanOrEqual(1);
  }
}

describe('vietnameseLipSync — Bản đồ khẩu hình & timeline ngữ âm tiếng Việt', () => {
  describe('1. Constants, normalizePose & interpolatePose', () => {
    it('exports all 7 canonical POSE_KEYS and frozen NEUTRAL_POSE', () => {
      expect(POSE_KEYS).toEqual([
        'jawOpen',
        'lipRound',
        'lipStretch',
        'lipClose',
        'teethOnLip',
        'tongueTipUp',
        'tongueBackUp'
      ]);
      expect(Object.isFrozen(NEUTRAL_POSE)).toBe(true);
      expectValidPose(NEUTRAL_POSE);
    });

    it('clamps all 7 pose parameters to [0, 1] and handles invalid inputs safely', () => {
      const clamped = normalizePose({
        jawOpen: 1.9,
        lipRound: -0.4,
        lipStretch: Number.NaN,
        lipClose: Infinity,
        teethOnLip: -10,
        tongueTipUp: 0.5,
        tongueBackUp: 2.5
      });
      expectValidPose(clamped);
      expect(clamped.jawOpen).toBe(1);
      expect(clamped.lipRound).toBe(0);
      expect(clamped.lipStretch).toBe(0);
      expect(clamped.lipClose).toBe(0);
      expect(clamped.teethOnLip).toBe(0);
      expect(clamped.tongueTipUp).toBe(0.5);
      expect(clamped.tongueBackUp).toBe(1);

      expect(normalizePose(null)).toEqual(NEUTRAL_POSE);
      expect(normalizePose(undefined)).toEqual(NEUTRAL_POSE);
    });

    it('interpolates poses smoothly (smoothstep) and linearly with clamping', () => {
      const a = normalizePose({ jawOpen: 0, lipRound: 0 });
      const b = normalizePose({ jawOpen: 1, lipRound: 0.8 });

      expect(interpolatePose(a, b, 0)).toEqual(a);
      expect(interpolatePose(a, b, 1)).toEqual(b);
      expect(interpolatePose(a, b, -0.5)).toEqual(a);
      expect(interpolatePose(a, b, 1.5)).toEqual(b);

      const midSmooth = interpolatePose(a, b, 0.5, { smooth: true });
      expect(midSmooth.jawOpen).toBeCloseTo(0.5, 5);
      expect(midSmooth.lipRound).toBeCloseTo(0.4, 5);

      const qSmooth = interpolatePose(a, b, 0.25, { smooth: true });
      const qLinear = interpolatePose(a, b, 0.25, { smooth: false });
      expect(qLinear.jawOpen).toBeCloseTo(0.25, 5);
      // Smoothstep(0.25) = 0.25^2 * (3 - 0.5) = 0.15625
      expect(qSmooth.jawOpen).toBeCloseTo(0.15625, 5);
      expect(qSmooth.jawOpen).toBeLessThan(qLinear.jawOpen);
    });
  });

  describe('2. Anatomical accuracy for core Vietnamese phonemes (A, U, V, Đ, B & visemeTypes)', () => {
    it('maps A (and toned variants á/à/ả/ã/ạ) to wide open jaw', () => {
      for (const ch of ['A', 'a', 'á', 'à', 'ả', 'ã', 'ạ']) {
        const pose = getPoseForPhoneme(ch);
        expectValidPose(pose);
        expect(pose.jawOpen).toBeGreaterThanOrEqual(0.8);
        expect(pose.lipClose).toBeLessThan(0.1);
      }
    });

    it('distinguishes Ă and Â from A with progressively smaller jawOpen', () => {
      const a = getPoseForPhoneme('a');
      const aw = getPoseForPhoneme('ắ');
      const aa = getPoseForPhoneme('ấ');
      expect(a.jawOpen).toBeGreaterThan(aw.jawOpen);
      expect(aw.jawOpen).toBeGreaterThan(aa.jawOpen);
      expect(aw.jawOpen).toBeGreaterThanOrEqual(0.65);
      expect(aa.jawOpen).toBeGreaterThanOrEqual(0.45);
    });

    it('maps U to tight lip rounding and low jawOpen, distinct from Ư (stretched, unrounded)', () => {
      const u = getPoseForPhoneme('U');
      const uw = getPoseForPhoneme('Ư');
      expectValidPose(u);
      expectValidPose(uw);
      expect(u.lipRound).toBeGreaterThanOrEqual(0.92);
      expect(u.jawOpen).toBeLessThanOrEqual(0.3);

      expect(uw.lipStretch).toBeGreaterThanOrEqual(0.6);
      expect(uw.lipRound).toBeLessThan(0.2);
    });

    it('maps V and Ph to high teethOnLip labiodental articulation', () => {
      const v = getPoseForPhoneme('V');
      const ph = getPoseForPhoneme('Ph');
      expectValidPose(v);
      expectValidPose(ph);
      expect(v.teethOnLip).toBeGreaterThanOrEqual(0.9);
      expect(v.jawOpen).toBeLessThanOrEqual(0.25);
      expect(ph.teethOnLip).toBeGreaterThanOrEqual(0.9);
    });

    it('maps Đ to strong tongueTipUp elevation', () => {
      const dd = getPoseForPhoneme('Đ');
      expectValidPose(dd);
      expect(dd.tongueTipUp).toBeGreaterThanOrEqual(0.85);
      expect(dd.jawOpen).toBeGreaterThanOrEqual(0.25);
      expect(dd.jawOpen).toBeLessThanOrEqual(0.45);
    });

    it('maps B, P, M to full bilabial lipClose and near-zero jawOpen', () => {
      for (const token of ['B', 'P', 'M']) {
        const pose = getPoseForPhoneme(token);
        expectValidPose(pose);
        expect(pose.lipClose).toBeGreaterThanOrEqual(0.92);
        expect(pose.jawOpen).toBeLessThanOrEqual(0.05);
      }
    });

    it('maps velars (C/K/Kh/G/Gh/Ng/Ngh) to high tongueBackUp and Qu to rounded lips', () => {
      for (const token of ['c', 'k', 'kh', 'g', 'gh', 'ng', 'ngh']) {
        const pose = getPoseForPhoneme(token);
        expectValidPose(pose);
        expect(pose.tongueBackUp).toBeGreaterThanOrEqual(0.78);
      }
      const qu = getPoseForPhoneme('qu');
      expectValidPose(qu);
      expect(qu.lipRound).toBeGreaterThanOrEqual(0.88);
    });

    it('handles all visemeType strings cleanly', () => {
      const types = [
        'OPEN_WIDE',
        'OPEN_FLOW',
        'ROUND_MEDIUM',
        'ROUND_SMALL',
        'STRETCH_SMILE',
        'STRETCH_MEDIUM',
        'LIP_CLOSED',
        'TEETH_LIP',
        'TONGUE_TIP',
        'TONGUE_BACK'
      ];
      for (const type of types) {
        expectValidPose(getPoseForPhoneme(type));
      }
      expect(getPoseForPhoneme('TEETH_LIP').teethOnLip).toBeGreaterThanOrEqual(0.9);
      expect(getPoseForPhoneme('TONGUE_TIP').tongueTipUp).toBeGreaterThanOrEqual(0.85);
      expect(getPoseForPhoneme('TONGUE_BACK').tongueBackUp).toBeGreaterThanOrEqual(0.8);
      expect(getPoseForPhoneme('ROUND_SMALL').lipRound).toBeGreaterThanOrEqual(0.9);
      expect(getPoseForPhoneme('STRETCH_SMILE').lipStretch).toBeGreaterThanOrEqual(0.85);
    });

    it('resolves canonical rest pose from lesson object or string', () => {
      const lessonV = { id: 'phoneme_v', phoneme: 'V', sampleWord: 'Vui vẻ', visemeType: 'TEETH_TO_ROUND' };
      const poseV = getRestPoseForLesson(lessonV);
      expect(poseV.teethOnLip).toBeGreaterThanOrEqual(0.9);

      const lessonU = { id: 'phoneme_u', phoneme: 'U', sampleWord: 'Đu đủ', visemeType: 'ROUND_O' };
      const poseU = getRestPoseForLesson(lessonU);
      expect(poseU.lipRound).toBeGreaterThanOrEqual(0.92);

      const fromStr = getRestPoseForLesson('Đ');
      expect(fromStr.tongueTipUp).toBeGreaterThanOrEqual(0.85);
    });
  });

  describe('3. textToVisemeTimeline — Vietnamese syllable decomposition & timing', () => {
    it('decomposes "Xin chào" into onset, vowel/diphthong, and coda keyframes', () => {
      const tl = textToVisemeTimeline('Xin chào');
      expect(tl.cleanText).toBe('Xin chào');
      expect(tl.rate).toBe(1);
      expect(tl.totalDurationMs).toBeGreaterThan(400);
      expect(tl.frames.length).toBeGreaterThanOrEqual(5);

      const labels = tl.frames.map((f) => f.label);
      expect(labels).toContain('x');
      expect(labels).toContain('i');
      expect(labels).toContain('n');
      expect(labels).toContain('ch');
      expect(labels).toContain('a');
      expect(labels).toContain('o');

      // Ordered contiguous timestamps & valid poses
      let prevEnd = 0;
      for (const frame of tl.frames) {
        expect(frame.startMs).toBeGreaterThanOrEqual(prevEnd - 0.001);
        expect(frame.endMs).toBeGreaterThan(frame.startMs);
        expectValidPose(frame.pose);
        expect(typeof frame.charIndex).toBe('number');
        prevEnd = frame.endMs;
      }
      expect(prevEnd).toBeCloseTo(tl.totalDurationMs, 2);
    });

    it('decomposes "Ăn cơm" including breve ă, horn ơ, and bilabial coda m', () => {
      const tl = textToVisemeTimeline('Ăn cơm');
      const labels = tl.frames.map((f) => f.label);
      expect(labels).toContain('ă');
      expect(labels).toContain('n');
      expect(labels).toContain('c');
      expect(labels).toContain('ơ');
      expect(labels).toContain('m');

      const mFrame = tl.frames.find((f) => f.label === 'm');
      expect(mFrame.pose.lipClose).toBeGreaterThanOrEqual(0.92);

      const cFrame = tl.frames.find((f) => f.label === 'c');
      expect(cFrame.pose.tongueBackUp).toBeGreaterThanOrEqual(0.8);
    });

    it('handles "/" separator in "Ba / Bé" by inserting a natural pause between alternatives', () => {
      const tl = textToVisemeTimeline('Ba / Bé');
      expect(tl.cleanText).not.toContain('/');
      const labels = tl.frames.map((f) => f.label);
      expect(labels).toContain('b');
      expect(labels).toContain('a');
      expect(labels).toContain('pause');
      expect(labels).toContain('e');

      const pauseIdx = labels.indexOf('pause');
      expect(pauseIdx).toBeGreaterThan(0);
      expect(pauseIdx).toBeLessThan(labels.length - 1);
      expect(tl.frames[pauseIdx].endMs - tl.frames[pauseIdx].startMs).toBeGreaterThanOrEqual(120);
    });

    it('scales total duration accurately by 1 / rate for 0.7x and 0.5x', () => {
      const tl10 = textToVisemeTimeline('Xin chào', { rate: 1.0 });
      const tl07 = textToVisemeTimeline('Xin chào', { rate: 0.7 });
      const tl05 = textToVisemeTimeline('Xin chào', { rate: 0.5 });

      expect(tl07.rate).toBeCloseTo(0.7, 5);
      expect(tl05.rate).toBeCloseTo(0.5, 5);

      const ratio07 = tl07.totalDurationMs / tl10.totalDurationMs;
      const ratio05 = tl05.totalDurationMs / tl10.totalDurationMs;

      expect(ratio07).toBeCloseTo(1 / 0.7, 2);
      expect(ratio05).toBeCloseTo(2.0, 2);
    });

    it('parses complex Vietnamese onsets, diphthongs, triphthongs, codas, and "gi" orthography', () => {
      const nguoi = textToVisemeTimeline('người');
      expect(nguoi.frames.map((f) => f.label)).toEqual(['ng', 'ư', 'ơ', 'i']);

      const uong = textToVisemeTimeline('uống');
      expect(uong.frames.map((f) => f.label)).toEqual(['u', 'ô', 'ng']);

      const gi = textToVisemeTimeline('gì');
      expect(gi.frames.map((f) => f.label)).toEqual(['gi', 'i']);

      const qua = textToVisemeTimeline('quả');
      expect(qua.frames.map((f) => f.label)).toEqual(['qu', 'a']);

      const aoAn = textToVisemeTimeline('Áo / An');
      expect(aoAn.frames.map((f) => f.label)).toEqual(['a', 'o', 'pause', 'a', 'n']);
    });
  });
});
