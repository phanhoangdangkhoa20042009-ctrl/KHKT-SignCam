/**
 * UnifiedDailyGoal & Dual-Modal Matcher (Cầu nối Song Thức Sign ↔ Speech)
 * - Hợp nhất mục tiêu học mỗi ngày (3 bài/ngày) từ cả 2 nguồn: Ký hiệu VSL ('sign') và Luyện Phát Âm ('speech').
 * - Ghép đôi thông minh không dấu Tiếng Việt giữa bài Ký hiệu VSL và bài Luyện Phát Âm tương ứng nhất.
 */

export const DAILY_GOAL_STORAGE_KEY = 'signcam_unified_daily_goal_v1';
export const DEFAULT_DAILY_TARGET = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const VALID_SOURCES = new Set(['sign', 'speech']);

const STOP_WORDS = new Set([
  'tu',
  'don',
  'cau',
  'bai',
  'hoc',
  'chu',
  'de',
  'va',
  'cua',
  'voi',
  'cho',
  'la',
  'o',
  'co',
  'mot',
  'cac',
  'nhung',
  'trong',
  'khi',
  'luyen',
  'tap',
  'ky',
  'hieu'
]);

const SEMANTIC_BRIDGES = Object.freeze([
  {
    vslTerms: ['xin chao', 'chao hoi', 'chao ban', 'tam biet', 'ten la gi', 'tu gioi thieu'],
    speechTerms: ['xin chao', 'gioi thieu', 'ten la', 'chao moi nguoi']
  },
  {
    vslTerms: ['cam on', 'xin loi', 'lich su', 'phep lich su'],
    speechTerms: ['cam on', 'xin loi', 'da vang']
  },
  {
    vslTerms: ['an com', 'doi bung', 'am thuc', 'mon an', 'do an', 'com', 'pho', 'bun', 'banh', 'an vat', 'gia vi'],
    speechTerms: ['an com', 'phan com', 'do an', 'ly nuoc', 'ba me an com']
  },
  {
    vslTerms: ['uong nuoc', 'can nuoc', 'khat nuoc', 'nuoc'],
    speechTerms: ['uong nuoc', 'ly nuoc', 'nuoc']
  },
  {
    vslTerms: ['bac si', 'kham benh', 'benh vien', 'di benh vien', 'suc khoe', 'uong thuoc', 'dau'],
    speechTerms: ['bac si', 'kham benh', 'dau o day', 'benh vien']
  },
  {
    vslTerms: ['giup do', 'can giup do', 'cuu toi', 'sos', 'khan cap'],
    speechTerms: ['giup toi', 'cau cuu', 'khan cap', 'giup do']
  },
  {
    vslTerms: ['truong hoc', 'di hoc', 'hoc tap', 'mon hoc', 'do dung hoc tap', 'co giao', 'thay giao'],
    speechTerms: ['hoi bai', 'o truong', 'thua co']
  },
  {
    vslTerms: ['gia dinh', 'bo', 'cha', 'me', 'ho hang', 'ba me'],
    speechTerms: ['gia dinh', 'ba me', 'me', 'ba oi', 'me oi']
  },
  {
    vslTerms: ['o dau', 'di dau', 'giao thong', 'dia diem', 'xe buyt', 'hoi duong', 've sinh'],
    speechTerms: ['o dau', 'xe buyt', 'hoi duong', 'nha ve sinh']
  },
  {
    vslTerms: ['dong vat', 'con vat', 'meo', 'cho', 'ga'],
    speechTerms: ['con vat', 'meo', 'cho', 'ga']
  },
  {
    vslTerms: ['rat vui', 'yeu thuong', 'toi yeu ban', 'cam xuc'],
    speechTerms: ['rat vui', 'con vui lam', 'yeu thuong']
  }
]);

export function normalizeVietnamese(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  const norm = normalizeVietnamese(text);
  if (!norm) return [];
  return norm.split(' ').filter((tok) => tok.length > 0 && !STOP_WORDS.has(tok));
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
    // Fallback an toàn
  }
  return createInMemoryStorage();
}

function formatTodayDateStr(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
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
  return Math.floor(dateObj.getTime() / DAY_MS);
}

