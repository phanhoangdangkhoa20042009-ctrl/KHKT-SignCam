/**
 * FaceEngine: Nhận diện khuôn mặt và khẩu hình miệng (FaceLandmarker)
 * Phục vụ Chế độ Học tập (Learn Mode): Luyện khẩu hình miệng cho người câm điếc
 * Trích xuất chỉ số: Độ mở hàm (jawOpen), Độ dẹt môi (lipStretch), Độ tròn môi (lipRound)
 */

import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { getWasmFileset } from './mediapipeLoader.js';
import { PATHS } from '../config/constants.js';

export class FaceEngine {
  constructor() {
    this.landmarker = null;
    this.isReady = false;
    this.isLoading = false;
  }

  async initialize(onProgress = () => {}) {
    if (this.isReady || this.isLoading) return;
    this.isLoading = true;
    onProgress('Khởi tạo mô hình Khẩu hình miệng (FaceLandmarker)...');

    let wasm;
    try {
      wasm = await getWasmFileset(onProgress);
    } catch (errWasm) {
      this.isLoading = false;
      throw errWasm;
    }

    try {
      this.landmarker = await FaceLandmarker.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: PATHS.MODELS.FACE,
          delegate: 'GPU'
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.4,
        minFacePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4
      });
    } catch (err) {
      console.warn('GPU FaceLandmarker fallback CPU:', err);
      try {
        this.landmarker = await FaceLandmarker.createFromOptions(wasm, {
          baseOptions: {
            modelAssetPath: PATHS.MODELS.FACE,
            delegate: 'CPU'
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.35,
          minFacePresenceConfidence: 0.35,
          minTrackingConfidence: 0.35
        });
      } catch (errCpu) {
        this.isLoading = false;
        console.error('[FaceEngine] Load local model that bai, KHONG fallback CDN (offline-first):', errCpu.message || errCpu);
        throw errCpu;
      }
    }

    this.isReady = true;
    this.isLoading = false;
  }

  detect(canvasElement, timestamp) {
    if (!this.isReady || !this.landmarker) return null;
    try {
      const res = this.landmarker.detectForVideo(canvasElement, timestamp);
      if (!res || !res.faceLandmarks || res.faceLandmarks.length === 0) {
        return null;
      }

      const lm = res.faceLandmarks[0];
      // Đo hình học môi từ các mốc MediaPipe FaceMesh chuẩn
      // Môi trên giữa: 13, Môi dưới giữa: 14
      // Mép trái: 61, Mép phải: 291
      // Sống mũi: 1, Cằm: 152
      const dist = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
      const faceScale = dist(1, 152) || 0.2;

      const lipHeight = dist(13, 14) / faceScale;
      const lipWidth = dist(61, 291) / faceScale;

      // Độ mở hàm [0 -> 1]
      const jawOpen = Math.min(1, Math.max(0, (lipHeight - 0.02) / 0.18));
      // Độ bè môi [0 -> 1]
      const lipStretch = Math.min(1, Math.max(0, (lipWidth - 0.22) / 0.16));
      // Độ tròn môi: Tỉ lệ giữa chiều cao và chiều rộng môi
      const aspectRatio = lipWidth > 0 ? lipHeight / lipWidth : 0;
      const lipRound = Math.min(1, Math.max(0, aspectRatio * 1.8));

      return {
        landmarks: lm,
        metrics: {
          jawOpen: parseFloat(jawOpen.toFixed(2)),
          lipStretch: parseFloat(lipStretch.toFixed(2)),
          lipRound: parseFloat(lipRound.toFixed(2))
        }
      };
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
  }
}

/**
 * Task 1.3 (Ý tưởng 3): Trích xuất đặc trưng phi thủ ngữ (NMF - Non-Manual Features) từ Face Mesh
 * Nhận diện ngữ pháp phi thủ ngữ: Nhướng mày (câu hỏi Yes/No), Cau mày (câu hỏi Wh-), Mím môi (phủ định)
 * 
 * @param {Array<{x: number, y: number, z: number}>} landmarks - Mảng 468/478 điểm mốc khuôn mặt
 * @param {Object} baseline - Giá trị cơ sở trung tính của người dùng
 * @returns {Object} Đặc trưng phi thủ ngữ { mar, browRaise, browFurrow, isQuestionYesNo, isQuestionWh, isMouthCompressed }
 */
export function extractFaceNonManualFeatures(landmarks, baseline = null) {
  if (!landmarks || landmarks.length < 300) {
    return {
      mar: 0,
      browRaise: 0,
      browFurrow: 0,
      isQuestionYesNo: false,
      isQuestionWh: false,
      isMouthCompressed: false
    };
  }

  const dist = (a, b) => Math.hypot(landmarks[a].x - landmarks[b].x, landmarks[a].y - landmarks[b].y);
  
  // Tỷ lệ chuẩn hóa theo khuôn mặt (sống mũi 1 -> cằm 152)
  const faceScale = dist(1, 152) || 0.2;

  // 1. Mouth Aspect Ratio (MAR): ||P13 - P14|| / ||P61 - P291||
  const lipHeight = dist(13, 14);
  const lipWidth = dist(61, 291) || 0.05;
  const mar = lipHeight / lipWidth;

  // 2. Độ nhướng mày (Eyebrow Raise Index - I_brow):
  // Khoảng cách từ chân mày trái (70) đến mắt trái (159)
  // và chân mày phải (300) đến mắt phải (386)
  const browLeftDist = dist(70, 159);
  const browRightDist = dist(300, 386);
  const browRaise = (browLeftDist + browRightDist) / (2 * faceScale);

  // 3. Độ cau mày (Eyebrow Furrow Index):
  // Khoảng cách giữa hai đầu trong lông mày (55 và 285)
  const innerBrowDist = dist(55, 285);
  const browFurrow = innerBrowDist / faceScale;

  // 4. Ngưỡng kích hoạt cờ ngữ pháp NMF
  const isQuestionYesNo = baseline?.browRaise ? (browRaise > baseline.browRaise * 1.25) : (browRaise > 0.28);
  const isQuestionWh = baseline?.browFurrow ? (browFurrow < baseline.browFurrow * 0.75) : (browFurrow < 0.08);
  const isMouthCompressed = mar < 0.12 && lipHeight < 0.015;

  return {
    mar: parseFloat(mar.toFixed(3)),
    browRaise: parseFloat(browRaise.toFixed(3)),
    browFurrow: parseFloat(browFurrow.toFixed(3)),
    isQuestionYesNo,
    isQuestionWh,
    isMouthCompressed
  };
}
