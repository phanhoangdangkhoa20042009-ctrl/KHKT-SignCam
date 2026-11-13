import { describe, it, expect, beforeEach } from 'vitest';
import {
  VslDialectAdapter,
  DialectRegions,
  VSL_DIALECT_DICTIONARY
} from '@/recognition/vslDialectAdapter.js';
import { SentenceBuilder } from '@/conversation/sentenceBuilder.js';

describe('VslDialectAdapter (Regional Dialects: Bắc - Trung - Nam)', () => {
  let adapter;

  beforeEach(() => {
    adapter = new VslDialectAdapter(DialectRegions.NORTH);
  });

  it('Khởi tạo mặc định với vùng phương ngữ chỉ định', () => {
    expect(adapter.getRegion()).toBe(DialectRegions.NORTH);
    adapter.setRegion(DialectRegions.SOUTH);
    expect(adapter.getRegion()).toBe(DialectRegions.SOUTH);
  });

  it('Ánh xạ chính xác các biến thể phương ngữ địa phương về mã Token Ngữ nghĩa Chuẩn (Canonical Gloss)', () => {
    // Biến thể Mẹ: Bắc, Trung, Nam đều quy về 'me'
    expect(adapter.resolveCanonicalToken('me_bac')).toBe('me');
    expect(adapter.resolveCanonicalToken('me_trung')).toBe('me');
    expect(adapter.resolveCanonicalToken('me_nam')).toBe('me');
    expect(adapter.resolveCanonicalToken('me')).toBe('me');

    // Biến thể Bố
    expect(adapter.resolveCanonicalToken('bo_bac')).toBe('bo');
    expect(adapter.resolveCanonicalToken('bo_nam')).toBe('bo');
    expect(adapter.resolveCanonicalToken('bo_trung')).toBe('bo');

    // Biến thể Cảm ơn & Đồng ý
    expect(adapter.resolveCanonicalToken('cam_on_nam')).toBe('cam_on');
    expect(adapter.resolveCanonicalToken('dong_y_nam')).toBe('dong_y');
  });

  it('Truy xuất đúng siêu dữ liệu hình thái học Stokoe (Location, Handshape, Description) theo vùng', () => {
    const northMother = adapter.getVariantInfo('me', DialectRegions.NORTH);
    expect(northMother).not.toBeNull();
    expect(northMother.location).toBe('CHIN');
    expect(northMother.handshape).toBe('OPEN_5');

    const southMother = adapter.getVariantInfo('me', DialectRegions.SOUTH);
    expect(southMother).not.toBeNull();
    expect(southMother.location).toBe('BACK_OF_HAND');
    expect(southMother.handshape).toBe('FLAT_B');
  });

  it('Dịch chuyển đổi từ vựng xuyên phương ngữ (Cross-Dialect Translation)', () => {
    const northernTokens = ['me_bac', 'bo_bac', 'cam_on_bac'];
    const southernTokens = adapter.translateCrossDialect(northernTokens, DialectRegions.NORTH, DialectRegions.SOUTH);

    expect(southernTokens).toEqual(['me_nam', 'bo_nam', 'cam_on_nam']);
  });

  it('Xác định tính tương đương ngữ nghĩa giữa hai biến thể phương ngữ bất kỳ (isEquivalentVariant)', () => {
    expect(adapter.isEquivalentVariant('me_bac', 'me_nam')).toBe(true);
    expect(adapter.isEquivalentVariant('bo_bac', 'bo_nam')).toBe(true);
    expect(adapter.isEquivalentVariant('me_bac', 'bo_nam')).toBe(false);
  });

  it('Tích hợp mượt mà với SentenceBuilder: người điếc miền Nam ký hiệu me_nam vẫn ghép câu chuẩn tiếng Việt', () => {
    const builder = new SentenceBuilder({ dialectAdapter: adapter });
    // Ký hiệu từ mẹ theo cử chỉ miền Nam 'me_nam'
    const res = builder.addToken('me_nam', 1000);

    expect(res).not.toBeNull();
    expect(res.text.toLowerCase()).toContain('mẹ');
    expect(res.tokens).toContain('me');
  });

  it('Bảo toàn token không đổi khi gặp từ lạ không nằm trong từ điển phương ngữ', () => {
    expect(adapter.resolveCanonicalToken('tu_la_chua_biet')).toBe('tu_la_chua_biet');
  });
});
