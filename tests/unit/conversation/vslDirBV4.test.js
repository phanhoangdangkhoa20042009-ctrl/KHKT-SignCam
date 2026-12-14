import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  VSL_PHRASE_DICTIONARY,
  MOTION_LIBRARY_VOCABULARY,
  registerMotionLibraryVocabulary,
  parseVietnameseToSignGloss,
  reorderToVslGloss,
  splitIntoClauses,
  getTokenDisplayLabel
} from '@/conversation/vietnameseToSignParser.js';
import { VSLGrammarEngine, VSL_STOPWORDS } from '@/conversation/vslGrammarEngine.js';
import {
  SUPPORTED_POSE_KEYS,
  MOTION_LIBRARY_SIGN_KEYS,
  resolvePoseKey,
  registerMotionLibraryPoseKeys
} from '@/avatar/poses/poseKeyResolver.js';
import { AvatarHeroController } from '@/ui/controllers/AvatarHeroController.js';
import { evaluateDirectionB } from '../../../scripts/bench/vsl_dir_b_eval.mjs';

const MOTION_LIB_PATH = path.resolve(process.cwd(), 'public/models/vsl_robot_motion_library.json');

describe('VSL v4 Phase 1 — Chiều B (Vietnamese Text/Speech -> 3D Robot VSL)', () => {
  describe('1. Motion library auto-registration (321 valid signs, excluding 58 corrupted aliases)', () => {
    const motionLib = JSON.parse(fs.readFileSync(MOTION_LIB_PATH, 'utf8'));
    const allEntries = Object.entries(motionLib.signs || {});
    const validEntries = allEntries.filter(([k, v]) => k === v.slug);
    const corruptedEntries = allEntries.filter(([k, v]) => k !== v.slug);

    it('đồng bộ đủ 321 dấu hợp lệ (key === slug) vào poseKeyResolver & VSL_PHRASE_DICTIONARY, loại trừ 58 alias hỏng', () => {
      expect(validEntries.length).toBe(321);
      expect(corruptedEntries.length).toBe(58);
      expect(MOTION_LIBRARY_SIGN_KEYS.size).toBeGreaterThanOrEqual(321);
      expect(MOTION_LIBRARY_VOCABULARY.length).toBeGreaterThanOrEqual(321);

      const dictTokens = new Set(VSL_PHRASE_DICTIONARY.map((e) => e.token));
      const missingInPose = [];
      const missingInDict = [];
      const badResolved = [];

      for (const [slug] of validEntries) {
        if (!SUPPORTED_POSE_KEYS.has(slug)) missingInPose.push(slug);
        if (!dictTokens.has(slug)) missingInDict.push(slug);
        const resolved = resolvePoseKey(slug);
        if (resolved !== slug) badResolved.push({ slug, resolved });
      }

      expect(missingInPose).toEqual([]);
      expect(missingInDict).toEqual([]);
      expect(badResolved).toEqual([]);
    });

    it('registerMotionLibraryVocabulary & registerMotionLibraryPoseKeys chỉ nạp key === slug và bỏ qua alias key !== slug', () => {
      const mockLib = {
        signs: {
          corrupted_alias_key_v4: { slug: 'different_slug_v4', labelVi: 'Bị gán nhầm v4' },
          valid_custom_sign_v4: { slug: 'valid_custom_sign_v4', labelVi: 'Ký hiệu kiểm thử mới' }
        }
      };

      const addedPoses = registerMotionLibraryPoseKeys(mockLib);
      const addedVocab = registerMotionLibraryVocabulary(mockLib);

      expect(addedPoses).toBeGreaterThanOrEqual(0);
      expect(addedVocab).toBeGreaterThanOrEqual(1);
      expect(SUPPORTED_POSE_KEYS.has('valid_custom_sign_v4')).toBe(true);
      expect(resolvePoseKey('valid_custom_sign_v4')).toBe('valid_custom_sign_v4');
      expect(SUPPORTED_POSE_KEYS.has('corrupted_alias_key_v4')).toBe(false);

      const parsed = parseVietnameseToSignGloss('Ký hiệu kiểm thử mới');
      expect(parsed.tokens).toContain('valid_custom_sign_v4');
      expect(getTokenDisplayLabel('valid_custom_sign_v4')).toBe('Ký hiệu kiểm thử mới');
    });

    it('nhận diện đầy đủ từ vựng đời thường & cụm từ phổ biến không rơi về đánh vần letter_*', () => {
      const cases = [
        ['bánh mì', 'banh_mi'],
        ['hiệu thuốc', 'hieu_thuoc'],
        ['ngữ văn', 'ngu_van'],
        ['bên trái', 'ben_trai'],
        ['bên phải', 'ben_phai'],
        ['năm ngoái', 'nam_ngoai'],
        ['bầu trời', 'bau_troi'],
        ['đẹp', 'dep_dep_de'],
        ['bạn bao nhiêu tuổi?', 'ban_bao_nhieu_tuoi'],
        ['uống nước', 'uong_nuoc'],
        ['đi học', 'hoc_tap'],
        ['bệnh viện', 'di_benh_vien'],
        ['xin lỗi', 'xin_loi'],
        ['cảm ơn', 'cam_on'],
        ['tạm biệt', 'tam_biet'],
        ['giúp đỡ', 'giup_do'],
        ['học', 'hoc_tap'],
        ['lớp', 'lop_hoc'],
        ['mua', 'ban_hang'],
        ['sống', 'gia_dinh'],
        ['áo', 'mac_quan_ao'],
        ['màu', 'cau_vong']
      ];

      for (const [text, expectedToken] of cases) {
        const res = parseVietnameseToSignGloss(text);
        expect(res.tokens, `"${text}" -> ${res.tokens.join(',')}`).toContain(expectedToken);
        expect(res.tokens.some((t) => t.startsWith('letter_')), `"${text}" must not fingerspell`).toBe(false);
        expect(resolvePoseKey(expectedToken), `resolvePoseKey(${expectedToken})`).toBeTruthy();
      }
    });
  });

  describe('2. Phase 0 Parser Bug Fixes (E6.2 & E6.3)', () => {
    it('sửa triệt để lỗi off-by-one sentenceStartPositions: từ viết hoa sau . ! ? KHÔNG bị coi là tên riêng', () => {
      const s41 = parseVietnameseToSignGloss('Xin chào. Hôm nay trời nắng đẹp, tôi muốn đi chơi với bạn bè.');
      expect(s41.tokens).toContain('chao_ban');
      expect(s41.tokens).toContain('hom_nay');
      expect(s41.tokens).toContain('troi_nang');
      expect(s41.tokens).toContain('dep_dep_de');
      expect(s41.tokens.filter((t) => t.startsWith('letter_'))).toEqual([]);

      const s45 = parseVietnameseToSignGloss('Ngày mai tôi rảnh. Chúng ta hẹn gặp lại ở quán cà phê nhé!');
      expect(s45.tokens).toContain('ngay_mai');
      expect(s45.tokens).toContain('chung_toi');
      expect(s45.tokens).toContain('hen_gap_lai');
      expect(s45.tokens.filter((t) => t.startsWith('letter_'))).toEqual([]);
    });

    it('sửa triệt để lỗi fillerNorm không dấu: "nay", "hay", "phải" KHÔNG bao giờ bị xóa ngầm', () => {
      const s28 = parseVietnameseToSignGloss('Trạm xe buýt đối diện siêu thị ở bên trái hay bên phải?');
      expect(s28.tokens).toContain('ben_trai');
      expect(s28.tokens).toContain('chon_lua'); // "hay" không bị xóa thành rỗng
      expect(s28.tokens).toContain('ben_phai'); // "bên phải" không mất "phải"
      expect(s28.tokens.filter((t) => t.startsWith('letter_'))).toEqual([]);

      const s27 = parseVietnameseToSignGloss('Chiều nay mẹ đi chợ mua cá, thịt và hoa tươi.');
      expect(s27.tokens).toContain('buoi_chieu');
      expect(s27.tokens.filter((t) => t.startsWith('letter_'))).toEqual([]);

      const s32 = parseVietnameseToSignGloss('Mùa đông năm nay trời lạnh hơn năm ngoái nhiều.');
      expect(s32.tokens).toContain('hom_nay');
      expect(s32.tokens).toContain('nam_ngoai');
      expect(s32.tokens.filter((t) => t.startsWith('letter_'))).toEqual([]);
    });

    it('sửa các va chạm ngữ nghĩa: bún bò ≠ con_bo, hiệu thuốc = hieu_thuoc, anh tôi = anh_trai+toi, ăn cơm = an_com & không = khong ở VSL grammar mode', () => {
      const bunBo = parseVietnameseToSignGloss('Tôi thích ăn phở, nhưng em tôi lại thích ăn bún bò.');
      expect(bunBo.tokens).not.toContain('con_bo');
      expect(bunBo.tokens).toContain('do_an');
      expect(bunBo.tokens).toContain('em_ut');
      expect(bunBo.tokens.filter((t) => t.startsWith('letter_'))).toEqual([]);

      const pharmacy = parseVietnameseToSignGloss('Hiệu thuốc gần nhất ở chỗ nào vậy?');
      expect(pharmacy.tokens).toContain('hieu_thuoc');
      expect(pharmacy.tokens).not.toContain('uong_thuoc');
      expect(pharmacy.tokens.filter((t) => t.startsWith('letter_'))).toEqual([]);

      const olderBro = parseVietnameseToSignGloss('Anh tôi làm kỹ sư phần mềm, còn bố tôi làm công nhân.');
      expect(olderBro.tokens.slice(0, 2)).toEqual(['anh_trai', 'toi']);
      expect(olderBro.tokens).not.toContain('ban');

      // Chế độ VSL Grammar chuẩn (reorderToVslGloss & vslGrammar: true)
      const eatVsl = reorderToVslGloss('Tôi muốn ăn cơm');
      expect(eatVsl).toContain('an_com');
      expect(eatVsl).not.toContain('doi_bung');

      const negVsl = reorderToVslGloss('Tôi không biết đường đi bệnh viện.');
      expect(negVsl[negVsl.length - 1]).toBe('khong');
      expect(negVsl).not.toContain('khong_dong_y');

      const pastVsl = reorderToVslGloss('Tôi đi học hôm qua');
      expect(pastVsl[0]).toBe('hom_qua');

      // VSL_STOPWORDS không còn chứa 'làm'
      expect(VSL_STOPWORDS.has('làm')).toBe(false);
    });
  });

  describe('3. Multi-clause & Multi-sentence Splitting + Per-Clause VSL Reordering', () => {
    it('tách mệnh đề trên . , ; ? ! và liên từ (nhưng, nên, còn) và đảo ngữ pháp ĐỘC LẬP từng mệnh đề', () => {
      const clauses = splitIntoClauses('Hôm nay trời nóng, nhưng ngày mai trời mưa.');
      expect(clauses).toHaveLength(2);

      const ordered = reorderToVslGloss('Hôm nay trời nóng, nhưng ngày mai trời mưa.');
      const idxHomNay = ordered.indexOf('hom_nay');
      const idxTroiNong = ordered.indexOf('troi_nong');
      const idxNgayMai = ordered.indexOf('ngay_mai');
      const idxTroiMua = ordered.indexOf('troi_mua');
      expect(idxHomNay).toBe(0);
      expect(idxTroiNong).toBeGreaterThan(idxHomNay);
      expect(idxNgayMai).toBeGreaterThan(idxTroiNong);
      expect(idxTroiMua).toBeGreaterThan(idxNgayMai);
    });

    it('gắn nhãn NMM riêng cho từng mệnh đề trong câu đa chức năng (Hỏi -> Phủ định)', () => {
      const parsed = parseVietnameseToSignGloss('Nhà vệ sinh ở đâu? Tôi chưa tìm thấy.');
      expect(parsed.clauses).toHaveLength(2);
      expect(parsed.clauses[0].nmmTag).toBe('question');
      expect(parsed.clauses[1].nmmTag).toBe('negation');
      expect(parsed.clauses[1].vslTokens[parsed.clauses[1].vslTokens.length - 1]).toBe('chua');
    });

    it('chỉ đánh vần ngón tay cho tên riêng thật sự (Minh, Hà Nội, Lan, Đức, Hương, Đà Nẵng, Tuấn, Sài Gòn)', () => {
      const p1 = parseVietnameseToSignGloss('Tên tôi là Minh, rất vui được làm quen với bạn.');
      expect(p1.tokens.filter((t) => t.startsWith('letter_'))).toEqual(['letter_m', 'letter_i', 'letter_n', 'letter_h']);
      expect(p1.tokens).toContain('ho_ten');
      expect(p1.tokens).not.toContain('ten_gi');

      const p2 = parseVietnameseToSignGloss('Tôi sống ở Hà Nội cùng gia đình.');
      expect(p2.tokens.filter((t) => t.startsWith('letter_'))).toEqual(['letter_h', 'letter_a', 'letter_n', 'letter_o', 'letter_i']);

      const p3 = parseVietnameseToSignGloss('Cô Hương là giáo viên dạy ngôn ngữ ký hiệu ở Đà Nẵng.');
      expect(p3.tokens.filter((t) => t.startsWith('letter_'))).toEqual([
        'letter_h', 'letter_u', 'letter_o', 'letter_n', 'letter_g',
        'letter_d', 'letter_a', 'letter_n', 'letter_a', 'letter_n', 'letter_g'
      ]);
    });
  });

  describe('4. AvatarHeroController Continuous Multi-Clause Chaining & NMM Switching', () => {
    it('phát chuỗi liên tục không reset nghỉ giữa các từ, chuyển NMM theo mệnh đề và hiển thị nhãn tiếng Việt đẹp cho motion-library signs', () => {
      let capturedOnStep = null;
      const mockRenderer = {
        sequenceQueue: [],
        currentNmmTag: 'neutral',
        _resolvePoseKey: (k) => resolvePoseKey(k),
        _inferPoseNmmTag: () => 'neutral',
        playSequence: vi.fn((tokens, onStep, _onComplete, opts) => {
          mockRenderer.sequenceQueue = [...tokens];
          mockRenderer.currentNmmTag = opts?.nmmTag || 'neutral';
          capturedOnStep = onStep;
          if (typeof onStep === 'function') onStep(tokens[0], 0, tokens.length);
        })
      };
      const hintEl = { textContent: '' };
      const poseEl = { textContent: '' };
      const ctrl = new AvatarHeroController({
        dom: { heroPhraseHintText: hintEl, heroAvatarCurrentPose: poseEl },
        tts: { speak: vi.fn() },
        showToast: vi.fn()
      });
      ctrl.heroAvatarRenderer = mockRenderer;

      ctrl.executeAvatarSign('Nhà vệ sinh ở đâu? Tôi chưa tìm thấy.', 'Nhà vệ sinh ở đâu? Tôi chưa tìm thấy.');
      expect(mockRenderer.playSequence).toHaveBeenCalledTimes(1);
      expect(ctrl.lastSentenceClauses).toHaveLength(2);
      expect(mockRenderer.currentNmmTag).toBe('question');

      // Bước sang mệnh đề 2 (chỉ số bắt đầu của mệnh đề 2) -> NMM tự chuyển sang negation mượt mà
      const clause2Start = ctrl.lastSentenceClauses[1].startIndex;
      capturedOnStep(mockRenderer.sequenceQueue[clause2Start], clause2Start, mockRenderer.sequenceQueue.length);
      expect(mockRenderer.currentNmmTag).toBe('negation');

      // Nhãn hiển thị tiếng Việt cho clip motion library
      ctrl.executeAvatarSign('bánh mì', 'Bánh mì');
      expect(hintEl.textContent).toContain('Bánh mì');
    });
  });

  describe('5. 50-Sentence Direction B Benchmark Regression Gate', () => {
    it('giảm unintended letter_* từ 75.42% xuống <15% (thực tế 0%), 100% proper-noun recall, 0 unresolved tokens trên cả 3 engine', () => {
      const parserReport = evaluateDirectionB({ engine: 'parser' });
      const reorderReport = evaluateDirectionB({ engine: 'reorder' });
      const grammarReport = evaluateDirectionB({ engine: 'grammar' });

      expect(parserReport.summary.unintendedLetterOfNonProperNounTokensPct).toBeLessThan(15);
      expect(parserReport.summary.totalUnintendedLetterTokens).toBe(0);
      expect(parserReport.summary.properNounRecallPct).toBe(100);
      expect(parserReport.summary.totalUnresolvedSignTokens).toBe(0);
      expect(parserReport.summary.staticAudit.motionLibReachedByDictExact).toBeGreaterThanOrEqual(321);

      expect(reorderReport.summary.unintendedLetterOfNonProperNounTokensPct).toBeLessThan(15);
      expect(reorderReport.summary.properNounRecallPct).toBe(100);
      expect(reorderReport.summary.totalUnresolvedSignTokens).toBe(0);

      expect(grammarReport.summary.unintendedLetterOfNonProperNounTokensPct).toBeLessThan(15);
      expect(grammarReport.summary.properNounRecallPct).toBe(100);
      expect(grammarReport.summary.totalUnresolvedSignTokens).toBe(0);

      // VSLGrammarEngine standalone sanity check
      expect(VSLGrammarEngine.parseToVSLSequence('Hôm qua tôi không đi học')).toEqual([
        'hom_qua', 'toi', 'hoc_tap', 'khong'
      ]);
    });
  });
});
