import { describe, it, expect, beforeEach } from 'vitest';
import {
  VSL_PROGRESS_STORAGE_KEY,
  VSL_LEVELS,
  VSL_BADGES,
  VslProgressTracker,
  DAILY_GOAL_STORAGE_KEY,
  DEFAULT_DAILY_TARGET,
  UnifiedDailyGoal,
  findMatchingSpeechLesson,
  findMatchingVslLesson
} from '../src/learning/progress/index.js';
import {
  AVATAR_SPEED_OPTIONS,
  VSL_MICRO_STEPS,
  VslGestureCoach
} from '../src/learning/coach/index.js';
import { DEFAULT_CURRICULUM } from '../src/data/signCurriculum.js';
import { SPEECH_LESSONS } from '../src/speechTutor/speechCurriculum.js';
import { EXTENDED_SPEECH_LESSONS } from '../src/speechTutor/curriculum/extendedLessons.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function createMockStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: (key) => store.delete(key),
    _store: store
  };
}

const SAMPLE_VSL_LESSONS = [
  {
    id: 'vsl_chao',
    title: 'Xin chào',
    category: 'Chào hỏi & Xã giao',
    glossEn: 'Hello',
    difficulty: 'Cơ bản',
    steps: [
      { step: 1, text: 'Nâng tay phải ngang vai, lòng bàn tay mở hướng về trước.' },
      { step: 2, text: 'Vẫy nhẹ cổ tay từ trái sang phải 2 nhịp.' }
    ],
    tips: 'Giữ cổ tay thả lỏng và mỉm cười thân thiện.'
  },
  {
    id: 'vsl_cam_on',
    title: 'Cảm ơn',
    category: 'Chào hỏi & Xã giao',
    glossEn: 'Thank you',
    difficulty: 'Cơ bản',
    steps: [
      { step: 1, text: 'Chạm nhẹ đầu ngón tay phải vào cằm.' },
      { step: 2, text: 'Đưa tay vòng cung nhẹ ra phía trước ngực.' }
    ],
    tips: 'Đầu hơi cúi nhẹ thể hiện sự trân trọng.'
  },
  {
    id: 'vsl_an_com',
    title: 'Ăn cơm',
    category: 'Ẩm Thực & Sinh Hoạt',
    glossEn: 'Eat rice',
    difficulty: 'Trung bình',
    steps: [
      { step: 1, text: 'Chụm nhẹ 5 đầu ngón tay phải hướng về miệng.' }
    ],
    tips: 'Nhấp nhẹ bàn tay gần miệng 2 lần.'
  },
  {
    id: 'vsl_bac_si',
    title: 'Bác sĩ',
    category: 'Nghề Nghiệp & Xã Hội',
    glossEn: 'Doctor',
    difficulty: 'Trung bình',
    steps: [
      { step: 1, text: 'Chạm hai ngón tay phải vào cổ tay trái như bắt mạch.' }
    ],
    tips: 'Chạm nhẹ 2 nhịp vào mạch cổ tay trái.'
  },
  {
    id: 'vsl_chu_a',
    title: 'Chữ A',
    signKey: 'letter_a',
    category: 'Bảng Chữ Cái & Chữ Số',
    glossEn: 'Letter A',
    difficulty: 'Cơ bản',
    steps: [
      { step: 1, text: 'Nắm 4 ngón tay gọn vào lòng bàn tay, ngón cái áp sát bên cạnh.' }
    ],
    tips: 'Ngón cái đặt dọc cạnh ngón trỏ, không che lên mặt trước.'
  },
  {
    id: 'vsl_kham_benh',
    title: 'Khám bệnh',
    category: 'Nghề Nghiệp & Xã Hội',
    glossEn: 'Medical examination',
    difficulty: 'Nâng cao',
    steps: [
      { step: 1, text: 'Khép bàn tay phải đặt nhẹ lên ngực 2 nhịp.' }
    ],
    tips: 'Di chuyển chậm rãi, rõ ràng vị trí chạm ngực.'
  }
];

