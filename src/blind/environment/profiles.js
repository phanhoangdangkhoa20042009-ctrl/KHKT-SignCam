/**
 * profiles.js - Hồ sơ môi trường và ma trận bật/tắt bộ nhận diện cho Dẫn đường Khiếm thị.
 * Thuần logic, không DOM/camera, test đơn vị độc lập được.
 */

export const BLIND_ENVIRONMENTS = {
  STREET: 'street',
  HOME: 'home',
  PUBLIC: 'public',
  QUIET: 'quiet',
};

export const DEFAULT_BLIND_ENVIRONMENT = 'street';
export const BLIND_ENV_STORAGE_KEY = 'signcam_blind_env_profile';

export const DANGER_WEIGHTS = {
  person: 2.0,
  car: 2.0,
  motorcycle: 2.0,
  bus: 2.0,
  truck: 2.0,
  stairs: 2.0,
  bicycle: 1.5,
  dog: 1.5,
  pole: 1.7,
  'traffic light': 1.2,
  'stop sign': 1.2,
  door: 1.2,
  chair: 1.0,
  couch: 1.0,
  bench: 1.0,
  obstacle: 1.2,
  cat: 1.0,
  horse: 1.5,
  'fire hydrant': 1.0,
  'potted plant': 0.8,
  toilet: 0.8,
  refrigerator: 0.8,
  bottle: 0.5,
  cup: 0.5,
  'cell phone': 0.5,
  book: 0.4,
};

export const STREET_LABELS = [
  'person', 'car', 'motorcycle', 'bicycle', 'bus', 'truck',
  'dog', 'cat', 'horse', 'stairs', 'pole', 'door',
  'traffic light', 'stop sign', 'fire hydrant', 'obstacle',
  'bench', 'chair',
];

export const HOME_LABELS = [
  'person', 'dog', 'cat', 'chair', 'couch', 'bench',
  'dining table', 'table', 'bed', 'stairs', 'door',
  'toilet', 'refrigerator', 'bottle', 'cup', 'cell phone',
  'phone', 'book', 'laptop', 'remote', 'keys', 'wallet',
  'glasses', 'medicine_bottle', 'backpack', 'handbag',
  'suitcase', 'umbrella', 'obstacle',
];

export const PUBLIC_LABELS = [
  'person', 'chair', 'bench', 'stairs', 'door', 'obstacle',
  'suitcase', 'backpack', 'handbag', 'dog', 'stop sign',
];

export const DETECTOR_NAMES = [
  'objectDetector',
  'crosswalk',
  'signage',
  'currency',
  'sonar',
  'audioDescription',
  'opticalExpansion',
  'objectFinder',
];

export const DEFAULT_DETECTOR_INTERVALS_MS = {
  objectDetector: 120,
  crosswalk: 450,
  signage: 900,
  currency: 1200,
  sonar: 200,
  audioDescription: 3500,
  opticalExpansion: 120,
  objectFinder: 160,
};

