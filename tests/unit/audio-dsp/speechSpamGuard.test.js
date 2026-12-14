import { describe, it, expect, beforeEach } from 'vitest';
import { GestureSpamGuard } from '@/utils/gestureSpamGuard.js';
import { estimateSignProsody } from '@/audio/speechSpeaker.js';

describe('GestureSpamGuard - State Machine Chống Spam Phát Âm', () => {
  let guard;

  beforeEach(() => {
    guard = new GestureSpamGuard({
      releaseTimeoutMs: 1000,
      globalCooldownMs: 3500,
      minConfirmFrames: 3,
    });
  });

  it('phải cho phép phát âm đúng 1 lần khi người dùng bắt đầu giơ cử chỉ mới', () => {
    const firstTrigger = guard.evaluate('chao', true);
    expect(firstTrigger).toBe(true);
    expect(guard.getState().isHolding).toBe(true);
    expect(guard.getState().currentGesture).toBe('chao');
  });

  it('phải TUYỆT ĐỐI IM LẶNG khi người dùng giữ nguyên tay ở cùng một cử chỉ', () => {
    // Kích hoạt lần đầu
    guard.evaluate('chao', true);

    // Người dùng tiếp tục giữ tay trong 100 khung hình tiếp theo
    for (let i = 0; i < 100; i++) {
      const repeatedTrigger = guard.evaluate('chao', true);
      expect(repeatedTrigger).toBe(false);
    }

    expect(guard.getState().isHolding).toBe(true);
  });

  it('phải TUYỆT ĐỐI IM LẶNG kể cả khi người dùng giữ tay quá globalCooldownMs (ví dụ 10 giây)', () => {
    guard.evaluate('chao', true);
    // Giả lập thời gian trôi qua 10 giây (10000ms) nhưng người dùng vẫn giữ nguyên tay
    const originalNow = performance.now.bind(performance);
    try {
      let mockTime = originalNow() + 10000;
      performance.now = () => mockTime;

      // Vẫn giữ nguyên cử chỉ 'chao', isHandPresent = true
      const repeatedTriggerAfter10s = guard.evaluate('chao', true);
      expect(repeatedTriggerAfter10s).toBe(false);
      expect(guard.getState().isHolding).toBe(true);
    } finally {
      performance.now = originalNow;
    }
  });

  it('phải KHÔNG BỊ UNLATCH nếu chỉ mất dấu tay trong tích tắc (< 1000ms, ví dụ 300ms)', () => {
    guard.evaluate('chao', true);
    expect(guard.getState().isHolding).toBe(true);

    // Giả lập camera bị nháy mất dấu tay 300ms
    const originalNow = performance.now.bind(performance);
    try {
      const startTime = originalNow();
      performance.now = () => startTime + 300;


      // Frame mất dấu tay
      const triggerLost = guard.evaluate(null, false);
      expect(triggerLost).toBe(false);
      // Vẫn phải ở trạng thái HOLDING, không được unlatch bậy bạ
      expect(guard.getState().isHolding).toBe(true);

      // Frame ngay sau đó bắt lại được bàn tay ở cùng cử chỉ
      performance.now = () => startTime + 350;
      const triggerBack = guard.evaluate('chao', true);
      expect(triggerBack).toBe(false); // Không được phát âm lại!
      expect(guard.getState().isHolding).toBe(true);
    } finally {
      performance.now = originalNow;
    }
  });

  it('phải reset về IDLE sau khi người dùng hạ tay xuống quá 1000ms', () => {
    guard.evaluate('dong_y', true);
    expect(guard.getState().isHolding).toBe(true);

    // Không còn bàn tay trong khung hình (isHandPresent = false)
    // Giả lập sau 1200ms
    guard.lastSeenTime = performance.now() - 1200;
    const triggerWhenNoHand = guard.evaluate(null, false);
    expect(triggerWhenNoHand).toBe(false);
    expect(guard.getState().state).toBe('IDLE');
    expect(guard.getState().currentGesture).toBeNull();
  });

  it('mặc định cho phép chuyển đổi nhanh giữa 2 ký hiệu KHÁC nhau (~300ms) nhưng vẫn chặn spam cùng 1 từ (1800ms)', () => {
    const fastGuard = new GestureSpamGuard();
    expect(fastGuard.globalCooldownMs).toBe(700);
    expect(fastGuard.transitionCooldownMs).toBe(300);
    expect(fastGuard.sameWordCooldownMs).toBe(1800);

    // Ký hiệu 1 tại t = 1000
    expect(fastGuard.evaluate('chao_ban', true, 1000)).toBe(true);

    // Đổi sang ký hiệu 2 tại t = 1350 (sau 350ms >= 300ms, 3 frame liên tiếp xác nhận)
    expect(fastGuard.evaluate('dong_y', true, 1320)).toBe(false);
    expect(fastGuard.evaluate('dong_y', true, 1336)).toBe(false);
    expect(fastGuard.evaluate('dong_y', true, 1352)).toBe(true);

    // Hạ tay > 1000ms rồi lặp lại CÙNG ký hiệu 'dong_y' lúc t = 2500 (mới qua 1148ms < 1800ms) -> bị chặn spam
    expect(fastGuard.evaluate(null, false, 2400)).toBe(false);
    expect(fastGuard.evaluate('dong_y', true, 2500)).toBe(false);

    // Sau 1800ms kể từ lần nói 'dong_y' (t = 3200) -> được phép nói lại
    expect(fastGuard.evaluate('dong_y', true, 3200)).toBe(true);
  });
});

describe('Task 3.4 (Ý tưởng 14): Ước tính cảm xúc và sắc thái cử chỉ (Sign Prosody)', () => {
  it('nhận diện sắc thái khẩn cấp (urgent) với rate và pitch tăng cao khi chuyển động nhanh', () => {
    // Chuỗi 35 frame với vận tốc vung tay nhanh
    const fastSequence = [];
    for (let t = 0; t < 35; t++) {
      const frame = new Array(162).fill(0.5);
      // Cổ tay và cánh tay dịch chuyển lớn giữa các frame
      frame[1] = 0.3 + 0.35 * Math.sin(t * 0.4);
      frame[2] = 0.4 + 0.30 * Math.cos(t * 0.4);
      fastSequence.push(frame);
    }

    const prosody = estimateSignProsody(fastSequence);
    expect(prosody.emotion).toBe('urgent');
    expect(prosody.rate).toBeGreaterThanOrEqual(1.20);
    expect(prosody.pitch).toBeGreaterThanOrEqual(1.15);
  });

  it('nhận diện sắc thái trầm tĩnh / chậm rãi (calm) khi cử động nhẹ nhàng', () => {
    const calmSequence = [];
    for (let t = 0; t < 35; t++) {
      const frame = new Array(162).fill(0.5);
      // Chuyển động rất chậm
      frame[1] = 0.5 + 0.005 * t;
      frame[2] = 0.5 + 0.005 * t;
      calmSequence.push(frame);
    }

    const prosody = estimateSignProsody(calmSequence);
    expect(prosody.emotion).toBe('calm');
    expect(prosody.rate).toBeLessThanOrEqual(0.90);
    expect(prosody.pitch).toBeLessThanOrEqual(0.95);
  });
});

