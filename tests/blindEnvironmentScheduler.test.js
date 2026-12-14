import { describe, it, expect, vi } from 'vitest';
import {
  BLIND_ENVIRONMENTS,
  DEFAULT_BLIND_ENVIRONMENT,
  BLIND_ENV_STORAGE_KEY,
  DANGER_WEIGHTS,
  ENVIRONMENT_PROFILES,
  FOCUS_MODES,
  EnvironmentDetectorScheduler,
  getEnvironmentProfile,
  getInferenceSchedule,
  createAnnouncementState,
  formatDistanceMeters,
  scoreDetection,
  filterAnnouncements,
  summarizeForSpacePress,
  parseBlindEnvironmentCommand,
} from '@/blind/environment/index.js';
import * as LegacyEnvProfiles from '@/blind/environmentProfiles.js';
import { InfraredObjectDetector } from '@/blind/detector/InfraredObjectDetector.js';

function makeDet(label, vietnameseName, distanceMeters, centerX = 0.5, extra = {}) {
  return {
    label,
    vietnameseName,
    distanceMeters,
    box: { centerX, centerY: 0.5, x: centerX - 0.1, y: 0.35, w: 0.2, h: 0.3 },
    ...extra,
  };
}

describe('Environment Profiles & Detector Matrix (src/blind/environment/profiles.js)', () => {
  it('re-export tuong thich nguoc 100% qua src/blind/environmentProfiles.js', () => {
    const legacyNames = [
      'BLIND_ENVIRONMENTS',
      'DEFAULT_BLIND_ENVIRONMENT',
      'BLIND_ENV_STORAGE_KEY',
      'DANGER_WEIGHTS',
      'ENVIRONMENT_PROFILES',
      'getEnvironmentProfile',
      'getInferenceSchedule',
      'createAnnouncementState',
      'formatDistanceMeters',
      'scoreDetection',
      'filterAnnouncements',
      'summarizeForSpacePress',
      'parseBlindEnvironmentCommand',
      'EnvironmentDetectorScheduler',
      'FOCUS_MODES',
    ];
    for (const name of legacyNames) {
      expect(LegacyEnvProfiles[name]).toBeDefined();
    }
    expect(LegacyEnvProfiles.BLIND_ENVIRONMENTS).toBe(BLIND_ENVIRONMENTS);
    expect(LegacyEnvProfiles.DEFAULT_BLIND_ENVIRONMENT).toBe(DEFAULT_BLIND_ENVIRONMENT);
    expect(LegacyEnvProfiles.BLIND_ENV_STORAGE_KEY).toBe(BLIND_ENV_STORAGE_KEY);
    expect(LegacyEnvProfiles.DANGER_WEIGHTS).toBe(DANGER_WEIGHTS);
    expect(LegacyEnvProfiles.ENVIRONMENT_PROFILES).toBe(ENVIRONMENT_PROFILES);
    expect(LegacyEnvProfiles.EnvironmentDetectorScheduler).toBe(EnvironmentDetectorScheduler);
    expect(LegacyEnvProfiles.getEnvironmentProfile).toBe(getEnvironmentProfile);
    expect(LegacyEnvProfiles.getInferenceSchedule).toBe(getInferenceSchedule);
    expect(LegacyEnvProfiles.createAnnouncementState).toBe(createAnnouncementState);
    expect(LegacyEnvProfiles.formatDistanceMeters).toBe(formatDistanceMeters);
    expect(LegacyEnvProfiles.scoreDetection).toBe(scoreDetection);
    expect(LegacyEnvProfiles.filterAnnouncements).toBe(filterAnnouncements);
    expect(LegacyEnvProfiles.summarizeForSpacePress).toBe(summarizeForSpacePress);
    expect(LegacyEnvProfiles.parseBlindEnvironmentCommand).toBe(parseBlindEnvironmentCommand);
  });

  it('STREET: bat objectDetector, crosswalk, signage, opticalExpansion; tat currency; maxResults 6, visionIntervalMs 120', () => {
    const p = getEnvironmentProfile('street');
    expect(p.maxResults).toBe(6);
    expect(p.visionIntervalMs).toBe(120);
    expect(p.suppressPeopleDuringFind).toBe(true);
    expect(p.emergencyDistanceM).toBe(0.85);
    expect(p.detectors.objectDetector).toBe(true);
    expect(p.detectors.crosswalk).toBe(true);
    expect(p.detectors.signage).toBe(true);
    expect(p.detectors.opticalExpansion).toBe(true);
    expect(p.detectors.currency).toBe(false);
    expect(p.allowedLabels.has('car')).toBe(true);
    expect(p.allowedLabels.has('bottle')).toBe(false);
  });

  it('HOME: bat objectDetector, objectFinder; tat crosswalk, signage, xe co; maxResults 5, visionIntervalMs 160', () => {
    const p = getEnvironmentProfile('home');
    expect(p.maxResults).toBe(5);
    expect(p.visionIntervalMs).toBe(160);
    expect(p.detectors.objectDetector).toBe(true);
    expect(p.detectors.objectFinder).toBe(true);
    expect(p.detectors.crosswalk).toBe(false);
    expect(p.detectors.signage).toBe(false);
    expect(p.allowedLabels.has('car')).toBe(false);
    expect(p.allowedLabels.has('bus')).toBe(false);
    expect(p.allowedLabels.has('chair')).toBe(true);
    expect(p.allowedLabels.has('bottle')).toBe(true);
  });

  it('PUBLIC: bat objectDetector, signage; tat crosswalk, currency; personMaxDistanceM 2.0, maxResults 5, visionIntervalMs 140', () => {
    const p = getEnvironmentProfile('public');
    expect(p.maxResults).toBe(5);
    expect(p.visionIntervalMs).toBe(140);
    expect(p.personMaxDistanceM).toBe(2.0);
    expect(p.detectors.objectDetector).toBe(true);
    expect(p.detectors.signage).toBe(true);
    expect(p.detectors.crosswalk).toBe(false);
    expect(p.detectors.currency).toBe(false);
  });

  it('QUIET: chi bat objectDetector (onlyDanger) + opticalExpansion can canh; tat crosswalk, signage, currency, audioDescription; maxResults 3, visionIntervalMs 180', () => {
    const p = getEnvironmentProfile('quiet');
    expect(p.onlyDanger).toBe(true);
    expect(p.maxResults).toBe(3);
    expect(p.visionIntervalMs).toBe(180);
    expect(p.opticalExpansionMaxDistanceM).toBe(1.5);
    expect(p.detectors.objectDetector).toBe(true);
    expect(p.detectors.opticalExpansion).toBe(true);
    expect(p.detectors.crosswalk).toBe(false);
    expect(p.detectors.signage).toBe(false);
    expect(p.detectors.currency).toBe(false);
    expect(p.detectors.audioDescription).toBe(false);
  });
});

