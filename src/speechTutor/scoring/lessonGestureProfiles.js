/**
 * Lesson Gesture Profiles & Track 2 Video Template Registry
 *
 * Provides 100% biomechanical profile coverage across:
 * - ALL 24 DEFAULT_CURRICULUM lessons (`src/data/signCurriculum.js`)
 * - ALL 139 VSL_CORPUS_LESSONS (`src/data/curriculum/vslCorpusLessons.js`)
 * - ALL 59 VSL_MASTER_DICTIONARY entries (`src/data/curriculum/vslCurriculumMaster.js`)
 *
 * Fixes all 66/163 semantic `handShape <-> targetRule` mismatches by prioritizing
 * canonical `handShape` + semantic `motion` + per-lesson overrides, and optionally
 * fusing Track 2 extracted video templates (`public/models/lesson_templates.json`).
 */

import { extractHandKinematics, buildTrajectoryFeatureVector } from './handKinematics.js';

/**
 * Canonical Handshape Biomechanical Profiles
 * - fingerCurls: [thumb, index, middle, ring, pinky] in [0..1] (0=extended, 0.5=curved, 1=curled)
 * - fingerWeights: relative importance summing to 1.0
 * - palmNormal: target unit normal in canonical frame (+Z = palm facing camera)
 * - palmForward: target unit wrist->knuckle direction (-Y = fingers pointing up)
 */
