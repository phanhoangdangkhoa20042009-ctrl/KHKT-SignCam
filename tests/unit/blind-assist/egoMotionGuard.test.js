import { describe, it, expect, beforeEach } from 'vitest';
import {
  EgoMotionGuard,
  MotionClassification
} from '@/blind/motion/index.js';
import { OpticalExpansionTracker } from '@/blind/opticalExpansion.js';

describe('EgoMotionGuard (Ego-Motion vs True Object Looming)', () => {
  let guard;

  beforeEach(() => {
    guard = new EgoMotionGuard({
      minTrueLoomingRate: 0.08,
      singleTrackLoomingRate: 0.14,
      minApproachingRate: 0.03,
      minConfirmFrames: 3,
      alertCooldownMs: 4500
    });
  });

  it('Exports đầy đủ hằng số MotionClassification', () => {
    expect(MotionClassification).toEqual({
      STATIC: 'STATIC',
      USER_APPROACHING: 'USER_APPROACHING',
      OBJECT_LOOMING: 'OBJECT_LOOMING',
      RECEDING: 'RECEDING'
    });
  });

  it('Người đi bộ thẳng về phía 3 vật tĩnh (ghế, bàn, cửa) -> USER_APPROACHING, 0 cảnh báo OBJECT_LOOMING', () => {
    const frames = [
      { t: 1000, rates: [0.09, 0.10, 0.11] },
      { t: 1100, rates: [0.10, 0.11, 0.12] },
      { t: 1200, rates: [0.11, 0.10, 0.12] },
      { t: 1300, rates: [0.09, 0.10, 0.10] }
    ];

    for (const frame of frames) {
      const output = guard.analyzeFrame(
        [
          {
            trackId: 'chair_1',
            label: 'chair',
            box: { x: 0.10, y: 0.40, w: 0.20, h: 0.30 },
            area: 0.06,
            expansionRate: frame.rates[0],
            ttcSeconds: 2.2,
            distanceMeters: 2.0
          },
          {
            trackId: 'table_1',
            label: 'table',
            box: { x: 0.40, y: 0.45, w: 0.20, h: 0.25 },
            area: 0.05,
            expansionRate: frame.rates[1],
            ttcSeconds: 2.0,
            distanceMeters: 2.2
          },
          {
            trackId: 'door_1',
            label: 'door',
            box: { x: 0.72, y: 0.20, w: 0.20, h: 0.55 },
            area: 0.11,
            expansionRate: frame.rates[2],
            ttcSeconds: 2.1,
            distanceMeters: 2.5
          }
        ],
        frame.t
      );

      const sortedRates = frame.rates.slice().sort((a, b) => a - b);
      const expectedMedian = sortedRates[1];
      expect(output.isCameraPanning).toBe(false);
      expect(output.egoExpansionRate).toBeCloseTo(expectedMedian, 2);

      for (const item of output.results) {
        expect(item.motionType).toBe(MotionClassification.USER_APPROACHING);
        expect(item.shouldAlertLooming).toBe(false);
        expect(item.relativeExpansionRate).toBeLessThan(0.08);
      }
    }
  });

  it('Người quay đầu nhanh (tất cả box trượt ngang đồng hướng) -> isCameraPanning = true, 0 cảnh báo OBJECT_LOOMING', () => {
    // Frame 0: vị trí ban đầu
    guard.analyzeFrame(
      [
        { trackId: 'chair_1', label: 'chair', box: { x: 0.15, y: 0.4, w: 0.15, h: 0.25 }, area: 0.0375, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 2.5 },
        { trackId: 'table_1', label: 'table', box: { x: 0.45, y: 0.4, w: 0.15, h: 0.25 }, area: 0.0375, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 2.5 },
        { trackId: 'door_1', label: 'door', box: { x: 0.70, y: 0.3, w: 0.15, h: 0.40 }, area: 0.06, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 3.0 }
      ],
      1000
    );

    // 4 frames liên tiếp người quay đầu sang phải -> tất cả box trượt mạnh sang trái (dx = -0.06/frame)
    // kể cả khi bounding box bị méo giãn nở giả ở rìa ống kính (expansionRate cao)
    for (let i = 1; i <= 4; i++) {
      const shift = i * 0.06;
      const output = guard.analyzeFrame(
        [
          { trackId: 'chair_1', label: 'chair', box: { x: 0.15 - shift, y: 0.4, w: 0.15, h: 0.25 }, area: 0.0375, expansionRate: 0.02, ttcSeconds: null, distanceMeters: 2.5 },
          { trackId: 'table_1', label: 'table', box: { x: 0.45 - shift, y: 0.4, w: 0.15, h: 0.25 }, area: 0.0375, expansionRate: 0.25, ttcSeconds: 1.1, distanceMeters: 2.2 },
          { trackId: 'door_1', label: 'door', box: { x: 0.70 - shift, y: 0.3, w: 0.15, h: 0.40 }, area: 0.06, expansionRate: 0.01, ttcSeconds: null, distanceMeters: 3.0 }
        ],
        1000 + i * 50
      );

      expect(output.isCameraPanning).toBe(true);
      for (const item of output.results) {
        expect(item.motionType).toBe(MotionClassification.STATIC);
        expect(item.shouldAlertLooming).toBe(false);
        expect(item.confirmedFrames).toBe(0);
      }
    }
  });

  it('1 frame nhiễu bounding box phình đột ngột rồi hết -> 0 cảnh báo nhờ minConfirmFrames >= 3', () => {
    // Frame 1: bình thường
    const f1 = guard.analyzeFrame(
      [
        { trackId: 'wall_1', label: 'wall', box: { x: 0.1, y: 0.2, w: 0.2, h: 0.5 }, area: 0.1, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 4.0 },
        { trackId: 'person_1', label: 'person', box: { x: 0.42, y: 0.3, w: 0.16, h: 0.4 }, area: 0.064, expansionRate: 0.01, ttcSeconds: null, distanceMeters: 3.0 }
      ],
      1000
    );
    expect(f1.results[1].motionType).toBe(MotionClassification.STATIC);

    // Frame 2: nhiễu box phình đột ngột 1 frame (expansionRate = 0.35)
    const f2 = guard.analyzeFrame(
      [
        { trackId: 'wall_1', label: 'wall', box: { x: 0.1, y: 0.2, w: 0.2, h: 0.5 }, area: 0.1, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 4.0 },
        { trackId: 'person_1', label: 'person', box: { x: 0.38, y: 0.25, w: 0.24, h: 0.5 }, area: 0.12, expansionRate: 0.35, ttcSeconds: 0.9, distanceMeters: 2.0 }
      ],
      1050
    );
    expect(f2.results[1].confirmedFrames).toBe(1);
    expect(f2.results[1].motionType).not.toBe(MotionClassification.OBJECT_LOOMING);
    expect(f2.results[1].shouldAlertLooming).toBe(false);

    // Frame 3: nhiễu kết thúc -> reset confirmedFrames về 0
    const f3 = guard.analyzeFrame(
      [
        { trackId: 'wall_1', label: 'wall', box: { x: 0.1, y: 0.2, w: 0.2, h: 0.5 }, area: 0.1, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 4.0 },
        { trackId: 'person_1', label: 'person', box: { x: 0.42, y: 0.3, w: 0.16, h: 0.4 }, area: 0.064, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 3.0 }
      ],
      1100
    );
    expect(f3.results[1].confirmedFrames).toBe(0);
    expect(f3.results[1].motionType).toBe(MotionClassification.STATIC);
    expect(f3.results[1].shouldAlertLooming).toBe(false);
  });

  it('Xe máy lao nhanh về phía trước mặt trong 4 frames liên tiếp giữa cảnh tĩnh -> OBJECT_LOOMING ở frame 3 và chặn spam trong 4.5s cooldown', () => {
    const makeFrame = (t, bikeRate) =>
      guard.analyzeFrame(
        [
          { trackId: 'pole_1', label: 'pole', box: { x: 0.08, y: 0.2, w: 0.08, h: 0.6 }, area: 0.048, expansionRate: 0.0, ttcSeconds: null, distanceMeters: 5.0 },
          { trackId: 'bench_1', label: 'bench', box: { x: 0.78, y: 0.5, w: 0.16, h: 0.2 }, area: 0.032, expansionRate: 0.01, ttcSeconds: null, distanceMeters: 4.5 },
          { trackId: 'moto_1', label: 'motorcycle', box: { x: 0.40, y: 0.35, w: 0.20, h: 0.30 }, area: 0.06, expansionRate: bikeRate, ttcSeconds: 1.2, distanceMeters: 3.0 }
        ],
        t
      );

    // Frame 1 & 2: đang tích lũy xác nhận, chưa phát cảnh báo
    const f1 = makeFrame(1000, 0.26);
    const moto1 = f1.resultsById.get('moto_1');
    expect(moto1.confirmedFrames).toBe(1);
    expect(moto1.shouldAlertLooming).toBe(false);
    expect(moto1.motionType).not.toBe(MotionClassification.OBJECT_LOOMING);

    const f2 = makeFrame(1100, 0.28);
    const moto2 = f2.resultsById.get('moto_1');
    expect(moto2.confirmedFrames).toBe(2);
    expect(moto2.shouldAlertLooming).toBe(false);
    expect(moto2.motionType).not.toBe(MotionClassification.OBJECT_LOOMING);

    // Frame 3: đủ 3 frame liên tiếp -> OBJECT_LOOMING + phát cảnh báo!
    const f3 = makeFrame(1200, 0.30);
    const moto3 = f3.resultsById.get('moto_1');
    expect(moto3.confirmedFrames).toBe(3);
    expect(moto3.motionType).toBe(MotionClassification.OBJECT_LOOMING);
    expect(moto3.shouldAlertLooming).toBe(true);
    expect(f3.resultsById.get('pole_1').motionType).toBe(MotionClassification.STATIC);
    expect(f3.resultsById.get('bench_1').motionType).toBe(MotionClassification.STATIC);

    // Frame 4 (sau 100ms): vẫn OBJECT_LOOMING nhưng bị chặn spam do cooldown 4.5s
    const f4 = makeFrame(1300, 0.32);
    const moto4 = f4.resultsById.get('moto_1');
    expect(moto4.confirmedFrames).toBe(4);
    expect(moto4.motionType).toBe(MotionClassification.OBJECT_LOOMING);
    expect(moto4.shouldAlertLooming).toBe(false);

    // Sau 4.4s (t = 5600ms, mới trôi 4400ms < 4500ms): vẫn chặn spam
    const fWithinCooldown = makeFrame(5600, 0.30);
    expect(fWithinCooldown.resultsById.get('moto_1').shouldAlertLooming).toBe(false);

    // Sau đúng 4.5s (t = 5700ms, đã trôi 4500ms >= 4500ms): cho phép cảnh báo lại
    // Lưu ý: trước đó ở t=5600 track vẫn liên tục lao tới nên confirmedFrames >= 3
    const fAfterCooldown = makeFrame(5700, 0.30);
    expect(fAfterCooldown.resultsById.get('moto_1').motionType).toBe(MotionClassification.OBJECT_LOOMING);
    expect(fAfterCooldown.resultsById.get('moto_1').shouldAlertLooming).toBe(true);
  });

  it('Phân biệt chính xác vật lao tới ngay cả khi người dùng cũng đang bước đi tới trước', () => {
    // Người đi tới: nền giãn nở ~0.08/s, xe máy lao ngược chiều giãn nở 0.28/s (relative = 0.20 >= 0.08)
    let last = null;
    for (let i = 0; i < 3; i++) {
      last = guard.analyzeFrame(
        [
          { trackId: 'tree_1', label: 'tree', box: { x: 0.05, y: 0.2, w: 0.12, h: 0.6 }, area: 0.072, expansionRate: 0.08, ttcSeconds: 2.5, distanceMeters: 3.0 },
          { trackId: 'wall_1', label: 'wall', box: { x: 0.80, y: 0.2, w: 0.15, h: 0.6 }, area: 0.09, expansionRate: 0.09, ttcSeconds: 2.4, distanceMeters: 3.2 },
          { trackId: 'moto_1', label: 'motorcycle', box: { x: 0.42, y: 0.35, w: 0.16, h: 0.3 }, area: 0.048, expansionRate: 0.28, ttcSeconds: 1.0, distanceMeters: 2.5 }
        ],
        1000 + i * 100
      );
    }

    expect(last.egoExpansionRate).toBeCloseTo(0.09, 2);
    expect(last.resultsById.get('tree_1').motionType).toBe(MotionClassification.USER_APPROACHING);
    expect(last.resultsById.get('wall_1').motionType).toBe(MotionClassification.USER_APPROACHING);
    expect(last.resultsById.get('moto_1').motionType).toBe(MotionClassification.OBJECT_LOOMING);
    expect(last.resultsById.get('moto_1').shouldAlertLooming).toBe(true);
  });

  it('Single-track: chỉ báo OBJECT_LOOMING khi tốc độ >= 0.14/s VÀ nằm trong hành lang trước mặt [0.25, 0.75]', () => {
    // Ngoài hành lang (centerX = 0.12): dù expansionRate = 0.25 vẫn KHÔNG báo OBJECT_LOOMING
    for (let i = 0; i < 4; i++) {
      const out = guard.analyzeFrame(
        [
          { trackId: 'side_car', label: 'car', box: { x: 0.04, y: 0.4, w: 0.16, h: 0.2 }, area: 0.032, expansionRate: 0.25, ttcSeconds: 1.2, distanceMeters: 2.0 }
        ],
        1000 + i * 100
      );
      expect(out.results[0].motionType).toBe(MotionClassification.USER_APPROACHING);
      expect(out.results[0].shouldAlertLooming).toBe(false);
    }

    // Trong hành lang nhưng tốc độ chậm (0.10/s < 0.14/s): USER_APPROACHING
    for (let i = 0; i < 4; i++) {
      const out = guard.analyzeFrame(
        [
          { trackId: 'slow_chair', label: 'chair', box: { x: 0.40, y: 0.4, w: 0.20, h: 0.2 }, area: 0.04, expansionRate: 0.10, ttcSeconds: 2.0, distanceMeters: 2.0 }
        ],
        2000 + i * 100
      );
      expect(out.results[0].motionType).toBe(MotionClassification.USER_APPROACHING);
      expect(out.results[0].shouldAlertLooming).toBe(false);
    }

    // Trong hành lang (centerX = 0.50) và tốc độ nhanh (0.20/s >= 0.14/s) đủ 3 frames: OBJECT_LOOMING!
    let finalOut = null;
    for (let i = 0; i < 3; i++) {
      finalOut = guard.analyzeFrame(
        [
          { trackId: 'front_bike', label: 'motorcycle', box: { x: 0.40, y: 0.4, w: 0.20, h: 0.2 }, area: 0.04, expansionRate: 0.20, ttcSeconds: 1.1, distanceMeters: 2.0 }
        ],
        3000 + i * 100
      );
    }
    expect(finalOut.results[0].motionType).toBe(MotionClassification.OBJECT_LOOMING);
    expect(finalOut.results[0].shouldAlertLooming).toBe(true);
  });

  it('Phân loại RECEDING khi vật thể đang lùi ra xa (expansionRate <= -0.03)', () => {
    const out = guard.analyzeFrame(
      [
        { trackId: 'car_away', label: 'car', box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, area: 0.04, expansionRate: -0.08, ttcSeconds: null, distanceMeters: 5.0 }
      ],
      1000
    );
    expect(out.results[0].motionType).toBe(MotionClassification.RECEDING);
    expect(out.results[0].shouldAlertLooming).toBe(false);
  });

  it('Track biến mất 1 frame sẽ reset chuỗi xác nhận liên tiếp nhưng không vượt rào cooldown 4.5s', () => {
    const makeMoto = (t) =>
      guard.analyzeFrame(
        [
          { trackId: 'wall_1', label: 'wall', box: { x: 0.1, y: 0.2, w: 0.15, h: 0.5 }, area: 0.075, expansionRate: 0.0 },
          { trackId: 'moto_1', label: 'motorcycle', box: { x: 0.4, y: 0.35, w: 0.2, h: 0.3 }, area: 0.06, expansionRate: 0.28, ttcSeconds: 1.1 }
        ],
        t
      );

    // 2 frame liên tiếp -> mất 1 frame -> 1 frame lại => confirmedFrames phải quay về 1, không báo động
    makeMoto(1000);
    makeMoto(1100);
    guard.analyzeFrame(
      [{ trackId: 'wall_1', label: 'wall', box: { x: 0.1, y: 0.2, w: 0.15, h: 0.5 }, area: 0.075, expansionRate: 0.0 }],
      1200
    );
    const afterGap = makeMoto(1300);
    expect(afterGap.resultsById.get('moto_1').confirmedFrames).toBe(1);
    expect(afterGap.resultsById.get('moto_1').shouldAlertLooming).toBe(false);

    // Đủ 3 frame liên tiếp (1300, 1400, 1500) -> phát cảnh báo lúc t=1500
    makeMoto(1400);
    const confirmed = makeMoto(1500);
    expect(confirmed.resultsById.get('moto_1').shouldAlertLooming).toBe(true);

    // Biến mất 1 frame lúc t=1600 rồi xuất hiện lại 3 frame liên tiếp lúc 1700..1900 (vẫn trong 4.5s cooldown)
    guard.analyzeFrame([], 1600);
    makeMoto(1700);
    makeMoto(1800);
    const reConfirmedInCooldown = makeMoto(1900);
    expect(reConfirmedInCooldown.resultsById.get('moto_1').motionType).toBe(MotionClassification.OBJECT_LOOMING);
    expect(reConfirmedInCooldown.resultsById.get('moto_1').shouldAlertLooming).toBe(false);
  });

  it('Xử lý an toàn đầu vào rỗng hoặc null/NaN mà không ném lỗi', () => {
    const emptyOut = guard.analyzeFrame([], 1000);
    expect(emptyOut.egoExpansionRate).toBe(0);
    expect(emptyOut.isCameraPanning).toBe(false);
    expect(emptyOut.results).toEqual([]);

    const nullOut = guard.analyzeFrame(null, 1050);
    expect(nullOut.results).toEqual([]);

    const nanOut = guard.analyzeFrame(
      [{ trackId: 'bad', box: null, expansionRate: Number.NaN, area: Number.NaN }],
      1100
    );
    expect(nanOut.results[0].motionType).toBe(MotionClassification.STATIC);
    expect(nanOut.results[0].expansionRate).toBe(0);
  });
});

