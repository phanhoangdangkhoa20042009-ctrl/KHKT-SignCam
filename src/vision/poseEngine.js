/**
 * PoseEngine: Nhận diện khung xương người đối diện (PoseLandmarker)
 * Chỉ nạp (lazy load) khi người dùng chuyển sang Chế độ Quan sát (Observer Mode)
 * để tránh lãng phí GPU trong chế độ POV.
 */

import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { getWasmFileset } from './mediapipeLoader.js';
import { PATHS } from '../config/constants.js';

export class PoseEngine {
  constructor() {
    this.landmarker = null;
    this.isReady = false;
    this.isLoading = false;
    this.activeDelegate = null;
  }

  getActiveDelegate() {
    return this.activeDelegate;
  }

  async initialize(onProgress = () => {}) {
    if (this.isReady || this.isLoading) return;
    this.isLoading = true;
    onProgress('Khởi tạo mô hình Dáng người PoseLandmarker (Chế độ Quan sát)...');

    let wasm;
    try {
      wasm = await getWasmFileset(onProgress);
    } catch (errWasm) {
      this.isLoading = false;
      throw errWasm;
    }

    // OFFLINE-FIRST: khong fallback CDN, chi dung model local /models/pose_landmarker.task

    const tryCreate = async (modelPath, delegate, minConfidence) => {
      return await PoseLandmarker.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: modelPath,
          delegate: delegate
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: minConfidence,
        minPosePresenceConfidence: minConfidence,
        minTrackingConfidence: minConfidence
      });
    };

    try {
      this.landmarker = await tryCreate(PATHS.MODELS.POSE, 'GPU', 0.4);
      this.activeDelegate = 'GPU';
    } catch (errLocalGpu) {
      console.warn('Local GPU PoseLandmarker fallback CPU:', errLocalGpu.message || errLocalGpu);
      try {
        this.landmarker = await tryCreate(PATHS.MODELS.POSE, 'CPU', 0.35);
        this.activeDelegate = 'CPU';
      } catch (errLocalCpu) {
        this.isLoading = false;
        this.activeDelegate = null;
        console.error('[PoseEngine] Load local model that bai, KHONG fallback CDN (offline-first):', errLocalCpu.message || errLocalCpu);
        throw errLocalCpu;
      }
    }

    this.isReady = true;
    this.isLoading = false;
  }

  detect(canvasElement, timestamp) {
    if (!this.isReady || !this.landmarker) return null;
    try {
      return this.landmarker.detectForVideo(canvasElement, timestamp);
    } catch {
      return null;
    }
  }

  close() {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
      this.isReady = false;
    }
    this.activeDelegate = null;
  }
}
