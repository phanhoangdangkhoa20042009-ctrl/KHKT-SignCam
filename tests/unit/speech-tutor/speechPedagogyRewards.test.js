import { describe, it, expect, beforeEach } from 'vitest';
import {
  SpeechLearnerCoach,
  MICRO_STEPS,
  DEFAULT_PASS_SCORE,
  SCAFFOLD_PASS_SCORE
} from '../src/speechTutor/pedagogy/index.js';
import {
  SpeechRewardSystem,
  SPEECH_PROGRESS_STORAGE_KEY,
  SPEECH_LEVELS,
  SPEECH_BADGES
} from '../src/speechTutor/gamification/index.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
    _raw: store
  };
}

const SAMPLE_LESSON_A = {
  id: 'phoneme_a',
  category: 'alphabet',
  title: 'Chữ A (Há rộng miệng)',
  phoneme: 'A',
  mouthShape: 'Mở rộng cả chiều dọc và ngang, môi thả lỏng tròn đều.',
  breathCue: 'Hít nhẹ bằng mũi rồi đẩy luồng hơi ấm, đều ra lòng bàn tay trước miệng.',
  tactileCue: 'Đặt nhẹ đầu ngón tay lên hõm cổ họng để cảm nhận nhịp rung êm khi nói A.',
  encouragement: 'Rất tuyệt, giữ nguyên cảm giác thoải mái đó nhé!',
  xpReward: 20,
  microSteps: [
    'Thả lỏng vai, hít sâu và thổi hơi đều 3 giây.',
    'Nhìn gương mở rộng miệng tròn tự nhiên như chữ A.',
    'Đặt tay lên cổ họng, phát âm A và cảm nhận độ rung đều.'
  ]
};

const NEGATIVE_WORDS = [
  'sai rồi',
  'sai',
  'kém',
  'thất bại',
  'dở',
  'tệ',
  'không đạt'
];

function assertNoNegativeLanguage(text) {
  const lower = String(text || '').toLowerCase();
  for (const word of NEGATIVE_WORDS) {
    // Match as standalone word/phrase to avoid false positives on valid Vietnamese words
    const pattern = new RegExp(`(^|[^\\p{L}])${word}($|[^\\p{L}])`, 'iu');
    expect(pattern.test(lower), `Found forbidden negative phrase "${word}" in: "${text}"`).toBe(false);
  }
}

