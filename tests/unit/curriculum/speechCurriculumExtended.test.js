import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  SpeechCategories,
  SPEECH_LESSONS,
  SpeechCurriculumManager
} from '@/speechTutor/speechCurriculum.js';
import {
  EXTENDED_SPEECH_CATEGORIES,
  EXTENDED_SPEECH_LESSONS,
  XP_REWARD_BY_DIFFICULTY,
  enrichLessonPedagogy
} from '@/speechTutor/curriculum/extendedLessons.js';
import * as CurriculumBarrel from '@/speechTutor/curriculum/index.js';

describe('Extended Speech Curriculum (Trị Liệu Ngôn Ngữ Tiếng Việt Cho Người Điếc/Khiếm Thính)', () => {
  describe('Danh mục bài học (8 danh mục = 5 cũ + 3 mới)', () => {
    it('phải có đủ 8 danh mục trong SpeechCategories và SpeechCurriculumManager.getCategories()', () => {
      const categoryKeys = Object.keys(SpeechCategories);
      expect(categoryKeys).toHaveLength(8);
      expect(categoryKeys).toEqual(
        expect.arrayContaining([
          'ALPHABET',
          'WORDS',
          'SENTENCES',
          'TONES',
          'KIDS',
          'BREATH',
          'PAIRS',
          'DAILY_SURVIVAL'
        ])
      );

      const categories = SpeechCurriculumManager.getCategories();
      expect(categories).toHaveLength(8);
      const ids = categories.map((c) => c.id);
      expect(new Set(ids).size).toBe(8);
      expect(ids).toEqual(
        expect.arrayContaining([
          'alphabet',
          'words',
          'sentences',
          'tones',
          'kids',
          'breath',
          'pairs',
          'daily_survival'
        ])
      );
    });

    it('phải định nghĩa chính xác 3 danh mục mở rộng trong EXTENDED_SPEECH_CATEGORIES', () => {
      expect(EXTENDED_SPEECH_CATEGORIES.BREATH).toEqual({
        id: 'breath',
        title: 'Khởi Động Hơi Thở',
        icon: 'air',
        color: 'cyan',
        badge: 'NỀN TẢNG 🌬️'
      });

      expect(EXTENDED_SPEECH_CATEGORIES.PAIRS).toEqual({
        id: 'pairs',
        title: 'Cặp Âm Dễ Nhầm',
        icon: 'compare_arrows',
        color: 'rose',
        badge: 'CHUYÊN SÂU 🎯'
      });

      expect(EXTENDED_SPEECH_CATEGORIES.DAILY_SURVIVAL).toEqual({
        id: 'daily_survival',
        title: 'Giao Tiếp Đời Sống',
        icon: 'volunteer_activism',
        color: 'amber',
        badge: 'THỰC TẾ 💬'
      });
    });
  });

  describe('Số lượng bài học, tính duy nhất và tương thích ngược', () => {
    it('phải có đúng 22 bài học mới: 6 bài BREATH, 8 bài PAIRS, 8 bài DAILY_SURVIVAL', () => {
      expect(EXTENDED_SPEECH_LESSONS).toHaveLength(22);

      const breathLessons = EXTENDED_SPEECH_LESSONS.filter((l) => l.category === 'breath');
      const pairLessons = EXTENDED_SPEECH_LESSONS.filter((l) => l.category === 'pairs');
      const survivalLessons = EXTENDED_SPEECH_LESSONS.filter((l) => l.category === 'daily_survival');

      expect(breathLessons).toHaveLength(6);
      expect(pairLessons).toHaveLength(8);
      expect(survivalLessons).toHaveLength(8);
    });

    it('phải giữ 100% các bài học cũ và gộp đủ 22 bài học mới vào SPEECH_LESSONS', () => {
      // 46 bài gốc (29 chữ cái + 5 từ đơn + 5 câu + 3 thanh điệu + 4 thiếu nhi) + 22 bài mới = 68 bài
      expect(SPEECH_LESSONS.length).toBe(68);

      const alphabetLessons = SPEECH_LESSONS.filter((l) => l.category === 'alphabet');
      const wordLessons = SPEECH_LESSONS.filter((l) => l.category === 'words');
      const sentenceLessons = SPEECH_LESSONS.filter((l) => l.category === 'sentences');
      const toneLessons = SPEECH_LESSONS.filter((l) => l.category === 'tones');
      const kidsLessons = SPEECH_LESSONS.filter((l) => l.category === 'kids');

      expect(alphabetLessons).toHaveLength(29);
      expect(wordLessons).toHaveLength(5);
      expect(sentenceLessons).toHaveLength(5);
      expect(toneLessons).toHaveLength(3);
      expect(kidsLessons).toHaveLength(4);

      // Kiểm tra một số bài gốc tiêu biểu vẫn giữ nguyên id & nội dung cốt lõi
      expect(SpeechCurriculumManager.getLessonById('phoneme_a')?.phoneme).toBe('A');
      expect(SpeechCurriculumManager.getLessonById('phoneme_y')?.phoneme).toBe('Y');
      expect(SpeechCurriculumManager.getLessonById('word_me')?.sampleWord).toBe('Mẹ');
      expect(SpeechCurriculumManager.getLessonById('sent_chao_moi_nguoi')?.category).toBe('sentences');
      expect(SpeechCurriculumManager.getLessonById('tone_sac_huyen')?.category).toBe('tones');
      expect(SpeechCurriculumManager.getLessonById('kids_animals')?.category).toBe('kids');
    });

    it('không được trùng id giữa bất kỳ bài học nào trong toàn bộ giáo trình', () => {
      const ids = SPEECH_LESSONS.map((l) => l.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });
  });

  describe('Metadata sư phạm bắt buộc trên TẤT CẢ các bài học (cũ & mới)', () => {
    it('mọi bài học đều phải có difficulty, xpReward khớp độ khó, breathCue, tactileCue, commonMistake, encouragement và đúng 3 microSteps', () => {
      expect(XP_REWARD_BY_DIFFICULTY).toEqual({ 1: 20, 2: 30, 3: 45 });

      for (const lesson of SPEECH_LESSONS) {
        expect(lesson.id, `lesson missing id`).toBeTruthy();
        expect(lesson.title, `${lesson.id} missing title`).toBeTruthy();
        expect(lesson.phoneme, `${lesson.id} missing phoneme`).toBeTruthy();
        expect(lesson.mouthShape, `${lesson.id} missing mouthShape`).toBeTruthy();
        expect(lesson.tonguePosition, `${lesson.id} missing tonguePosition`).toBeTruthy();
        expect(lesson.vibrationNote, `${lesson.id} missing vibrationNote`).toBeTruthy();
        expect(typeof lesson.targetPitchHz, `${lesson.id} targetPitchHz must be number`).toBe('number');

        expect([1, 2, 3], `${lesson.id} invalid difficulty`).toContain(lesson.difficulty);
        expect(lesson.xpReward, `${lesson.id} xpReward mismatch`).toBe(
          XP_REWARD_BY_DIFFICULTY[lesson.difficulty]
        );

        expect(typeof lesson.breathCue).toBe('string');
        expect(lesson.breathCue.trim().length, `${lesson.id} empty breathCue`).toBeGreaterThan(10);

        expect(typeof lesson.tactileCue).toBe('string');
        expect(lesson.tactileCue.trim().length, `${lesson.id} empty tactileCue`).toBeGreaterThan(10);

        expect(typeof lesson.commonMistake).toBe('string');
        expect(lesson.commonMistake.trim().length, `${lesson.id} empty commonMistake`).toBeGreaterThan(10);

        expect(typeof lesson.encouragement).toBe('string');
        expect(lesson.encouragement.trim().length, `${lesson.id} empty encouragement`).toBeGreaterThan(10);

        expect(Array.isArray(lesson.microSteps), `${lesson.id} microSteps must be array`).toBe(true);
        expect(lesson.microSteps, `${lesson.id} microSteps must have 3 steps`).toHaveLength(3);
        lesson.microSteps.forEach((step, idx) => {
          expect(typeof step, `${lesson.id} step ${idx} must be string`).toBe('string');
          expect(step.trim().length, `${lesson.id} step ${idx} empty`).toBeGreaterThan(5);
        });
      }
    });

    it('8 bài nhóm Cặp Âm Dễ Nhầm (pairs) phải chỉ rõ khác biệt độ rung cổ họng và luồng hơi/xúc giác', () => {
      const pairLessons = SpeechCurriculumManager.getLessonsByCategory('pairs');
      expect(pairLessons).toHaveLength(8);

      const expectedPairs = ['B', 'D', 'T', 'C', 'S', 'TR', 'L', 'A'];
      const combinedTitles = pairLessons.map((l) => l.title.toUpperCase()).join(' | ');
      for (const marker of expectedPairs) {
        expect(combinedTitles).toContain(marker);
      }

      for (const lesson of pairLessons) {
        const sensoryText = `${lesson.vibrationNote} ${lesson.tactileCue} ${lesson.breathCue}`.toLowerCase();
        expect(
          sensoryText.includes('rung') || sensoryText.includes('cổ họng') || sensoryText.includes('thanh quản'),
          `${lesson.id} cần mô tả cảm nhận độ rung cổ họng`
        ).toBe(true);
        expect(
          sensoryText.includes('hơi') || sensoryText.includes('bàn tay') || sensoryText.includes('gió'),
          `${lesson.id} cần mô tả cảm nhận luồng hơi trước bàn tay`
        ).toBe(true);
      }
    });
  });

  describe('Helper enrichLessonPedagogy(lesson)', () => {
    it('chuẩn hóa bài học thô không mutate object gốc và giữ nguyên các field đã truyền', () => {
      const rawLesson = {
        id: 'custom_test_lesson',
        category: 'words',
        title: 'Từ mẫu thử nghiệm',
        phoneme: 'BA',
        sampleWord: 'Ba',
        mouthShape: 'Ngậm hai môi rồi mở rộng.',
        vibrationNote: 'Rung cổ họng nhẹ.'
      };
      const snapshot = { ...rawLesson };

      const enriched = enrichLessonPedagogy(rawLesson);

      expect(rawLesson).toEqual(snapshot);
      expect(enriched.id).toBe('custom_test_lesson');
      expect([1, 2, 3]).toContain(enriched.difficulty);
      expect(enriched.xpReward).toBe(XP_REWARD_BY_DIFFICULTY[enriched.difficulty]);
      expect(enriched.microSteps).toHaveLength(3);
      expect(enriched.breathCue).toBeTruthy();
      expect(enriched.tactileCue).toBeTruthy();
      expect(enriched.commonMistake).toBeTruthy();
      expect(enriched.encouragement).toBeTruthy();
    });

    it('giữ nguyên metadata sư phạm tùy chỉnh nếu bài học đã cung cấp', () => {
      const custom = {
        id: 'custom_override',
        category: 'breath',
        title: 'Tùy chỉnh',
        phoneme: 'H',
        difficulty: 3,
        xpReward: 45,
        breathCue: 'Hít sâu bằng bụng 4 giây rồi đẩy hơi êm.',
        tactileCue: 'Đặt tay trước miệng cảm nhận hơi ấm.',
        commonMistake: 'Nín hơi quá lâu gây căng cổ.',
        encouragement: 'Rất tuyệt vời, tiếp tục nhịp thở nhẹ nhàng!',
        microSteps: ['Bước 1 riêng', 'Bước 2 riêng', 'Bước 3 riêng']
      };

      const enriched = enrichLessonPedagogy(custom);
      expect(enriched.difficulty).toBe(3);
      expect(enriched.xpReward).toBe(45);
      expect(enriched.breathCue).toBe(custom.breathCue);
      expect(enriched.tactileCue).toBe(custom.tactileCue);
      expect(enriched.commonMistake).toBe(custom.commonMistake);
      expect(enriched.encouragement).toBe(custom.encouragement);
      expect(enriched.microSteps).toEqual(custom.microSteps);
    });
  });

  describe('SpeechCurriculumManager API (cũ & mới)', () => {
    beforeEach(() => {
      const storage = new Map();
      vi.stubGlobal('localStorage', {
        getItem: (k) => (storage.has(k) ? storage.get(k) : null),
        setItem: (k, v) => storage.set(k, String(v)),
        removeItem: (k) => storage.delete(k),
        clear: () => storage.clear()
      });
    });

    it('getLessonsByCategory trả về đúng bài theo danh mục và mảng rỗng khi không tồn tại', () => {
      expect(SpeechCurriculumManager.getLessonsByCategory('breath')).toHaveLength(6);
      expect(SpeechCurriculumManager.getLessonsByCategory('pairs')).toHaveLength(8);
      expect(SpeechCurriculumManager.getLessonsByCategory('daily_survival')).toHaveLength(8);
      expect(SpeechCurriculumManager.getLessonsByCategory('alphabet')).toHaveLength(29);
      expect(SpeechCurriculumManager.getLessonsByCategory('non_existent')).toEqual([]);
    });

    it('getLessonsByDifficulty lọc chính xác theo cấp độ 1, 2, 3', () => {
      const level1 = SpeechCurriculumManager.getLessonsByDifficulty(1);
      const level2 = SpeechCurriculumManager.getLessonsByDifficulty(2);
      const level3 = SpeechCurriculumManager.getLessonsByDifficulty(3);

      expect(level1.length).toBeGreaterThan(0);
      expect(level2.length).toBeGreaterThan(0);
      expect(level3.length).toBeGreaterThan(0);
      expect(level1.every((l) => l.difficulty === 1)).toBe(true);
      expect(level2.every((l) => l.difficulty === 2)).toBe(true);
      expect(level3.every((l) => l.difficulty === 3)).toBe(true);
      expect(level1.length + level2.length + level3.length).toBe(SPEECH_LESSONS.length);
      expect(SpeechCurriculumManager.getLessonsByDifficulty(99)).toEqual([]);
    });

    it('getLessonById tìm được cả bài cũ lẫn bài mới và trả về null nếu không có', () => {
      const breathLesson = SpeechCurriculumManager.getLessonById('breath_feather_blow');
      expect(breathLesson).not.toBeNull();
      expect(breathLesson.category).toBe('breath');

      const pairLesson = SpeechCurriculumManager.getLessonById('pair_b_p');
      expect(pairLesson).not.toBeNull();
      expect(pairLesson.category).toBe('pairs');

      const survivalLesson = SpeechCurriculumManager.getLessonById('survival_emergency_help');
      expect(survivalLesson).not.toBeNull();
      expect(survivalLesson.category).toBe('daily_survival');

      expect(SpeechCurriculumManager.getLessonById('does_not_exist')).toBeNull();
    });

    it('saveCustomLessonLink và getLessons vẫn tương thích ngược và giữ nguyên metadata sư phạm', () => {
      const saved = SpeechCurriculumManager.saveCustomLessonLink(
        'breath_feather_blow',
        'https://example.com/video',
        'https://example.com/course'
      );
      expect(saved).toBe(true);

      const updated = SpeechCurriculumManager.getLessonById('breath_feather_blow');
      expect(updated.youtubeUrl).toBe('https://example.com/video');
      expect(updated.courseUrl).toBe('https://example.com/course');
      expect(updated.microSteps).toHaveLength(3);
      expect(updated.xpReward).toBe(20);
    });
  });

  describe('Barrel export src/speechTutor/curriculum/index.js', () => {
    it('export đầy đủ các symbol cần thiết cho module tiêu thụ', () => {
      expect(CurriculumBarrel.SpeechCategories).toBe(SpeechCategories);
      expect(CurriculumBarrel.SPEECH_LESSONS).toBe(SPEECH_LESSONS);
      expect(CurriculumBarrel.SpeechCurriculumManager).toBe(SpeechCurriculumManager);
      expect(CurriculumBarrel.EXTENDED_SPEECH_CATEGORIES).toBe(EXTENDED_SPEECH_CATEGORIES);
      expect(CurriculumBarrel.EXTENDED_SPEECH_LESSONS).toBe(EXTENDED_SPEECH_LESSONS);
      expect(CurriculumBarrel.enrichLessonPedagogy).toBe(enrichLessonPedagogy);
      expect(CurriculumBarrel.XP_REWARD_BY_DIFFICULTY).toBe(XP_REWARD_BY_DIFFICULTY);
    });
  });
});
