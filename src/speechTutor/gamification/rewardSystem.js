/**
 * SpeechRewardSystem — Hệ thống khen thưởng đa giác quan (Sao, XP nỗ lực, Cấp độ, Huy hiệu,
 * Chuỗi ngày luyện tập & Rung xúc giác) cho người Điếc / Khiếm Thính học phát âm.
 */

export const SPEECH_PROGRESS_STORAGE_KEY = 'signcam_speech_progress_v2';

export const EFFORT_XP_REWARD = 5;

export const SPEECH_LEVELS = Object.freeze([
  Object.freeze({ level: 1, title: 'Hạt Mầm Âm Thanh', minXp: 0, icon: 'eco', color: 'emerald' }),
  Object.freeze({ level: 2, title: 'Người Khám Phá Hơi Thở', minXp: 60, icon: 'air', color: 'cyan' }),
  Object.freeze({ level: 3, title: 'Nghệ Sĩ Khẩu Hình', minXp: 150, icon: 'face', color: 'purple' }),
  Object.freeze({ level: 4, title: 'Nhạc Trưởng Thanh Điệu', minXp: 280, icon: 'graphic_eq', color: 'blue' }),
  Object.freeze({ level: 5, title: 'Giọng Nói Tự Tin', minXp: 450, icon: 'record_voice_over', color: 'amber' }),
  Object.freeze({ level: 6, title: 'Đại Sứ Giao Tiếp', minXp: 700, icon: 'workspace_premium', color: 'rose' })
]);

export const SPEECH_BADGES = Object.freeze([
  Object.freeze({
    id: 'first_breath',
    title: 'Hơi Thở Đầu Tiên',
    description: 'Hoàn thành bài Khởi Động Hơi Thở đầu tiên.',
    icon: 'air'
  }),
  Object.freeze({
    id: 'first_star',
    title: 'Ngôi Sao Khởi Đầu',
    description: 'Chinh phục ngôi sao đầu tiên trên hành trình học phát âm.',
    icon: 'star'
  }),
  Object.freeze({
    id: 'effort_hero',
    title: 'Chiến Binh Kiên Trì',
    description: 'Nỗ lực từ 3 lần trở lên và vẫn vượt qua bài học.',
    icon: 'military_tech'
  }),
  Object.freeze({
    id: 'streak_3',
    title: 'Bền Bỉ 3 Ngày',
    description: 'Duy trì luyện phát âm liên tiếp 3 ngày.',
    icon: 'local_fire_department'
  }),
  Object.freeze({
    id: 'alphabet_explorer',
    title: 'Nhà Thám Hiểm Chữ Cái',
    description: 'Hoàn thành ít nhất 5 bài trong Bảng Chữ Cái.',
    icon: 'abc'
  }),
  Object.freeze({
    id: 'pairs_challenger',
    title: 'Bậc Thầy Cặp Âm',
    description: 'Hoàn thành ít nhất 2 bài Cặp Âm Dễ Nhầm.',
    icon: 'compare_arrows'
  }),
  Object.freeze({
    id: 'daily_speaker',
    title: 'Tự Tin Đời Sống',
    description: 'Hoàn thành ít nhất 2 bài Giao Tiếp Đời Sống.',
    icon: 'volunteer_activism'
  }),
  Object.freeze({
    id: 'master_85',
    title: 'Phát Âm Chuẩn Vàng',
    description: 'Đạt điểm phát âm từ 85% trở lên ở một bài học.',
    icon: 'emoji_events'
  })
]);

const HAPTIC_PATTERNS = Object.freeze({
  STAR_3_BADGE: Object.freeze([60, 40, 80, 40, 140, 50, 160]),
  STAR_3: Object.freeze([60, 40, 80, 40, 140]),
  STAR_2: Object.freeze([50, 50, 90]),
  STAR_1: Object.freeze([40, 60, 40]),
  EFFORT: Object.freeze([25])
});

function createDefaultState() {
  return {
    version: 2,
    totalXp: 0,
    streak: 0,
    bestStreak: 0,
    lastPracticeDate: null,
    unlockedBadgeIds: [],
    lessonProgress: {}
  };
}

function createInMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

