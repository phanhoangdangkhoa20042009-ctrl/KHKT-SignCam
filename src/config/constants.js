/**
 * Global Constants & Paths
 */

export const APP_VERSION = '2.9.0';

export const PATHS = {
  WASM: '/wasm',
  MODELS: {
    HAND: '/models/hand_landmarker.task',
    POSE: '/models/pose_landmarker.task',
    FACE: '/models/face_landmarker.task',
    GESTURE: '/models/gesture_recognizer.task'
  }
};

export const RESOLUTION = {
  PROCESS_WIDTH: 256,
  PROCESS_HEIGHT: 192,
  TARGET_FPS: 60
};

export const TIME_STEPS = 35; // Chuẩn hóa 35 timesteps theo nghiên cứu ĐH Bách Khoa
export const FEATURE_VERSION = 3;
export const SAKOE_CHIBA_BAND = 7;