describe('VslProgressTracker', () => {
  let storage;
  let tracker;
  const baseTime = Date.UTC(2026, 11, 1, 8, 0, 0);

  beforeEach(() => {
    storage = createMockStorage();
    tracker = new VslProgressTracker({ storage });
  });

  it('exports required constants, 6 Vietnamese levels, and 6 badges', () => {
    expect(VSL_PROGRESS_STORAGE_KEY).toBe('signcam_vsl_progress_v2');
    expect(VSL_LEVELS).toHaveLength(6);
    expect(VSL_LEVELS[0].title).toBe('Người Mới Khám Phá');
    expect(VSL_LEVELS[5].title).toBe('Sứ Giả Thủ Ngữ');
    expect(VSL_BADGES.map((b) => b.id)).toEqual([
      'first_sign',
      'streak_3',
      'five_signs',
      'master_hand',
      'reviewer_hero',
      'dual_learner'
    ]);
  });

  it('calculates encouraging stars, awards +5 effort XP under 50%, and returns haptic patterns', () => {
    const effort = tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[0],
      accuracy: 42,
      attempts: 1,
      now: baseTime,
      dateStr: '2026-12-01'
    });
    expect(effort.stars).toBe(0);
    expect(effort.xpGained).toBe(5);
    expect(effort.totalXp).toBe(5);
    expect(Array.isArray(effort.hapticCelebrationPattern)).toBe(true);
    expect(effort.hapticCelebrationPattern.length).toBeGreaterThan(0);

    const star1 = tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[0],
      accuracy: 55,
      attempts: 2,
      now: baseTime + 1000,
      dateStr: '2026-12-01'
    });
    expect(star1.stars).toBe(1);
    expect(star1.xpGained).toBeGreaterThan(5);
    expect(star1.newlyUnlockedBadges.map((b) => b.id)).toContain('first_sign');

    const star2 = tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[1],
      accuracy: 75,
      attempts: 1,
      now: baseTime + 2000,
      dateStr: '2026-12-01'
    });
    expect(star2.stars).toBe(2);
    expect(star2.xpGained).toBeGreaterThan(star1.xpGained);

    const star3 = tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[2],
      accuracy: 92,
      attempts: 1,
      now: baseTime + 3000,
      dateStr: '2026-12-01'
    });
    expect(star3.stars).toBe(3);
    expect(star3.newlyUnlockedBadges.map((b) => b.id)).toContain('master_hand');
    expect(star3.level.level).toBeGreaterThanOrEqual(1);
  });

  it('schedules Spaced Repetition intervals: 1★=1d, 2★=3d, 3★=7d and boxes 1..3', () => {
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[0],
      accuracy: 58,
      now: baseTime,
      dateStr: '2026-12-01'
    });
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[1],
      accuracy: 76,
      now: baseTime,
      dateStr: '2026-12-01'
    });
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[2],
      accuracy: 90,
      now: baseTime,
      dateStr: '2026-12-01'
    });

    const summary = tracker.getSummary(baseTime);
    expect(summary.lessonProgress.vsl_chao.box).toBe(1);
    expect(summary.lessonProgress.vsl_chao.nextReviewAt).toBe(baseTime + 1 * DAY_MS);

    expect(summary.lessonProgress.vsl_cam_on.box).toBe(2);
    expect(summary.lessonProgress.vsl_cam_on.nextReviewAt).toBe(baseTime + 3 * DAY_MS);

    expect(summary.lessonProgress.vsl_an_com.box).toBe(3);
    expect(summary.lessonProgress.vsl_an_com.nextReviewAt).toBe(baseTime + 7 * DAY_MS);
  });

  it('sorts due review lessons by lowest stars first, then longest overdue', () => {
    // vsl_cam_on: 1★ at T+0 -> due at T+1d
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[1],
      accuracy: 55,
      now: baseTime,
      dateStr: '2026-12-01'
    });
    // vsl_chao: 1★ at T-2d -> due at T-1d (overdue longer than vsl_cam_on!)
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[0],
      accuracy: 60,
      now: baseTime - 2 * DAY_MS,
      dateStr: '2026-11-29'
    });
    // vsl_an_com: 2★ at T-5d -> due at T-2d (overdue longer, but higher stars than 1★)
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[2],
      accuracy: 78,
      now: baseTime - 5 * DAY_MS,
      dateStr: '2026-11-26'
    });
    // vsl_bac_si: 3★ at T+0 -> due at T+7d (not due at T+2d)
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[3],
      accuracy: 95,
      now: baseTime,
      dateStr: '2026-12-01'
    });

    const checkNow = baseTime + 2 * DAY_MS;
    const due = tracker.getDueReviewLessons(SAMPLE_VSL_LESSONS, checkNow);
    expect(due.map((l) => l.id)).toEqual(['vsl_chao', 'vsl_cam_on', 'vsl_an_com']);
  });

  it('recommends due review lessons first, then unlearned lessons by ascending difficulty', () => {
    const unsortedLessons = [
      SAMPLE_VSL_LESSONS[5], // Nâng cao
      SAMPLE_VSL_LESSONS[2], // Trung bình
      SAMPLE_VSL_LESSONS[0]  // Cơ bản
    ];

    // No lessons practiced yet -> Cơ bản first
    expect(tracker.getRecommendedNextLesson(unsortedLessons, baseTime).id).toBe('vsl_chao');

    // Practice Cơ bản (1★) at T+0 -> due at T+1d
    tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[0],
      accuracy: 60,
      now: baseTime,
      dateStr: '2026-12-01'
    });

    // At T+0 (not due yet) -> recommend next unlearned by difficulty: Trung bình
    expect(tracker.getRecommendedNextLesson(unsortedLessons, baseTime + 1000).id).toBe('vsl_an_com');

    // At T+2d -> vsl_chao is due, so recommend due review first!
    expect(tracker.getRecommendedNextLesson(unsortedLessons, baseTime + 2 * DAY_MS).id).toBe('vsl_chao');
  });

  it('unlocks streak_3, five_signs, reviewer_hero, and dual_learner badges and persists safely', () => {
    // 3 consecutive days + 5 distinct signs
    tracker.recordSignPractice({ lesson: SAMPLE_VSL_LESSONS[0], accuracy: 60, now: baseTime, dateStr: '2026-12-01' });
    tracker.recordSignPractice({ lesson: SAMPLE_VSL_LESSONS[1], accuracy: 75, now: baseTime + DAY_MS, dateStr: '2026-12-02' });
    const day3Res = tracker.recordSignPractice({ lesson: SAMPLE_VSL_LESSONS[2], accuracy: 80, now: baseTime + 2 * DAY_MS, dateStr: '2026-12-03' });
    expect(day3Res.streak).toBe(3);
    expect(day3Res.newlyUnlockedBadges.map((b) => b.id)).toContain('streak_3');

    // Complete a due review of vsl_chao (was due at baseTime + 1d)
    const reviewRes = tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[0],
      accuracy: 88,
      now: baseTime + 2 * DAY_MS + 1000,
      dateStr: '2026-12-03'
    });
    expect(reviewRes.newlyUnlockedBadges.map((b) => b.id)).toContain('reviewer_hero');

    tracker.recordSignPractice({ lesson: SAMPLE_VSL_LESSONS[3], accuracy: 72, now: baseTime + 2 * DAY_MS + 2000, dateStr: '2026-12-03' });
    const fifthRes = tracker.recordSignPractice({
      lesson: SAMPLE_VSL_LESSONS[4],
      accuracy: 72,
      now: baseTime + 2 * DAY_MS + 3000,
      dateStr: '2026-12-03',
      isDualModal: true
    });
    expect(fifthRes.newlyUnlockedBadges.map((b) => b.id)).toContain('five_signs');
    expect(fifthRes.newlyUnlockedBadges.map((b) => b.id)).toContain('dual_learner');

    // Persistence check with a fresh instance using the same storage
    const reloaded = new VslProgressTracker({ storage });
    const summary = reloaded.getSummary(baseTime + 2 * DAY_MS + 4000);
    expect(summary.practicedCount).toBe(5);
    expect(summary.masteredCount).toBe(1);
    expect(summary.streak).toBe(3);
    expect(summary.badges).toHaveLength(6);
    expect(typeof summary.dueReviewCount).toBe('number');
  });

  it('recovers gracefully from corrupted storage JSON and null storage', () => {
    storage.setItem(VSL_PROGRESS_STORAGE_KEY, '{corrupted json');
    const safeTracker = new VslProgressTracker({ storage });
    expect(safeTracker.getSummary().totalXp).toBe(0);

    const memTracker = new VslProgressTracker({ storage: null });
    const res = memTracker.recordSignPractice({ lesson: SAMPLE_VSL_LESSONS[0], accuracy: 86, dateStr: '2026-12-01' });
    expect(res.stars).toBe(3);
  });
});

