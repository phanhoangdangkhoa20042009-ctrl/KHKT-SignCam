import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  VSL_PHRASE_DICTIONARY,
  parseVietnameseToSignGloss,
  parseVietnameseToSignPlan,
  inferNmmTag
} from '@/conversation/vietnameseToSignParser.js';
import { ThreeAvatarRenderer } from '@/avatar/threeAvatarRenderer.js';
import {
  BENCHMARK_CATEGORIES,
  BENCHMARK_100_SENTENCES,
  run100SentenceBenchmark
} from '../../../scripts/bench/benchmark-100-sentences.mjs';

describe('VSL 100-Sentence Translation & Pose Resolution Benchmark', () => {
  it('có đúng 100 câu tiếng Việt không trùng lặp chia đều cho 10 nhóm chủ đề (10 câu/nhóm)', () => {
    expect(BENCHMARK_CATEGORIES).toHaveLength(10);
    expect(BENCHMARK_100_SENTENCES).toHaveLength(100);

    const uniqueSentences = new Set(BENCHMARK_100_SENTENCES.map((s) => s.sentence.trim().toLowerCase()));
    expect(uniqueSentences.size).toBe(100);

    for (const cat of BENCHMARK_CATEGORIES) {
      const count = BENCHMARK_100_SENTENCES.filter((s) => s.category === cat.id).length;
      expect(count).toBe(10);
    }
  });

  it('100% token trong VSL_PHRASE_DICTIONARY đều giải mã thành pose hợp lệ trong ThreeAvatarRenderer._resolvePoseKey()', () => {
    const resolve = (tok) => ThreeAvatarRenderer.prototype._resolvePoseKey.call({}, tok);
    const bad = [];
    for (const entry of VSL_PHRASE_DICTIONARY) {
      const resolved = resolve(entry.token);
      if (!resolved || (resolved.startsWith('letter_') && !/^letter_[a-z0-9]$/.test(resolved))) {
        bad.push({ token: entry.token, resolved });
      }
      // Không được bị hijack từ từ vựng đầy đủ sang chữ cái đơn lẻ (vd: chu_y -> letter_y)
      if (!entry.token.startsWith('letter_') && resolved && resolved.startsWith('letter_')) {
        bad.push({ token: entry.token, resolved, reason: 'hijacked_to_letter' });
      }
    }
    expect(bad).toEqual([]);
  });

  it('đạt 100/100 (100%) trên toàn bộ benchmark 100 câu (ngữ nghĩa, NMM, pose resolution)', () => {
    const report = run100SentenceBenchmark();
    const failures = report.results.filter((r) => !r.passed);
    expect(failures).toEqual([]);

    expect(report.summary.totalSentences).toBe(100);
    expect(report.summary.passedSentences).toBe(100);
    expect(report.summary.overallAccuracyPct).toBe(100);
    expect(report.summary.semanticAccuracyPct).toBe(100);
    expect(report.summary.nmmAccuracyPct).toBe(100);
    expect(report.summary.poseResolutionPassPct).toBe(100);
    expect(report.summary.totalUnresolvableTokens).toBe(0);

    for (const cat of report.summary.categories) {
      expect(cat.passed).toBe(10);
      expect(cat.accuracyPct).toBe(100);
    }
  });

  it('regression: không va chạm dấu tiếng Việt trong NMM (đau ≠ đâu, dừng ≠ đừng, tên là ≠ tên gì?)', () => {
    expect(parseVietnameseToSignGloss('Tôi bị đau đầu').nmmTag).toBe('neutral');
    expect(parseVietnameseToSignGloss('Tôi không bị đau bụng').nmmTag).toBe('negation');
    expect(parseVietnameseToSignGloss('Xin chú ý và dừng lại ngay').nmmTag).toBe('neutral');
    expect(parseVietnameseToSignGloss('Bạn đừng dừng lại').nmmTag).toBe('negation');
    expect(parseVietnameseToSignGloss('Tôi tên là Nam').nmmTag).toBe('neutral');
    expect(parseVietnameseToSignGloss('Bạn tên là gì?').nmmTag).toBe('question');
    expect(inferNmmTag('Bệnh viện ở đâu', ['di_benh_vien', 'o_dau'])).toBe('question');
  });

  it('regression: không va chạm dấu tiếng Việt khi khớp từ điển (cho ≠ chợ/chó, mua ≠ mưa, bảo ≠ bão, chỉ ≠ chị, y tá ≠ bác sĩ)', () => {
    const thirst = parseVietnameseToSignGloss('Tôi rất khát nước, cho tôi uống nước');
    expect(thirst.tokens).toContain('uong_nuoc');
    expect(thirst.tokens).not.toContain('cho_mua_ban');
    expect(thirst.tokens).not.toContain('con_cho');

    const market = parseVietnameseToSignGloss('Mẹ đi chợ mua con cá và hoa tươi');
    expect(market.tokens).toContain('cho_mua_ban');
    expect(market.tokens).not.toContain('troi_mua');

    const doctor = parseVietnameseToSignGloss('Bác sĩ bảo tôi phải uống thuốc hôm nay');
    expect(doctor.tokens).not.toContain('gio_bao');

    const nurse = parseVietnameseToSignGloss('Y tá đang chăm sóc người khiếm thính');
    expect(nurse.tokens).toContain('y_ta');
    expect(nurse.tokens).not.toContain('bac_si');

    const worker = parseVietnameseToSignGloss('Bác nông dân và công nhân làm việc chăm chỉ');
    expect(worker.tokens).not.toContain('ban');
  });

  it('regression: nhận diện tên riêng tiếng Việt có dấu viết hoa (Đức, Ánh, Minh) và tiếng Việt không dấu đúng thứ tự', () => {
    const names = parseVietnameseToSignPlan('Bạn Đức và bạn Ánh đi học');
    expect(names.tokens).toEqual([
      'ban',
      'letter_d', 'letter_u', 'letter_c',
      'ban',
      'letter_a', 'letter_n', 'letter_h',
      'hoc_tap'
    ]);

    const noDiacritic = parseVietnameseToSignGloss('Hom nay troi mua to, toi khong di hoc');
    expect(noDiacritic.tokens).toEqual(['hom_nay', 'troi_mua', 'toi', 'khong_dong_y', 'hoc_tap']);
    expect(noDiacritic.nmmTag).toBe('negation');

    const parents = parseVietnameseToSignGloss('Ngay mai bo me va anh trai di benh vien kham benh');
    expect(parents.tokens).toEqual(['ngay_mai', 'bo_oi', 'me_oi', 'anh_trai', 'di_benh_vien', 'kham_benh']);
  });

  it('báo cáo máy đọc data/processed/vsl_100_sentences_benchmark.json tồn tại và khớp 100/100', () => {
    const reportPath = path.resolve(process.cwd(), 'data/processed/vsl_100_sentences_benchmark.json');
    expect(fs.existsSync(reportPath)).toBe(true);
    const json = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    expect(json.summary.totalSentences).toBe(100);
    expect(json.summary.passedSentences).toBe(100);
    expect(json.summary.overallAccuracyPct).toBe(100);
    expect(json.summary.totalUnresolvableTokens).toBe(0);
    expect(json.results).toHaveLength(100);
  });
});
