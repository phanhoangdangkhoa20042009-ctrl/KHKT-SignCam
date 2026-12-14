/**
 * VslProgressTracker — Hệ thống theo dõi tiến độ học Ngôn ngữ Ký hiệu Việt Nam (VSL),
 * tính sao khích lệ, XP nỗ lực, cấp độ, huy hiệu, chuỗi ngày học và ôn tập giãn cách (Spaced Repetition).
 */

export const VSL_PROGRESS_STORAGE_KEY = 'signcam_vsl_progress_v2';
export const VSL_EFFORT_XP = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

export const VSL_SR_INTERVAL_DAYS = Object.freeze({
  1: 1,
  2: 3,
  3: 7
});

export const VSL_LEVELS = Object.freeze([
  Object.freeze({ level: 1, title: 'Người Mới Khám Phá', minXp: 0, icon: 'explore', color: 'emerald' }),
  Object.freeze({ level: 2, title: 'Đôi Tay Linh Hoạt', minXp: 60, icon: 'back_hand', color: 'cyan' }),
  Object.freeze({ level: 3, title: 'Người Kể Chuyện Bằng Tay', minXp: 150, icon: 'sign_language', color: 'purple' }),
  Object.freeze({ level: 4, title: 'Nhịp Cầu Ký Hiệu', minXp: 280, icon: 'handshake', color: 'blue' }),
  Object.freeze({ level: 5, title: 'Chuyên Gia Thủ Ngữ', minXp: 450, icon: 'military_tech', color: 'amber' }),
  Object.freeze({ level: 6, title: 'Sứ Giả Thủ Ngữ', minXp: 700, icon: 'workspace_premium', color: 'rose' })
]);

