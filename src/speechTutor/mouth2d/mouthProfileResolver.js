/**
 * Chức năng duy nhất: Phân giải đối tượng bài học hoặc mã visemeType thành hồ sơ giải phẫu khẩu hình và tín hiệu cảm giác chuẩn ngữ âm Tiếng Việt.
 * Đầu vào: Chuỗi mã visemeType, đối tượng bài học (lesson object có id, phoneme, title, visemeType, vibrationNote) hoặc null/undefined.
 * Đầu ra: Đối tượng MouthProfile chuẩn hóa (visemeType, variant, phoneme, phonemeBadge, articulationNote, toneKind, hasVibration, hasAirflow, isNasal, isCartoon, ariaLabel).
 * Phụ thuộc: Không có (module thuần túy, không phụ thuộc DOM hay module ngoài).
 */

export const SUPPORTED_VISEME_TYPES = new Set([
  'OPEN_WIDE',
  'OPEN_FLOW',
  'ROUND_O',
  'SPREAD_SMILE',
  'LIP_CLOSED',
  'LIP_TO_OPEN',
  'TEETH_TO_ROUND',
  'TONE_PITCH',
  'SENTENCE_COMPOUND',
  'CARTOON_CAT',
  'CARTOON_BOUNCE'
]);

function normalizeUpper(value) {
  return String(value ?? '').trim().toUpperCase();
}

function extractPrimaryToken(phonemeStr) {
  const cleaned = normalizeUpper(phonemeStr)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—!?.~]+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/[\s/,]+/).filter(Boolean);
  return parts[0] || '';
}

function hasAnyToken(phonemeStr, tokens) {
  const cleaned = normalizeUpper(phonemeStr)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—!?.~]+/g, ' ')
    .trim();
  if (!cleaned) return false;
  const parts = cleaned.split(/[\s/,]+/).filter(Boolean);
  return parts.some((p) => tokens.includes(p));
}

function inferSensoryCues(lesson, visemeType, variant) {
  const id = String(lesson?.id || '').toLowerCase();
  const phoneme = normalizeUpper(lesson?.phoneme || '');
  const note = String(lesson?.vibrationNote || '').toLowerCase();
  const primary = extractPrimaryToken(phoneme);

  // Explicit voiceless / breath-only cases
  const isBreathAirOnly =
    id === 'breath_feather_blow' ||
    id === 'breath_candle_puff' ||
    variant === 'round_blow';

  if (isBreathAirOnly) {
    return { hasVibration: false, hasAirflow: true, isNasal: false };
  }

  if (id === 'breath_lip_trill' || variant === 'lip_trill') {
    return { hasVibration: true, hasAirflow: true, isNasal: false };
  }

  if (id === 'breath_throat_hum' || primary === 'M' || primary === 'N' || id === 'pair_l_n') {
    return { hasVibration: true, hasAirflow: false, isNasal: true };
  }

  if (variant === 'labiodental_ph') {
    return { hasVibration: false, hasAirflow: true, isNasal: false };
  }

  if (variant === 'labiodental_v') {
    return { hasVibration: true, hasAirflow: true, isNasal: false };
  }

  // Minimal pairs that explicitly contrast voiced & airflow
  if (id === 'pair_b_p') {
    return { hasVibration: true, hasAirflow: true, isNasal: false };
  }
  if (id === 'pair_t_th' || id === 'pair_c_kh' || id === 'pair_s_x') {
    return { hasVibration: false, hasAirflow: true, isNasal: false };
  }

  // Voiceless single phonemes
  const voicelessAirflow = new Set(['P', 'PH', 'TH', 'KH', 'H', 'S', 'X', 'T', 'C', 'K', 'TR', 'CH']);
  const strongAirflow = new Set(['P', 'PH', 'TH', 'KH', 'H', 'S', 'X', 'PHÙ']);

  if (primary && voicelessAirflow.has(primary)) {
    return {
      hasVibration: false,
      hasAirflow: true,
      isNasal: false
    };
  }

  if (visemeType === 'LIP_TO_OPEN') {
    return { hasVibration: true, hasAirflow: true, isNasal: false };
  }

  const mentionsAirflow =
    strongAirflow.has(primary) ||
    note.includes('bật hơi') ||
    note.includes('luồng gió') ||
    note.includes('thổi') ||
    note.includes('vô thanh');

  const mentionsVoicelessOnly =
    note.includes('không rung') && !note.includes('rung rõ') && !note.includes('rung mạnh');

  return {
    hasVibration: !mentionsVoicelessOnly,
    hasAirflow: mentionsAirflow,
    isNasal: note.includes('mũi')
  };
}