export const ENVIRONMENT_PROFILES = {
  street: {
    id: 'street',
    labelVi: 'Ngoài đường',
    maxDistanceM: 5.0,
    maxSpokenPerCycle: 2,
    cooldownMs: 4000,
    visionIntervalMs: 120,
    maxResults: 6,
    scoreThreshold: 0.4,
    suppressPeopleDuringFind: true,
    emergencyDistanceM: 0.85,
    enableCrosswalk: true,
    enableSignage: true,
    enableCurrency: false,
    enableObjectFinder: false,
    onlyDanger: false,
    detectors: {
      objectDetector: true,
      crosswalk: true,
      signage: true,
      currency: false,
      sonar: true,
      audioDescription: true,
      opticalExpansion: true,
      objectFinder: false,
    },
    allowedLabels: new Set(STREET_LABELS),
  },
  home: {
    id: 'home',
    labelVi: 'Trong nhà',
    maxDistanceM: 2.5,
    maxSpokenPerCycle: 1,
    cooldownMs: 6000,
    visionIntervalMs: 160,
    maxResults: 5,
    scoreThreshold: 0.4,
    suppressPeopleDuringFind: true,
    emergencyDistanceM: 0.85,
    enableCrosswalk: false,
    enableSignage: false,
    enableCurrency: false,
    enableObjectFinder: true,
    onlyDanger: false,
    detectors: {
      objectDetector: true,
      crosswalk: false,
      signage: false,
      currency: false,
      sonar: true,
      audioDescription: true,
      opticalExpansion: false,
      objectFinder: true,
    },
    allowedLabels: new Set(HOME_LABELS),
  },
  public: {
    id: 'public',
    labelVi: 'Nơi công cộng',
    maxDistanceM: 4.0,
    personMaxDistanceM: 2.0,
    maxSpokenPerCycle: 2,
    cooldownMs: 5000,
    visionIntervalMs: 140,
    maxResults: 5,
    scoreThreshold: 0.42,
    suppressPeopleDuringFind: true,
    emergencyDistanceM: 0.85,
    enableCrosswalk: false,
    enableSignage: true,
    enableCurrency: false,
    enableObjectFinder: false,
    onlyDanger: false,
    detectors: {
      objectDetector: true,
      crosswalk: false,
      signage: true,
      currency: false,
      sonar: true,
      audioDescription: true,
      opticalExpansion: true,
      objectFinder: false,
    },
    allowedLabels: new Set(PUBLIC_LABELS),
  },
  quiet: {
    id: 'quiet',
    labelVi: 'Chỉ nguy hiểm',
    maxDistanceM: 2.0,
    opticalExpansionMaxDistanceM: 1.5,
    maxSpokenPerCycle: 1,
    cooldownMs: 4000,
    visionIntervalMs: 180,
    maxResults: 3,
    scoreThreshold: 0.45,
    suppressPeopleDuringFind: true,
    emergencyDistanceM: 0.85,
    enableCrosswalk: false,
    enableSignage: false,
    enableCurrency: false,
    enableObjectFinder: false,
    onlyDanger: true,
    detectors: {
      objectDetector: true,
      crosswalk: false,
      signage: false,
      currency: false,
      sonar: false,
      audioDescription: false,
      opticalExpansion: true,
      objectFinder: false,
    },
    allowedLabels: new Set([...STREET_LABELS, ...HOME_LABELS]),
  },
};

export function getEnvironmentProfile(id) {
  return ENVIRONMENT_PROFILES[id] || ENVIRONMENT_PROFILES[DEFAULT_BLIND_ENVIRONMENT];
}

export function getInferenceSchedule(id) {
  const p = getEnvironmentProfile(id);
  return {
    visionIntervalMs: p.visionIntervalMs,
    maxResults: p.maxResults,
    enableCrosswalk: p.enableCrosswalk,
    enableSignage: p.enableSignage,
    enableCurrency: p.enableCurrency,
    enableObjectFinder: p.enableObjectFinder,
    onlyDanger: p.onlyDanger,
    emergencyDistanceM: p.emergencyDistanceM,
    detectors: { ...p.detectors },
  };
}

export function createAnnouncementState() {
  return { lastSpokenByKey: new Map() };
}

export function getDetectionSector(det) {
  if (det.sector) return det.sector;
  const cx = det.box ? det.box.centerX : (det.centerX !== undefined ? det.centerX : 0.5);
  return cx < 0.38 ? 'LEFT' : cx > 0.62 ? 'RIGHT' : 'CENTER';
}

export function getDetectionDistance(det) {
  if (det.distanceMeters !== undefined) return det.distanceMeters;
  if (det.distanceM !== undefined) return det.distanceM;
  if (det.distance !== undefined) return det.distance;
  return 2.0;
}

function getDirectionText(sector) {
  return sector === 'LEFT' ? 'bên trái' : sector === 'RIGHT' ? 'bên phải' : 'phía trước';
}

export function formatDistanceMeters(d) {
  const r = d <= 2 ? Math.round(d * 4) / 4 : Math.round(d * 2) / 2;
  return 'khoảng ' + String(r).replace('.', ',') + ' mét';
}

export function scoreDetection(det, profile) {
  const d = getDetectionDistance(det);
  const w = DANGER_WEIGHTS[det.label] !== undefined ? DANGER_WEIGHTS[det.label] : 1.0;
  const sector = getDetectionSector(det);
  const corridor = sector === 'CENTER' ? 1.0 : 0.45;
  const approach = det.timeToCollision !== undefined && det.timeToCollision !== null && det.timeToCollision < 1.4
    ? 2.0
    : det.isApproaching ? 1.5 : 1.0;
  const risk = det.riskLevel === 'DANGER' ? 1.5 : det.riskLevel === 'WARNING' ? 1.2 : 1.0;
  return w * (3 / (d + 0.5)) * corridor * approach * risk;
}

