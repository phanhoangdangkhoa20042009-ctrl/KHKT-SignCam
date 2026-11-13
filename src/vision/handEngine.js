/**
 * HandEngine: Nhận diện 21 khớp bàn tay (HandLandmarker)
 * Chạy ở chế độ VIDEO bằng GPU WebGL, độ trễ cực thấp < 10-15ms
 */

import { HandLandmarker } from '@mediapipe/tasks-vision';
import { getWasmFileset } from './mediapipeLoader.js';
import { PATHS } from '../config/constants.js';
import { PrimarySignerTracker } from './primarySignerTracker.js';
export { kinematicInfillHandLandmarks, isLandmarkValid } from './kinematicInfiller.js';

export class HandEngine {
  constructor() {
    this.landmarker = null;
    this.isReady = false;
    this.isLoading = false;
    this.primaryTracker = new PrimarySignerTracker();
  }

  async initialize(onProgress = () => {}) {
    if (this.isReady || this.isLoading) return;
    this.isLoading = true;
    onProgress('Khởi tạo mô hình Bàn tay (HandLandmarker GPU)...');

    let wasm;
    try {
      wasm = await getWasmFileset(onProgress);
    } catch (errWasm) {
      this.isLoading = false;
      throw errWasm;
    }

    // OFFLINE-FIRST: khong fallback CDN, chi dung model local /models/hand_landmarker.task

    const tryCreate = async (modelPath, delegate, minConfidence) => {
      return await HandLandmarker.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: modelPath,
          delegate: delegate
        },
        runningMode: 'VIDEO',
        numHands: 2, // 2 bàn tay tối ưu tốc độ 60 FPS, không gây giật lag
        minHandDetectionConfidence: minConfidence,
        minHandPresenceConfidence: minConfidence,
        minTrackingConfidence: minConfidence
      });
    };

    // Chiến lược 4 tầng phục hồi tự động (Local GPU -> Local CPU -> Google CDN GPU -> Google CDN CPU)
    try {
      this.landmarker = await tryCreate(PATHS.MODELS.HAND, 'GPU', 0.35);
    } catch (errLocalGpu) {
      console.warn('Local GPU HandLandmarker không khả dụng, thử Local CPU:', errLocalGpu.message || errLocalGpu);
      try {
        this.landmarker = await tryCreate(PATHS.MODELS.HAND, 'CPU', 0.3);
      } catch (errLocalCpu) {
        this.isLoading = false;
        console.error('[HandEngine] Load local model that bai, KHONG fallback CDN (offline-first):', errLocalCpu.message || errLocalCpu);
        throw errLocalCpu;
      }
    }

    this.isReady = true;
    this.isLoading = false;
  }

  detect(canvasElement, timestamp) {
    if (!this.isReady || !this.landmarker) return null;
    return this.landmarker.detectForVideo(canvasElement, timestamp);
  }

  classifyHands(landmarks, handedness = [], isFlipped = false, poseLandmarks = null) {
    if (!landmarks || landmarks.length === 0) {
      return { left: null, right: null, noiseHands: [], isLocked: false };
    }
    return this.primaryTracker.filterPrimarySigner(landmarks, handedness, isFlipped, poseLandmarks);
  }

  close() {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
      this.isReady = false;
    }
    this.isLoading = false;
  }
}
