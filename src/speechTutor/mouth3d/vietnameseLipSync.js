/**
 * vietnameseLipSync.js
 * Bộ ánh xạ ngữ âm Tiếng Việt sang khẩu hình 3D 7 tham số giải phẫu
 * và bộ sinh timeline viseme theo âm tiết (onset + nucleus/diphthong + coda).
 */

export const POSE_KEYS = Object.freeze([
  'jawOpen',
  'lipRound',
  'lipStretch',
  'lipClose',
  'teethOnLip',
  'tongueTipUp',
  'tongueBackUp'
]);

export const NEUTRAL_POSE = Object.freeze({
  jawOpen: 0.08,
  lipRound: 0.12,
  lipStretch: 0.25,
  lipClose: 0.65,
  teethOnLip: 0,
  tongueTipUp: 0,
  tongueBackUp: 0
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

function makePose(overrides = {}) {
  return Object.freeze({
    jawOpen: clamp01(overrides.jawOpen ?? 0),
    lipRound: clamp01(overrides.lipRound ?? 0),
    lipStretch: clamp01(overrides.lipStretch ?? 0),
    lipClose: clamp01(overrides.lipClose ?? 0),
    teethOnLip: clamp01(overrides.teethOnLip ?? 0),
    tongueTipUp: clamp01(overrides.tongueTipUp ?? 0),
    tongueBackUp: clamp01(overrides.tongueBackUp ?? 0)
  });
}

/**
 * Chuẩn hóa pose 7 tham số: giới hạn tất cả về [0, 1] với giá trị mặc định an toàn.
 * @param {Record<string, number> | null | undefined} pose
 * @returns {Record<string, number>}
 */
export function normalizePose(pose) {
  if (!pose || typeof pose !== 'object') {
    return { ...NEUTRAL_POSE };
  }
  const hasKnownKey = POSE_KEYS.some((key) => Object.prototype.hasOwnProperty.call(pose, key));
  if (!hasKnownKey) {
    return { ...NEUTRAL_POSE };
  }
  const out = {};
  for (const key of POSE_KEYS) {
    const raw = Number(pose[key]);
    out[key] = Number.isFinite(raw) ? clamp01(raw) : 0;
  }
  return out;
}

/**
 * Nội suy mượt (smoothstep) hoặc tuyến tính giữa hai pose 7 tham số.
 * @param {Record<string, number>} poseA
 * @param {Record<string, number>} poseB
 * @param {number} t
 * @param {{ smooth?: boolean }} [options]
 * @returns {Record<string, number>}
 */
export function interpolatePose(poseA, poseB, t, { smooth = true } = {}) {
  const a = normalizePose(poseA);
  const b = normalizePose(poseB);
  const rawT = Number(t);
  const clampedT = Number.isFinite(rawT) ? clamp01(rawT) : 0;
  const u = smooth ? clampedT * clampedT * (3 - 2 * clampedT) : clampedT;

  const out = {};
  for (const key of POSE_KEYS) {
    out[key] = clamp01(a[key] + (b[key] - a[key]) * u);
  }
  return out;
}

/**
 * Loại bỏ 5 dấu thanh tiếng Việt (sắc, huyền, hỏi, ngã, nặng) nhưng giữ nguyên
 * bản sắc nguyên âm (ă, â, ê, ô, ơ, ư) và phụ âm đ.
 */
function stripVietnameseTones(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '')
    .normalize('NFC');
}

const PHONEME_POSES = Object.freeze({
  // Nguyên âm tiếng Việt
  a: makePose({ jawOpen: 0.85, lipRound: 0.14, lipStretch: 0.35, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.05 }),
  'ă': makePose({ jawOpen: 0.72, lipRound: 0.12, lipStretch: 0.42, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.08, tongueBackUp: 0.12 }),
  'â': makePose({ jawOpen: 0.50, lipRound: 0.22, lipStretch: 0.32, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.10, tongueBackUp: 0.28 }),
  o: makePose({ jawOpen: 0.58, lipRound: 0.82, lipStretch: 0.08, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.35 }),
  'ô': makePose({ jawOpen: 0.42, lipRound: 0.92, lipStretch: 0.05, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.48 }),
  'ơ': makePose({ jawOpen: 0.48, lipRound: 0.42, lipStretch: 0.28, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.30 }),
  u: makePose({ jawOpen: 0.22, lipRound: 0.98, lipStretch: 0.04, lipClose: 0.05, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.58 }),
  'ư': makePose({ jawOpen: 0.25, lipRound: 0.08, lipStretch: 0.68, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.55 }),
  e: makePose({ jawOpen: 0.52, lipRound: 0.08, lipStretch: 0.72, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.18, tongueBackUp: 0.10 }),
  'ê': makePose({ jawOpen: 0.35, lipRound: 0.06, lipStretch: 0.82, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.24, tongueBackUp: 0.12 }),
  i: makePose({ jawOpen: 0.16, lipRound: 0.04, lipStretch: 0.95, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.28, tongueBackUp: 0.10 }),
  y: makePose({ jawOpen: 0.16, lipRound: 0.04, lipStretch: 0.95, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.28, tongueBackUp: 0.10 }),

  // Phụ âm hai môi (bilabial)
  b: makePose({ jawOpen: 0.02, lipRound: 0.14, lipStretch: 0.22, lipClose: 0.98, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.0 }),
  p: makePose({ jawOpen: 0.02, lipRound: 0.14, lipStretch: 0.20, lipClose: 1.0, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.0 }),
  m: makePose({ jawOpen: 0.02, lipRound: 0.16, lipStretch: 0.24, lipClose: 0.96, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.0 }),

  // Phụ âm răng - môi (labiodental)
  v: makePose({ jawOpen: 0.16, lipRound: 0.08, lipStretch: 0.34, lipClose: 0.12, teethOnLip: 0.95, tongueTipUp: 0.05, tongueBackUp: 0.0 }),
  ph: makePose({ jawOpen: 0.16, lipRound: 0.08, lipStretch: 0.32, lipClose: 0.12, teethOnLip: 0.96, tongueTipUp: 0.05, tongueBackUp: 0.0 }),
  f: makePose({ jawOpen: 0.16, lipRound: 0.08, lipStretch: 0.32, lipClose: 0.12, teethOnLip: 0.95, tongueTipUp: 0.05, tongueBackUp: 0.0 }),

  // Phụ âm đầu lưỡi (alveolar / dental / retroflex)
  'đ': makePose({ jawOpen: 0.34, lipRound: 0.12, lipStretch: 0.36, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.95, tongueBackUp: 0.08 }),
  t: makePose({ jawOpen: 0.30, lipRound: 0.12, lipStretch: 0.38, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.92, tongueBackUp: 0.06 }),
  th: makePose({ jawOpen: 0.34, lipRound: 0.12, lipStretch: 0.36, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.90, tongueBackUp: 0.06 }),
  l: makePose({ jawOpen: 0.40, lipRound: 0.14, lipStretch: 0.32, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.94, tongueBackUp: 0.08 }),
  n: makePose({ jawOpen: 0.32, lipRound: 0.12, lipStretch: 0.36, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.90, tongueBackUp: 0.08 }),
  tr: makePose({ jawOpen: 0.36, lipRound: 0.24, lipStretch: 0.28, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.88, tongueBackUp: 0.12 }),
  r: makePose({ jawOpen: 0.36, lipRound: 0.24, lipStretch: 0.30, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.86, tongueBackUp: 0.12 }),
  d: makePose({ jawOpen: 0.30, lipRound: 0.10, lipStretch: 0.54, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.80, tongueBackUp: 0.10 }),
  gi: makePose({ jawOpen: 0.30, lipRound: 0.10, lipStretch: 0.56, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.80, tongueBackUp: 0.10 }),
  s: makePose({ jawOpen: 0.28, lipRound: 0.14, lipStretch: 0.60, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.80, tongueBackUp: 0.08 }),
  x: makePose({ jawOpen: 0.28, lipRound: 0.10, lipStretch: 0.64, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.78, tongueBackUp: 0.08 }),

  // Phụ âm cuống lưỡi / ngạc (velar / palatal)
  c: makePose({ jawOpen: 0.35, lipRound: 0.14, lipStretch: 0.34, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.90 }),
  k: makePose({ jawOpen: 0.35, lipRound: 0.14, lipStretch: 0.36, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.90 }),
  kh: makePose({ jawOpen: 0.38, lipRound: 0.16, lipStretch: 0.30, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.86 }),
  g: makePose({ jawOpen: 0.36, lipRound: 0.16, lipStretch: 0.32, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.88 }),
  gh: makePose({ jawOpen: 0.36, lipRound: 0.16, lipStretch: 0.32, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.88 }),
  ng: makePose({ jawOpen: 0.36, lipRound: 0.16, lipStretch: 0.32, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.92 }),
  ngh: makePose({ jawOpen: 0.36, lipRound: 0.16, lipStretch: 0.32, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.92 }),
  nh: makePose({ jawOpen: 0.34, lipRound: 0.12, lipStretch: 0.46, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.22, tongueBackUp: 0.82 }),
  ch: makePose({ jawOpen: 0.34, lipRound: 0.12, lipStretch: 0.44, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.22, tongueBackUp: 0.80 }),

  // Phụ âm tròn môi & thanh hầu
  qu: makePose({ jawOpen: 0.24, lipRound: 0.92, lipStretch: 0.06, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.62 }),
  q: makePose({ jawOpen: 0.24, lipRound: 0.92, lipStretch: 0.06, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.0, tongueBackUp: 0.62 }),
  h: makePose({ jawOpen: 0.48, lipRound: 0.16, lipStretch: 0.30, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.04, tongueBackUp: 0.10 })
});

const VISEME_TYPE_POSES = Object.freeze({
  OPEN_WIDE: PHONEME_POSES.a,
  OPEN_FLOW: makePose({ jawOpen: 0.48, lipRound: 0.32, lipStretch: 0.32, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.08, tongueBackUp: 0.28 }),
  ROUND_MEDIUM: PHONEME_POSES.o,
  ROUND_O: PHONEME_POSES.o,
  ROUND_SMALL: PHONEME_POSES.u,
  STRETCH_SMILE: PHONEME_POSES.i,
  SPREAD_SMILE: PHONEME_POSES.i,
  STRETCH_MEDIUM: PHONEME_POSES.e,
  LIP_CLOSED: PHONEME_POSES.b,
  LIP_TO_OPEN: makePose({ jawOpen: 0.44, lipRound: 0.14, lipStretch: 0.32, lipClose: 0.35, teethOnLip: 0, tongueTipUp: 0.05, tongueBackUp: 0.05 }),
  TEETH_LIP: PHONEME_POSES.v,
  TONGUE_TIP: PHONEME_POSES['đ'],
  TEETH_TO_ROUND: PHONEME_POSES['đ'],
  TONGUE_BACK: PHONEME_POSES.c,
  TONE_PITCH: makePose({ jawOpen: 0.46, lipRound: 0.22, lipStretch: 0.44, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.10, tongueBackUp: 0.10 }),
  SENTENCE_COMPOUND: makePose({ jawOpen: 0.42, lipRound: 0.22, lipStretch: 0.40, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.10, tongueBackUp: 0.10 }),
  CARTOON_CAT: makePose({ jawOpen: 0.54, lipRound: 0.26, lipStretch: 0.48, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.12, tongueBackUp: 0.10 }),
  CARTOON_BOUNCE: makePose({ jawOpen: 0.62, lipRound: 0.30, lipStretch: 0.42, lipClose: 0.0, teethOnLip: 0, tongueTipUp: 0.10, tongueBackUp: 0.10 }),
  REST: NEUTRAL_POSE,
  PAUSE: NEUTRAL_POSE,
  NEUTRAL: NEUTRAL_POSE
});

const LESSON_ID_TO_PHONEME = Object.freeze({
  phoneme_a: 'a',
  phoneme_aw: 'ă',
  phoneme_aa: 'â',
  phoneme_b: 'b',
  phoneme_c: 'c',
  phoneme_d: 'd',
  phoneme_dd: 'đ',
  phoneme_e: 'e',
  phoneme_ee: 'ê',
  phoneme_g: 'g',
  phoneme_h: 'h',
  phoneme_i: 'i',
  phoneme_k: 'k',
  phoneme_l: 'l',
  phoneme_m: 'm',
  phoneme_n: 'n',
  phoneme_o: 'o',
  phoneme_oo: 'ô',
  phoneme_ow: 'ơ',
  phoneme_p: 'p',
  phoneme_q: 'qu',
  phoneme_r: 'r',
  phoneme_s: 's',
  phoneme_t: 't',
  phoneme_u: 'u',
  phoneme_uw: 'ư',
  phoneme_v: 'v',
  phoneme_x: 'x',
  phoneme_y: 'y'
});

const VOWEL_SET = new Set(['a', 'ă', 'â', 'o', 'ô', 'ơ', 'u', 'ư', 'e', 'ê', 'i', 'y']);
const SHORT_VOWELS = new Set(['ă', 'â']);

const ONSETS = [
  'ngh', 'ng', 'nh', 'ch', 'tr', 'th', 'ph', 'kh', 'gh', 'gi', 'qu',
  'b', 'c', 'd', 'đ', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'q', 'r', 's', 't', 'v', 'x'
];

const CODAS = ['ng', 'nh', 'ch', 'm', 'p', 'n', 't', 'c', 'k'];

/**
 * Trả về pose 7 tham số chuẩn ngữ âm tiếng Việt cho 1 âm vị hoặc mã visemeType.
 * @param {string} token
 * @returns {Record<string, number>}
 */
export function getPoseForPhoneme(token) {
  if (token == null) return { ...NEUTRAL_POSE };
  const raw = String(token).trim();
  if (!raw) return { ...NEUTRAL_POSE };

  const upper = raw.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(VISEME_TYPE_POSES, upper)) {
    return { ...VISEME_TYPE_POSES[upper] };
  }

  const normalized = stripVietnameseTones(raw).toLowerCase().trim();
  if (Object.prototype.hasOwnProperty.call(PHONEME_POSES, normalized)) {
    return { ...PHONEME_POSES[normalized] };
  }

  // Tách token ghép như "B / P", "M-Ẹ", "Chữ A"
  const parts = normalized
    .replace(/\([^)]*\)/g, ' ')
    .split(/[\s/,.;:!?-]+/)
    .filter(Boolean);

  for (const part of parts) {
    if (Object.prototype.hasOwnProperty.call(PHONEME_POSES, part)) {
      return { ...PHONEME_POSES[part] };
    }
  }

  // Thử tách phần đầu là phụ âm ghép hoặc nguyên âm
  for (const onset of ONSETS) {
    if (normalized.startsWith(onset) && Object.prototype.hasOwnProperty.call(PHONEME_POSES, onset)) {
      return { ...PHONEME_POSES[onset] };
    }
  }
  for (const ch of normalized) {
    if (Object.prototype.hasOwnProperty.call(PHONEME_POSES, ch)) {
      return { ...PHONEME_POSES[ch] };
    }
  }

  return { ...NEUTRAL_POSE };
}

