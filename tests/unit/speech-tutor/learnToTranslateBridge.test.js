import { describe, it, expect, vi } from 'vitest';
import {
  pushTutorHandFrame,
  enrollLearnedSignToTranslation,
  resolveLessonToken
} from '../../../src/speechTutor/learnToTranslateBridge.js';
import { DatasetStore } from '../../../src/data/datasetStore.js';
import { PovPipeline } from '../../../src/recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from '../../../src/recognition/pipelines/observerPipeline.js';

function makeHandLandmarks(offsetX = 0, offsetY = 0) {
  const pts = [];
  for (let i = 0; i < 21; i++) {
    pts.push({
      x: 0.45 + offsetX + (i % 5) * 0.02,
      y: 0.55 + offsetY - Math.floor(i / 5) * 0.03,
      z: -0.01 * (i % 3)
    });
  }
  return pts;
}

describe('Learn-to-Translation Bridge', () => {
  it('normalizes lesson token cleanly', () => {
    expect(resolveLessonToken({ id: 'lesson_cam_on', signKey: 'cam_on' })).toBe('cam_on');
    expect(resolveLessonToken({ id: 'lesson_uong_nuoc' })).toBe('uong_nuoc');
  });

  it('auto-enrolls a completed Learn lesson into both POV and Observer DatasetStores so both pipelines recognize it', () => {
    const povStore = new DatasetStore('test_bridge_pov_' + Date.now());
    const obsStore = new DatasetStore('test_bridge_obs_' + Date.now());
    const povPipeline = new PovPipeline(povStore);
    const observerPipeline = new ObserverPipeline(obsStore);

    const app = {
      isLeftHanded: false,
      povDatasetStore: povStore,
      obsDatasetStore: obsStore,
      povPipeline,
      observerPipeline
    };

    const lesson = {
      id: 'lesson_hoc_thu_nghiem',
      signKey: 'hoc_thu_nghiem',
      title: 'Học thử nghiệm'
    };

    // Simulate 15 clean frames of a moving sign captured during Learn mode
    for (let i = 0; i < 15; i++) {
      const rightHand = makeHandLandmarks(i * 0.008, -i * 0.006);
      pushTutorHandFrame(app, {
        leftHand: null,
        rightHand,
        timestampMs: 1000 + i * 33.333,
        qualityBlocked: false
      });
    }

    const res = enrollLearnedSignToTranslation(app, lesson);
    expect(res.enrolled).toBe(true);
    expect(res.token).toBe('hoc_thu_nghiem');
    expect(res.enrolledPov).toBe(true);
    expect(res.enrolledObs).toBe(true);

    // Verify both POV and Observer classifiers now contain the newly learned sign!
    const povHas = povStore.getSamples().some((s) => s.label === 'hoc_thu_nghiem');
    const obsHas = obsStore.getSamples().some((s) => s.label === 'hoc_thu_nghiem');
    expect(povHas).toBe(true);
    expect(obsHas).toBe(true);

    // Verify DTW in both pipelines predicts 'hoc_thu_nghiem' on the exact learned motion
    const povSeq = povStore.getSamples().find((s) => s.label === 'hoc_thu_nghiem').sequence;
    const obsSeq = obsStore.getSamples().find((s) => s.label === 'hoc_thu_nghiem').sequence;
    expect(povPipeline.classifier.predict(povSeq).label).toBe('hoc_thu_nghiem');
    expect(observerPipeline.classifier.predict(obsSeq).label).toBe('hoc_thu_nghiem');
  });

  it('recognizes built-in curriculum baseline signs (e.g. cam_on, xin_loi, uong_nuoc) out of the box even when real VSL templates are loaded', async () => {
    const povStore = new DatasetStore('test_builtin_pov_' + Date.now());
    const realLabel = 'ban_hang';
    const fakeRealSeq = Array.from({ length: 35 }, (_, t) => {
      const v = new Array(162).fill(0);
      v[0] = 1;
      v[1] = 0.2 + t * 0.005;
      return v;
    });
    await povStore.loadRealVslTemplates('pov', {
      payload: { pov: [{ label: realLabel, title: 'Bán hàng', sequence: fakeRealSeq }] }
    });
    const povPipeline = new PovPipeline(povStore);
    expect(povPipeline.classifier.hasRealTemplates).toBe(true);

    const camOnSample = povStore.getSamples().find((s) => s.label === 'cam_on');
    expect(camOnSample).toBeTruthy();
    const pred = povPipeline.classifier.predict(camOnSample.sequence);
    expect(pred.label).toBe('cam_on');
  });
});