function resolveToneKind(lesson) {
  const id = String(lesson?.id || '').toLowerCase();
  const title = String(lesson?.title || '').toLowerCase();
  const phoneme = String(lesson?.phoneme || '').toLowerCase();
  const combined = `${id} ${title} ${phoneme}`;

  if (combined.includes('nang') || combined.includes('nặng') || combined.includes('mạ')) {
    return 'nang';
  }
  if (combined.includes('hoi') || combined.includes('ngã') || combined.includes('nga') || combined.includes('hỏi')) {
    return 'hoi_nga';
  }
  if (combined.includes('sac') || combined.includes('sắc') || combined.includes('huyền') || combined.includes('huyen')) {
    return 'sac_huyen';
  }
  return 'all';
}

/**
 * Phân giải bài học (lesson object) hoặc mã visemeType thành hồ sơ giải phẫu khẩu hình chuẩn ngữ âm Tiếng Việt.
 * @param {string | Record<string, any> | null | undefined} input
 */
export function resolveMouthProfile(input) {
  const isLessonObj = Boolean(input && typeof input === 'object');
  const lesson = isLessonObj ? input : null;
  const rawType = isLessonObj
    ? String(lesson.visemeType || 'OPEN_WIDE').trim().toUpperCase()
    : String(input || 'OPEN_WIDE').trim().toUpperCase();

  const visemeType = SUPPORTED_VISEME_TYPES.has(rawType) ? rawType : 'OPEN_WIDE';
  const id = String(lesson?.id || '').toLowerCase();
  const phonemeRaw = String(lesson?.phoneme || '').trim();
  const primary = extractPrimaryToken(phonemeRaw);

  let variant = 'open_wide_a';
  let phonemeBadge = phonemeRaw || '';
  let articulationNote = '';
  let toneKind = null;

  // 1. Cartoon modes (kids)
  if (visemeType === 'CARTOON_CAT') {
    variant = 'cartoon_cat';
    articulationNote = 'Hoạt hình chú mèo';
  } else if (visemeType === 'CARTOON_BOUNCE') {
    variant = 'cartoon_bounce';
    articulationNote = 'Nhịp hát vui nhộn';
  } else if (visemeType === 'TONE_PITCH') {
    variant = 'tone_pitch';
    toneKind = resolveToneKind(lesson);
    articulationNote = 'Điều chỉnh cao độ thanh điệu';
  } else if (visemeType === 'SENTENCE_COMPOUND') {
    variant = 'sentence_compound';
    articulationNote = 'Giao tiếp tự nhiên';
  } else if (id === 'breath_lip_trill' || primary === 'BRRR') {
    variant = 'lip_trill';
    articulationNote = 'Rung mềm hai bờ môi';
  } else if (hasAnyToken(phonemeRaw, ['PH']) && !hasAnyToken(phonemeRaw, ['PHÙ'])) {
    // Labiodental Ph (voiceless)
    variant = 'labiodental_ph';
    articulationNote = 'Răng trên chạm viền môi dưới · đẩy hơi';
  } else if (primary === 'V' || id === 'phoneme_v') {
    // Labiodental V (voiced)
    variant = 'labiodental_v';
    articulationNote = 'Răng trên chạm viền môi dưới · rung';
  } else if (visemeType === 'LIP_TO_OPEN') {
    variant = 'lip_to_open';
    articulationNote = 'Mím môi bật mở nhịp nhàng';
  } else if (visemeType === 'LIP_CLOSED') {
    if (primary === 'P') {
      variant = 'lip_closed_puff';
      articulationNote = 'Mím kín môi · bật hơi mạnh';
    } else if (id === 'pair_b_p') {
      variant = 'lip_to_open';
      articulationNote = 'Mím kín hai môi · so sánh B/P';
    } else {
      variant = 'lip_closed';
      articulationNote = 'Hai môi mím kín tự nhiên';
    }
  } else if (visemeType === 'ROUND_O') {
    if (id === 'breath_feather_blow' || id === 'breath_candle_puff' || primary === 'PHÙ') {
      variant = 'round_blow';
      articulationNote = 'Chu tròn nhỏ như đầu ống hút · thổi hơi';
    } else if (primary === 'U' || primary === 'Q') {
      variant = 'round_u';
      articulationNote = 'Chu môi tròn nhỏ nhô ra trước';
    } else if (primary === 'Ô') {
      variant = 'round_oo';
      articulationNote = 'Tròn môi chu gọn hơn âm O';
    } else {
      variant = 'round_o';
      articulationNote = 'Tròn vành môi cân đối';
    }
  } else if (visemeType === 'TEETH_TO_ROUND' || primary === 'R') {
    variant = 'tongue_alveolar';
    articulationNote = 'Đầu lưỡi cong chạm sau nướu trên';
  } else if (visemeType === 'SPREAD_SMILE') {
    if (primary === 'I' || primary === 'Y') {
      variant = 'spread_i';
      articulationNote = 'Kéo rộng khóe môi · khe răng hẹp';
    } else if (primary === 'S' || primary === 'X') {
      variant = 'spread_sibilant';
      articulationNote = 'Môi dẹt · đẩy gió qua kẽ răng';
    } else if (primary === 'E' || primary === 'Ê') {
      variant = primary === 'Ê' ? 'spread_ee' : 'spread_e';
      articulationNote = 'Mỉm cười mở nhẹ · lộ kẽ răng';
    } else {
      variant = 'spread_e';
      articulationNote = 'Kéo khóe môi rộng sang hai bên';
    }
  } else if (visemeType === 'OPEN_FLOW') {
    if (hasAnyToken(phonemeRaw, ['C', 'K', 'KH', 'G']) || id === 'pair_c_kh') {
      variant = 'open_flow_velar';
      articulationNote = 'Mở vừa · cuống lưỡi nâng nhẹ';
    } else if (primary === 'Ư') {
      variant = 'open_flow_uw';
      articulationNote = 'Mở hẹp thư giãn · không chu môi';
    } else {
      variant = 'open_flow_mid';
      articulationNote = 'Mở miệng vừa phải tự nhiên';
    }
  } else {
    // OPEN_WIDE
    if (primary === 'Ă') {
      variant = 'open_wide_aw';
      articulationNote = 'Há rộng miệng · ngắt âm gọn';
    } else if (primary === 'H') {
      variant = 'open_wide_h';
      articulationNote = 'Mở thoải mái · đẩy luồng hơi ấm';
    } else {
      variant = 'open_wide_a';
      articulationNote = 'Há rộng hàm · lưỡi dẹt đáy miệng';
    }
  }

  const sensory = inferSensoryCues(lesson, visemeType, variant);

  // Friendly concise label for top-left tag / aria
  if (!phonemeBadge) {
    const defaultLabels = {
      OPEN_WIDE: 'A / Ă',
      OPEN_FLOW: 'Â / C / K',
      ROUND_O: 'O / Ô / U',
      SPREAD_SMILE: 'I / E / Ê',
      LIP_CLOSED: 'B / P / M',
      LIP_TO_OPEN: 'B / P → Mở',
      TEETH_TO_ROUND: 'Đ / L / N / T',
      TONE_PITCH: 'Dấu Thanh',
      SENTENCE_COMPOUND: 'Giao tiếp tự nhiên',
      CARTOON_CAT: 'Mèo Con',
      CARTOON_BOUNCE: 'Hát Vui'
    };
    phonemeBadge = defaultLabels[visemeType] || visemeType;
  }

  return {
    visemeType,
    variant,
    phoneme: phonemeRaw,
    phonemeBadge,
    articulationNote,
    toneKind,
    hasVibration: sensory.hasVibration,
    hasAirflow: sensory.hasAirflow,
    isNasal: sensory.isNasal,
    isCartoon: variant === 'cartoon_cat' || variant === 'cartoon_bounce',
    ariaLabel: `Khẩu hình phát âm ${phonemeBadge}: ${articulationNote}`
  };
}