/**
 * Xác định tư thế khẩu hình chuẩn (rest pose) cho một bài học hoặc chuỗi âm vị.
 * @param {string | Record<string, any> | null | undefined} lesson
 * @returns {Record<string, number>}
 */
export function getRestPoseForLesson(lesson) {
  if (!lesson) return { ...NEUTRAL_POSE };
  if (typeof lesson === 'string') {
    return getPoseForPhoneme(lesson);
  }
  if (typeof lesson !== 'object') {
    return { ...NEUTRAL_POSE };
  }

  // 1. Ưu tiên phoneme trực tiếp nếu là đơn âm / cặp âm ngắn (vd: "V", "Đ", "U", "Ph", "B / P")
  const rawPhoneme = String(lesson.phoneme ?? '').trim();
  if (rawPhoneme) {
    const cleanedPhoneme = stripVietnameseTones(rawPhoneme)
      .replace(/\([^)]*\)/g, ' ')
      .toLowerCase()
      .trim();
    const parts = cleanedPhoneme.split(/[\s/,.;:!?-]+/).filter(Boolean);
    if (parts.length > 0 && parts.length <= 2) {
      if (Object.prototype.hasOwnProperty.call(PHONEME_POSES, parts[0])) {
        return { ...PHONEME_POSES[parts[0]] };
      }
    }
  }

  // 2. Tra theo id bài học chữ cái chuẩn
  const id = String(lesson.id ?? '').toLowerCase().trim();
  if (id && Object.prototype.hasOwnProperty.call(LESSON_ID_TO_PHONEME, id)) {
    const ph = LESSON_ID_TO_PHONEME[id];
    return { ...PHONEME_POSES[ph] };
  }

  // 3. Tra theo visemeType
  const visemeType = String(lesson.visemeType ?? '').trim().toUpperCase();
  if (visemeType && Object.prototype.hasOwnProperty.call(VISEME_TYPE_POSES, visemeType)) {
    return { ...VISEME_TYPE_POSES[visemeType] };
  }

  // 4. Fallback từ sampleWord hoặc title
  const fallbackText = String(lesson.sampleWord ?? lesson.title ?? '').trim();
  if (fallbackText) {
    return getPoseForPhoneme(fallbackText);
  }

  return { ...NEUTRAL_POSE };
}

