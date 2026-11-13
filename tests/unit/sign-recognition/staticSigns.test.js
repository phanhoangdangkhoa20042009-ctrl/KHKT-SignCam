import { describe, it, expect } from 'vitest';
import { detectStaticSign, FingerspellingDebouncer } from '@/recognition/staticSigns.js';

describe('staticSigns - Geometric Rules', () => {
  it('Phát hiện ký hiệu OK khi ngón cái và ngón trỏ chạm nhau', () => {
    // 21 khớp giả lập OK sign
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    lm[0] = { x: 0.5, y: 0.8, z: 0 }; // cổ tay
    lm[9] = { x: 0.5, y: 0.5, z: 0 }; // mcp
    lm[4] = { x: 0.5, y: 0.3, z: 0 }; // ngón cái
    lm[8] = { x: 0.51, y: 0.31, z: 0 }; // ngón trỏ chạm ngón cái
    lm[12] = { x: 0.45, y: 0.1, z: 0 }; // ngón giữa xòe cao
    lm[16] = { x: 0.40, y: 0.1, z: 0 }; // ngón áp út xòe cao
    lm[20] = { x: 0.35, y: 0.1, z: 0 }; // ngón út xòe cao

    const res = detectStaticSign(lm);
    expect(res).not.toBeNull();
    expect(res.rule).toBe('OK');
  });

  it('Bàn tay không có cử chỉ đặc biệt trả về null', () => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(detectStaticSign(lm)).toBeNull();
  });
});

describe('Task 3.3 (Ý tưởng 13): Bộ đệm chống dội đánh vần ngón tay (Fingerspelling Debounce)', () => {
  it('chỉ ghi nhận ký tự khi bàn tay giữ ổn định ít nhất 120ms', () => {
    const debouncer = new FingerspellingDebouncer({ stabilityWindowMs: 120 });

    // 0ms: Bắt đầu xuất hiện 'A'
    expect(debouncer.process('A', 1000)).toBeNull();
    // 60ms sau: Chưa đủ 120ms -> Bỏ qua
    expect(debouncer.process('A', 1060)).toBeNull();
    // 130ms sau: Đã đủ 130ms >= 120ms -> Ghi nhận thành công
    const res = debouncer.process('A', 1130);
    expect(res).not.toBeNull();
    expect(res.letter).toBe('A');
  });

  it('chống dội lặp cùng ký tự khi chưa có khoảng chuyển tiếp (Transition Gap)', () => {
    const debouncer = new FingerspellingDebouncer({ stabilityWindowMs: 120, duplicateCooldownMs: 400 });

    // Ghi nhận ký tự 'O' thứ nhất
    debouncer.process('O', 1000);
    expect(debouncer.process('O', 1130)).not.toBeNull();

    // Giữ nguyên tay thêm 100ms nữa không có chuyển động tay -> Không bắn lặp lại 'O'
    expect(debouncer.process('O', 1230, 0.01)).toBeNull();

    // Người dùng nhấc tay/chuyển tiếp ngón (handMovement > 0.08)
    debouncer.process('O', 1300, 0.12);
    // Sau khi ổn định 120ms tiếp theo -> Ghi nhận chữ 'O' thứ hai hợp lệ
    const secondO = debouncer.process('O', 1430, 0.02);
    expect(secondO).not.toBeNull();
    expect(secondO.letter).toBe('O');
  });
});
