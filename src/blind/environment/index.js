/**
 * src/blind/environment/index.js
 * Entry point thống nhất cho Hồ sơ Môi trường & Bộ Điều Phối Detector Chọn Lọc.
 */

export {
  BLIND_ENVIRONMENTS,
  DEFAULT_BLIND_ENVIRONMENT,
  BLIND_ENV_STORAGE_KEY,
  DANGER_WEIGHTS,
  STREET_LABELS,
  HOME_LABELS,
  PUBLIC_LABELS,
  DETECTOR_NAMES,
  DEFAULT_DETECTOR_INTERVALS_MS,
  ENVIRONMENT_PROFILES,
  getEnvironmentProfile,
  getInferenceSchedule,
  createAnnouncementState,
  getDetectionSector,
  getDetectionDistance,
  formatDistanceMeters,
  scoreDetection,
  buildAnnouncementText,
  filterAnnouncements,
  summarizeForSpacePress,
  parseBlindEnvironmentCommand,
} from './profiles.js';

export {
  FOCUS_MODES,
  normalizeVietnameseText,
  EnvironmentDetectorScheduler,
} from './detectorScheduler.js';