/**
 * Tách một âm tiết tiếng Việt thành chuỗi âm vị: [onset?, ...vowelNucleus, coda?]
 * Hỗ trợ phụ âm ghép (ngh, ng, nh, ch, tr, th, ph, kh, gh, gi, qu),
 * nguyên âm đôi/ba (ia, ưa, ua, iê, ươ, uô, ao, oi, ai, uy, eo, au, ươi...),
 * và phụ âm cuối (m, p, n, t, c, ng, nh, ch).
 * @param {string} rawSyllable
 * @returns {Array<{ label: string, phoneme: string, kind: 'onset' | 'vowel' | 'coda', baseMs: number }>}
 */
function parseVietnameseSyllable(rawSyllable) {
  const clean = stripVietnameseTones(rawSyllable).toLowerCase().trim();
  if (!clean) return [];

  let rest = clean;
  let onset = '';

  for (const candidate of ONSETS) {
    if (rest.startsWith(candidate)) {
      onset = candidate;
      rest = rest.slice(candidate.length);
      break;
    }
  }

  // Trường hợp đặc biệt trong chính tả tiếng Việt: "gi" khi không có nguyên âm theo sau (vd: "gì", "gìn")
  if (onset === 'gi') {
    const hasFollowingVowel = Array.from(rest).some((ch) => VOWEL_SET.has(ch));
    if (!hasFollowingVowel) {
      rest = 'i' + rest;
    }
  }

  // Tách phụ âm cuối (coda) nếu vẫn còn nguyên âm ở phía trước
  let coda = '';
  const hasVowelInRest = Array.from(rest).some((ch) => VOWEL_SET.has(ch));
  if (hasVowelInRest) {
    for (const candidate of CODAS) {
      if (rest.length > candidate.length && rest.endsWith(candidate)) {
        const beforeCoda = rest.slice(0, rest.length - candidate.length);
        if (Array.from(beforeCoda).some((ch) => VOWEL_SET.has(ch))) {
          coda = candidate;
          rest = beforeCoda;
          break;
        }
      }
    }
  }

  // Thu thập chuỗi nguyên âm (đơn, đôi, ba), gộp các nguyên âm liên tiếp trùng nhau
  const vowels = [];
  for (const ch of rest) {
    if (VOWEL_SET.has(ch)) {
      if (vowels[vowels.length - 1] !== ch) {
        vowels.push(ch);
      }
    }
  }

  const segments = [];
  const isStandaloneConsonant = Boolean(onset) && vowels.length === 0 && !coda;

  if (onset) {
    segments.push({
      label: onset,
      phoneme: onset,
      kind: 'onset',
      baseMs: isStandaloneConsonant ? 260 : 95
    });
  }

  if (vowels.length === 1) {
    const v = vowels[0];
    segments.push({
      label: v,
      phoneme: v,
      kind: 'vowel',
      baseMs: SHORT_VOWELS.has(v) ? 145 : 190
    });
  } else if (vowels.length === 2) {
    for (const v of vowels) {
      segments.push({
        label: v,
        phoneme: v,
        kind: 'vowel',
        baseMs: 120
      });
    }
  } else if (vowels.length >= 3) {
    for (const v of vowels) {
      segments.push({
        label: v,
        phoneme: v,
        kind: 'vowel',
        baseMs: 90
      });
    }
  }

  if (coda) {
    segments.push({
      label: coda,
      phoneme: coda,
      kind: 'coda',
      baseMs: 85
    });
  }

  return segments;
}