describe('UnifiedDailyGoal & Dual-Modal Matcher', () => {
  let storage;
  let goal;

  beforeEach(() => {
    storage = createMockStorage();
    goal = new UnifiedDailyGoal({ storage });
  });

  it('exports storage key and default target 3', () => {
    expect(DAILY_GOAL_STORAGE_KEY).toBe('signcam_unified_daily_goal_v1');
    expect(DEFAULT_DAILY_TARGET).toBe(3);
  });

  it('tracks completions across sign and speech, deduplicates same lesson, and updates streakDays', () => {
    const r1 = goal.recordCompletion({ source: 'sign', lessonId: 'lesson_chao', dateStr: '2026-12-01' });
    expect(r1.completedToday).toBe(1);
    expect(r1.signCountToday).toBe(1);
    expect(r1.speechCountToday).toBe(0);
    expect(r1.isGoalReached).toBe(false);
    expect(r1.streakDays).toBe(0);

    // Duplicate same sign lesson same day -> ignored
    const dup = goal.recordCompletion({ source: 'sign', lessonId: 'lesson_chao', dateStr: '2026-12-01' });
    expect(dup.completedToday).toBe(1);
    expect(dup.signCountToday).toBe(1);

    const r2 = goal.recordCompletion({ source: 'speech', lessonId: 'word_xin_chao', dateStr: '2026-12-01' });
    expect(r2.completedToday).toBe(2);
    expect(r2.speechCountToday).toBe(1);
    expect(r2.isGoalReached).toBe(false);

    const r3 = goal.recordCompletion({ source: 'sign', lessonId: 'lesson_cam_on', dateStr: '2026-12-01' });
    expect(r3.completedToday).toBe(3);
    expect(r3.target).toBe(3);
    expect(r3.isGoalReached).toBe(true);
    expect(r3.signCountToday).toBe(2);
    expect(r3.speechCountToday).toBe(1);
    expect(r3.streakDays).toBe(1);

    // Day 2 reach goal -> streakDays becomes 2
    goal.recordCompletion({ source: 'sign', lessonId: 'lesson_chao', dateStr: '2026-12-02' });
    goal.recordCompletion({ source: 'speech', lessonId: 'word_cam_on', dateStr: '2026-12-02' });
    const day2 = goal.recordCompletion({ source: 'speech', lessonId: 'word_nuoc', dateStr: '2026-12-02' });
    expect(day2.isGoalReached).toBe(true);
    expect(day2.streakDays).toBe(2);

    // Reload persistence
    const reloaded = new UnifiedDailyGoal({ storage });
    expect(reloaded.getStatus('2026-12-02').streakDays).toBe(2);

    // Skip Day 3 -> Day 4 resets streak to 1 when goal reached
    goal.recordCompletion({ source: 'sign', lessonId: 'lesson_chao', dateStr: '2026-12-04' });
    goal.recordCompletion({ source: 'sign', lessonId: 'lesson_cam_on', dateStr: '2026-12-04' });
    const day4 = goal.recordCompletion({ source: 'speech', lessonId: 'word_nuoc', dateStr: '2026-12-04' });
    expect(day4.streakDays).toBe(1);
  });

  it('matches VSL lessons to Speech lessons smartly without accents and falls back safely', () => {
    const chaoMatch = findMatchingSpeechLesson({ title: 'Xin chào', category: 'Chào hỏi' }, SPEECH_LESSONS);
    expect(chaoMatch).toBeTruthy();
    expect(chaoMatch.id).toBe('word_xin_chao');

    const camOnMatch = findMatchingSpeechLesson({ title: 'Cảm ơn', category: 'Chào hỏi' }, SPEECH_LESSONS);
    expect(camOnMatch).toBeTruthy();
    expect(['word_cam_on', 'survival_thanks_sorry']).toContain(camOnMatch.id);

    const anComMatch = findMatchingSpeechLesson({ title: 'Ăn cơm', category: 'Ẩm thực' }, SPEECH_LESSONS);
    expect(anComMatch).toBeTruthy();
    expect(['survival_family_chat', 'survival_order_food', 'phoneme_aw']).toContain(anComMatch.id);

    const bacSiMatch = findMatchingSpeechLesson({ title: 'Bác sĩ', category: 'Y tế' }, SPEECH_LESSONS);
    expect(bacSiMatch).toBeTruthy();
    expect(bacSiMatch.id).toBe('survival_medical_pain');

    const letterAMatch = findMatchingSpeechLesson({ title: 'Chữ A', signKey: 'letter_a', category: 'Bảng Chữ Cái' }, SPEECH_LESSONS);
    expect(letterAMatch).toBeTruthy();
    expect(letterAMatch.id).toBe('phoneme_a');

    // Exact Vietnamese accented letters (Chữ Đ vs Chữ D, Chữ Ă vs Chữ A)
    const letterDdMatch = findMatchingSpeechLesson({ title: 'Chữ Đ', category: 'Bảng Chữ Cái' }, SPEECH_LESSONS);
    expect(letterDdMatch?.id).toBe('phoneme_dd');
    const letterAwMatch = findMatchingSpeechLesson({ title: 'Chữ Ă', category: 'Bảng Chữ Cái' }, SPEECH_LESSONS);
    expect(letterAwMatch?.id).toBe('phoneme_aw');

    // Accent-stripped title still matches
    const noAccentChao = findMatchingSpeechLesson({ title: 'xin chao' }, SPEECH_LESSONS);
    expect(noAccentChao?.id).toBe('word_xin_chao');

    // Extended-only subset fallback & unknown VSL lesson never throws
    const unknownMatch = findMatchingSpeechLesson({ title: 'Ký hiệu bí ẩn XYZ 999' }, EXTENDED_SPEECH_LESSONS);
    expect(unknownMatch).toBeTruthy();
    expect(unknownMatch.category).toBe('daily_survival');

    expect(() => findMatchingSpeechLesson(null, SPEECH_LESSONS)).not.toThrow();
    expect(findMatchingSpeechLesson(null, [])).toBeNull();
  });

  it('reverse-matches Speech lessons to corresponding VSL lessons safely', () => {
    const vslPool = [...DEFAULT_CURRICULUM, ...SAMPLE_VSL_LESSONS];

    const thanksSpeech = SPEECH_LESSONS.find((l) => l.id === 'survival_thanks_sorry');
    const matchedThanksVsl = findMatchingVslLesson(thanksSpeech, vslPool);
    expect(matchedThanksVsl).toBeTruthy();
    expect(matchedThanksVsl.title.toLowerCase()).toContain('cảm ơn');

    const medicalSpeech = SPEECH_LESSONS.find((l) => l.id === 'survival_medical_pain');
    const matchedMedicalVsl = findMatchingVslLesson(medicalSpeech, vslPool);
    expect(matchedMedicalVsl).toBeTruthy();
    expect(matchedMedicalVsl.id).toBe('vsl_bac_si');

    const letterASpeech = SPEECH_LESSONS.find((l) => l.id === 'phoneme_a');
    const matchedLetterAVsl = findMatchingVslLesson(letterASpeech, vslPool);
    expect(matchedLetterAVsl).toBeTruthy();
    expect(matchedLetterAVsl.id).toBe('vsl_chu_a');

    expect(() => findMatchingVslLesson(null, vslPool)).not.toThrow();
    expect(findMatchingVslLesson(thanksSpeech, [])).toBeNull();
  });
});

