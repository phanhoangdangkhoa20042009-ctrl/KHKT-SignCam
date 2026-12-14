import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  AdaptiveFrameGuard,
  OrientationCompanion,
  HAPTIC_PATTERNS,
  NIGHT_VISION_HINT_TEXT,
  CLEAR_PATH_REASSURANCE_TEXT,
} from '../src/blind/ux/index.js';

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

describe('AdaptiveFrameGuard (Stillness Throttling & Low-Light Hint)', () => {
  it('stays at baseIntervalMs until 5 consecutive stable frames, then enters power saving with 2.4x cap 420ms', () => {
    const guard = new AdaptiveFrameGuard();
    const staticDet = [
      {
        label: 'chair',
        vietnameseName: 'ghế',
        distanceMeters: 2.4,
        box: { x: 0.1, y: 0.3, w: 0.2, h: 0.3, centerX: 0.2, centerY: 0.45 },
      },
    ];

    for (let i = 1; i <= 4; i++) {
      const res = guard.evaluateFrame({
        detections: staticDet,
        avgBrightness: 120,
        now: i * 120,
        baseIntervalMs: 120,
      });
      expect(res.isPowerSaving).toBe(false);
      expect(res.recommendedIntervalMs).toBe(120);
      expect(res.stableFrameCount).toBe(i);
    }

    // 5th consecutive stable frame (tiny jitter 0.01 < 0.03)
    const fifth = guard.evaluateFrame({
      detections: [
        {
          label: 'chair',
          vietnameseName: 'ghế',
          distanceMeters: 2.4,
          box: { x: 0.11, y: 0.3, w: 0.2, h: 0.3, centerX: 0.21, centerY: 0.45 },
        },
      ],
      avgBrightness: 120,
      now: 600,
      baseIntervalMs: 120,
    });
    expect(fifth.isPowerSaving).toBe(true);
    expect(fifth.recommendedIntervalMs).toBe(288); // Math.min(420, Math.round(120 * 2.4))
    expect(fifth.stableFrameCount).toBe(5);

    // Cap at 420ms when baseIntervalMs * 2.4 > 420
    const capped = guard.evaluateFrame({
      detections: staticDet,
      avgBrightness: 120,
      now: 900,
      baseIntervalMs: 200,
    });
    expect(capped.isPowerSaving).toBe(true);
    expect(capped.recommendedIntervalMs).toBe(420);
  });

  it('matches detections regardless of array order when computing stillness', () => {
    const guard = new AdaptiveFrameGuard();
    const detA = {
      label: 'chair',
      distanceMeters: 2.5,
      box: { x: 0.1, y: 0.4, w: 0.15, h: 0.2, centerX: 0.175, centerY: 0.5 },
    };
    const detB = {
      label: 'table',
      distanceMeters: 3.0,
      box: { x: 0.6, y: 0.4, w: 0.2, h: 0.2, centerX: 0.7, centerY: 0.5 },
    };

    for (let i = 0; i < 5; i++) {
      const detections = i % 2 === 0 ? [detA, detB] : [detB, detA];
      const res = guard.evaluateFrame({
        detections,
        now: i * 100,
        baseIntervalMs: 100,
      });
      if (i === 4) {
        expect(res.isPowerSaving).toBe(true);
        expect(res.recommendedIntervalMs).toBe(240);
      }
    }
  });

  it('wakes up immediately to baseIntervalMs when a near obstacle (<= 1.5m) appears', () => {
    const guard = new AdaptiveFrameGuard();
    for (let i = 0; i < 5; i++) {
      guard.evaluateFrame({ detections: [], now: i * 120, baseIntervalMs: 120 });
    }

    const wake = guard.evaluateFrame({
      detections: [
        {
          label: 'person',
          distanceMeters: 1.5,
          box: { x: 0.4, y: 0.2, w: 0.2, h: 0.5, centerX: 0.5, centerY: 0.45 },
        },
      ],
      now: 700,
      baseIntervalMs: 120,
    });

    expect(wake.isPowerSaving).toBe(false);
    expect(wake.recommendedIntervalMs).toBe(120);
    expect(wake.hasNearObstacle).toBe(true);
    expect(wake.wakeReason).toBe('near_obstacle');
    expect(wake.stableFrameCount).toBe(0);
  });

  it('wakes up immediately when box position changes strongly (>= 0.03) or explicit sceneDelta >= 0.03', () => {
    const guard = new AdaptiveFrameGuard();
    const box1 = { x: 0.2, y: 0.3, w: 0.2, h: 0.2, centerX: 0.3, centerY: 0.4 };
    for (let i = 0; i < 5; i++) {
      guard.evaluateFrame({
        detections: [{ label: 'chair', distanceMeters: 2.5, box: box1 }],
        now: i * 120,
        baseIntervalMs: 120,
      });
    }

    // Move centerX by 0.05 (>= 0.03)
    const moved = guard.evaluateFrame({
      detections: [
        {
          label: 'chair',
          distanceMeters: 2.5,
          box: { x: 0.25, y: 0.3, w: 0.2, h: 0.2, centerX: 0.35, centerY: 0.4 },
        },
      ],
      now: 800,
      baseIntervalMs: 120,
    });
    expect(moved.isPowerSaving).toBe(false);
    expect(moved.recommendedIntervalMs).toBe(120);
    expect(moved.wakeReason).toBe('scene_change');

    // Explicit sceneDelta wake-up without detections
    const guard2 = new AdaptiveFrameGuard();
    for (let i = 0; i < 5; i++) {
      guard2.evaluateFrame({ sceneDelta: 0.01, now: i * 100, baseIntervalMs: 100 });
    }
    const deltaWake = guard2.evaluateFrame({
      sceneDelta: 0.04,
      now: 600,
      baseIntervalMs: 100,
    });
    expect(deltaWake.isPowerSaving).toBe(false);
    expect(deltaWake.recommendedIntervalMs).toBe(100);
    expect(deltaWake.wakeReason).toBe('scene_change');
  });

  it('triggers low-light night vision hint after >= 4 consecutive dark frames (< 42) and enforces 20000ms cooldown', () => {
    const guard = new AdaptiveFrameGuard();

    // Boundary 42 is NOT low light
    for (let i = 0; i < 5; i++) {
      const res = guard.evaluateFrame({
        detections: [],
        avgBrightness: 42,
        now: i * 100,
        baseIntervalMs: 120,
      });
      expect(res.suggestNightVision).toBe(false);
      expect(res.nightVisionHint).toBeNull();
    }

    // 3 dark frames: not yet
    for (let i = 1; i <= 3; i++) {
      const res = guard.evaluateFrame({
        detections: [],
        avgBrightness: 30,
        now: 1000 + i * 100,
        baseIntervalMs: 120,
      });
      expect(res.suggestNightVision).toBe(false);
    }

    // 4th dark frame -> trigger!
    const trigger = guard.evaluateFrame({
      detections: [],
      avgBrightness: 30,
      now: 1400,
      baseIntervalMs: 120,
    });
    expect(trigger.suggestNightVision).toBe(true);
    expect(trigger.nightVisionHint).toBe(
      'Trời hơi tối, bạn có thể bật chế độ Ban đêm hồng ngoại.'
    );
    expect(trigger.nightVisionHint).toBe(NIGHT_VISION_HINT_TEXT);

    // Still dark inside 20000ms cooldown -> suppressed
    const inCooldown = guard.evaluateFrame({
      detections: [],
      avgBrightness: 25,
      now: 21399,
      baseIntervalMs: 120,
    });
    expect(inCooldown.suggestNightVision).toBe(false);
    expect(inCooldown.nightVisionHint).toBeNull();

    // At >= 20000ms after last trigger -> allowed again
    const afterCooldown = guard.evaluateFrame({
      detections: [],
      avgBrightness: 25,
      now: 21400,
      baseIntervalMs: 120,
    });
    expect(afterCooldown.suggestNightVision).toBe(true);
    expect(afterCooldown.nightVisionHint).toBe(NIGHT_VISION_HINT_TEXT);

    // Bright frame resets low-light streak
    guard.evaluateFrame({
      detections: [],
      avgBrightness: 100,
      now: 22000,
      baseIntervalMs: 120,
    });
    const singleDarkAfterBright = guard.evaluateFrame({
      detections: [],
      avgBrightness: 20,
      now: 50000,
      baseIntervalMs: 120,
    });
    expect(singleDarkAfterBright.suggestNightVision).toBe(false);
  });

  it('resets internal state cleanly on reset()', () => {
    const guard = new AdaptiveFrameGuard();
    for (let i = 0; i < 5; i++) {
      guard.evaluateFrame({ detections: [], avgBrightness: 20, now: i * 100, baseIntervalMs: 120 });
    }
    guard.reset();
    const fresh = guard.evaluateFrame({
      detections: [],
      avgBrightness: 20,
      now: 1000,
      baseIntervalMs: 120,
    });
    expect(fresh.isPowerSaving).toBe(false);
    expect(fresh.stableFrameCount).toBe(1);
    expect(fresh.suggestNightVision).toBe(false);
  });
});

