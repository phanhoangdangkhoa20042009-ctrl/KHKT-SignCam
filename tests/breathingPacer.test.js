import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  PACER_PHASES,
  PACER_PRESETS,
  VisualBreathingPacer
} from '../src/speechTutor/pedagogy/index.js';

describe('VisualBreathingPacer (Bộ Dẫn Nhịp Thở & Thời Lượng Phát Âm Trực Quan)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('xuất đúng 4 pha chuẩn PACER_PHASES và 3 preset PACER_PRESETS', () => {
    expect(PACER_PHASES.INHALE).toEqual({
      id: 'inhale',
      labelVi: 'Hít vào nhẹ bằng mũi',
      cueVi: 'Bụng phình nhẹ, thả lỏng vai',
      durationMs: 3000,
      scaleFrom: 0.65,
      scaleTo: 1.0
    });

    expect(PACER_PHASES.HOLD).toEqual({
      id: 'hold',
      labelVi: 'Giữ nhẹ 1 nhịp',
      cueVi: 'Giữ cổ họng mềm, chuẩn bị khẩu hình',
      durationMs: 1000,
      scaleFrom: 1.0,
      scaleTo: 1.0
    });

    expect(PACER_PHASES.EXHALE_SPEAK).toEqual({
      id: 'exhale_speak',
      labelVi: 'Đẩy hơi & Phát âm',
      cueVi: 'Đẩy hơi êm đều, cảm nhận rung cổ họng',
      durationMs: 3000,
      scaleFrom: 1.0,
      scaleTo: 0.68
    });

    expect(PACER_PHASES.REST).toEqual({
      id: 'rest',
      labelVi: 'Thả lỏng',
      cueVi: 'Nghỉ nhẹ cơ hàm trước nhịp tiếp theo',
      durationMs: 1500,
      scaleFrom: 0.68,
      scaleTo: 0.65
    });

    expect(PACER_PRESETS).toEqual({
      slow: 1.3,
      normal: 1.0,
      quick: 0.75
    });
  });

  it('getSnapshotAt() tính chính xác tất cả 4 pha, progress, visualScale, remainingSec và cycleCount ở chế độ normal', () => {
    const pacer = new VisualBreathingPacer({ preset: 'normal' });

    // Pha 1: INHALE (0..3000ms), scale 0.65 -> 1.0
    const s0 = pacer.getSnapshotAt(0);
    expect(s0.phase).toBe('inhale');
    expect(s0.labelVi).toBe('Hít vào nhẹ bằng mũi');
    expect(s0.cueVi).toBe('Bụng phình nhẹ, thả lỏng vai');
    expect(s0.progress).toBe(0);
    expect(s0.visualScale).toBeCloseTo(0.65, 4);
    expect(s0.remainingSec).toBe(3);
    expect(s0.cycleCount).toBe(0);
    expect(s0.hapticMs).toBe(25);

    const sInhaleMid = pacer.getSnapshotAt(1500);
    expect(sInhaleMid.phase).toBe('inhale');
    expect(sInhaleMid.progress).toBeCloseTo(0.5, 4);
    expect(sInhaleMid.visualScale).toBeCloseTo(0.825, 4);
    expect(sInhaleMid.remainingSec).toBe(1.5);

    // Pha 2: HOLD (3000..4000ms), scale 1.0 -> 1.0
    const sHold = pacer.getSnapshotAt(3500);
    expect(sHold.phase).toBe('hold');
    expect(sHold.labelVi).toBe('Giữ nhẹ 1 nhịp');
    expect(sHold.cueVi).toBe('Giữ cổ họng mềm, chuẩn bị khẩu hình');
    expect(sHold.progress).toBeCloseTo(0.5, 4);
    expect(sHold.visualScale).toBeCloseTo(1.0, 4);
    expect(sHold.remainingSec).toBe(0.5);
    expect(sHold.hapticMs).toBe(0);

    // Pha 3: EXHALE_SPEAK (4000..7000ms), scale 1.0 -> 0.68
    const sExhaleStart = pacer.getSnapshotAt(4000);
    expect(sExhaleStart.phase).toBe('exhale_speak');
    expect(sExhaleStart.labelVi).toBe('Đẩy hơi & Phát âm');
    expect(sExhaleStart.cueVi).toBe('Đẩy hơi êm đều, cảm nhận rung cổ họng');
    expect(sExhaleStart.progress).toBe(0);
    expect(sExhaleStart.visualScale).toBeCloseTo(1.0, 4);
    expect(sExhaleStart.remainingSec).toBe(3);
    expect(sExhaleStart.hapticMs).toBe(55);

    const sExhaleMid = pacer.getSnapshotAt(5500);
    expect(sExhaleMid.phase).toBe('exhale_speak');
    expect(sExhaleMid.progress).toBeCloseTo(0.5, 4);
    expect(sExhaleMid.visualScale).toBeCloseTo(0.84, 4);
    expect(sExhaleMid.remainingSec).toBe(1.5);

    // Pha 4: REST (7000..8500ms), scale 0.68 -> 0.65
    const sRestMid = pacer.getSnapshotAt(7750);
    expect(sRestMid.phase).toBe('rest');
    expect(sRestMid.labelVi).toBe('Thả lỏng');
    expect(sRestMid.cueVi).toBe('Nghỉ nhẹ cơ hàm trước nhịp tiếp theo');
    expect(sRestMid.progress).toBeCloseTo(0.5, 4);
    expect(sRestMid.visualScale).toBeCloseTo(0.665, 4);
    expect(sRestMid.remainingSec).toBe(0.8);
    expect(sRestMid.hapticMs).toBe(0);

    // Chu kỳ 2 bắt đầu tại 8500ms
    const sCycle1 = pacer.getSnapshotAt(8500);
    expect(sCycle1.phase).toBe('inhale');
    expect(sCycle1.cycleCount).toBe(1);
    expect(sCycle1.progress).toBe(0);
    expect(sCycle1.visualScale).toBeCloseTo(0.65, 4);

    // Giá trị âm hoặc NaN được chuẩn hóa an toàn về 0
    expect(pacer.getSnapshotAt(-500).phase).toBe('inhale');
    expect(pacer.getSnapshotAt(-500).progress).toBe(0);
    expect(pacer.getSnapshotAt(Number.NaN).cycleCount).toBe(0);
  });

  it('áp dụng chính xác hệ số preset slow (1.3x) và quick (0.75x) kể cả khi đổi qua setPreset()', () => {
    const pacer = new VisualBreathingPacer({ preset: 'slow' });
    // slow: inhale 3900ms, hold 1300ms, exhale_speak 3900ms, rest 1950ms -> tổng 11050ms
    expect(pacer.getSnapshotAt(3800).phase).toBe('inhale');
    expect(pacer.getSnapshotAt(3900).phase).toBe('hold');
    expect(pacer.getSnapshotAt(5200).phase).toBe('exhale_speak');
    expect(pacer.getSnapshotAt(9100).phase).toBe('rest');
    expect(pacer.getSnapshotAt(11050).cycleCount).toBe(1);
    expect(pacer.getSnapshotAt(11050).phase).toBe('inhale');

    // Chuyển sang quick: inhale 2250ms, hold 750ms, exhale_speak 2250ms, rest 1125ms -> tổng 6375ms
    pacer.setPreset('quick');
    expect(pacer.getState().preset).toBe('quick');
    expect(pacer.getSnapshotAt(2249).phase).toBe('inhale');
    expect(pacer.getSnapshotAt(2250).phase).toBe('hold');
    expect(pacer.getSnapshotAt(3000).phase).toBe('exhale_speak');
    expect(pacer.getSnapshotAt(5250).phase).toBe('rest');
    expect(pacer.getSnapshotAt(6375).cycleCount).toBe(1);

    // Preset không hợp lệ không làm hỏng trạng thái hiện tại
    pacer.setPreset('unknown_speed');
    expect(pacer.getState().preset).toBe('quick');
  });

  it('chạy vòng lặp 100ms, bắn onTick, onPhaseChange kèm hapticMs (25ms/55ms) và onCycleComplete đúng thời điểm', () => {
    const ticks = [];
    const phaseChanges = [];
    const cycleCompletes = [];

    const pacer = new VisualBreathingPacer({
      preset: 'normal',
      tickMs: 100,
      onTick: (snap) => ticks.push(snap),
      onPhaseChange: (snap) => phaseChanges.push(snap),
      onCycleComplete: (snap) => cycleCompletes.push(snap)
    });

    expect(pacer.isRunning()).toBe(false);
    pacer.start();
    expect(pacer.isRunning()).toBe(true);

    // Ngay khi start(): bắn inhale với hapticMs = 25 và 1 tick khởi tạo
    expect(phaseChanges).toHaveLength(1);
    expect(phaseChanges[0].phase).toBe('inhale');
    expect(phaseChanges[0].hapticMs).toBe(25);
    expect(ticks).toHaveLength(1);

    // Chạy hết đúng 1 chu kỳ (8500ms) -> qua inhale, hold, exhale_speak, rest, sang inhale chu kỳ mới
    vi.advanceTimersByTime(8500);

    expect(phaseChanges.map((p) => p.phase)).toEqual([
      'inhale',
      'hold',
      'exhale_speak',
      'rest',
      'inhale'
    ]);
    expect(phaseChanges.map((p) => p.hapticMs)).toEqual([25, 0, 55, 0, 25]);
    expect(cycleCompletes).toHaveLength(1);
    expect(cycleCompletes[0].cycleCount).toBe(1);
    expect(pacer.getState().cycleCount).toBe(1);
    expect(pacer.getState().running).toBe(true);

    // Tất cả visualScale trong mọi tick luôn nằm gọn trong [0.65, 1.0] và progress trong [0, 1]
    for (const snap of ticks) {
      expect(snap.visualScale).toBeGreaterThanOrEqual(0.65);
      expect(snap.visualScale).toBeLessThanOrEqual(1.0);
      expect(snap.progress).toBeGreaterThanOrEqual(0);
      expect(snap.progress).toBeLessThanOrEqual(1);
    }

    pacer.stop();
  });

  it('dọn sạch timer 100% khi gọi stop() và không rò rỉ interval khi gọi start() nhiều lần', () => {
    const onTick = vi.fn();
    const pacer = new VisualBreathingPacer({
      preset: 'normal',
      tickMs: 100,
      onTick
    });

    pacer.start(1000);
    // Gọi start() lần 2 khi đang chạy phải dọn interval cũ trước khi tạo mới
    pacer.start(2000);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(300);
    const countBeforeStop = onTick.mock.calls.length;
    expect(countBeforeStop).toBeGreaterThanOrEqual(4);

    pacer.stop();
    expect(pacer.isRunning()).toBe(false);
    expect(pacer.getState().running).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    // Thời gian trôi thêm sau stop() không được bắn thêm tick nào
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(countBeforeStop);
  });
});
