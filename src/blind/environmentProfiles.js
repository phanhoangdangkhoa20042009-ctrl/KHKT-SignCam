/**
 * environmentProfiles.js - Tương thích ngược 100%, re-export từ src/blind/environment/index.js.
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
  FOCUS_MODES,
  normalizeVietnameseText,
  EnvironmentDetectorScheduler,
} from './environment/index.js';
