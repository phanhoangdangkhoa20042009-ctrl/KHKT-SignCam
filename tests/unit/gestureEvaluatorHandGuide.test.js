import { describe, it, expect } from 'vitest';
import { GestureEvaluator } from '../../src/domains/speech-tutor/gestureEvaluator.js';

// Phase 3 - Huong dan dat tay tung buoc (hand placement guide)
// May trang thai 3 buoc: 1 dua tay -> 2 giu yen khoa -> 3 bat dau lam cu chi.

const chinLesson = { id: 'guide_chin', title: 'Bai huong dan', targetRule: { type: 'CHIN_FORWARD', minScore: 76 } };

describe('GestureEvaluator hand placement guide - Phase 3', () => {
  it('B1: khong co tay (landmarks < 21) -> step = 1', () => {
    const ev = new GestureEvaluator();
    const s = ev.getPlacementStep(null, false);
    expect(s.step).toBe(1);
  });

  it('B2: co tay nhung chua khoa landmark -> step = 2', () => {
    const ev = new GestureEvaluator();
    const hand = new Array(21).fill(0).map((_, i) => ({ x: 0.5, y: 0.5, z: 0, i }));
    const s = ev.getPlacementStep(hand, false);
    expect(s.step).toBe(2);
  });

  it('B3: co tay va da khoa landmark -> step = 3', () => {
    const ev = new GestureEvaluator();
    const hand = new Array(21).fill(0).map((_, i) => ({ x: 0.5, y: 0.5, z: 0, i }));
    const s = ev.getPlacementStep(hand, true);
    expect(s.step).toBe(3);
  });

  it('moi buoc deu co text huong dan khong rong', () => {
    const ev = new GestureEvaluator();
    const hand = new Array(21).fill(0).map((_, i) => ({ x: 0.5, y: 0.5, z: 0, i }));
    const s1 = ev.getPlacementStep(null, false);
    const s2 = ev.getPlacementStep(hand, false);
    const s3 = ev.getPlacementStep(hand, true);
    expect(s1.text).toBeTruthy();
    expect(s2.text).toBeTruthy();
    expect(s3.text).toBeTruthy();
  });
});