describe('EnvironmentDetectorScheduler - Selective Detectors & Focus Mode', () => {
  it('getActiveModules phan anh chinh xac tung moi truong va Focus Mode', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'street' });
    const streetMods = scheduler.getActiveModules();
    expect(streetMods.profileId).toBe('street');
    expect(streetMods.modules.crosswalk).toBe(true);
    expect(streetMods.modules.signage).toBe(true);
    expect(streetMods.modules.currency).toBe(false);
    expect(streetMods.enabled).toContain('crosswalk');
    expect(streetMods.disabled).toContain('currency');

    // Bat Che do Tap Trung Tim Do -> tu dong tat crosswalk, signage, currency, audioDescription
    const focusMods = scheduler.setFocusMode(FOCUS_MODES.OBJECT_FINDING, 'chai nước');
    expect(focusMods.focusMode).toBe('object_finding');
    expect(focusMods.targetQuery).toBe('chai nước');
    expect(focusMods.modules.crosswalk).toBe(false);
    expect(focusMods.modules.signage).toBe(false);
    expect(focusMods.modules.currency).toBe(false);
    expect(focusMods.modules.audioDescription).toBe(false);
    expect(focusMods.modules.objectDetector).toBe(true);
    expect(focusMods.modules.objectFinder).toBe(true);

    // Tro lai binh thuong -> khoi phuc dung profile street
    const restored = scheduler.setFocusMode(FOCUS_MODES.NORMAL);
    expect(restored.focusMode).toBe('normal');
    expect(restored.targetQuery).toBe('');
    expect(restored.modules.crosswalk).toBe(true);
    expect(restored.modules.signage).toBe(true);
  });

  it('tang visionIntervalMs len 220ms khi dang object_finding va Gemini Live dang chay', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'street' });
    expect(scheduler.getEffectiveVisionIntervalMs()).toBe(120);

    scheduler.setFocusMode('object_finding', 'điện thoại', { geminiLiveActive: true });
    expect(scheduler.getEffectiveVisionIntervalMs()).toBe(220);

    scheduler.setGeminiLiveActive(false);
    expect(scheduler.getEffectiveVisionIntervalMs()).toBe(120);
  });

  it('shouldRunDetector: chan detector dang tat va throttle sach chong lag', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'street' });

    // currency dang tat o street
    expect(scheduler.shouldRunDetector('currency', 1000)).toBe(false);

    // objectDetector: visionIntervalMs = 120ms
    expect(scheduler.shouldRunDetector('objectDetector', 1000)).toBe(true);
    expect(scheduler.shouldRunDetector('objectDetector', 1050)).toBe(false);
    expect(scheduler.shouldRunDetector('objectDetector', 1119)).toBe(false);
    expect(scheduler.shouldRunDetector('objectDetector', 1120)).toBe(true);

    // Khi bat object_finding + Gemini Live: crosswalk bi tat, objectDetector throttle len 220ms
    scheduler.setFocusMode('object_finding', 'chai nước', { geminiLiveActive: true });
    expect(scheduler.shouldRunDetector('crosswalk', 2000)).toBe(false);
    expect(scheduler.shouldRunDetector('signage', 2000)).toBe(false);
    expect(scheduler.shouldRunDetector('audioDescription', 2000)).toBe(false);

    scheduler.resetThrottle('objectDetector');
    expect(scheduler.shouldRunDetector('objectDetector', 2000)).toBe(true);
    expect(scheduler.shouldRunDetector('objectDetector', 2180)).toBe(false);
    expect(scheduler.shouldRunDetector('objectDetector', 2220)).toBe(true);
  });

  it('filterDetectionsForState (PUBLIC): giam spam nguoi di qua xa (> 2.0m) nhung van giu nguoi o gan', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'public' });
    const dets = [
      makeDet('person', 'Người đi bộ', 3.2, 0.5),
      makeDet('person', 'Người đi bộ', 2.5, 0.48),
      makeDet('person', 'Người đi bộ', 1.6, 0.5),
      makeDet('stairs', 'Bậc thang', 2.4, 0.5),
      makeDet('car', 'Ô tô', 2.0, 0.5), // khong thuoc PUBLIC_LABELS
    ];

    const res = scheduler.filterDetectionsForState(dets, createAnnouncementState(), 1000);
    const keptLabels = res.detections.map((d) => `${d.label}:${d.distanceMeters}`);
    expect(keptLabels).toContain('person:1.6');
    expect(keptLabels).toContain('stairs:2.4');
    expect(keptLabels).not.toContain('person:3.2');
    expect(keptLabels).not.toContain('person:2.5');
    expect(keptLabels).not.toContain('car:2');
  });

  it('filterDetectionsForState (QUIET): gioi han maxResults = 3 va chi giu nguy hiem', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'quiet' });
    const dets = [
      makeDet('car', 'Ô tô', 1.0, 0.5, { riskLevel: 'DANGER' }),
      makeDet('motorcycle', 'Xe máy', 1.1, 0.5, { riskLevel: 'DANGER' }),
      makeDet('stairs', 'Bậc thang', 1.2, 0.5, { riskLevel: 'DANGER' }),
      makeDet('pole', 'Cột điện', 1.3, 0.5, { riskLevel: 'DANGER' }),
      makeDet('chair', 'Ghế', 1.4, 0.5, { riskLevel: 'SAFE' }),
      makeDet('bottle', 'Chai nước', 0.9, 0.5, { riskLevel: 'SAFE' }),
    ];

    const res = scheduler.filterDetectionsForState(dets, createAnnouncementState(), 1000);
    expect(res.detections.length).toBeLessThanOrEqual(3);
    expect(res.detections.map((d) => d.label)).not.toContain('chair');
    expect(res.detections.map((d) => d.label)).not.toContain('bottle');
  });

  it('filterDetectionsForState (OBJECT_FINDING): loc manh nguoi & vat nen, chi giu muc tieu hoac nguy hiem <= 0.85m', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'street' });
    scheduler.setFocusMode('object_finding', 'chai nước');

    const dets = [
      makeDet('person', 'Người đi bộ', 1.4, 0.5), // bi loc vi > 0.85m va khong phai muc tieu
      makeDet('person', 'Người đi bộ', 2.2, 0.45), // bi loc
      makeDet('chair', 'Ghế ngồi', 1.2, 0.5), // bi loc
      makeDet('car', 'Ô tô', 2.5, 0.5), // bi loc (> 0.85m)
      makeDet('bottle', 'Chai nước', 1.6, 0.5), // GIU LAI vi khop muc tieu du street khong co bottle
      makeDet('pole', 'Cột điện', 0.7, 0.5, { riskLevel: 'DANGER' }), // GIU LAI vi <= 0.85m khan cap
    ];

    const res = scheduler.filterDetectionsForState(dets, createAnnouncementState(), 1000);
    const labels = res.detections.map((d) => d.label);

    expect(labels).toContain('bottle');
    expect(labels).toContain('pole');
    expect(labels).not.toContain('person');
    expect(labels).not.toContain('chair');
    expect(labels).not.toContain('car');
    expect(res.targetMatches).toHaveLength(1);
    expect(res.targetMatches[0].label).toBe('bottle');
    expect(res.emergencies).toHaveLength(1);
    expect(res.emergencies[0].label).toBe('pole');
    // Khan cap phai xep uu tien truoc muc tieu
    expect(res.detections[0].label).toBe('pole');
    expect(res.spoken.some((s) => s.label === 'pole' && s.isEmergency)).toBe(true);
    expect(res.spoken.some((s) => s.label === 'bottle' && s.isTargetMatch)).toBe(true);
  });

  it('matchesTarget khop linh hoat tu dong nghia tieng Viet & alias COCO', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'home' });

    scheduler.setFocusMode('object_finding', 'điện thoại');
    expect(scheduler.matchesTarget(makeDet('cell phone', 'Điện thoại di động', 1.2))).toBe(true);
    expect(scheduler.matchesTarget(makeDet('bottle', 'Chai nước', 1.2))).toBe(false);

    scheduler.setFocusMode('object_finding', 'cái ly');
    expect(scheduler.matchesTarget(makeDet('cup', 'Ly / Tách uống nước', 1.0))).toBe(true);

    scheduler.setFocusMode('object_finding', 'bàn ăn');
    expect(scheduler.matchesTarget(makeDet('dining table', 'Bàn ăn / Bàn làm việc', 1.5))).toBe(true);
  });

  it('getDetectorFilterConfig tra ve cau hinh loc cho InfraredObjectDetector theo profile va Focus Mode', () => {
    const scheduler = new EnvironmentDetectorScheduler({ profileId: 'home' });
    const normalCfg = scheduler.getDetectorFilterConfig();
    expect(normalCfg.maxResults).toBe(5);
    expect(normalCfg.allowedLabels.has('chair')).toBe(true);
    expect(normalCfg.allowedLabels.has('car')).toBe(false);

    scheduler.setFocusMode('object_finding', 'chai nước');
    const findCfg = scheduler.getDetectorFilterConfig();
    expect(findCfg.allowedLabels.has('bottle')).toBe(true);
    expect(findCfg.allowedLabels.has('car')).toBe(true); // giu emergency safety labels
    expect(findCfg.scoreThreshold).toBe(0.35);
  });
});