describe('OpticalExpansionTracker.updateFrame (tích hợp EgoMotionGuard)', () => {
  it('Lọc sạch báo động giả khi người đi bộ tới 3 vật tĩnh nhưng bắt chuẩn xe máy lao tới', () => {
    const tracker = new OpticalExpansionTracker({
      historySize: 8,
      criticalTtcSec: 1.5,
      warningTtcSec: 3.0,
      minExpansionRate: 0.04
    });

    // Kịch bản 1: 8 frames người đi bộ đều về phía 3 vật tĩnh (r tăng 0.09/s)
    for (let i = 0; i < 8; i++) {
      const tSec = i * 0.05;
      const r = 0.12 + 0.09 * tSec;
      const frame = tracker.updateFrame(
        [
          { id: 'chair', label: 'chair', box: { x: 0.1, y: 0.4, w: r, h: r } },
          { id: 'table', label: 'table', box: { x: 0.45, y: 0.4, w: r, h: r } },
          { id: 'door', label: 'door', box: { x: 0.78, y: 0.3, w: r, h: r } }
        ],
        1000 + i * 50
      );

      expect(frame.loomingAlerts).toHaveLength(0);
      for (const res of frame.results) {
        expect(res.motionType).not.toBe(MotionClassification.OBJECT_LOOMING);
        expect(res.shouldAlertLooming).toBe(false);
      }
    }

    tracker.clear();

    // Kịch bản 2: 2 vật đứng yên + 1 xe máy lao rất nhanh (dr/dt = 0.35/s)
    let alertedFrameCount = 0;
    let lastMotoResult = null;
    for (let i = 0; i < 8; i++) {
      const tSec = i * 0.05;
      const rMoto = 0.10 + 0.35 * tSec;
      const frame = tracker.updateFrame(
        [
          { id: 'wall_l', label: 'wall', box: { x: 0.05, y: 0.3, w: 0.15, h: 0.4 } },
          { id: 'wall_r', label: 'wall', box: { x: 0.80, y: 0.3, w: 0.15, h: 0.4 } },
          { id: 'moto', label: 'motorcycle', box: { x: 0.5 - rMoto / 2, y: 0.4, w: rMoto, h: rMoto } }
        ],
        5000 + i * 50
      );

      if (frame.loomingAlerts.length > 0) {
        alertedFrameCount += 1;
      }
      lastMotoResult = frame.resultsById.get('moto');
    }

    // Cảnh báo đúng 1 lần sau khi xác nhận đủ 3 frames, rồi cooldown chặn spam ở các frame còn lại
    expect(alertedFrameCount).toBe(1);
    expect(lastMotoResult.motionType).toBe(MotionClassification.OBJECT_LOOMING);
    expect(lastMotoResult.ttcSeconds).not.toBeNull();
  });

  it('Chặn hoàn toàn báo động khi lia camera ngang trong updateFrame và xử lý mảng rỗng an toàn', () => {
    const tracker = new OpticalExpansionTracker({ historySize: 6 });

    expect(tracker.updateFrame([], 1000).results).toEqual([]);

    for (let i = 0; i < 6; i++) {
      const shift = i * 0.06;
      const rFake = 0.12 + i * 0.02; // box méo phình giả khi lia camera
      const frame = tracker.updateFrame(
        [
          { id: 'chair', label: 'chair', box: { x: 0.20 + shift, y: 0.4, w: rFake, h: rFake } },
          { id: 'table', label: 'table', box: { x: 0.45 + shift, y: 0.4, w: rFake, h: rFake } }
        ],
        2000 + i * 50
      );

      if (i > 0) {
        expect(frame.isCameraPanning).toBe(true);
      }
      expect(frame.loomingAlerts).toHaveLength(0);
    }
  });
});