describe('SpeechLearnerCoach (Tâm lý sư phạm cho người Điếc/Khiếm Thính)', () => {
  let coach;

  beforeEach(() => {
    coach = new SpeechLearnerCoach();
  });

  it('quản lý 3 Bước Vi Mô (Micro-Steps) không áp lực và tích hợp microSteps của bài học', () => {
    expect(MICRO_STEPS).toHaveLength(3);
    expect(MICRO_STEPS[0].title).toContain('Khởi động hơi thở');
    expect(MICRO_STEPS[1].title).toContain('Khẩu hình trước gương');
    expect(MICRO_STEPS[2].title).toContain('Phát âm + Cảm nhận rung');

    const steps = coach.startLesson(SAMPLE_LESSON_A);
    expect(steps).toHaveLength(3);
    expect(coach.getCurrentStepIndex()).toBe(0);
    expect(steps[0].instruction).toBe(SAMPLE_LESSON_A.microSteps[0]);
    expect(steps[0].isCurrent).toBe(true);

    const step1 = coach.advanceStep();
    expect(step1.stepIndex).toBe(1);
    expect(step1.isFinalStep).toBe(false);
    expect(coach.getCurrentStepIndex()).toBe(1);

    const step2 = coach.advanceStep();
    expect(step2.stepIndex).toBe(2);
    expect(step2.isFinalStep).toBe(true);

    // Không vượt quá bước 2
    const stepAfter = coach.advanceStep();
    expect(stepAfter.stepIndex).toBe(2);
    expect(stepAfter.allCompleted).toBe(true);

    coach.resetLessonProgress();
    expect(coach.getCurrentStepIndex()).toBe(0);
  });

  it('KHÔNG BAO GIỜ dùng từ chê bai tiêu cực ở mọi mức điểm và số lần thử', () => {
    const scoreSamples = [
      { total: 10, mouth: 15, breath: 5, pitch: 10 },
      { total: 35, mouth: 50, breath: 20, pitch: 35 },
      { total: 55, mouth: 40, breath: 70, pitch: 55 },
      { total: 72, mouth: 85, breath: 75, pitch: 55 },
      { total: 92, mouth: 95, breath: 90, pitch: 91 }
    ];

    for (const scores of scoreSamples) {
      for (const attemptCount of [1, 2, 3, 4]) {
        const fb = coach.generateCoachingFeedback({
          lesson: SAMPLE_LESSON_A,
          scores,
          attemptCount
        });
        expect(fb.headline).toBeTruthy();
        expect(fb.singleActionTip).toBeTruthy();
        assertNoNegativeLanguage(fb.headline);
        assertNoNegativeLanguage(fb.singleActionTip);
      }
    }
  });

  it('luôn khen trụ cột tốt nhất trước và chỉ đưa đúng 1 chỉnh sửa vật lý dùng breathCue/tactileCue', () => {
    // Khẩu hình tốt nhất, hơi thở yếu nhất -> khen khẩu hình, gợi ý dùng breathCue
    const fbBreathWeak = coach.generateCoachingFeedback({
      lesson: SAMPLE_LESSON_A,
      scores: { total: 64, mouth: 88, breath: 38, pitch: 66 },
      attemptCount: 1
    });
    expect(fbBreathWeak.tone).toBe('encourage');
    expect(fbBreathWeak.praisedPillar).toBe('mouth');
    expect(fbBreathWeak.focusPillar).toBe('breath');
    expect(fbBreathWeak.headline.toLowerCase()).toContain('khẩu hình');
    expect(fbBreathWeak.singleActionTip).toContain(SAMPLE_LESSON_A.breathCue);

    // Hơi thở tốt nhất, cao độ/rung yếu nhất -> khen hơi thở, gợi ý dùng tactileCue
    const fbPitchWeak = coach.generateCoachingFeedback({
      lesson: SAMPLE_LESSON_A,
      scores: { total: 66, mouth: 68, breath: 86, pitch: 42 },
      attemptCount: 2
    });
    expect(fbPitchWeak.praisedPillar).toBe('breath');
    expect(fbPitchWeak.focusPillar).toBe('pitch');
    expect(fbPitchWeak.headline.toLowerCase()).toContain('hơi');
    expect(fbPitchWeak.singleActionTip).toContain(SAMPLE_LESSON_A.tactileCue);

    // Cao độ tốt nhất, khẩu hình yếu nhất -> khen cao độ, gợi ý khẩu hình
    const fbMouthWeak = coach.generateCoachingFeedback({
      lesson: SAMPLE_LESSON_A,
      scores: { total: 65, mouth: 40, breath: 72, pitch: 89 },
      attemptCount: 1
    });
    expect(fbMouthWeak.praisedPillar).toBe('pitch');
    expect(fbMouthWeak.focusPillar).toBe('mouth');
    expect(fbMouthWeak.singleActionTip).toContain(SAMPLE_LESSON_A.mouthShape);
  });

  it('tự động phát hiện nản/mệt & kích hoạt Scaffolding sau 3 lần thử liên tiếp chưa đạt 80%', () => {
    expect(DEFAULT_PASS_SCORE).toBe(80);
    expect(SCAFFOLD_PASS_SCORE).toBe(68);

    const a1 = coach.recordAttempt('phoneme_a', 55);
    expect(a1.attemptCount).toBe(1);
    expect(a1.needsBreakHint).toBe(false);
    expect(a1.effectivePassScore).toBe(80);
    expect(a1.tone).toBe('encourage');

    const a2 = coach.recordAttempt('phoneme_a', 62);
    expect(a2.attemptCount).toBe(2);
    expect(a2.needsBreakHint).toBe(false);
    expect(a2.effectivePassScore).toBe(80);
    expect(a2.tone).toBe('encourage');

    // Lần 3 liên tiếp chưa đạt 80% -> hạ ngưỡng khích lệ xuống 68 và gợi ý nghỉ thở
    const a3 = coach.recordAttempt('phoneme_a', 65);
    expect(a3.attemptCount).toBe(3);
    expect(a3.needsBreakHint).toBe(true);
    expect(a3.effectivePassScore).toBe(68);
    expect(a3.tone).toBe('gentle_scaffold');
    expect(a3.headline).toContain('Bạn rất kiên trì! Thả lỏng vai, hít thở sâu 5 giây rồi thử chậm hơn nhé — hoặc bấm thử bài Khởi Động Hơi Thở.');
    assertNoNegativeLanguage(a3.headline);
    assertNoNegativeLanguage(a3.singleActionTip);

    // Lần 4 đạt 70% (>= 68% ngưỡng scaffolding) -> chuyển sang celebrate!
    const a4 = coach.recordAttempt('phoneme_a', 70);
    expect(a4.attemptCount).toBe(4);
    expect(a4.tone).toBe('celebrate');
    expect(a4.needsBreakHint).toBe(false);
    expect(a4.effectivePassScore).toBe(68);
  });

  it('trả tone celebrate ngay khi đạt >= 80% ở lần đầu', () => {
    const res = coach.recordAttempt('phoneme_b', 84);
    expect(res.tone).toBe('celebrate');
    expect(res.needsBreakHint).toBe(false);
    expect(res.effectivePassScore).toBe(80);
    expect(res.attemptCount).toBe(1);
    assertNoNegativeLanguage(res.headline);
  });

  it('xử lý tốt trường hợp không bật camera (mouth = null), điểm các trụ cột bằng nhau và gọi generateCoachingFeedback ở lần thử >= 3', () => {
    const noCamFb = coach.generateCoachingFeedback({
      lesson: SAMPLE_LESSON_A,
      scores: { total: 65, mouth: null, breath: 82, pitch: 50 },
      attemptCount: 1
    });
    expect(noCamFb.praisedPillar).toBe('breath');
    expect(noCamFb.focusPillar).toBe('pitch');
    expect(noCamFb.singleActionTip).toContain(SAMPLE_LESSON_A.tactileCue);

    const tiedFb = coach.generateCoachingFeedback({
      lesson: SAMPLE_LESSON_A,
      scores: { total: 70, mouth: 70, breath: 70, pitch: 70 },
      attemptCount: 1
    });
    expect(tiedFb.praisedPillar).not.toBe(tiedFb.focusPillar);

    const statelessScaffold = coach.generateCoachingFeedback({
      lesson: SAMPLE_LESSON_A,
      scores: { total: 64, mouth: 80, breath: 50, pitch: 62 },
      attemptCount: 3
    });
    expect(statelessScaffold.tone).toBe('gentle_scaffold');
    expect(statelessScaffold.needsBreakHint).toBe(true);
    expect(statelessScaffold.effectivePassScore).toBe(68);
    expect(statelessScaffold.headline).toContain('Bạn rất kiên trì!');
    assertNoNegativeLanguage(statelessScaffold.headline);
  });
});