function createDefaultGoalState(target) {
  return {
    version: 1,
    target,
    days: {},
    goalReachedDates: []
  };
}

function computeStreakDays(goalReachedDates, referenceDateStr) {
  const validIndices = [...new Set(
    (Array.isArray(goalReachedDates) ? goalReachedDates : [])
      .map(parseUtcDayIndex)
      .filter((idx) => idx !== null)
  )].sort((a, b) => a - b);

  if (validIndices.length === 0) return 0;

  const refIdx = parseUtcDayIndex(referenceDateStr);
  const latestIdx = validIndices[validIndices.length - 1];

  if (refIdx !== null && refIdx - latestIdx > 1) {
    return 0;
  }

  let anchorIdx = latestIdx;
  if (refIdx !== null) {
    const upToRef = validIndices.filter((idx) => idx <= refIdx);
    if (upToRef.length === 0) return 0;
    const latestUpToRef = upToRef[upToRef.length - 1];
    if (refIdx - latestUpToRef > 1) return 0;
    anchorIdx = latestUpToRef;
  }

  const idxSet = new Set(validIndices);
  let streak = 0;
  let cursor = anchorIdx;
  while (idxSet.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

export class UnifiedDailyGoal {
  constructor(options = {}) {
    this._storage = resolveStorage(options.storage);
    this._storageKey = options.storageKey || DAILY_GOAL_STORAGE_KEY;
    const rawTarget = Number(options.target);
    const initialTarget = Number.isFinite(rawTarget) && rawTarget >= 1 ? Math.floor(rawTarget) : DEFAULT_DAILY_TARGET;
    this._state = this._loadState(initialTarget);
  }

  _loadState(fallbackTarget) {
    try {
      const raw = this._storage.getItem(this._storageKey);
      if (!raw) return createDefaultGoalState(fallbackTarget);
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createDefaultGoalState(fallbackTarget);

      const target =
        Number.isFinite(Number(parsed.target)) && Number(parsed.target) >= 1
          ? Math.floor(Number(parsed.target))
          : fallbackTarget;

      const days = {};
      if (parsed.days && typeof parsed.days === 'object' && !Array.isArray(parsed.days)) {
        for (const [dateKey, record] of Object.entries(parsed.days)) {
          if (!record || typeof record !== 'object') continue;
          days[dateKey] = {
            sign: Array.isArray(record.sign) ? [...new Set(record.sign.filter((x) => typeof x === 'string'))] : [],
            speech: Array.isArray(record.speech) ? [...new Set(record.speech.filter((x) => typeof x === 'string'))] : []
          };
        }
      }

      const goalReachedDates = Array.isArray(parsed.goalReachedDates)
        ? [...new Set(parsed.goalReachedDates.filter((d) => parseUtcDayIndex(d) !== null))]
        : [];

      return { version: 1, target, days, goalReachedDates };
    } catch {
      return createDefaultGoalState(fallbackTarget);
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

  _resolveDate(dateStr) {
    return parseUtcDayIndex(dateStr) !== null ? dateStr.trim() : formatTodayDateStr();
  }

  setTarget(newTarget) {
    const parsed = Number(newTarget);
    if (!Number.isFinite(parsed) || parsed < 1) return this._state.target;
    this._state.target = Math.floor(parsed);
    this._saveState();
    return this._state.target;
  }

  /**
   * Ghi nhận hoàn thành 1 bài học từ nguồn 'sign' hoặc 'speech' trong ngày, tự động chống đếm trùng.
   *
   * @param {{ source: 'sign'|'speech', lessonId: string, dateStr?: string }} params
   */
  recordCompletion({ source, lessonId, dateStr } = {}) {
    const resolvedDate = this._resolveDate(dateStr);
    const normalizedSource = typeof source === 'string' ? source.trim().toLowerCase() : '';
    const cleanLessonId = lessonId ? String(lessonId).trim() : '';

    if (!VALID_SOURCES.has(normalizedSource) || !cleanLessonId) {
      return {
        ...this.getStatus(resolvedDate),
        recorded: false
      };
    }

    if (!this._state.days[resolvedDate]) {
      this._state.days[resolvedDate] = { sign: [], speech: [] };
    }

    const dayRecord = this._state.days[resolvedDate];
    let recorded = false;
    if (!dayRecord[normalizedSource].includes(cleanLessonId)) {
      dayRecord[normalizedSource].push(cleanLessonId);
      recorded = true;
    }

    const completedToday = dayRecord.sign.length + dayRecord.speech.length;
    if (completedToday >= this._state.target && !this._state.goalReachedDates.includes(resolvedDate)) {
      this._state.goalReachedDates.push(resolvedDate);
    }

    this._saveState();

    return {
      ...this.getStatus(resolvedDate),
      recorded
    };
  }

  getStatus(dateStr) {
    const resolvedDate = this._resolveDate(dateStr);
    const dayRecord = this._state.days[resolvedDate] || { sign: [], speech: [] };
    const signCountToday = dayRecord.sign.length;
    const speechCountToday = dayRecord.speech.length;
    const completedToday = signCountToday + speechCountToday;
    const target = this._state.target;
    const isGoalReached = completedToday >= target;
    const isDualModalToday = signCountToday > 0 && speechCountToday > 0;
    const streakDays = computeStreakDays(this._state.goalReachedDates, resolvedDate);

    return {
      dateStr: resolvedDate,
      completedToday,
      target,
      progressPercent: Math.min(100, Math.round((completedToday / target) * 100)),
      isGoalReached,
      signCountToday,
      speechCountToday,
      isDualModalToday,
      streakDays
    };
  }

  reset() {
    this._state = createDefaultGoalState(this._state.target);
    try {
      this._storage.removeItem(this._storageKey);
    } catch {
      this._saveState();
    }
  }
}

function extractExactVietnameseLetter(lesson) {
  if (!lesson || typeof lesson !== 'object') return null;
  const title = String(lesson.title || lesson.glossVi || '').trim();
  const signKey = String(lesson.signKey || '').trim().toLowerCase();

  const titleMatch = /^chữ\s+([a-zàáạảãâầấậẩẫăằắặẳẵđèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹ]{1,2})(?=\s|$|[()\/,\-–—:])/iu.exec(title);
  if (titleMatch) {
    return titleMatch[1].toUpperCase();
  }
  const asciiTitleMatch = /^chu\s+([a-z]{1,2})(?=\s|$|[()\/,\-–—:])/i.exec(normalizeVietnamese(title));
  if (asciiTitleMatch) {
    return asciiTitleMatch[1].toUpperCase();
  }
  const keyMatch = /^letter_([a-z]{1,2})$/.exec(signKey);
  if (keyMatch) {
    return keyMatch[1].toUpperCase();
  }
  return null;
}

function extractSpeechLetter(speechLesson) {
  if (!speechLesson || typeof speechLesson !== 'object') return null;
  if (speechLesson.category !== 'alphabet') return null;
  const phoneme = String(speechLesson.phoneme || '').trim();
  if (phoneme.length >= 1 && phoneme.length <= 2) {
    return phoneme.toUpperCase();
  }
  return extractExactVietnameseLetter(speechLesson);
}

function computeSemanticBridgeScore(sourceTextNorm, targetTextNorm, direction) {
  let bonus = 0;
  for (const bridge of SEMANTIC_BRIDGES) {
    const srcTerms = direction === 'vslToSpeech' ? bridge.vslTerms : bridge.speechTerms;
    const dstTerms = direction === 'vslToSpeech' ? bridge.speechTerms : bridge.vslTerms;
    const srcHit = srcTerms.some((term) => sourceTextNorm.includes(term));
    if (!srcHit) continue;
    const dstHits = dstTerms.filter((term) => targetTextNorm.includes(term)).length;
    if (dstHits > 0) {
      bonus = Math.max(bonus, 35 + dstHits * 10);
    }
  }
  return bonus;
}

function scorePhraseMatch(queryNorm, candidateFields, queryTokens) {
  let score = 0;
  const { primary, secondary, tertiary } = candidateFields;

  if (queryNorm && primary) {
    if (primary === queryNorm) score += 120;
    else if (primary.includes(queryNorm)) score += 85;
    else if (queryNorm.includes(primary) && primary.length >= 3) score += 70;
  }

  if (queryNorm && secondary) {
    if (secondary === queryNorm) score += 100;
    else if (secondary.includes(queryNorm)) score += 65;
  }

  if (queryNorm && tertiary) {
    if (tertiary === queryNorm) score += 90;
    else if (tertiary.includes(queryNorm)) score += 55;
  }

  if (queryTokens.length > 0) {
    const combinedTokens = new Set([
      ...tokenize(primary),
      ...tokenize(secondary),
      ...tokenize(tertiary)
    ]);
    let matchedCount = 0;
    for (const tok of queryTokens) {
      if (combinedTokens.has(tok)) matchedCount += 1;
    }
    if (matchedCount > 0) {
      score += matchedCount * 22 + Math.round((matchedCount / queryTokens.length) * 20);
    }
  }

  return score;
}

/**
 * Tìm bài học Luyện Phát Âm (SpeechTutor) tương ứng nhất cho 1 ký hiệu VSL.
 * Không bao giờ ném lỗi; fallback về bài `daily_survival` đầu tiên hoặc bài đầu danh sách.
 */
export function findMatchingSpeechLesson(vslLesson, speechLessons) {
  if (!Array.isArray(speechLessons) || speechLessons.length === 0) {
    return null;
  }

  const validSpeech = speechLessons.filter((item) => item && typeof item === 'object');
  if (validSpeech.length === 0) return null;

  const survivalFallback =
    validSpeech.find((l) => l.category === 'daily_survival') || validSpeech[0];

  if (!vslLesson || typeof vslLesson !== 'object') {
    return survivalFallback;
  }

  // 1. Ưu tiên khớp chính xác chữ cái nếu VSL là ký hiệu Bảng Chữ Cái (VD: "Chữ A", "letter_a")
  const vslLetter = extractExactVietnameseLetter(vslLesson);
  if (vslLetter) {
    const exactAlpha = validSpeech.find(
      (s) => s.category === 'alphabet' && String(s.phoneme || '').trim().toUpperCase() === vslLetter
    );
    if (exactAlpha) return exactAlpha;

    const normLetter = normalizeVietnamese(vslLetter);
    const normAlpha = validSpeech.find(
      (s) => s.category === 'alphabet' && normalizeVietnamese(s.phoneme) === normLetter
    );
    if (normAlpha) return normAlpha;
  }

  const rawTitle = String(vslLesson.title || vslLesson.glossVi || '');
  const titleSegments = rawTitle
    .split(/[\/()\-–—,|]/)
    .map((seg) => normalizeVietnamese(seg))
    .filter((seg) => seg.length >= 2);

  const vslTitleNorm = normalizeVietnamese(rawTitle);
  const vslCategoryNorm = normalizeVietnamese(vslLesson.category || '');
  const vslFullNorm = `${vslTitleNorm} ${vslCategoryNorm} ${normalizeVietnamese(vslLesson.glossEn || '')}`.trim();
  const vslTokens = tokenize(`${vslTitleNorm} ${vslCategoryNorm}`);

  let bestLesson = null;
  let bestScore = 0;

  for (const speech of validSpeech) {
    const sampleNorm = normalizeVietnamese(speech.sampleWord || '');
    const titleNorm = normalizeVietnamese(speech.title || '');
    const phonemeNorm = normalizeVietnamese(speech.phoneme || '');
    const speechFullNorm = `${sampleNorm} ${titleNorm} ${phonemeNorm}`.trim();

    let score = scorePhraseMatch(
      vslTitleNorm,
      { primary: sampleNorm, secondary: phonemeNorm, tertiary: titleNorm },
      vslTokens
    );

    // Thử khớp từng vế của tiêu đề ghép (VD: "Ăn cơm / Đói bụng")
    for (const seg of titleSegments) {
      if (seg === vslTitleNorm) continue;
      const segScore = scorePhraseMatch(
        seg,
        { primary: sampleNorm, secondary: phonemeNorm, tertiary: titleNorm },
        tokenize(seg)
      );
      if (segScore > score) score = segScore;
    }

    score += computeSemanticBridgeScore(vslFullNorm, speechFullNorm, 'vslToSpeech');

    // Ưu tiên bài từ/câu đời sống hơn bài chữ cái khi ký hiệu VSL là từ/cụm từ giao tiếp
    if (score > 0 && !vslLetter) {
      if (speech.category === 'words' || speech.category === 'daily_survival' || speech.category === 'sentences') {
        score += 12;
      } else if (speech.category === 'alphabet') {
        score -= 10;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestLesson = speech;
    }
  }

  return bestScore > 0 && bestLesson ? bestLesson : survivalFallback;
}

/**
 * Tìm ký hiệu VSL tương ứng nhất cho 1 bài Luyện Phát Âm (SpeechTutor).
 * Không bao giờ ném lỗi; fallback về bài VSL đầu tiên nếu không có điểm khớp.
 */
export function findMatchingVslLesson(speechLesson, vslLessons) {
  if (!Array.isArray(vslLessons) || vslLessons.length === 0) {
    return null;
  }

  const validVsl = vslLessons.filter((item) => item && typeof item === 'object');
  if (validVsl.length === 0) return null;

  if (!speechLesson || typeof speechLesson !== 'object') {
    return validVsl[0];
  }

  // 1. Khớp trực tiếp chữ cái nếu là bài alphabet
  const speechLetter = extractSpeechLetter(speechLesson);
  if (speechLetter) {
    const exactVslLetter = validVsl.find((v) => extractExactVietnameseLetter(v) === speechLetter);
    if (exactVslLetter) return exactVslLetter;

    const normSpeechLetter = normalizeVietnamese(speechLetter);
    const normVslLetter = validVsl.find((v) => {
      const vl = extractExactVietnameseLetter(v);
      return vl && normalizeVietnamese(vl) === normSpeechLetter;
    });
    if (normVslLetter) return normVslLetter;
  }

  const sampleNorm = normalizeVietnamese(speechLesson.sampleWord || '');
  const titleNorm = normalizeVietnamese(speechLesson.title || '');
  const phonemeNorm = normalizeVietnamese(speechLesson.phoneme || '');
  const speechFullNorm = `${sampleNorm} ${titleNorm} ${phonemeNorm}`.trim();
  const speechTokens = tokenize(speechFullNorm);

  let bestLesson = null;
  let bestScore = 0;

  for (const vsl of validVsl) {
    const vslTitleNorm = normalizeVietnamese(vsl.title || vsl.glossVi || '');
    const vslCategoryNorm = normalizeVietnamese(vsl.category || '');
    const vslDescNorm = normalizeVietnamese(vsl.description || '');
    const vslFullNorm = `${vslTitleNorm} ${vslCategoryNorm} ${vslDescNorm}`.trim();

    let score = 0;

    // Ưu tiên so khớp cụm tiêu đề VSL nằm trong câu/từ mẫu Speech
    if (vslTitleNorm.length >= 2) {
      if (sampleNorm === vslTitleNorm || phonemeNorm === vslTitleNorm) {
        score += 120;
      } else if (sampleNorm.startsWith(vslTitleNorm) || phonemeNorm.startsWith(vslTitleNorm) || titleNorm.startsWith(vslTitleNorm)) {
        score += 105;
      } else if (sampleNorm.includes(vslTitleNorm) || phonemeNorm.includes(vslTitleNorm) || titleNorm.includes(vslTitleNorm)) {
        score += 90;
      }
    }

    const vslSegments = String(vsl.title || vsl.glossVi || '')
      .split(/[\/()\-–—,|]/)
      .map((s) => normalizeVietnamese(s))
      .filter((s) => s.length >= 2);

    for (const seg of vslSegments) {
      if (sampleNorm.includes(seg) || phonemeNorm.includes(seg) || titleNorm.includes(seg)) {
        score = Math.max(score, 85);
      }
    }

    score += scorePhraseMatch(
      sampleNorm || titleNorm,
      { primary: vslTitleNorm, secondary: vslCategoryNorm, tertiary: vslDescNorm },
      speechTokens
    );

    score += computeSemanticBridgeScore(speechFullNorm, vslFullNorm, 'speechToVsl');

    if (score > bestScore) {
      bestScore = score;
      bestLesson = vsl;
    }
  }

  return bestScore > 0 && bestLesson ? bestLesson : validVsl[0];
}