export function buildAnnouncementText(det, sector, count) {
  const dir = getDirectionText(sector);
  const name = det.vietnameseName || det.name || det.label;
  const dist = formatDistanceMeters(getDetectionDistance(det));
  const dirCap = dir.charAt(0).toUpperCase() + dir.slice(1);
  if (count >= 2) return dirCap + ' có ' + count + ' ' + name + '.';
  const danger = det.riskLevel === 'DANGER' || getDetectionDistance(det) <= 1.1;
  const action = danger ? ' Hãy dừng lại và bước tránh.' : '';
  return dirCap + ', ' + dist + ', có ' + name + '.' + action;
}

export function filterAnnouncements(detections, profileId, state, now) {
  const current = now !== undefined ? now : Date.now();
  const profile = getEnvironmentProfile(profileId);
  const st = state || createAnnouncementState();
  const spoken = [];
  const hapticOnly = [];
  let suppressedCount = 0;
  const groups = new Map();

  for (const det of detections || []) {
    const label = det.label;
    if (!profile.allowedLabels.has(label)) {
      suppressedCount++;
      continue;
    }
    const d = getDetectionDistance(det);
    if (d > profile.maxDistanceM) {
      suppressedCount++;
      continue;
    }
    if (label === 'person' && profile.personMaxDistanceM !== undefined && d > profile.personMaxDistanceM) {
      suppressedCount++;
      continue;
    }
    if (profile.onlyDanger) {
      const danger = det.riskLevel === 'DANGER' || (d <= 1.5 && (DANGER_WEIGHTS[label] || 0) >= 1.7);
      if (!danger) {
        suppressedCount++;
        continue;
      }
    }
    const sector = getDetectionSector(det);
    if (sector !== 'CENTER' && d > 1.0) {
      hapticOnly.push(det);
      continue;
    }
    const key = label + '|' + sector;
    const g = groups.get(key) || { det, sector, count: 0, score: 0 };
    g.count++;
    g.score = Math.max(g.score, scoreDetection(det, profile));
    groups.set(key, g);
  }

  const ranked = [...groups.values()].sort((a, b) => b.score - a.score);
  for (const g of ranked) {
    if (spoken.length >= profile.maxSpokenPerCycle) {
      hapticOnly.push(g.det);
      continue;
    }
    const key = g.det.label + '|' + g.sector;
    const prev = st.lastSpokenByKey.get(key);
    const dist = getDetectionDistance(g.det);
    if (prev && current - prev.time < profile.cooldownMs && !(dist < prev.distance - 0.5)) {
      suppressedCount++;
      continue;
    }
    const text = buildAnnouncementText(g.det, g.sector, g.count);
    spoken.push({
      label: g.det.label,
      vietnameseName: g.det.vietnameseName || g.det.label,
      text,
      distanceMeters: dist,
      sector: g.sector,
      count: g.count,
      riskLevel: g.det.riskLevel || 'SAFE',
      score: g.score,
    });
    st.lastSpokenByKey.set(key, { time: current, distance: dist });
  }

  return {
    spoken,
    hapticOnly,
    suppressedCount,
    profileId: profile.id,
  };
}

export function summarizeForSpacePress(detections, profileId, state, now) {
  const r = filterAnnouncements(detections, profileId, state, now);
  const total = (detections || []).length;
  const rest = Math.max(0, total - r.spoken.length - r.hapticOnly.length);
  const summary = r.spoken.length
    ? r.spoken.map((s) => s.text).join(' ') + (rest > 0 ? ' Còn ' + rest + ' vật khác xung quanh.' : '')
    : 'Xung quanh thông thoáng.';
  return {
    spoken: r.spoken,
    hapticOnly: r.hapticOnly,
    suppressedCount: r.suppressedCount,
    profileId: r.profileId,
    summary,
  };
}

export function parseBlindEnvironmentCommand(transcript) {
  const t = (transcript || '').toLowerCase().trim();
  if (!t) return null;
  if (t.includes('chỉ nguy hiểm') || t.includes('chi nguy hiem') || t.includes('im lặng') || t.includes('yên lặng')) return 'quiet';
  if (t.includes('ngoài đường') || t.includes('ngoai duong') || t.includes('ra đường') || t.includes('đi đường') || t.includes('ngoài trời')) return 'street';
  if (t.includes('trong nhà') || t.includes('trong nha') || t.includes('vào nhà') || t.includes('ở nhà')) return 'home';
  if (t.includes('nơi công cộng') || t.includes('noi cong cong') || t.includes('siêu thị') || t.includes('sieu thi') || t.includes('công cộng') || t.includes('bệnh viện') || t.includes('cơ quan')) return 'public';
  return null;
}
