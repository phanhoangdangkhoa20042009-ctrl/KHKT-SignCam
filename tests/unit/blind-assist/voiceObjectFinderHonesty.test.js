import { describe, it, expect } from 'vitest';
import { VoiceObjectFinder } from '@/domains/blind-assist/voiceObjectFinder.js';

function makeFinder() { const calls = []; return { finder: new VoiceObjectFinder({ speak: (t) => calls.push(t) }), calls }; }

describe('VoiceObjectFinder honesty - Phase 5', () => {
  it('mon ngoai COCO (chia khoa) phai bi tu choi trung thuc, khong bat isSearching', () => {
    const { finder } = makeFinder();
    const res = finder.startSearch('chia khoa');
    expect(finder.isSearching).toBe(false);
    expect(res && res.supported).toBe(false);
  });
  it('mon trong COCO (chai nuoc) van tim binh thuong', () => {
    const { finder } = makeFinder();
    finder.startSearch('chai nuoc');
    expect(finder.isSearching).toBe(true);
  });
  it('medicine/thuoc cung phai bi tu choi vi COCO khong co', () => {
    const { finder } = makeFinder();
    const res = finder.startSearch('thuoc');
    expect(finder.isSearching).toBe(false);
    expect(res && res.supported).toBe(false);
  });
});
