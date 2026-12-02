import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SignNetInference } from '@/domains/sign-recognition/signNetInference.js';

describe('SignNet wiring - Phase 1 Task 2', () => {
  it('chua ready thi predict phai throw/reject, cam dich bang Mock', async () => {
    const net = new SignNetInference();
    const seq = Array.from({ length: 35 }, () => Array(162).fill(0));
    await expect(net.predict(seq)).rejects.toThrow();
  });

  it('main.js phai co call-site signNetInference.predict trong main loop', () => {
    const main = readFileSync('src/main.js', 'utf8');
    expect(main).toContain('signNetInference.predict');
  });
});
