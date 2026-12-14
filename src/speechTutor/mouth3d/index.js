/**
 * Barrel module for the 3D Vietnamese Pronunciation Mouth & Lip-Sync subsystem.
 */

export {
  POSE_KEYS,
  NEUTRAL_POSE,
  normalizePose,
  interpolatePose,
  getPoseForPhoneme,
  getRestPoseForLesson,
  textToVisemeTimeline
} from './vietnameseLipSync.js';

export { LipSyncPlayer } from './lipSyncPlayer.js';

export {
  Mouth3DRenderer,
  VIEW_MODES,
  computeLipApertureMetrics,
  createLipGeometry,
  updateLipGeometry,
  createFaceShellGeometry,
  updateFaceShellGeometry,
  createTongueGeometry,
  updateTongueGeometry
} from './mouth3dRenderer.js';