function cleanTextForLipSync(text) {
  return String(text ?? '')
    .trim()
    .replace(/[\(\)\[\]\{\}"“”]/g, ' ')
    .replace(/\s*\/\s*/g, ', ')
    .replace(/(\p{L})-(\p{L})/gu, '$1$2')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();
}

/**
 * Chuyển văn bản tiếng Việt thành timeline các keyframe khẩu hình có timestamp chính xác.
 * @param {string} text
 * @param {{ rate?: number, lesson?: Record<string, any> | string | null }} [options]
 */
export function textToVisemeTimeline(text, { rate = 1.0, lesson = null } = {}) {
  const numRate = Number(rate);
  const safeRate = clamp(Number.isFinite(numRate) ? numRate : 1.0, 0.35, 1.8);
  const timeScale = 1 / safeRate;
  const restPose = lesson ? getRestPoseForLesson(lesson) : normalizePose(NEUTRAL_POSE);

  const fallbackRaw =
    lesson && typeof lesson === 'object'
      ? (lesson.sampleWord || lesson.phoneme || '')
      : (typeof lesson === 'string' ? lesson : '');

  const rawText = String(text ?? '').trim() || String(fallbackRaw).trim();
  const cleanText = cleanTextForLipSync(rawText);

  const frames = [];
  let cursorMs = 0;

  if (cleanText) {
    const tokenRegex = /([\p{L}]+)|([,.;!?—–])/gu;
    let match;
    while ((match = tokenRegex.exec(cleanText)) !== null) {
      const word = match[1];
      const punct = match[2];
      const charIndex = match.index;

      if (punct) {
        // Tránh 2 khung pause nối tiếp nhau hoặc pause ở ngay đầu câu
        if (frames.length > 0 && frames[frames.length - 1].label !== 'pause') {
          const basePauseMs = /[.!?]/.test(punct) ? 240 : 190;
          const durationMs = basePauseMs * timeScale;
          frames.push({
            startMs: cursorMs,
            endMs: cursorMs + durationMs,
            label: 'pause',
            syllable: '',
            phoneme: punct,
            pose: normalizePose(NEUTRAL_POSE),
            charIndex
          });
          cursorMs += durationMs;
        }
        continue;
      }

      if (word) {
        const segments = parseVietnameseSyllable(word);
        for (const seg of segments) {
          const durationMs = seg.baseMs * timeScale;
          frames.push({
            startMs: cursorMs,
            endMs: cursorMs + durationMs,
            label: seg.label,
            syllable: word,
            phoneme: seg.phoneme,
            pose: getPoseForPhoneme(seg.phoneme),
            charIndex
          });
          cursorMs += durationMs;
        }
      }
    }
  }

  // Bỏ pause thừa ở cuối nếu có
  while (frames.length > 1 && frames[frames.length - 1].label === 'pause') {
    const removed = frames.pop();
    cursorMs = removed.startMs;
  }

  // Fallback nếu chuỗi đầu vào không có chữ cái nào
  if (frames.length === 0) {
    const durationMs = 260 * timeScale;
    frames.push({
      startMs: 0,
      endMs: durationMs,
      label: 'rest',
      syllable: '',
      phoneme: '',
      pose: normalizePose(restPose),
      charIndex: 0
    });
    cursorMs = durationMs;
  }

  return {
    text: rawText,
    cleanText,
    rate: safeRate,
    totalDurationMs: cursorMs,
    frames,
    restPose
  };
}
