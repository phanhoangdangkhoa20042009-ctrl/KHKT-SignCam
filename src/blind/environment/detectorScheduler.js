/**
 * detectorScheduler.js - Điều phối bật/tắt bộ nhận diện chọn lọc theo môi trường
 * và Chế độ Tập Trung Tìm Đồ (Focus Mode) để chống lag CPU/GPU và giảm spam vật thể.
 */

import {
  DEFAULT_BLIND_ENVIRONMENT,
  DEFAULT_DETECTOR_INTERVALS_MS,
  DETECTOR_NAMES,
  DANGER_WEIGHTS,
  buildAnnouncementText,
  createAnnouncementState,
  filterAnnouncements,
  getDetectionDistance,
  getDetectionSector,
  getEnvironmentProfile,
  scoreDetection,
} from './profiles.js';

export const FOCUS_MODES = {
  NORMAL: 'normal',
  OBJECT_FINDING: 'object_finding',
};

const EMERGENCY_LABELS = [
  'person', 'car', 'motorcycle', 'bicycle', 'bus', 'truck',
  'stairs', 'pole', 'dog', 'obstacle',
];

const TARGET_SYNONYMS = {
  bottle: ['chai', 'chai nuoc', 'binh', 'binh nuoc', 'nuoc suoi', 'lon nuoc'],
  cup: ['coc', 'ly', 'coc nuoc', 'ly nuoc', 'tach', 'tach tra', 'cai ly', 'cai coc'],
  'cell phone': ['dien thoai', 'phone', 'dt', 'smartphone', 'di dong', 'may dien thoai'],
  phone: ['dien thoai', 'cell phone', 'dt', 'smartphone', 'di dong'],
  chair: ['ghe', 'cai ghe', 'ghe ngoi', 'ghe tua', 'ghe xoay'],
  couch: ['sofa', 'ghe sofa', 'bang ghe'],
  'dining table': ['ban', 'table', 'ban an', 'ban lam viec', 'ban hoc', 'cai ban'],
  table: ['ban', 'dining table', 'ban an', 'ban lam viec', 'ban hoc', 'cai ban'],
  bed: ['giuong', 'giuong ngu'],
  person: ['nguoi', 'nguoi di bo', 'ai do', 'ban be'],
  keys: ['chia khoa', 'chum chia khoa', 'khoa', 'chia xe'],
  wallet: ['vi', 'bop', 'vi tien', 'bop tien', 'vi da'],
  backpack: ['balo', 'ba lo', 'cap', 'cap sach'],
  handbag: ['tui', 'tui xach', 'gio xach'],
  suitcase: ['vali', 'hanh ly'],
  umbrella: ['du', 'o che', 'cay du'],
  glasses: ['kinh', 'kinh mat', 'mat kinh', 'kinh can', 'kinh ram'],
  laptop: ['laptop', 'may tinh', 'may tinh xach tay', 'macbook'],
  book: ['sach', 'quyen sach', 'vo'],
  remote: ['dieu khien', 'remote', 'bam tivi'],
  medicine_bottle: ['thuoc', 'lo thuoc', 'hop thuoc', 'vi thuoc', 'chai thuoc', 'medicine'],
  medicine: ['thuoc', 'lo thuoc', 'hop thuoc', 'vi thuoc', 'medicine_bottle'],
  door: ['cua', 'canh cua', 'cua ra vao'],
  stairs: ['cau thang', 'bac thang', 'bac tam cap'],
  clock: ['dong ho'],
  spoon: ['thia', 'muong'],
  bowl: ['bat', 'chen'],
};

const LABEL_ALIAS_GROUPS = [
  ['cell phone', 'phone'],
  ['dining table', 'table'],
  ['medicine_bottle', 'medicine'],
];