describe('OrientationCompanion (3-Zone Summary, Clear-Path Reassurance & Standard Haptics)', () => {
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
  });

  it('exports the exact standardized HAPTIC_PATTERNS', () => {
    expect(HAPTIC_PATTERNS).toEqual({
      CONFIRM: [40],
      CAUTION_SIDE: [50, 60, 50],
      DANGER_STOP: [120, 60, 120, 60, 140],
      CLEAR_PATH: [30, 80, 30],
    });
  });

  it('builds a concise 3-zone summary when all zones are clear', () => {
    const companion = new OrientationCompanion();
    const text = companion.buildThreeZoneSummary([]);
    expect(text).toBe('Cả ba hướng trước mặt đều thông thoáng.');
    expect(countWords(text)).toBeLessThan(20);
    expect(companion.buildThreeZoneSummary(null)).toBe('Cả ba hướng trước mặt đều thông thoáng.');
  });

  it('builds a natural 1-sentence 3-zone summary matching Left-Center-Right layout', () => {
    const companion = new OrientationCompanion();
    const summary = companion.buildThreeZoneSummary([
      {
        label: 'chair',
        vietnameseName: 'ghế',
        distanceMeters: 1.5,
        box: { centerX: 0.2 }, // LEFT
      },
    ]);
    expect(summary).toBe('Phía trước trống; bên trái có ghế cách 1,5 mét; bên phải trống.');
    expect(countWords(summary)).toBeLessThan(20);
  });

  it('picks the nearest obstacle per zone and stays strictly under 20 words even when all 3 zones are occupied', () => {
    const companion = new OrientationCompanion();
    const summary = companion.buildThreeZoneSummary([
      { label: 'person', vietnameseName: 'Người đi bộ', distanceMeters: 3.5, sector: 'CENTER' },
      { label: 'motorcycle', vietnameseName: 'Xe máy', distanceMeters: 1.2, sector: 'CENTER' },
      { label: 'chair', vietnameseName: 'Ghế ngồi', distanceMeters: 1.5, sector: 'LEFT' },
      { label: 'dining table', vietnameseName: 'Bàn làm việc', distanceMeters: 2.0, sector: 'RIGHT' },
    ]);

    expect(summary.toLowerCase()).toContain('xe máy');
    expect(summary.toLowerCase()).not.toContain('người đi bộ');
    expect(summary).toContain('1,2');
    expect(summary).toContain('1,5');
    expect(summary).toContain('2');
    expect(countWords(summary)).toBeLessThan(20);
    expect(summary.endsWith('.')).toBe(true);

    // Lowercase sector & fallback Vietnamese label mapping + ultra-long names still stay < 20 words
    const fallbackSummary = companion.buildThreeZoneSummary([
      { label: 'chair', distanceMeters: 1.5, sector: 'left' },
    ]);
    expect(fallbackSummary).toBe('Phía trước trống; bên trái có ghế cách 1,5 mét; bên phải trống.');

    const longNamesSummary = companion.buildThreeZoneSummary([
      { label: 'car', vietnameseName: 'Xe ô tô tải cỡ lớn đang đậu', distanceMeters: 1.1, sector: 'CENTER' },
      { label: 'chair', vietnameseName: 'Ghế gỗ dài ngoài công viên', distanceMeters: 1.4, sector: 'LEFT' },
      { label: 'table', vietnameseName: 'Bàn làm việc bằng kính cường lực', distanceMeters: 1.8, sector: 'RIGHT' },
    ]);
    expect(countWords(longNamesSummary)).toBeLessThan(20);
  });

  it('triggers clear-path reassurance only after DANGER/WARNING -> 3 consecutive SAFE frames and respects 12000ms cooldown', () => {
    const companion = new OrientationCompanion();

    // Initial SAFE frames without prior hazard -> never announce
    for (let i = 0; i < 4; i++) {
      const r = companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: i * 100 });
      expect(r.shouldAnnounce).toBe(false);
    }

    // Hazard observed -> 2 SAFE frames (not enough yet)
    companion.evaluateClearPathReassurance({ safetyStatus: 'DANGER', now: 1000 });
    expect(companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 1200 }).shouldAnnounce).toBe(false);
    expect(companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 1400 }).shouldAnnounce).toBe(false);

    // 3rd consecutive SAFE -> announce!
    const announced = companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 1600 });
    expect(announced.shouldAnnounce).toBe(true);
    expect(announced.text).toBe('Phía trước đã thông thoáng.');
    expect(announced.text).toBe(CLEAR_PATH_REASSURANCE_TEXT);
    expect(announced.hapticPattern).toEqual(HAPTIC_PATTERNS.CLEAR_PATH);

    // 4th SAFE frame without new hazard -> no repeat
    expect(companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 20000 }).shouldAnnounce).toBe(false);

    // New WARNING -> 3 SAFE frames within 12000ms cooldown (at 5000ms, delta = 3400ms < 12000ms) -> suppressed
    companion.evaluateClearPathReassurance({ safetyStatus: 'WARNING', now: 4000 });
    companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 4200 });
    companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 4400 });
    const blocked = companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 4600 });
    expect(blocked.shouldAnnounce).toBe(false);

    // Interrupted streak resets counter
    companion.evaluateClearPathReassurance({ safetyStatus: 'WARNING', now: 14000 });
    companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 14100 });
    companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 14200 });
    companion.evaluateClearPathReassurance({ safetyStatus: 'DANGER', now: 14300 });
    expect(companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 14400 }).shouldAnnounce).toBe(false);
    expect(companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 14500 }).shouldAnnounce).toBe(false);

    // 3rd consecutive SAFE after cooldown (14600 - 1600 = 13000 >= 12000) -> announce!
    const again = companion.evaluateClearPathReassurance({ safetyStatus: 'SAFE', now: 14600 });
    expect(again.shouldAnnounce).toBe(true);
    expect(again.text).toBe('Phía trước đã thông thoáng.');
    expect(again.hapticPattern).toEqual(HAPTIC_PATTERNS.CLEAR_PATH);
  });

  it('triggers standard haptic safely and never crashes when vibrate is unavailable or throws', () => {
    const companion = new OrientationCompanion();
    const vibrateMock = vi.fn(() => true);

    Object.defineProperty(globalThis, 'navigator', {
      value: { vibrate: vibrateMock },
      configurable: true,
      writable: true,
    });

    expect(companion.triggerStandardHaptic('CONFIRM')).toBe(true);
    expect(vibrateMock).toHaveBeenCalledWith([40]);

    expect(companion.triggerStandardHaptic('DANGER_STOP')).toBe(true);
    expect(vibrateMock).toHaveBeenCalledWith([120, 60, 120, 60, 140]);

    expect(companion.triggerStandardHaptic('UNKNOWN_PATTERN')).toBe(false);

    // Vibrate throws -> caught cleanly
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        vibrate: () => {
          throw new Error('Blocked by autoplay policy');
        },
      },
      configurable: true,
      writable: true,
    });
    expect(() => companion.triggerStandardHaptic('CLEAR_PATH')).not.toThrow();
    expect(companion.triggerStandardHaptic('CLEAR_PATH')).toBe(false);

    // Missing navigator -> returns false cleanly
    Object.defineProperty(globalThis, 'navigator', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    expect(() => companion.triggerStandardHaptic('CAUTION_SIDE')).not.toThrow();
    expect(companion.triggerStandardHaptic('CAUTION_SIDE')).toBe(false);
  });
});