describe('VslGestureCoach', () => {
  let coach;

  beforeEach(() => {
    coach = new VslGestureCoach();
  });

  it('exports AVATAR_SPEED_OPTIONS and 3 VSL_MICRO_STEPS', () => {
    expect(AVATAR_SPEED_OPTIONS).toEqual([0.5, 0.75, 1.0]);
    expect(VSL_MICRO_STEPS).toHaveLength(3);
    expect(VSL_MICRO_STEPS[0].title).toBe('1. Quan sát chậm 0.5x');
    expect(VSL_MICRO_STEPS[1].title).toBe('2. Khớp hình bàn tay');
    expect(VSL_MICRO_STEPS[2].title).toBe('3. Làm trọn vẹn + Giữ 1 nhịp');
  });

  it('tracks micro-steps and attempt counts independently per lessonId', () => {
    coach.startLesson(SAMPLE_VSL_LESSONS[0]);
    expect(coach.getCurrentStepIndex('vsl_chao')).toBe(0);

    coach.advanceStep('vsl_chao');
    expect(coach.getCurrentStepIndex('vsl_chao')).toBe(1);
    expect(coach.getCurrentStepIndex('vsl_cam_on')).toBe(0);

    coach.recordAttempt('vsl_chao', 55, SAMPLE_VSL_LESSONS[0]);
    coach.recordAttempt('vsl_chao', 62, SAMPLE_VSL_LESSONS[0]);
    expect(coach.getAttemptCount('vsl_chao')).toBe(2);
    expect(coach.getAttemptCount('vsl_cam_on')).toBe(0);
  });

  it('never uses negative words and always praises first with a specific hand tip from lesson', () => {
    const bannedWords = ['sai rồi', 'kém', 'thất bại', 'tệ quá', 'dở quá'];
    const lesson = SAMPLE_VSL_LESSONS[0];

    for (const accuracy of [10, 35, 55, 68, 74, 80, 96]) {
      for (const attemptCount of [1, 2, 3, 5]) {
        const fb = coach.generateFeedback({ lesson, accuracy, attemptCount });
        const fullText = `${fb.praise} ${fb.headline} ${fb.handTip}`.toLowerCase();
        for (const banned of bannedWords) {
          expect(fullText).not.toContain(banned);
        }
        expect(fb.praise.length).toBeGreaterThan(5);
        expect(fb.handTip.length).toBeGreaterThan(5);
        const matchesLessonGuidance =
          lesson.steps.some((s) => fb.handTip.includes(s.text)) || fb.handTip.includes(lesson.tips);
        expect(matchesLessonGuidance).toBe(true);
      }
    }
  });

  it('suggests 0.5x slow avatar speed and lowers encouraging threshold to 65% when attemptCount >= 3 and accuracy < 75', () => {
    const lesson = SAMPLE_VSL_LESSONS[1];

    const attempt2 = coach.generateFeedback({ lesson, accuracy: 68, attemptCount: 2 });
    expect(attempt2.suggestSlowSpeed).toBe(false);
    expect(attempt2.effectiveThreshold).toBe(75);
    expect(attempt2.passed).toBe(false);

    const attempt3Low = coach.generateFeedback({ lesson, accuracy: 60, attemptCount: 3 });
    expect(attempt3Low.suggestSlowSpeed).toBe(true);
    expect(attempt3Low.recommendedSpeed).toBe(0.5);
    expect(attempt3Low.effectiveThreshold).toBe(65);
    expect(attempt3Low.passed).toBe(false);

    const attempt3EncouragedPass = coach.generateFeedback({ lesson, accuracy: 67, attemptCount: 3 });
    expect(attempt3EncouragedPass.suggestSlowSpeed).toBe(true);
    expect(attempt3EncouragedPass.recommendedSpeed).toBe(0.5);
    expect(attempt3EncouragedPass.effectiveThreshold).toBe(65);
    expect(attempt3EncouragedPass.passed).toBe(true);
  });

  it('activates scaffold threshold automatically via recordAttempt and handles string/missing steps', () => {
    const simpleLesson = {
      id: 'vsl_simple',
      title: 'Cố lên',
      steps: ['Nắm tay phải ngang vai', 'Đẩy nhẹ nắm đấm lên trên 2 nhịp']
    };

    coach.recordAttempt('vsl_simple', 50, simpleLesson);
    coach.recordAttempt('vsl_simple', 58, simpleLesson);
    expect(coach.getEffectiveThreshold('vsl_simple')).toBe(75);

    const third = coach.recordAttempt('vsl_simple', 66, simpleLesson);
    expect(coach.getAttemptCount('vsl_simple')).toBe(3);
    expect(coach.getEffectiveThreshold('vsl_simple')).toBe(65);
    expect(third.suggestSlowSpeed).toBe(true);
    expect(third.effectiveThreshold).toBe(65);
    expect(third.passed).toBe(true);
    expect(simpleLesson.steps).toContain(third.handTip);

    // Fallback when lesson has no steps or tips
    const emptyFb = coach.generateFeedback({ lesson: { id: 'empty', title: 'Trống' }, accuracy: 40, attemptCount: 1 });
    expect(emptyFb.handTip.length).toBeGreaterThan(10);
    expect(emptyFb.praise.length).toBeGreaterThan(10);
  });
});