function resolveStorage(explicitStorage) {
  if (explicitStorage === null) {
    return createInMemoryStorage();
  }
  if (explicitStorage && typeof explicitStorage.getItem === 'function' && typeof explicitStorage.setItem === 'function') {
    return explicitStorage;
  }
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      const ls = globalThis.localStorage;
      if (typeof ls.getItem === 'function' && typeof ls.setItem === 'function') {
        return ls;
      }
    }
  } catch {
    // Fallback safely if localStorage access is blocked (e.g. private mode / sandbox)
  }
  return createInMemoryStorage();
}

function formatTodayDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseUtcDayIndex(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  if (
    dateObj.getUTCFullYear() !== year ||
    dateObj.getUTCMonth() !== month - 1 ||
    dateObj.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(dateObj.getTime() / 86400000);
}

function clampScore(score) {
  const num = Number(score);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function calculateEncouragingStars(score) {
  const s = clampScore(score);
  if (s >= 82) return 3;
  if (s >= 68) return 2;
  if (s >= 50) return 1;
  return 0;
}

function resolveLevelForXp(totalXp) {
  const xp = Math.max(0, Number(totalXp) || 0);
  let currentIndex = 0;
  for (let i = 0; i < SPEECH_LEVELS.length; i += 1) {
    if (xp >= SPEECH_LEVELS[i].minXp) {
      currentIndex = i;
    }
  }
  const level = SPEECH_LEVELS[currentIndex];
  const nextLevel = SPEECH_LEVELS[currentIndex + 1] || null;
  const nextLevelXp = nextLevel ? nextLevel.minXp : null;
  const levelProgressPercent = nextLevel
    ? Math.min(100, Math.max(0, Math.round(((xp - level.minXp) / (nextLevel.minXp - level.minXp)) * 100)))
    : 100;

  return { level, nextLevelXp, levelProgressPercent };
}

function resolveBaseXp(lesson) {
  if (lesson && Number.isFinite(Number(lesson.xpReward)) && Number(lesson.xpReward) > 0) {
    return Math.round(Number(lesson.xpReward));
  }
  const difficulty = Number(lesson?.difficulty);
  if (difficulty === 3) return 45;
  if (difficulty === 2) return 30;
  return 20;
}

function calculateXpGained(stars, lesson) {
  if (stars <= 0) {
    return EFFORT_XP_REWARD;
  }
  const baseXp = resolveBaseXp(lesson);
  if (stars === 1) return Math.max(10, Math.round(baseXp * 0.5));
  if (stars === 2) return Math.max(15, Math.round(baseXp * 0.8));
  return baseXp;
}

function getHapticCelebrationPattern(stars, hasNewBadges) {
  if (stars >= 3 && hasNewBadges) return [...HAPTIC_PATTERNS.STAR_3_BADGE];
  if (stars >= 3) return [...HAPTIC_PATTERNS.STAR_3];
  if (stars === 2) return [...HAPTIC_PATTERNS.STAR_2];
  if (stars === 1) return [...HAPTIC_PATTERNS.STAR_1];
  return [...HAPTIC_PATTERNS.EFFORT];
}

export class SpeechRewardSystem {
  constructor(options = {}) {
    this._storage = resolveStorage(options.storage);
    this._storageKey = options.storageKey || SPEECH_PROGRESS_STORAGE_KEY;
    this._state = this._loadState();
  }

  _loadState() {
    try {
      const raw = this._storage.getItem(this._storageKey);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createDefaultState();

      return {
        version: 2,
        totalXp: Math.max(0, Number(parsed.totalXp) || 0),
        streak: Math.max(0, Number(parsed.streak) || 0),
        bestStreak: Math.max(0, Number(parsed.bestStreak) || 0),
        lastPracticeDate: typeof parsed.lastPracticeDate === 'string' ? parsed.lastPracticeDate : null,
        unlockedBadgeIds: Array.isArray(parsed.unlockedBadgeIds)
          ? [...new Set(parsed.unlockedBadgeIds.filter((id) => typeof id === 'string'))]
          : [],
        lessonProgress:
          parsed.lessonProgress && typeof parsed.lessonProgress === 'object' && !Array.isArray(parsed.lessonProgress)
            ? { ...parsed.lessonProgress }
            : {}
      };
    } catch {
      return createDefaultState();
    }
  }

  _saveState() {
    try {
      this._storage.setItem(this._storageKey, JSON.stringify(this._state));
      return true;
    } catch {
      return false;
    }
  }

  _updateStreak(dateStr) {
    const resolvedDate = parseUtcDayIndex(dateStr) !== null ? dateStr.trim() : formatTodayDateStr();
    const currentDayIdx = parseUtcDayIndex(resolvedDate);
    const prevDayIdx = parseUtcDayIndex(this._state.lastPracticeDate);

    if (prevDayIdx === null) {
      this._state.streak = 1;
      this._state.lastPracticeDate = resolvedDate;
    } else {
      const diff = currentDayIdx - prevDayIdx;
      if (diff === 0) {
        this._state.streak = Math.max(1, this._state.streak);
      } else if (diff === 1) {
        this._state.streak += 1;
        this._state.lastPracticeDate = resolvedDate;
      } else if (diff > 1) {
        this._state.streak = 1;
        this._state.lastPracticeDate = resolvedDate;
      }
      // Nếu diff < 0 (ngày cũ hơn trong test), giữ nguyên streak & lastPracticeDate hiện tại
    }

    this._state.bestStreak = Math.max(this._state.bestStreak, this._state.streak);
    return resolvedDate;
  }

  _countCompletedByCategory(category) {
    let count = 0;
    for (const entry of Object.values(this._state.lessonProgress)) {
      if (entry && entry.category === category && (entry.bestStars || 0) >= 1) {
        count += 1;
      }
    }
    return count;
  }

  _evaluateNewlyUnlockedBadges({ lesson, score, stars, attempts }) {
    const unlockedSet = new Set(this._state.unlockedBadgeIds);
    const newlyUnlocked = [];

    const unlockIfEligible = (badgeId, condition) => {
      if (!condition || unlockedSet.has(badgeId)) return;
      const badge = SPEECH_BADGES.find((b) => b.id === badgeId);
      if (!badge) return;
      unlockedSet.add(badgeId);
      this._state.unlockedBadgeIds.push(badgeId);
      newlyUnlocked.push({ ...badge });
    };

    const category = lesson?.category || '';
    const completedBreath = this._countCompletedByCategory('breath');
    const completedAlphabet = this._countCompletedByCategory('alphabet');
    const completedPairs = this._countCompletedByCategory('pairs');
    const completedDaily = this._countCompletedByCategory('daily_survival');

    unlockIfEligible('first_breath', (category === 'breath' && stars >= 1) || completedBreath >= 1);
    unlockIfEligible('first_star', stars >= 1);
    unlockIfEligible('effort_hero', attempts >= 3 && score >= 68);
    unlockIfEligible('streak_3', this._state.streak >= 3);
    unlockIfEligible('alphabet_explorer', completedAlphabet >= 5);
    unlockIfEligible('pairs_challenger', completedPairs >= 2);
    unlockIfEligible('daily_speaker', completedDaily >= 2);
    unlockIfEligible('master_85', score >= 85);

    return newlyUnlocked;
  }

  /**
   * Ghi nhận kết quả luyện tập 1 bài học:
   * - Chấm Sao khuyến khích (3★ >=82, 2★ >=68, 1★ >=50).
   * - Cộng XP (kể cả <50% vẫn thưởng +5 XP nỗ lực).
   * - Cập nhật Daily Streak theo ngày YYYY-MM-DD.
   * - Mở khóa huy hiệu mới và trả về nhịp rung chúc mừng đa giác quan.
   *
   * @param {{ lesson: object, score: number, attempts?: number, dateStr?: string }} params
   */
  recordPracticeResult({ lesson = {}, score = 0, attempts = 1, dateStr } = {}) {
    const safeScore = clampScore(score);
    const safeAttempts = Math.max(1, Math.floor(Number(attempts) || 1));
    const stars = calculateEncouragingStars(safeScore);
    const xpGained = calculateXpGained(stars, lesson);

    const resolvedDate = this._updateStreak(dateStr);
    this._state.totalXp += xpGained;

    const lessonId = lesson?.id ? String(lesson.id) : null;
    if (lessonId) {
      const existing = this._state.lessonProgress[lessonId] || {
        lessonId,
        category: lesson.category || 'general',
        bestScore: 0,
        bestStars: 0,
        lastScore: 0,
        lastStars: 0,
        practiceCount: 0,
        lastPracticedAt: null
      };

      this._state.lessonProgress[lessonId] = {
        lessonId,
        category: lesson.category || existing.category,
        bestScore: Math.max(existing.bestScore, safeScore),
        bestStars: Math.max(existing.bestStars, stars),
        lastScore: safeScore,
        lastStars: stars,
        practiceCount: existing.practiceCount + 1,
        lastPracticedAt: resolvedDate
      };
    }

    const newlyUnlockedBadges = this._evaluateNewlyUnlockedBadges({
      lesson,
      score: safeScore,
      stars,
      attempts: safeAttempts
    });

    const { level, nextLevelXp } = resolveLevelForXp(this._state.totalXp);
    const hapticCelebrationPattern = getHapticCelebrationPattern(stars, newlyUnlockedBadges.length > 0);

    this._saveState();

    return {
      stars,
      xpGained,
      totalXp: this._state.totalXp,
      level,
      nextLevelXp,
      streak: this._state.streak,
      newlyUnlockedBadges,
      hapticCelebrationPattern
    };
  }

  /**
   * Trả về bản tóm tắt toàn bộ tiến độ học phát âm (bản sao an toàn, không lộ state nội bộ).
   */
  getSummary() {
    const { level, nextLevelXp, levelProgressPercent } = resolveLevelForXp(this._state.totalXp);
    const unlockedSet = new Set(this._state.unlockedBadgeIds);

    const unlockedBadges = SPEECH_BADGES.filter((b) => unlockedSet.has(b.id)).map((b) => ({ ...b }));
    const lockedBadges = SPEECH_BADGES.filter((b) => !unlockedSet.has(b.id)).map((b) => ({ ...b }));

    let totalStars = 0;
    let completedLessonsCount = 0;
    let masteredLessonsCount = 0;
    const lessonProgress = {};

    for (const [id, entry] of Object.entries(this._state.lessonProgress)) {
      if (!entry) continue;
      lessonProgress[id] = { ...entry };
      const bestStars = entry.bestStars || 0;
      totalStars += bestStars;
      if (bestStars >= 1) completedLessonsCount += 1;
      if (bestStars >= 3) masteredLessonsCount += 1;
    }

    return {
      totalXp: this._state.totalXp,
      level,
      nextLevelXp,
      levelProgressPercent,
      streak: this._state.streak,
      bestStreak: this._state.bestStreak,
      lastPracticeDate: this._state.lastPracticeDate,
      totalStars,
      completedLessonsCount,
      masteredLessonsCount,
      unlockedBadges,
      lockedBadges,
      lessonProgress
    };
  }

  /**
   * Gợi ý bài học tiếp theo thông minh theo thứ tự ưu tiên:
   * 1. Bài `breath` chưa học (bestStars === 0)
   * 2. Bài `alphabet` chưa học (bestStars === 0)
   * 3. Bài đang 1★ cần ôn lại để nâng sao
   * 4. Bài chưa học tiếp theo thuộc các nhóm còn lại
   * 5. Nếu đã học hết: bài đang 2★ hoặc bài đầu tiên
   *
   * @param {Array<object>} allLessons
   * @returns {object|null}
   */
  getRecommendedNextLesson(allLessons = []) {
    if (!Array.isArray(allLessons) || allLessons.length === 0) {
      return null;
    }

    const getStars = (lesson) => {
      const entry = lesson?.id ? this._state.lessonProgress[lesson.id] : null;
      return entry ? (entry.bestStars || 0) : 0;
    };

    const unlearnedBreath = allLessons.find((l) => l && l.category === 'breath' && getStars(l) === 0);
    if (unlearnedBreath) return unlearnedBreath;

    const unlearnedAlphabet = allLessons.find((l) => l && l.category === 'alphabet' && getStars(l) === 0);
    if (unlearnedAlphabet) return unlearnedAlphabet;

    const oneStarReview = allLessons.find((l) => l && getStars(l) === 1);
    if (oneStarReview) return oneStarReview;

    const anyUnlearned = allLessons.find((l) => l && getStars(l) === 0);
    if (anyUnlearned) return anyUnlearned;

    const twoStarPolish = allLessons.find((l) => l && getStars(l) === 2);
    if (twoStarPolish) return twoStarPolish;

    return allLessons[0] || null;
  }

  resetProgress() {
    this._state = createDefaultState();
    try {
      this._storage.removeItem(this._storageKey);
    } catch {
      this._saveState();
    }
  }
}