describe('InfraredObjectDetector - Early Filtering (configureFilter)', () => {
  function createMockedDetector(rawDetections) {
    const det = new InfraredObjectDetector();
    det.isReady = true;
    det.detector = {
      detectForVideo: vi.fn(() => ({ detections: rawDetections })),
    };
    return det;
  }

  function rawMpDet(categoryName, score, x = 100) {
    return {
      categories: [{ categoryName, score }],
      boundingBox: { originX: x, originY: 100, width: 80, height: 120 },
    };
  }

  it('configureFilter loc som theo allowedLabels, scoreThreshold va maxResults ngay trong detectObjects', () => {
    const mockRaw = [
      rawMpDet('bottle', 0.92, 50),
      rawMpDet('car', 0.88, 100),
      rawMpDet('person', 0.85, 150),
      rawMpDet('chair', 0.80, 200),
      rawMpDet('bus', 0.35, 250), // duoi scoreThreshold 0.45
      rawMpDet('motorcycle', 0.75, 300),
      rawMpDet('pole', 0.72, 350),
    ];
    const detector = createMockedDetector(mockRaw);
    detector.configureFilter({
      allowedLabels: ['car', 'person', 'bus', 'motorcycle', 'pole'],
      maxResults: 3,
      scoreThreshold: 0.45,
    });

    const out = detector.detectObjects({ width: 640, height: 480 }, 1000);
    expect(out).toHaveLength(3);
    expect(out.map((d) => d.label)).toEqual(['car', 'person', 'motorcycle']);
    expect(out.map((d) => d.label)).not.toContain('bottle');
    expect(out.map((d) => d.label)).not.toContain('chair');
    expect(out.map((d) => d.label)).not.toContain('bus');
  });

  it('configureFilter voi allowedLabels = null bo loc nhan va detect() alias hoat dong dong nhat', () => {
    const mockRaw = [
      rawMpDet('bottle', 0.9),
      rawMpDet('cup', 0.8),
    ];
    const detector = createMockedDetector(mockRaw);
    detector.configureFilter({ allowedLabels: ['car'] });
    expect(detector.detect({ width: 640, height: 480 }, 1000)).toEqual([]);

    detector.configureFilter({ allowedLabels: null, maxResults: 5, scoreThreshold: 0.4 });
    const out = detector.detect({ width: 640, height: 480 }, 1200);
    expect(out).toHaveLength(2);
    expect(out.map((d) => d.label)).toEqual(['bottle', 'cup']);
  });
});