describe('SpeechRewardSystem (Khen thưởng đa giác quan & Tiến độ bền vững)', () => {
  let storage;
  let rewards;

  const LESSON_BREATH_1 = { id: 'breath_feather', category: 'breath', title: 'Thổi lông vũ', xpReward: 20 };
  const LESSON_BREATH_2 = { id: 'breath_candle', category: 'breath', title: 'Thổi nến', xpReward: 20 };
  const LESSON_ALPHA_1 = { id: 'phoneme_a', category: 'alphabet', title: 'Chữ A', xpReward: 20 };
  const LESSON_ALPHA_2 = { id: 'phoneme_b', category: 'alphabet', title: 'Chữ B', xpReward: 20 };
  const LESSON_ALPHA_3 = { id: 'phoneme_c', category: 'alphabet', title: 'Chữ C', xpReward: 20 };
  const LESSON_ALPHA_4 = { id: 'phoneme_d', category: 'alphabet', title: 'Chữ D', xpReward: 20 };
  const LESSON_ALPHA_5 = { id: 'phoneme_e', category: 'alphabet', title: 'Chữ E', xpReward: 20 };
  const LESSON_PAIR_1 = { id: 'pair_b_p', category: 'pairs', title: 'B vs P', xpReward: 30 };
  const LESSON_PAIR_2 = { id: 'pair_l_n', category: 'pairs', title: 'L vs N', xpReward: 30 };
  const LESSON_DAILY_1 = { id: 'daily_intro', category: 'daily_survival', title: 'Giới thiệu tên', xpReward: 30 };
  const LESSON_DAILY_2 = { id: 'daily_order', category: 'daily_survival', title: 'Gọi nước', xpReward: 30 };

  beforeEach(() => {
    storage = createMemoryStorage();
    rewards = new SpeechRewardSystem({ storage });
  });

  it('xuất đúng hằng số key, 6 cấp độ Tiếng Việt và 8 huy hiệu', () => {
    expect(SPEECH_PROGRESS_STORAGE_KEY).toBe('signcam_speech_progress_v2');

    expect(SPEECH_LEVELS).toHaveLength(6);
    expect(SPEECH_LEVELS.map(l => l.title)).toEqual([
      'Hạt Mầm Âm Thanh',
      'Người Khám Phá Hơi Thở',
      'Nghệ Sĩ Khẩu Hình',
      'Nhạc Trưởng Thanh Điệu',
      'Giọng Nói Tự Tin',
      'Đại Sứ Giao Tiếp'
    ]);

    expect(SPEECH_BADGES).toHaveLength(8);
    expect(SPEECH_BADGES.map(b => b.id)).toEqual([
      'first_breath',
      'first_star',
      'effort_hero',
      'streak_3',
      'alphabet_explorer',
      'pairs_challenger',
      'daily_speaker',
      'master_85'
    ]);
  });

  it('chấm sao khuyến khích 3★ (>=82), 2★ (>=68), 1★ (>=50) và thưởng +5 XP nỗ lực khi <50%', () => {
    const r0 = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_1,
      score: 42,
      attempts: 1,
      dateStr: '2026-12-01'
    });
    expect(r0.stars).toBe(0);
    expect(r0.xpGained).toBe(5);
    expect(r0.totalXp).toBe(5);
    expect(Array.isArray(r0.hapticCelebrationPattern)).toBe(true);
    expect(r0.newlyUnlockedBadges).toHaveLength(0);

    const r1 = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_1,
      score: 50,
      attempts: 2,
      dateStr: '2026-12-01'
    });
    expect(r1.stars).toBe(1);
    expect(r1.xpGained).toBeGreaterThan(5);
    expect(r1.newlyUnlockedBadges.map(b => b.id)).toContain('first_star');

    const r2 = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_2,
      score: 68,
      attempts: 1,
      dateStr: '2026-12-01'
    });
    expect(r2.stars).toBe(2);

    const r3 = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_3,
      score: 82,
      attempts: 1,
      dateStr: '2026-12-01'
    });
    expect(r3.stars).toBe(3);
    expect(r3.xpGained).toBe(20);
  });

  it('cập nhật Daily Streak nhiều ngày chính xác và mở khóa huy hiệu streak_3', () => {
    const d1 = rewards.recordPracticeResult({
      lesson: LESSON_BREATH_1,
      score: 75,
      attempts: 1,
      dateStr: '2026-12-01'
    });
    expect(d1.streak).toBe(1);
    expect(d1.newlyUnlockedBadges.map(b => b.id)).toContain('first_breath');
    expect(d1.newlyUnlockedBadges.map(b => b.id)).toContain('first_star');

    // Cùng ngày không tăng streak
    const d1Again = rewards.recordPracticeResult({
      lesson: LESSON_BREATH_2,
      score: 70,
      attempts: 1,
      dateStr: '2026-12-01'
    });
    expect(d1Again.streak).toBe(1);

    // Ngày tiếp theo -> streak 2
    const d2 = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_1,
      score: 78,
      attempts: 1,
      dateStr: '2026-12-02'
    });
    expect(d2.streak).toBe(2);

    // Ngày 3 liên tiếp -> streak 3 & mở khóa streak_3
    const d3 = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_2,
      score: 80,
      attempts: 1,
      dateStr: '2026-12-03'
    });
    expect(d3.streak).toBe(3);
    expect(d3.newlyUnlockedBadges.map(b => b.id)).toContain('streak_3');

    // Nghỉ 1 ngày (nhảy từ 03 sang 05) -> reset về 1
    const d5 = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_3,
      score: 80,
      attempts: 1,
      dateStr: '2026-12-05'
    });
    expect(d5.streak).toBe(1);
    // Huy hiệu streak_3 đã mở không bị lặp lại
    expect(d5.newlyUnlockedBadges.map(b => b.id)).not.toContain('streak_3');
  });

  it('mở khóa đầy đủ các huy hiệu effort_hero, alphabet_explorer, pairs_challenger, daily_speaker, master_85', () => {
    // Chưa vượt qua dù attempts >= 3 -> không mở effort_hero
    const failEffort = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_1,
      score: 45,
      attempts: 3,
      dateStr: '2026-12-01'
    });
    expect(failEffort.newlyUnlockedBadges.map(b => b.id)).not.toContain('effort_hero');

    // Nỗ lực >= 3 lần và vượt qua (score >= 68) -> mở effort_hero
    const passEffort = rewards.recordPracticeResult({
      lesson: LESSON_ALPHA_1,
      score: 70,
      attempts: 3,
      dateStr: '2026-12-01'
    });
    expect(passEffort.newlyUnlockedBadges.map(b => b.id)).toContain('effort_hero');

    // Hoàn thành 5 chữ cái -> mở alphabet_explorer
    rewards.recordPracticeResult({ lesson: LESSON_ALPHA_2, score: 75, attempts: 1, dateStr: '2026-12-01' });
    rewards.recordPracticeResult({ lesson: LESSON_ALPHA_3, score: 75, attempts: 1, dateStr: '2026-12-01' });
    rewards.recordPracticeResult({ lesson: LESSON_ALPHA_4, score: 75, attempts: 1, dateStr: '2026-12-01' });
    const alpha5 = rewards.recordPracticeResult({ lesson: LESSON_ALPHA_5, score: 86, attempts: 1, dateStr: '2026-12-01' });
    expect(alpha5.newlyUnlockedBadges.map(b => b.id)).toContain('alphabet_explorer');
    expect(alpha5.newlyUnlockedBadges.map(b => b.id)).toContain('master_85');

    // Hoàn thành 2 bài cặp âm -> mở pairs_challenger
    rewards.recordPracticeResult({ lesson: LESSON_PAIR_1, score: 75, attempts: 1, dateStr: '2026-12-01' });
    const pair2 = rewards.recordPracticeResult({ lesson: LESSON_PAIR_2, score: 75, attempts: 1, dateStr: '2026-12-01' });
    expect(pair2.newlyUnlockedBadges.map(b => b.id)).toContain('pairs_challenger');

    // Hoàn thành 2 bài đời sống -> mở daily_speaker
    rewards.recordPracticeResult({ lesson: LESSON_DAILY_1, score: 75, attempts: 1, dateStr: '2026-12-01' });
    const daily2 = rewards.recordPracticeResult({ lesson: LESSON_DAILY_2, score: 75, attempts: 1, dateStr: '2026-12-01' });
    expect(daily2.newlyUnlockedBadges.map(b => b.id)).toContain('daily_speaker');

    const summary = rewards.getSummary();
    expect(summary.totalXp).toBeGreaterThan(0);
    expect(summary.level.level).toBeGreaterThanOrEqual(2);
    expect(summary.nextLevelXp).toBeGreaterThan(summary.totalXp);
  });

  it('gợi ý bài học tiếp theo thông minh theo thứ tự ưu tiên breath -> alphabet -> 1★ cần ôn -> bài tiếp theo', () => {
    const allLessons = [
      LESSON_DAILY_1,
      LESSON_PAIR_1,
      LESSON_ALPHA_1,
      LESSON_BREATH_1
    ];

    // 1. Ưu tiên breath chưa học trước tiên
    expect(rewards.getRecommendedNextLesson(allLessons)?.id).toBe('breath_feather');

    // Học xong breath với 1★ -> ưu tiên tiếp sang alphabet chưa học
    rewards.recordPracticeResult({ lesson: LESSON_BREATH_1, score: 55, attempts: 1, dateStr: '2026-12-01' });
    expect(rewards.getRecommendedNextLesson(allLessons)?.id).toBe('phoneme_a');

    // Học xong alphabet với 3★ -> quay lại ôn bài đang 1★ (breath_feather) trước khi nhảy sang bài mới khác
    rewards.recordPracticeResult({ lesson: LESSON_ALPHA_1, score: 90, attempts: 1, dateStr: '2026-12-01' });
    expect(rewards.getRecommendedNextLesson(allLessons)?.id).toBe('breath_feather');

    // Nâng breath_feather lên 3★ -> chọn bài chưa học tiếp theo (daily_intro)
    rewards.recordPracticeResult({ lesson: LESSON_BREATH_1, score: 90, attempts: 1, dateStr: '2026-12-01' });
    expect(rewards.getRecommendedNextLesson(allLessons)?.id).toBe('daily_intro');

    // Danh sách rỗng -> null
    expect(rewards.getRecommendedNextLesson([])).toBeNull();
  });

  it('lưu bền vững vào localStorage và khôi phục nguyên vẹn, không crash khi thiếu localStorage hoặc JSON lỗi', () => {
    rewards.recordPracticeResult({
      lesson: LESSON_BREATH_1,
      score: 88,
      attempts: 3,
      dateStr: '2026-12-10'
    });

    const savedRaw = storage.getItem(SPEECH_PROGRESS_STORAGE_KEY);
    expect(savedRaw).toBeTruthy();

    // Khởi tạo instance mới đọc từ cùng storage
    const reloaded = new SpeechRewardSystem({ storage });
    const summary = reloaded.getSummary();
    expect(summary.totalXp).toBe(20);
    expect(summary.streak).toBe(1);
    expect(summary.unlockedBadges.map(b => b.id)).toEqual(
      expect.arrayContaining(['first_breath', 'first_star', 'effort_hero', 'master_85'])
    );

    // JSON bị lỗi -> fallback sạch không crash
    storage.setItem(SPEECH_PROGRESS_STORAGE_KEY, '{corrupted_json');
    const recovered = new SpeechRewardSystem({ storage });
    expect(recovered.getSummary().totalXp).toBe(0);

    // Không truyền storage (Node không có localStorage) -> vẫn hoạt động bình thường
    const noStorageSystem = new SpeechRewardSystem({ storage: null });
    const res = noStorageSystem.recordPracticeResult({
      lesson: LESSON_ALPHA_1,
      score: 85,
      attempts: 1,
      dateStr: '2026-12-12'
    });
    expect(res.stars).toBe(3);
    expect(res.totalXp).toBe(20);
  });

  it('thăng hạng đến cấp độ cao nhất (Đại Sứ Giao Tiếp) khi đạt >= 700 XP và nextLevelXp = null', () => {
    const bigLesson = { id: 'daily_master', category: 'daily_survival', title: 'Giao tiếp nâng cao', xpReward: 350 };
    rewards.recordPracticeResult({ lesson: bigLesson, score: 90, attempts: 1, dateStr: '2026-12-01' });
    const maxed = rewards.recordPracticeResult({ lesson: bigLesson, score: 95, attempts: 1, dateStr: '2026-12-02' });
    expect(maxed.totalXp).toBe(700);
    expect(maxed.level.level).toBe(6);
    expect(maxed.level.title).toBe('Đại Sứ Giao Tiếp');
    expect(maxed.nextLevelXp).toBeNull();
    expect(rewards.getSummary().levelProgressPercent).toBe(100);
  });
});