export function normalizeVietnameseText(str) {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveTargetLabels(query) {
  const norm = normalizeVietnameseText(query);
  if (!norm) return new Set();

  const matched = new Set();

  for (const [label, synonyms] of Object.entries(TARGET_SYNONYMS)) {
    const labelNorm = normalizeVietnameseText(label);
    if (norm === labelNorm) {
      matched.add(label);
      continue;
    }
    for (const syn of synonyms) {
      if (norm === normalizeVietnameseText(syn)) {
        matched.add(label);
        break;
      }
    }
  }

  if (matched.size === 0) {
    for (const [label, synonyms] of Object.entries(TARGET_SYNONYMS)) {
      const candidates = [label, ...synonyms];
      for (const cand of candidates) {
        const cn = normalizeVietnameseText(cand);
        if (!cn) continue;
        if (new RegExp(`\\b${escapeRegExp(cn)}\\b`).test(norm)) {
          matched.add(label);
          break;
        }
      }
    }
  }

  for (const group of LABEL_ALIAS_GROUPS) {
    if (group.some((label) => matched.has(label))) {
      for (const alias of group) matched.add(alias);
    }
  }

  return matched;
}

export class EnvironmentDetectorScheduler {
  constructor(options = {}) {
    const initialProfile = getEnvironmentProfile(options.profileId || DEFAULT_BLIND_ENVIRONMENT);
    this.profileId = initialProfile.id;
    this.focusMode = options.focusMode === FOCUS_MODES.OBJECT_FINDING
      ? FOCUS_MODES.OBJECT_FINDING
      : FOCUS_MODES.NORMAL;
    this.targetQuery = typeof options.targetQuery === 'string' ? options.targetQuery.trim() : '';
    this._targetNorm = normalizeVietnameseText(this.targetQuery);
    this._targetLabels = resolveTargetLabels(this.targetQuery);
    this.geminiLiveActive = Boolean(options.geminiLiveActive);
    this.geminiLiveVisionIntervalMs = typeof options.geminiLiveVisionIntervalMs === 'number'
      ? options.geminiLiveVisionIntervalMs
      : 220;
    this._detectorIntervals = {
      ...DEFAULT_DETECTOR_INTERVALS_MS,
      ...(options.detectorIntervals || {}),
    };
    this._lastRunByDetector = new Map();
    this._announcementState = createAnnouncementState();
  }

  setProfile(profileId) {
    const profile = getEnvironmentProfile(profileId);
    this.profileId = profile.id;
    return profile;
  }

  setEnvironment(profileId) {
    return this.setProfile(profileId);
  }

  getProfile() {
    return getEnvironmentProfile(this.profileId);
  }

  setFocusMode(mode, targetQuery = '', options = {}) {
    const nextMode = mode === FOCUS_MODES.OBJECT_FINDING
      ? FOCUS_MODES.OBJECT_FINDING
      : FOCUS_MODES.NORMAL;
    this.focusMode = nextMode;

    if (nextMode === FOCUS_MODES.OBJECT_FINDING) {
      this.targetQuery = typeof targetQuery === 'string' ? targetQuery.trim() : '';
      this._targetNorm = normalizeVietnameseText(this.targetQuery);
      this._targetLabels = resolveTargetLabels(this.targetQuery);
    } else {
      this.targetQuery = '';
      this._targetNorm = '';
      this._targetLabels = new Set();
    }

    if (typeof options.geminiLiveActive === 'boolean') {
      this.geminiLiveActive = options.geminiLiveActive;
    }

    return this.getActiveModules();
  }

  setGeminiLiveActive(active) {
    this.geminiLiveActive = Boolean(active);
    return this.getActiveModules();
  }

  getEffectiveVisionIntervalMs() {
    const profile = this.getProfile();
    if (this.focusMode === FOCUS_MODES.OBJECT_FINDING && this.geminiLiveActive) {
      return Math.max(profile.visionIntervalMs, this.geminiLiveVisionIntervalMs);
    }
    return profile.visionIntervalMs;
  }

  getActiveModules() {
    const profile = this.getProfile();
    const isFinding = this.focusMode === FOCUS_MODES.OBJECT_FINDING;

    const modules = isFinding
      ? {
          objectDetector: true,
          crosswalk: false,
          signage: false,
          currency: false,
          sonar: true,
          audioDescription: false,
          opticalExpansion: true,
          objectFinder: true,
        }
      : {
          ...profile.detectors,
        };

    const enabled = [];
    const disabled = [];
    for (const name of DETECTOR_NAMES) {
      if (modules[name]) enabled.push(name);
      else disabled.push(name);
    }

    return {
      profileId: profile.id,
      profileLabelVi: profile.labelVi,
      focusMode: this.focusMode,
      targetQuery: this.targetQuery,
      geminiLiveActive: this.geminiLiveActive,
      visionIntervalMs: this.getEffectiveVisionIntervalMs(),
      maxResults: profile.maxResults,
      emergencyDistanceM: profile.emergencyDistanceM,
      modules,
      enabled,
      disabled,
    };
  }

  isDetectorEnabled(detectorName) {
    const { modules } = this.getActiveModules();
    return Boolean(modules[detectorName]);
  }

  getDetectorIntervalMs(detectorName) {
    if (detectorName === 'objectDetector' || detectorName === 'opticalExpansion') {
      return this.getEffectiveVisionIntervalMs();
    }
    const configured = this._detectorIntervals[detectorName];
    return typeof configured === 'number' && configured > 0
      ? configured
      : this.getEffectiveVisionIntervalMs();
  }

  shouldRunDetector(detectorName, now = Date.now(), options = {}) {
    if (!this.isDetectorEnabled(detectorName)) {
      return false;
    }
    const intervalMs = this.getDetectorIntervalMs(detectorName);
    const lastRun = this._lastRunByDetector.get(detectorName);
    if (lastRun !== undefined && now - lastRun < intervalMs) {
      return false;
    }
    if (options.commit !== false) {
      this._lastRunByDetector.set(detectorName, now);
    }
    return true;
  }

  resetThrottle(detectorName) {
    if (detectorName) {
      this._lastRunByDetector.delete(detectorName);
    } else {
      this._lastRunByDetector.clear();
    }
  }

  getDetectorFilterConfig() {
    const profile = this.getProfile();
    if (this.focusMode === FOCUS_MODES.OBJECT_FINDING) {
      const allowedLabels = this._targetLabels.size > 0
        ? new Set([...this._targetLabels, ...EMERGENCY_LABELS])
        : null;
      return {
        allowedLabels,
        maxResults: Math.min(profile.maxResults, 5),
        scoreThreshold: 0.35,
      };
    }

    return {
      allowedLabels: new Set(profile.allowedLabels),
      maxResults: profile.maxResults,
      scoreThreshold: profile.scoreThreshold ?? 0.4,
    };
  }

  matchesTarget(det, targetQueryOverride) {
    if (!det) return false;
    const targetNorm = targetQueryOverride !== undefined
      ? normalizeVietnameseText(targetQueryOverride)
      : this._targetNorm;
    const targetLabels = targetQueryOverride !== undefined
      ? resolveTargetLabels(targetQueryOverride)
      : this._targetLabels;

    if (!targetNorm && targetLabels.size === 0) return false;

    const rawLabel = (det.label || '').toLowerCase().trim();
    if (rawLabel && targetLabels.has(rawLabel)) {
      return true;
    }

    const vnNorm = normalizeVietnameseText(det.vietnameseName || det.name || '');
    if (targetNorm && vnNorm && (vnNorm === targetNorm || vnNorm.includes(targetNorm) || targetNorm.includes(vnNorm))) {
      return true;
    }

    if (targetNorm && rawLabel && (rawLabel === targetNorm || rawLabel.includes(targetNorm))) {
      return true;
    }

    return false;
  }

  filterDetectionsForState(detections, state, now) {
    const current = now !== undefined ? now : Date.now();
    const profile = this.getProfile();
    const st = state || this._announcementState;
    const list = Array.isArray(detections) ? detections : [];
    const emergencyDist = profile.emergencyDistanceM ?? 0.85;

    if (this.focusMode === FOCUS_MODES.OBJECT_FINDING) {
      return this._filterForObjectFinding(list, profile, st, current, emergencyDist);
    }

    return this._filterForNormalMode(list, profile, st, current, emergencyDist);
  }

  _filterForNormalMode(list, profile, st, current, emergencyDist) {
    const kept = [];
    let earlySuppressed = 0;

    for (const det of list) {
      if (!det || !det.label) {
        earlySuppressed++;
        continue;
      }
      const label = det.label;
      if (!profile.allowedLabels.has(label)) {
        earlySuppressed++;
        continue;
      }
      const dist = getDetectionDistance(det);
      if (dist > profile.maxDistanceM) {
        earlySuppressed++;
        continue;
      }
      if (label === 'person' && profile.personMaxDistanceM !== undefined && dist > profile.personMaxDistanceM) {
        earlySuppressed++;
        continue;
      }
      if (profile.onlyDanger) {
        const isDanger = det.riskLevel === 'DANGER' || (dist <= 1.5 && (DANGER_WEIGHTS[label] || 0) >= 1.7);
        if (!isDanger) {
          earlySuppressed++;
          continue;
        }
      }
      kept.push(det);
    }

    kept.sort((a, b) => scoreDetection(b, profile) - scoreDetection(a, profile));

    const maxResults = profile.maxResults || kept.length;
    const capped = kept.length > maxResults ? kept.slice(0, maxResults) : kept;
    if (kept.length > capped.length) {
      earlySuppressed += kept.length - capped.length;
    }

    const announced = filterAnnouncements(capped, profile.id, st, current);
    const emergencies = capped.filter((det) => getDetectionDistance(det) <= emergencyDist);

    return {
      detections: capped,
      spoken: announced.spoken,
      hapticOnly: announced.hapticOnly,
      suppressedCount: earlySuppressed + announced.suppressedCount,
      profileId: profile.id,
      focusMode: this.focusMode,
      targetMatches: [],
      emergencies,
    };
  }

  _filterForObjectFinding(list, profile, st, current, emergencyDist) {
    const targetMatches = [];
    const emergencies = [];
    const kept = [];
    let suppressedCount = 0;

    for (const det of list) {
      if (!det || !det.label) {
        suppressedCount++;
        continue;
      }
      const dist = getDetectionDistance(det);
      const isTarget = this.matchesTarget(det);
      const isEmergency = dist <= emergencyDist;

      if (isTarget) {
        targetMatches.push(det);
        kept.push(det);
        if (isEmergency) emergencies.push(det);
        continue;
      }

      if (isEmergency) {
        // Khi đang tìm đồ, chỉ giữ vật cản khẩn cấp cực gần (<= 0.85m),
        // lọc bỏ người đi qua xa và vật thể nền không liên quan.
        emergencies.push(det);
        kept.push(det);
        continue;
      }

      suppressedCount++;
    }

    // Ưu tiên: khẩn cấp cực gần -> mục tiêu đang tìm (theo khoảng cách gần nhất)
    kept.sort((a, b) => {
      const aEm = getDetectionDistance(a) <= emergencyDist ? 1 : 0;
      const bEm = getDetectionDistance(b) <= emergencyDist ? 1 : 0;
      if (aEm !== bEm) return bEm - aEm;
      return getDetectionDistance(a) - getDetectionDistance(b);
    });

    const maxResults = profile.maxResults || kept.length;
    const capped = kept.length > maxResults ? kept.slice(0, maxResults) : kept;
    if (kept.length > capped.length) {
      suppressedCount += kept.length - capped.length;
    }

    const spoken = [];
    const hapticOnly = [];
    const cooldownMs = Math.min(profile.cooldownMs, 2500);

    for (const det of capped) {
      const dist = getDetectionDistance(det);
      const sector = getDetectionSector(det);
      const isTarget = this.matchesTarget(det);
      const isEmergency = dist <= emergencyDist;

      const key = (isTarget ? 'target:' : 'emergency:') + det.label + '|' + sector;
      const prev = st.lastSpokenByKey.get(key);
      if (prev && current - prev.time < cooldownMs && !(dist < prev.distance - 0.35)) {
        suppressedCount++;
        continue;
      }

      if (spoken.length >= 2 && !isEmergency) {
        hapticOnly.push(det);
        continue;
      }

      const text = buildAnnouncementText(det, sector, 1);
      spoken.push({
        label: det.label,
        vietnameseName: det.vietnameseName || det.label,
        text,
        distanceMeters: dist,
        sector,
        count: 1,
        riskLevel: isEmergency ? 'DANGER' : (det.riskLevel || 'SAFE'),
        score: scoreDetection(det, profile) + (isTarget ? 10 : 0) + (isEmergency ? 20 : 0),
        isTargetMatch: isTarget,
        isEmergency,
      });
      st.lastSpokenByKey.set(key, { time: current, distance: dist });
    }

    return {
      detections: capped,
      spoken,
      hapticOnly,
      suppressedCount,
      profileId: profile.id,
      focusMode: this.focusMode,
      targetMatches,
      emergencies,
    };
  }
}