export const HANDSHAPE_PROFILES = Object.freeze({
  OPEN_PALM: Object.freeze({
    key: 'OPEN_PALM',
    labelVi: 'Bàn tay xòe mở',
    fingerCurls: Object.freeze([0.08, 0.05, 0.05, 0.05, 0.08]),
    fingerWeights: Object.freeze([0.16, 0.22, 0.22, 0.20, 0.20]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  FLAT_PALM: Object.freeze({
    key: 'FLAT_PALM',
    labelVi: 'Bàn tay phẳng khép ngón',
    fingerCurls: Object.freeze([0.16, 0.05, 0.05, 0.05, 0.08]),
    fingerWeights: Object.freeze([0.14, 0.23, 0.23, 0.20, 0.20]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  WAVE_FINGERS: Object.freeze({
    key: 'WAVE_FINGERS',
    labelVi: 'Các ngón tay vẫy nhịp',
    fingerCurls: Object.freeze([0.16, 0.24, 0.24, 0.24, 0.24]),
    fingerWeights: Object.freeze([0.14, 0.24, 0.24, 0.19, 0.19]),
    curlTolerance: 0.34,
    curlSigma: 0.34,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  FIST: Object.freeze({
    key: 'FIST',
    labelVi: 'Nắm tay gọn',
    fingerCurls: Object.freeze([0.76, 0.90, 0.90, 0.90, 0.88]),
    fingerWeights: Object.freeze([0.14, 0.22, 0.22, 0.21, 0.21]),
    curlTolerance: 0.12,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  THUMBS_UP: Object.freeze({
    key: 'THUMBS_UP',
    labelVi: 'Dựng ngón cái (Like)',
    fingerCurls: Object.freeze([0.06, 0.90, 0.90, 0.90, 0.88]),
    fingerWeights: Object.freeze([0.28, 0.19, 0.19, 0.17, 0.17]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    thumbUpTarget: Object.freeze({ x: 0, y: -1, z: 0 }),
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 }),
    wristUsesThumbAxis: true
  }),
  OK_SIGN: Object.freeze({
    key: 'OK_SIGN',
    labelVi: 'Ký hiệu OK (vòng tròn cái-trỏ)',
    fingerCurls: Object.freeze([0.40, 0.52, 0.06, 0.06, 0.08]),
    fingerWeights: Object.freeze([0.16, 0.20, 0.22, 0.22, 0.20]),
    curlTolerance: 0.12,
    curlSigma: 0.28,
    pinchTarget: 0.22,
    pinchTolerance: 0.18,
    pinchWeight: 0.32,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  ILY_SIGN: Object.freeze({
    key: 'ILY_SIGN',
    labelVi: 'Biểu tượng I Love You',
    fingerCurls: Object.freeze([0.06, 0.05, 0.90, 0.90, 0.06]),
    fingerWeights: Object.freeze([0.20, 0.20, 0.20, 0.20, 0.20]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  CUP_HAND: Object.freeze({
    key: 'CUP_HAND',
    labelVi: 'Bàn tay khum chữ C',
    fingerCurls: Object.freeze([0.34, 0.48, 0.48, 0.48, 0.45]),
    fingerWeights: Object.freeze([0.20, 0.22, 0.20, 0.19, 0.19]),
    curlTolerance: 0.12,
    curlSigma: 0.28,
    cupGapMin: 0.30,
    cupGapMax: 1.25,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  POINT: Object.freeze({
    key: 'POINT',
    labelVi: 'Giơ ngón trỏ chỉ hướng',
    fingerCurls: Object.freeze([0.74, 0.05, 0.90, 0.90, 0.88]),
    fingerWeights: Object.freeze([0.14, 0.32, 0.18, 0.18, 0.18]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  PEACE: Object.freeze({
    key: 'PEACE',
    labelVi: 'Hai ngón trỏ và giữa (chữ V)',
    fingerCurls: Object.freeze([0.76, 0.05, 0.05, 0.90, 0.88]),
    fingerWeights: Object.freeze([0.14, 0.26, 0.26, 0.17, 0.17]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  PINCH: Object.freeze({
    key: 'PINCH',
    labelVi: 'Chụm đầu ngón cái và trỏ',
    fingerCurls: Object.freeze([0.44, 0.54, 0.62, 0.78, 0.80]),
    fingerWeights: Object.freeze([0.24, 0.26, 0.20, 0.15, 0.15]),
    curlTolerance: 0.14,
    curlSigma: 0.30,
    pinchTarget: 0.24,
    pinchTolerance: 0.20,
    pinchWeight: 0.34,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  PALM_AND_FIST: Object.freeze({
    key: 'PALM_AND_FIST',
    labelVi: 'Lòng bàn tay đỡ nắm tay nâng lên',
    fingerCurls: Object.freeze([0.08, 0.05, 0.05, 0.05, 0.08]),
    fingerWeights: Object.freeze([0.16, 0.22, 0.22, 0.20, 0.20]),
    curlTolerance: 0.12,
    curlSigma: 0.28,
    altHandShape: 'FIST',
    twoHandPreferred: true,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  L_SHAPE: Object.freeze({
    key: 'L_SHAPE',
    labelVi: 'Hình chữ L (cái và trỏ mở)',
    fingerCurls: Object.freeze([0.06, 0.05, 0.90, 0.90, 0.88]),
    fingerWeights: Object.freeze([0.26, 0.28, 0.16, 0.15, 0.15]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  PINKY_UP: Object.freeze({
    key: 'PINKY_UP',
    labelVi: 'Giơ ngón út (Chữ I)',
    fingerCurls: Object.freeze([0.74, 0.90, 0.90, 0.90, 0.05]),
    fingerWeights: Object.freeze([0.14, 0.18, 0.18, 0.18, 0.32]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  }),
  Y_SHAPE: Object.freeze({
    key: 'Y_SHAPE',
    labelVi: 'Chữ Y (ngón cái và ngón út mở)',
    fingerCurls: Object.freeze([0.06, 0.90, 0.90, 0.90, 0.06]),
    fingerWeights: Object.freeze([0.26, 0.16, 0.16, 0.16, 0.26]),
    curlTolerance: 0.10,
    curlSigma: 0.28,
    palmNormal: Object.freeze({ x: 0, y: 0, z: 1 }),
    palmForward: Object.freeze({ x: 0, y: -1, z: 0 })
  })
});

export const HANDSHAPE_ALIASES = Object.freeze({
  OPEN: 'OPEN_PALM',
  OPEN_PALM: 'OPEN_PALM',
  WAVE: 'OPEN_PALM',
  FLAT: 'FLAT_PALM',
  FLAT_PALM: 'FLAT_PALM',
  WAVE_FINGERS: 'WAVE_FINGERS',
  FIST: 'FIST',
  THUMB_UP: 'THUMBS_UP',
  THUMBS_UP: 'THUMBS_UP',
  OK: 'OK_SIGN',
  OK_SIGN: 'OK_SIGN',
  ILY: 'ILY_SIGN',
  ILY_SIGN: 'ILY_SIGN',
  CUP: 'CUP_HAND',
  CUP_HAND: 'CUP_HAND',
  POINT: 'POINT',
  POINTING: 'POINT',
  PEACE: 'PEACE',
  PINCH: 'PINCH',
  PALM_AND_FIST: 'PALM_AND_FIST',
  L_SHAPE: 'L_SHAPE',
  PINKY_UP: 'PINKY_UP',
  Y_SHAPE: 'Y_SHAPE'
});

/**
 * 11 Continuous Motion Primitives
 */
export const MOTION_SPECS = Object.freeze({
  STATIC_HOLD: Object.freeze({
    type: 'STATIC_HOLD',
    isDynamic: false,
    usePeakLatch: false,
    targetEnergy: 0,
    windowMs: 1200,
    tipVi: 'Giữ bàn tay ổn định trong khung hình camera 1 nhịp để hệ thống xác nhận.'
  }),
  WAVE_LATERAL: Object.freeze({
    type: 'WAVE_LATERAL',
    isDynamic: true,
    usePeakLatch: false,
    targetRange: 0.75,
    targetReversals: 1,
    targetEnergy: 1.10,
    windowMs: 1600,
    tipVi: 'Hãy vẫy bàn tay rõ nhịp sang trái và sang phải với biên độ rộng hơn một chút.'
  }),
  FORWARD_PUSH: Object.freeze({
    type: 'FORWARD_PUSH',
    isDynamic: true,
    usePeakLatch: true,
    latchMs: 700,
    targetScaleGrowth: 0.12,
    targetZApproach: 0.35,
    targetEnergy: 0.25,
    windowMs: 1800,
    tipVi: 'Hãy đưa bàn tay hướng thẳng ra phía trước về phía camera rồi dừng gọn 1 nhịp.'
  }),
  FINGER_OSC: Object.freeze({
    type: 'FINGER_OSC',
    isDynamic: true,
    usePeakLatch: false,
    targetCurlRange: 0.42,
    targetTipRange: 0.30,
    targetReversals: 1,
    targetEnergy: 0.40,
    windowMs: 1600,
    tipVi: 'Hãy gập và duỗi các ngón tay nhịp nhàng 2 lần, giữ cổ tay tương đối yên.'
  }),
  VERTICAL_LIFT: Object.freeze({
    type: 'VERTICAL_LIFT',
    isDynamic: true,
    usePeakLatch: true,
    latchMs: 700,
    targetLift: 0.45,
    targetRawLift: 0.08,
    targetEnergy: 0.35,
    windowMs: 1800,
    tipVi: 'Hãy nâng bàn tay cao lên trên rõ ràng khoảng một gang tay rồi giữ 1 nhịp.'
  }),
  CIRCLE_CHEST: Object.freeze({
    type: 'CIRCLE_CHEST',
    isDynamic: true,
    usePeakLatch: true,
    latchMs: 650,
    targetAxisRange: 0.24,
    targetEnergy: 0.65,
    targetArea: 0.04,
    windowMs: 1800,
    tipVi: 'Hãy xoay bàn tay theo vòng tròn đều trước ngực để quỹ đạo rõ nét hơn.'
  }),
  PULL_IN: Object.freeze({
    type: 'PULL_IN',
    isDynamic: true,
    usePeakLatch: true,
    latchMs: 700,
    targetShrink: 0.10,
    targetZRetreat: 0.30,
    targetEnergy: 0.25,
    windowMs: 1800,
    tipVi: 'Hãy kéo bàn tay nhẹ nhàng về phía ngực mình rồi giữ 1 nhịp.'
  }),
  SWEEP_ARC: Object.freeze({
    type: 'SWEEP_ARC',
    isDynamic: true,
    usePeakLatch: true,
    latchMs: 650,
    targetRange: 0.42,
    targetEnergy: 0.50,
    windowMs: 1800,
    tipVi: 'Hãy lướt bàn tay theo đường vòng cung mềm mại rõ quỹ đạo.'
  }),
  TAP_ANCHOR: Object.freeze({
    type: 'TAP_ANCHOR',
    isDynamic: true,
    usePeakLatch: true,
    latchMs: 650,
    targetRange: 0.24,
    targetEnergy: 0.32,
    windowMs: 1700,
    tipVi: 'Hãy thực hiện nhịp chạm nhẹ 2 lần rõ ràng vào vị trí chuẩn.'
  }),
  PINCH_RUB: Object.freeze({
    type: 'PINCH_RUB',
    isDynamic: true,
    usePeakLatch: false,
    targetPinchRange: 0.08,
    targetEnergy: 0.18,
    windowMs: 1600,
    tipVi: 'Hãy chụm đầu ngón cái và ngón trỏ rồi miết nhẹ nhịp nhàng 2 lần.'
  }),
  PRESS_DOWN: Object.freeze({
    type: 'PRESS_DOWN',
    isDynamic: true,
    usePeakLatch: true,
    latchMs: 700,
    targetDrop: 0.40,
    targetEnergy: 0.32,
    windowMs: 1800,
    tipVi: 'Hãy hạ nhẹ bàn tay xuống dưới chậm rãi và đều nhịp.'
  })
});

/**
 * Exhaustive mapping of ALL 41 `lesson.motion` values across VSL_MASTER_DICTIONARY & VSL_CORPUS_LESSONS
 */
export const MOTION_ALIASES = Object.freeze({
  STATIC: 'STATIC_HOLD',
  STATIC_HOLD: 'STATIC_HOLD',
  HOLD: 'STATIC_HOLD',
  HELD_HIGH: 'STATIC_HOLD',
  PALM_FORWARD: 'STATIC_HOLD',
  POINT_CHEST: 'STATIC_HOLD',
  HEAD_TILT: 'STATIC_HOLD',
  THUMB_UP: 'STATIC_HOLD',
  OK_CIRCLE: 'STATIC_HOLD',
  ILY_GESTURE: 'STATIC_HOLD',
  C_SHAPE_MOUTH: 'STATIC_HOLD',

  WAVE_SIDE: 'WAVE_LATERAL',
  OPEN_WAVE: 'WAVE_LATERAL',
  OVERHEAD_WAVE: 'WAVE_LATERAL',
  SHAKE_SIDE: 'WAVE_LATERAL',
  FAN_FACE: 'WAVE_LATERAL',
  SHIVER: 'WAVE_LATERAL',
  WAVE_THUMB: 'WAVE_LATERAL',
  PALM_UP_SHRUG: 'WAVE_LATERAL',

  CHIN_FORWARD: 'FORWARD_PUSH',
  FORWARD: 'FORWARD_PUSH',
  POINT_FORWARD: 'FORWARD_PUSH',
  EYES_FORWARD: 'FORWARD_PUSH',

  FINGER_FLAP: 'FINGER_OSC',

  LIFT_HELP: 'VERTICAL_LIFT',
  LIFT_UP: 'VERTICAL_LIFT',
  PUMP_ARM: 'VERTICAL_LIFT',

  CHEST_CIRCLE: 'CIRCLE_CHEST',

  CHEST_PULL: 'PULL_IN',

  CROSS_ARM: 'SWEEP_ARC',
  HOOK_HANDS: 'SWEEP_ARC',
  FINGER_CROSS: 'SWEEP_ARC',

  CHIN_TAP: 'TAP_ANCHOR',
  CHEEK_TAP: 'TAP_ANCHOR',
  PULSE_TAP: 'TAP_ANCHOR',
  CHEST_TAP: 'TAP_ANCHOR',
  MOUTH_TAP: 'TAP_ANCHOR',
  MOUTH_SWALLOW: 'TAP_ANCHOR',
  TILT_MOUTH: 'TAP_ANCHOR',

  RUB_FINGERS: 'PINCH_RUB',

  CHEST_DOWN: 'PRESS_DOWN',
  PRESS_DOWN: 'PRESS_DOWN'
});

const RULE_DEFAULT_HANDSHAPE = Object.freeze({
  THUMB_UP: 'THUMBS_UP',
  OK_CIRCLE: 'OK_SIGN',
  ILY_GESTURE: 'ILY_SIGN',
  OPEN_WAVE: 'OPEN_PALM',
  C_SHAPE_MOUTH: 'CUP_HAND',
  CHIN_FORWARD: 'FLAT_PALM',
  FINGER_FLAP: 'WAVE_FINGERS',
  LIFT_HELP: 'OPEN_PALM'
});

const RULE_DEFAULT_MOTION = Object.freeze({
  THUMB_UP: 'STATIC_HOLD',
  OK_CIRCLE: 'STATIC_HOLD',
  ILY_GESTURE: 'STATIC_HOLD',
  C_SHAPE_MOUTH: 'STATIC_HOLD',
  OPEN_WAVE: 'WAVE_LATERAL',
  CHIN_FORWARD: 'FORWARD_PUSH',
  FINGER_FLAP: 'FINGER_OSC',
  LIFT_HELP: 'VERTICAL_LIFT'
});

/**
 * Explicit semantic overrides for lessons where legacy `targetRule` conflicted
 * with real VSL biomechanics (all 8 core DEFAULT_CURRICULUM mismatches + key dictionary entries).
 */
const LESSON_OVERRIDES = Object.freeze({
  // DEFAULT_CURRICULUM 24 core lessons
  lesson_chao: { handShape: 'OPEN_PALM', motionType: 'WAVE_LATERAL' },
  lesson_cam_on: { handShape: 'FLAT_PALM', motionType: 'FORWARD_PUSH' },
  lesson_tam_biet: { handShape: 'WAVE_FINGERS', motionType: 'FINGER_OSC' },
  lesson_nuoc: { handShape: 'CUP_HAND', motionType: 'STATIC_HOLD' },
  lesson_giup_do: { handShape: 'PALM_AND_FIST', motionType: 'VERTICAL_LIFT' },
  lesson_dong_y: { handShape: 'THUMBS_UP', motionType: 'STATIC_HOLD' },
  lesson_tuyet_voi: { handShape: 'OK_SIGN', motionType: 'STATIC_HOLD' },
  lesson_yeu_thuong: { handShape: 'ILY_SIGN', motionType: 'STATIC_HOLD' },
  lesson_xin_loi: { handShape: 'FIST', motionType: 'CIRCLE_CHEST' },
  lesson_khoe_khong: { handShape: 'FIST', motionType: 'PULL_IN' },
  lesson_doi_bung: { handShape: 'PINCH', motionType: 'TAP_ANCHOR' },
  lesson_ve_sinh: { handShape: 'FIST', motionType: 'WAVE_LATERAL' },
  lesson_giup_toi: { handShape: 'OPEN_PALM', motionType: 'FORWARD_PUSH' },
  lesson_cuu_toi: { handShape: 'OPEN_PALM', motionType: 'WAVE_LATERAL' },
  lesson_bao_nhieu_tien: { handShape: 'PINCH', motionType: 'PINCH_RUB' },
  lesson_di_dau: { handShape: 'POINT', motionType: 'FORWARD_PUSH' },
  lesson_dau_bung: { handShape: 'OPEN_PALM', motionType: 'CIRCLE_CHEST' },
  lesson_can_bac_si: { handShape: 'FLAT_PALM', motionType: 'TAP_ANCHOR' },
  lesson_uong_thuoc: { handShape: 'PINCH', motionType: 'TAP_ANCHOR' },
  lesson_met_moi: { handShape: 'OPEN_PALM', motionType: 'PRESS_DOWN' },
  lesson_ba_me: { handShape: 'POINT', motionType: 'TAP_ANCHOR' },
  lesson_ban_be: { handShape: 'POINT', motionType: 'SWEEP_ARC' },
  lesson_hen_gap_lai: { handShape: 'OPEN_PALM', motionType: 'WAVE_LATERAL' },
  lesson_cho_mot_chut: { handShape: 'POINT', motionType: 'STATIC_HOLD' },

  // Special fingerspelling alphabet handshapes from VSL_MASTER_DICTIONARY
  letter_i: { handShape: 'PINKY_UP', motionType: 'STATIC_HOLD' },
  letter_l: { handShape: 'L_SHAPE', motionType: 'STATIC_HOLD' },
  letter_y: { handShape: 'Y_SHAPE', motionType: 'STATIC_HOLD' }
});

/**
 * In-memory registry of Track 2 video templates (`public/models/lesson_templates.json`).
 */
const _templateRegistry = new Map();

function normalizeTemplateKey(key) {
  return typeof key === 'string' ? key.trim().toLowerCase() : '';
}

function normalizeTemplateFrames(entry) {
  if (!entry) return null;
  const rawFrames = Array.isArray(entry)
    ? entry
    : (entry.frames || entry.features || entry.sequence || entry.trajectory || null);

  if (!Array.isArray(rawFrames) || rawFrames.length < 2) return null;

  // Case 1: Array of numeric feature vectors (11-dim or 3-dim)
  if (Array.isArray(rawFrames[0]) && typeof rawFrames[0][0] === 'number') {
    const dim = rawFrames[0].length;
    if (dim >= 11) {
      return rawFrames.map((f) => f.slice(0, 11).map((v) => (Number.isFinite(v) ? v : 0)));
    }
    if (dim >= 3) {
      return rawFrames.map((f) => [
        Number(f[0]) || 0, Number(f[1]) || 0, Number(f[2]) || 0,
        0, 0, 0, 0, 0,
        0, 0, 1
      ]);
    }
    return null;
  }

  // Case 2: Array of 21-landmark frames
  if (Array.isArray(rawFrames[0]) && rawFrames[0].length >= 21 && typeof rawFrames[0][0] === 'object') {
    const firstKin = extractHandKinematics(rawFrames[0]);
    if (!firstKin) return null;
    const anchor = firstKin.wrist;
    const vectors = [];
    for (const lm of rawFrames) {
      const kin = extractHandKinematics(lm);
      if (kin) vectors.push(buildTrajectoryFeatureVector(kin, anchor));
    }
    return vectors.length >= 2 ? vectors : null;
  }

  return null;
}

function computeTemplateEnergy(frames) {
  if (!frames || frames.length < 2) return 0;
  let energy = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    const posDiff = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let curlDiff = 0;
    for (let c = 3; c < 8; c++) curlDiff += Math.abs(b[c] - a[c]);
    energy += posDiff + curlDiff * 0.25;
  }
  return energy;
}

/**
 * Register Track 2 video templates in memory.
 * Accepts:
 * - Object map `{ [key]: { frames | features | sequence, ... } }`
 * - Wrapper object `{ templates: { ... } }` or `{ lessons: { ... } }`
 * - Array of `{ lessonId?, signKey?, canonicalSlug?, id?, frames }`
 */
export function setLessonTemplates(templatesInput) {
  _templateRegistry.clear();
  if (!templatesInput) return 0;

  let entries = [];
  if (Array.isArray(templatesInput)) {
    entries = templatesInput.map((item) => [
      item?.lessonId || item?.id || item?.canonicalSlug || item?.signKey || '',
      item
    ]);
  } else if (typeof templatesInput === 'object') {
    const mapObj = templatesInput.templates || templatesInput.lessons || templatesInput;
    if (Array.isArray(mapObj)) {
      entries = mapObj.map((item) => [
        item?.lessonId || item?.id || item?.canonicalSlug || item?.signKey || '',
        item
      ]);
    } else if (mapObj && typeof mapObj === 'object') {
      entries = Object.entries(mapObj);
    }
  }

  let count = 0;
  for (const [primaryKey, rawEntry] of entries) {
    const frames = normalizeTemplateFrames(rawEntry);
    if (!frames) continue;

    const normalized = {
      key: primaryKey,
      frames,
      energy: computeTemplateEnergy(frames),
      isDynamic: typeof rawEntry?.isDynamic === 'boolean'
        ? rawEntry.isDynamic
        : computeTemplateEnergy(frames) >= 0.18,
      meta: typeof rawEntry === 'object' && !Array.isArray(rawEntry) ? rawEntry : {}
    };

    const aliases = [
      primaryKey,
      rawEntry?.lessonId,
      rawEntry?.id,
      rawEntry?.canonicalSlug,
      rawEntry?.signKey,
      rawEntry?.poseKey
    ];
    for (const alias of aliases) {
      const k = normalizeTemplateKey(alias);
      if (k) _templateRegistry.set(k, normalized);
    }
    count++;
  }
  return count;
}

export function clearLessonTemplates() {
  _templateRegistry.clear();
}

export function getLessonTemplate(lesson) {
  if (!lesson || _templateRegistry.size === 0) return null;
  const candidates = [
    lesson.id,
    lesson.sourceVideo?.canonicalSlug,
    lesson.signKey,
    lesson.poseKey
  ];
  for (const cand of candidates) {
    const k = normalizeTemplateKey(cand);
    if (k && _templateRegistry.has(k)) {
      return _templateRegistry.get(k);
    }
  }
  return null;
}

/**
 * Lazy async loader for Track 2 video templates (`public/models/lesson_templates.json`).
 * Safe in browser & Node/Vitest (never throws if file is absent or offline).
 */
export async function loadLessonTemplates(url = '/models/lesson_templates.json', fetchImpl = null) {
  const fetcher = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetcher) {
    return { loaded: false, count: 0, reason: 'no_fetch' };
  }
  try {
    const response = await fetcher(url);
    if (!response || !response.ok) {
      return { loaded: false, count: 0, reason: `http_${response?.status || 'error'}` };
    }
    const json = await response.json();
    const count = setLessonTemplates(json);
    return { loaded: count > 0, count };
  } catch (err) {
    return { loaded: false, count: 0, reason: err?.message || 'load_failed' };
  }
}

function normalizeHandShapeKey(rawShape) {
  if (!rawShape || typeof rawShape !== 'string') return null;
  const upper = rawShape.trim().toUpperCase();
  return HANDSHAPE_ALIASES[upper] || null;
}

function inferMotionFromInstruction(lesson, handShapeKey, baseMotionType) {
  const text = `${lesson?.instruction || ''} ${lesson?.steps?.map((s) => s?.text || s).join(' ') || ''}`
    .toLowerCase();

  // Fix biomechanically impossible combinations (e.g., FIST cannot perform FINGER_FLAP)
  if (handShapeKey === 'FIST' && baseMotionType === 'FINGER_OSC') {
    if (text.includes('vòng tròn') || text.includes('xoay')) return 'CIRCLE_CHEST';
    return 'WAVE_LATERAL';
  }
  if (handShapeKey === 'FIST' && baseMotionType === 'WAVE_LATERAL') {
    if (text.includes('vòng tròn') || text.includes('xoay')) return 'CIRCLE_CHEST';
    if (text.includes('kéo') || text.includes('về phía mình')) return 'PULL_IN';
  }
  if ((handShapeKey === 'PINCH' || handShapeKey === 'CUP_HAND') && baseMotionType === 'FINGER_OSC') {
    if (text.includes('miết') || text.includes('xoa')) return 'PINCH_RUB';
    return 'TAP_ANCHOR';
  }
  if (handShapeKey === 'POINT' && baseMotionType === 'WAVE_LATERAL') {
    if (text.includes('vòng tròn') || text.includes('xoay')) return 'CIRCLE_CHEST';
    if (text.includes('móc') || text.includes('vòng cung')) return 'SWEEP_ARC';
    if (text.includes('giữ yên') || text.includes('chỉ vào')) return 'STATIC_HOLD';
  }
  return baseMotionType;
}

/**
 * Resolve complete biomechanical gesture profile for ANY lesson or dictionary entry.
 * Guaranteed ZERO default-35% fallthroughs across all 24 + 139 + 59 = 222 entries.
 */
export function resolveLessonGestureProfile(lesson, options = {}) {
  const safeLesson = lesson && typeof lesson === 'object' ? lesson : {};
  const overrideKey =
    (safeLesson.id && LESSON_OVERRIDES[safeLesson.id] && safeLesson.id) ||
    (safeLesson.signKey && LESSON_OVERRIDES[safeLesson.signKey] && safeLesson.signKey) ||
    null;
  const override = overrideKey ? LESSON_OVERRIDES[overrideKey] : null;

  const ruleType = typeof safeLesson.targetRule?.type === 'string'
    ? safeLesson.targetRule.type.trim().toUpperCase()
    : '';
  const rawMotion = typeof safeLesson.motion === 'string'
    ? safeLesson.motion.trim().toUpperCase()
    : '';

  // 1. HandShape resolution: override -> lesson.handShape -> targetRule fallback -> OPEN_PALM
  let handShapeKey = override?.handShape || normalizeHandShapeKey(safeLesson.handShape);
  let handShapeSource = override ? 'override' : (handShapeKey ? 'lesson_handShape' : '');

  if (!handShapeKey && ruleType && RULE_DEFAULT_HANDSHAPE[ruleType]) {
    handShapeKey = RULE_DEFAULT_HANDSHAPE[ruleType];
    handShapeSource = 'targetRule';
  }
  if (!handShapeKey) {
    handShapeKey = 'OPEN_PALM';
    handShapeSource = 'fallback_generic';
  }

  // 2. Motion resolution: override -> lesson.motion -> targetRule fallback -> STATIC_HOLD
  let motionType = override?.motionType || null;
  let motionSource = override ? 'override' : '';

  if (!motionType && rawMotion && MOTION_ALIASES[rawMotion]) {
    motionType = MOTION_ALIASES[rawMotion];
    motionSource = 'lesson_motion';
  }
  if (!motionType && ruleType && RULE_DEFAULT_MOTION[ruleType]) {
    motionType = RULE_DEFAULT_MOTION[ruleType];
    motionSource = 'targetRule';
  }
  if (!motionType) {
    motionType = 'STATIC_HOLD';
    motionSource = 'fallback_generic';
  }

  // Reconcile semantic mismatches between handShape and legacy corpus ruleType
  if (!override) {
    motionType = inferMotionFromInstruction(safeLesson, handShapeKey, motionType);
  }

  const shapeProfile = HANDSHAPE_PROFILES[handShapeKey] || HANDSHAPE_PROFILES.OPEN_PALM;
  const motionSpec = MOTION_SPECS[motionType] || MOTION_SPECS.STATIC_HOLD;
  const template = options.template || getLessonTemplate(safeLesson) || null;

  const isDefaultFallback = handShapeSource === 'fallback_generic' && motionSource === 'fallback_generic';
  const profileSource = template
    ? 'video_template'
    : (override ? 'lesson_override' : (isDefaultFallback ? 'fallback_generic' : 'handshape_motion'));

  const altShapeProfile = shapeProfile.altHandShape
    ? HANDSHAPE_PROFILES[shapeProfile.altHandShape] || null
    : null;

  return {
    lessonId: safeLesson.id || safeLesson.signKey || 'generic',
    title: safeLesson.title || safeLesson.glossVi || safeLesson.signKey || 'Ký hiệu VSL',
    handShapeKey: shapeProfile.key,
    handShape: shapeProfile,
    altHandShape: altShapeProfile,
    fingerCurls: shapeProfile.fingerCurls,
    fingerWeights: shapeProfile.fingerWeights,
    palmNormal: shapeProfile.palmNormal,
    palmForward: shapeProfile.palmForward,
    motionType: motionSpec.type,
    motionSpec,
    isDynamic: template ? Boolean(template.isDynamic) : motionSpec.isDynamic,
    template,
    profileSource,
    isDefaultFallback,
    minScore: Number.isFinite(safeLesson.targetRule?.minScore) ? safeLesson.targetRule.minScore : 78
  };
}
