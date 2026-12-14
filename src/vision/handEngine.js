/**
 * HandEngine: Nhận diện 21 khớp bàn tay (HandLandmarker)
 * Chạy ở chế độ VIDEO bằng GPU WebGL, độ trễ cực thấp < 10-15ms
 * Tích hợp: FrameQualityChecker (Quality Gate 3) + OneEuroFilter (temporal smoothing)
 */

import { HandLandmarker } from '@mediapipe/tasks-vision';
import { getWasmFileset } from './mediapipeLoader.js';
import { PATHS } from '../config/constants.js';
import { PrimarySignerTracker } from './primarySignerTracker.js';
import { FrameQualityChecker } from './filters/frameQualityChecker.ts';
import { HandOneEuroFilter } from './filters/oneEuroFilter.ts';
export { kinematicInfillHandLandmarks, isLandmarkValid } from './kinematicInfiller.js';

export class HandEngine {
  constructor() {
    this.landmarker = null;
    this.isReady = false;
    this.isLoading = false;
    this.primaryTracker = new PrimarySignerTracker();
    this.frameQualityChecker = new FrameQualityChecker();
    // MOI BONG TAY dung mot bo One-Euro rieng (truoc day chi landmarks[0] duoc loc,
    // tay phu khong duoc loc => tin hieu rung khong duoc khu).
    this.oneEuroFilters = [new HandOneEuroFilter(), new HandOneEuroFilter()];
    this.lastHandSeenAt = [0, 0];
    this.handResetGapMs = 400;
    this.frameCounter = 0;
    this.lastQualityFlags = null;
    this.lastTimestamp = 0;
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
        numHands: 2,
        minHandDetectionConfidence: minConfidence,
        minHandPresenceConfidence: minConfidence,
        minTrackingConfidence: minConfidence
      });
    };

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

    // MediaPipe VIDEO mode requires strictly monotonic timestamps; bump by +1ms on duplicates/regressions
    const safeTimestamp = (typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp > this.lastTimestamp)
      ? timestamp
      : this.lastTimestamp + 1;
    this.lastTimestamp = safeTimestamp;

    const result = this.landmarker.detectForVideo(canvasElement, safeTimestamp);
    this.frameCounter++;

    const detectedCount = (result && result.landmarks) ? result.landmarks.length : 0;

    // Reset filter slots for hands that have been absent > handResetGapMs (400ms)
    // so hand re-entry snaps immediately on frame 1 (<33ms) with zero ghost-lag.
    for (let i = detectedCount; i < this.oneEuroFilters.length; i++) {
      if (this.lastHandSeenAt[i] > 0 && (safeTimestamp - this.lastHandSeenAt[i]) > this.handResetGapMs) {
        this.oneEuroFilters[i].reset();
        this.lastHandSeenAt[i] = 0;
      }
    }

    // Apply One-Euro Filter cho TAT CA cac tay (truoc day chi tay 0 duoc loc)
    if (detectedCount > 0) {
      result.landmarks = result.landmarks.map((handLandmarks, handIdx) => {
        let filter = this.oneEuroFilters[handIdx];
        if (!filter) {
          filter = new HandOneEuroFilter();
          this.oneEuroFilters[handIdx] = filter;
        }
        const prevSeen = this.lastHandSeenAt[handIdx] || 0;
        if (prevSeen > 0 && (safeTimestamp - prevSeen) > this.handResetGapMs) {
          filter.reset();
        }
        this.lastHandSeenAt[handIdx] = safeTimestamp;
        return filter.filterLandmarks(handLandmarks, safeTimestamp);
      });
    }

    return result;
  }

  classifyHands(landmarks, handedness = [], isFlipped = false, poseLandmarks = null, timestamp = 0, imageWidth = 640, imageHeight = 480) {
    if (!landmarks || landmarks.length === 0) {
      return { left: null, right: null, noiseHands: [], isLocked: false, qualityFlags: this.lastQualityFlags };
    }
    
    const classification = this.primaryTracker.filterPrimarySigner(landmarks, handedness, isFlipped, poseLandmarks);
    
    // Generate quality flags for Quality Gate 3
    const qualityFlags = this.lastQualityFlags;
    
    return {
      ...classification,
      qualityFlags
    };
  }

  /**
   * Quality Gate 3 - danh gia chat luong frame.
   * Phai goi SAU khi da co pose landmarks (checkFrame can pose de tinh ty le nhin thay).
   */
  checkQuality(frameIdx, timestamp, leftHand, rightHand, poseLandmarks = null, imageWidth = 640, imageHeight = 480) {
    const flags = this.frameQualityChecker.checkFrame(
      frameIdx, timestamp, leftHand, rightHand, poseLandmarks, imageWidth, imageHeight
    );
    this.lastQualityFlags = flags;
    return flags;
  }
  
  getFrameCounter() {
    return this.frameCounter;
  }
  
  getLastQualityFlags() {
    return this.lastQualityFlags;
  }
  
  getFrameQualityChecker() {
    return this.frameQualityChecker;
  }

  getOneEuroFilter() {
    return this.oneEuroFilters[0];
  }

  resetFilters() {
    this.oneEuroFilters.forEach((f) => f.reset());
    this.lastHandSeenAt = this.oneEuroFilters.map(() => 0);
    this.frameQualityChecker.reset();
  }

  close() {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
      this.isReady = false;
    }
    this.isLoading = false;
    this.frameQualityChecker.reset();
    this.oneEuroFilters.forEach((f) => f.reset());
    this.lastHandSeenAt = [0, 0];
    this.lastTimestamp = 0;
    this.lastQualityFlags = null;
  }
}