export const VSL_BADGES = Object.freeze([
  Object.freeze({
    id: 'first_sign',
    title: 'Ký Hiệu Đầu Tiên',
    description: 'Hoàn thành bài ký hiệu VSL đầu tiên đạt từ 1 sao trở lên.',
    icon: 'front_hand'
  }),
  Object.freeze({
    id: 'streak_3',
    title: 'Bền Bỉ 3 Ngày',
    description: 'Duy trì luyện tập ký hiệu liên tiếp 3 ngày.',
    icon: 'local_fire_department'
  }),
  Object.freeze({
    id: 'five_signs',
    title: 'Ngũ Ký Hiệu Khởi Đầu',
    description: 'Thực hành đạt sao ít nhất 5 ký hiệu VSL khác nhau.',
    icon: 'auto_awesome'
  }),
  Object.freeze({
    id: 'master_hand',
    title: 'Bàn Tay Chuẩn Vàng',
    description: 'Đạt 3 sao (>= 85%) ở một bài ký hiệu VSL.',
    icon: 'emoji_events'
  }),
  Object.freeze({
    id: 'reviewer_hero',
    title: 'Chiến Binh Ôn Tập',
    description: 'Hoàn thành ôn tập giãn cách cho một ký hiệu đã đến hạn ôn.',
    icon: 'history_edu'
  }),
  Object.freeze({
    id: 'dual_learner',
    title: 'Học Viên Song Thức',
    description: 'Kết hợp luyện tập cả Ký hiệu VSL và Phát âm trong hành trình học.',
    icon: 'diversity_3'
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
    dueReviewsCompleted: 0,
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
    // Fallback an toàn khi localStorage bị chặn
  }
  return createInMemoryStorage();
}

function resolveNowMs(now) {
  if (now instanceof Date) {
    const t = now.getTime();
    return Number.isFinite(t) ? t : Date.now();
  }
  if (typeof now === 'number' && Number.isFinite(now)) {
    return now;
  }
  return Date.now();
}

function formatDateFromMs(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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
  return Math.floor(dateObj.getTime() / DAY_MS);
}

function clampAccuracy(accuracy) {
  const num = Number(accuracy);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export function resolveDifficultyRank(lesson) {
  if (!lesson || typeof lesson !== 'object') return 1;
  const raw = lesson.difficulty ?? lesson.level;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(1, Math.min(5, raw));
  }
  const norm = normalizeText(raw);
  if (!norm) return 1;
  if (norm.includes('nang cao') || norm.includes('kho') || norm.includes('hard') || norm.includes('advanced')) {
    return 3;
  }
  if (norm.includes('trung binh') || norm.includes('medium') || norm.includes('intermediate')) {
    return 2;
  }
  return 1;
}

export function calculateVslStars(accuracy) {
  const acc = clampAccuracy(accuracy);
  if (acc >= 85) return 3;
  if (acc >= 70) return 2;
  if (acc >= 50) return 1;
  return 0;
}

function resolveLevelForXp(totalXp) {
  const xp = Math.max(0, Number(totalXp) || 0);
  let currentIndex = 0;
  for (let i = 0; i < VSL_LEVELS.length; i += 1) {
    if (xp >= VSL_LEVELS[i].minXp) {
      currentIndex = i;
    }
  }
  const level = VSL_LEVELS[currentIndex];
  const nextLevel = VSL_LEVELS[currentIndex + 1] || null;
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
  const rank = resolveDifficultyRank(lesson);
  if (rank >= 3) return 45;
  if (rank === 2) return 30;
  return 20;
}

function calculateXpGained(stars, lesson) {
  if (stars <= 0) return VSL_EFFORT_XP;
  const baseXp = resolveBaseXp(lesson);
  if (stars === 1) return Math.max(10, Math.round(baseXp * 0.5));
  if (stars === 2) return Math.max(16, Math.round(baseXp * 0.8));
  return baseXp;
}

function getHapticCelebrationPattern(stars, hasNewBadges) {
  if (stars >= 3 && hasNewBadges) return [...HAPTIC_PATTERNS.STAR_3_BADGE];
  if (stars >= 3) return [...HAPTIC_PATTERNS.STAR_3];
  if (stars === 2) return [...HAPTIC_PATTERNS.STAR_2];
  if (stars === 1) return [...HAPTIC_PATTERNS.STAR_1];
  return [...HAPTIC_PATTERNS.EFFORT];
}

export class VslProgressTracker {
  constructor(options = {}) {
    this._storage = resolveStorage(options.storage);
    this._storageKey = options.storageKey || VSL_PROGRESS_STORAGE_KEY;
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
        dueReviewsCompleted: Math.max(0, Number(parsed.dueReviewsCompleted) || 0),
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

  _updateStreak(dateStr, nowMs) {
    const resolvedDate = parseUtcDayIndex(dateStr) !== null ? dateStr.trim() : formatDateFromMs(nowMs);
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
    }

    this._state.bestStreak = Math.max(this._state.bestStreak, this._state.streak);
    return resolvedDate;
  }

  _countStarredLessons() {
    let count = 0;
    for (const entry of Object.values(this._state.lessonProgress)) {
      if (entry && (entry.bestStars || 0) >= 1) {
        count += 1;
      }
    }
    return count;
  }

  _evaluateBadges({ stars, wasDueReview, isDualModal }) {
    const unlockedSet = new Set(this._state.unlockedBadgeIds);
    const newlyUnlocked = [];

    const unlockIf = (badgeId, condition) => {
      if (!condition || unlockedSet.has(badgeId)) return;
      const badge = VSL_BADGES.find((b) => b.id === badgeId);
      if (!badge) return;
      unlockedSet.add(badgeId);
      this._state.unlockedBadgeIds.push(badgeId);
      newlyUnlocked.push({ ...badge });
    };

    const starredCount = this._countStarredLessons();

    unlockIf('first_sign', stars >= 1 || starredCount >= 1);
    unlockIf('streak_3', this._state.streak >= 3);
    unlockIf('five_signs', starredCount >= 5);
    unlockIf('master_hand', stars >= 3);
    unlockIf('reviewer_hero', (wasDueReview && stars >= 1) || this._state.dueReviewsCompleted >= 1);
    unlockIf('dual_learner', Boolean(isDualModal));

    return newlyUnlocked;
  }

  unlockBadge(badgeId) {
    if (typeof badgeId !== 'string' || this._state.unlockedBadgeIds.includes(badgeId)) {
      return null;
    }
    const badge = VSL_BADGES.find((b) => b.id === badgeId);
    if (!badge) return null;
    this._state.unlockedBadgeIds.push(badgeId);
    this._saveState();
    return { ...badge };
  }

  markDualLearner() {
    return this.unlockBadge('dual_learner');
  }

  /**
   * Ghi nhận 1 lần thực hành ký hiệu VSL, cập nhật XP, Sao, Streak và lịch Spaced Repetition.
   *
   * @param {{ lesson?: object, accuracy?: number, attempts?: number, now?: number|Date, dateStr?: string, isDualModal?: boolean }} params
   */
  recordSignPractice({ lesson = {}, accuracy = 0, attempts = 1, now = Date.now(), dateStr, isDualModal = false } = {}) {
    const nowMs = resolveNowMs(now);
    const safeAccuracy = clampAccuracy(accuracy);
    const safeAttempts = Math.max(1, Math.floor(Number(attempts) || 1));
    const stars = calculateVslStars(safeAccuracy);
    const xpGained = calculateXpGained(stars, lesson);

    const resolvedDate = this._updateStreak(dateStr, nowMs);
    this._state.totalXp += xpGained;

    const lessonId = lesson?.id ? String(lesson.id) : null;
    let wasDueReview = false;
    let box = stars >= 1 ? stars : 1;
    let nextReviewAt = nowMs + (VSL_SR_INTERVAL_DAYS[box] || 1) * DAY_MS;

    if (lessonId) {
      const existing = this._state.lessonProgress[lessonId] || null;
      wasDueReview = Boolean(existing && typeof existing.nextReviewAt === 'number' && existing.nextReviewAt <= nowMs);
      if (wasDueReview && stars >= 1) {
        this._state.dueReviewsCompleted += 1;
      }

      const prevBestAccuracy = existing?.bestAccuracy || 0;
      const prevBestStars = existing?.bestStars || 0;
      const prevPracticeCount = existing?.practiceCount || 0;
      const prevAttemptsTotal = existing?.totalAttempts || 0;

      this._state.lessonProgress[lessonId] = {
        lessonId,
        title: lesson.title || existing?.title || '',
        category: lesson.category || existing?.category || 'general',
        difficulty: lesson.difficulty || lesson.level || existing?.difficulty || 'Cơ bản',
        bestAccuracy: Math.max(prevBestAccuracy, safeAccuracy),
        bestStars: Math.max(prevBestStars, stars),
        lastAccuracy: safeAccuracy,
        lastStars: stars,
        box,
        nextReviewAt,
        practiceCount: prevPracticeCount + 1,
        totalAttempts: prevAttemptsTotal + safeAttempts,
        lastPracticedAt: nowMs,
        lastPracticedDate: resolvedDate
      };
    }

    const newlyUnlockedBadges = this._evaluateBadges({ stars, wasDueReview, isDualModal });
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
      hapticCelebrationPattern,
      nextReviewAt,
      box
    };
  }

  /**
   * Trả về danh sách các bài đã học đến hạn ôn tập giãn cách,
   * ưu tiên bài có số sao thấp hơn trước, sau đó quá hạn lâu nhất trước.
   */
  getDueReviewLessons(allLessons = [], now = Date.now()) {
    if (!Array.isArray(allLessons) || allLessons.length === 0) {
      return [];
    }
    const nowMs = resolveNowMs(now);
    const dueEntries = [];

    for (const lesson of allLessons) {
      if (!lesson || !lesson.id) continue;
      const entry = this._state.lessonProgress[lesson.id];
      if (!entry || typeof entry.nextReviewAt !== 'number') continue;
      if (entry.nextReviewAt <= nowMs) {
        dueEntries.push({ lesson, entry });
      }
    }

    dueEntries.sort((a, b) => {
      const aStars = a.entry.lastStars ?? a.entry.bestStars ?? 0;
      const bStars = b.entry.lastStars ?? b.entry.bestStars ?? 0;
      if (aStars !== bStars) return aStars - bStars;
      if (a.entry.bestStars !== b.entry.bestStars) return (a.entry.bestStars || 0) - (b.entry.bestStars || 0);
      return a.entry.nextReviewAt - b.entry.nextReviewAt;
    });

    return dueEntries.map((item) => item.lesson);
  }

  /**
   * Gợi ý bài học tiếp theo:
   * 1. Ưu tiên bài đã học đến hạn ôn tập (Spaced Repetition).
   * 2. Sau đó chọn bài chưa học theo độ khó tăng dần.
   * 3. Nếu đã học hết, ưu tiên bài có sao thấp nhất để nâng sao.
   */
  getRecommendedNextLesson(allLessons = [], now = Date.now()) {
    if (!Array.isArray(allLessons) || allLessons.length === 0) {
      return null;
    }

    const due = this.getDueReviewLessons(allLessons, now);
    if (due.length > 0) {
      return due[0];
    }

    const unlearned = allLessons
      .map((lesson, idx) => ({ lesson, idx, entry: lesson?.id ? this._state.lessonProgress[lesson.id] : null }))
      .filter((item) => item.lesson && (!item.entry || (item.entry.bestStars || 0) === 0));

    if (unlearned.length > 0) {
      unlearned.sort((a, b) => {
        const aUntouched = a.entry ? 1 : 0;
        const bUntouched = b.entry ? 1 : 0;
        if (aUntouched !== bUntouched) return aUntouched - bUntouched;
        const diffA = resolveDifficultyRank(a.lesson);
        const diffB = resolveDifficultyRank(b.lesson);
        if (diffA !== diffB) return diffA - diffB;
        return a.idx - b.idx;
      });
      return unlearned[0].lesson;
    }

    const polishCandidates = allLessons
      .map((lesson, idx) => ({
        lesson,
        idx,
        stars: lesson?.id ? (this._state.lessonProgress[lesson.id]?.bestStars || 0) : 0
      }))
      .filter((item) => item.lesson);

    polishCandidates.sort((a, b) => {
      if (a.stars !== b.stars) return a.stars - b.stars;
      return a.idx - b.idx;
    });

    return polishCandidates[0]?.lesson || allLessons[0] || null;
  }

  /**
   * Trả về tổng quan tiến độ học VSL (bản sao an toàn).
   */
  getSummary(now = Date.now()) {
    const nowMs = resolveNowMs(now);
    const { level, nextLevelXp, levelProgressPercent } = resolveLevelForXp(this._state.totalXp);
    const unlockedSet = new Set(this._state.unlockedBadgeIds);

    const badges = VSL_BADGES.filter((b) => unlockedSet.has(b.id)).map((b) => ({ ...b }));
    const lockedBadges = VSL_BADGES.filter((b) => !unlockedSet.has(b.id)).map((b) => ({ ...b }));

    let masteredCount = 0;
    let practicedCount = 0;
    let dueReviewCount = 0;
    const lessonProgress = {};

    for (const [id, entry] of Object.entries(this._state.lessonProgress)) {
      if (!entry) continue;
      lessonProgress[id] = { ...entry };
      if ((entry.practiceCount || 0) >= 1) practicedCount += 1;
      if ((entry.bestStars || 0) >= 3) masteredCount += 1;
      if (typeof entry.nextReviewAt === 'number' && entry.nextReviewAt <= nowMs) {
        dueReviewCount += 1;
      }
    }

    return {
      totalXp: this._state.totalXp,
      level,
      nextLevelXp,
      levelProgressPercent,
      streak: this._state.streak,
      bestStreak: this._state.bestStreak,
      lastPracticeDate: this._state.lastPracticeDate,
      masteredCount,
      practicedCount,
      badges,
      unlockedBadges: badges,
      lockedBadges,
      dueReviewCount,
      lessonProgress
    };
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
