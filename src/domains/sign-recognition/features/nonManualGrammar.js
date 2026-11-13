/**
 * Non-Manual Grammar Engine for Vietnamese Sign Language (VSL)
 * 
 * Bộ giải mã cú pháp & ngữ nghĩa từ Biểu cảm nét mặt (FACS Action Units) và Chuyển động học đầu (Head Kinematics).
 * Ngôn ngữ ký hiệu VSL sử dụng Non-Manual Markers (NMM) để xác lập:
 * 1. POLAR_QUESTION (Nghi vấn Yes/No): Lông mày nhướng cao (AU1+AU2), mắt mở to (AU5), đầu hơi nhoài trước.
 * 2. WH_QUESTION (Nghi vấn từ để hỏi Ai/Gì/Đâu/Sao): Chau mày (AU4 co lại), nheo mắt (AU7), đầu hơi chúi.
 * 3. NEGATION (Phủ định): Lắc đầu (Head shake) có tính chu kỳ quanh trục Yaw kèm hạ khóe môi (AU15).
 * 4. AFFIRMATION (Khẳng định): Gật đầu (Head nod) dứt khoát quanh trục Pitch.
 * 5. CONDITIONAL_TOPIC (Chủ đề / Điều kiện): Nhướng mày giữ nhịp ở đầu câu / ranh giới mệnh đề.
 * 6. NEUTRAL (Bình thường).
 * 
 * Thiết kế Zero-GC: Dùng Float32Array Circular Buffer để theo dõi chuỗi thời gian (500-750ms).
 */

import { FAU_INDICES, FAU_VECTOR_DIM } from './facialActionUnits.js';
import { predictNonManualMarker } from './nonManualGrammarModel.js';

export const GrammaticalMarkers = {
  NEUTRAL: 'NEUTRAL',
  POLAR_QUESTION: 'POLAR_QUESTION',
  WH_QUESTION: 'WH_QUESTION',
  NEGATION: 'NEGATION',
  AFFIRMATION: 'AFFIRMATION',
  CONDITIONAL_TOPIC: 'CONDITIONAL_TOPIC'
};

export class NonManualGrammarEngine {
  /**
   * @param {Object} options
   * @param {number} [options.windowSize=36] - Kích thước cửa sổ trượt (36 frames ~ 600ms ở 60 FPS)
   * @param {number} [options.minShakeCrossings=2] - Số lần đổi dấu góc Yaw tối thiểu để kích hoạt Lắc đầu
   * @param {number} [options.minShakeAmplitude=0.10] - Biên độ góc lắc đầu tối thiểu (radians)
   * @param {number} [options.minNodAmplitude=0.12] - Biên độ gật đầu tối thiểu (radians)
   */
  constructor(options = {}) {
    this.windowSize = options.windowSize || 36;
    this.minShakeCrossings = options.minShakeCrossings || 2;
    this.minShakeAmplitude = options.minShakeAmplitude || 0.10; // ~5.7 độ
    this.minNodAmplitude = options.minNodAmplitude || 0.12;     // ~6.9 độ

    // Vùng đệm tĩnh dạng Ring Buffer cho chuỗi thời gian (Zero-GC)
    this.yawHistory = new Float32Array(this.windowSize);
    this.pitchHistory = new Float32Array(this.windowSize);
    this.timeHistory = new Float64Array(this.windowSize);
    this.au1History = new Float32Array(this.windowSize);
    this.au4History = new Float32Array(this.windowSize);

    // Preallocated 16D NMM vector for Zero-GC ML inference
    this.nmmVector = new Float32Array(16);

    this.head = 0;
    this.count = 0;

    // Cache kết quả trả về để không tạo object mới mỗi frame (Zero-GC)
    this._resultCache = {
      grammaticalMarker: GrammaticalMarkers.NEUTRAL,
      confidence: 0,
      mlPrediction: {
        predictedMarker: GrammaticalMarkers.NEUTRAL,
        confidence: 0,
        probabilities: {}
      },
      motion: {
        headShake: false,
        headNod: false,
        forwardTilt: false,
        yawAmplitude: 0,
        pitchDelta: 0
      },
      actionUnits: {
        innerBrowRaise: 0,
        outerBrowRaise: 0,
        browLowerer: 0,
        lidOpen: 0,
        smile: 0,
        frown: 0,
        jawOpen: 0
      }
    };
  }

  reset() {
    this.head = 0;
    this.count = 0;
    this.yawHistory.fill(0);
    this.pitchHistory.fill(0);
    this.timeHistory.fill(0);
    this.au1History.fill(0);
    this.au4History.fill(0);
    this.nmmVector.fill(0);
  }

  /**
   * Cập nhật và phân giải ngữ pháp phi thủ thế từ vector FAU thời gian thực
   * @param {Float32Array} fauVector - Vector 14 chiều từ extractFacialActionUnits
   * @param {number} timestamp - Thời gian hiện tại (ms)
   * @returns {typeof this._resultCache}
   */
  processFrame(fauVector, timestamp = performance.now()) {
    if (!fauVector || fauVector.length < FAU_VECTOR_DIM || fauVector[FAU_INDICES.IPD] <= 0) {
      this._resultCache.grammaticalMarker = GrammaticalMarkers.NEUTRAL;
      this._resultCache.confidence = 0;
      this._resultCache.motion.headShake = false;
      this._resultCache.motion.headNod = false;
      this._resultCache.motion.forwardTilt = false;
      return this._resultCache;
    }

    const currentYaw = fauVector[FAU_INDICES.HEAD_YAW];
    const currentPitch = fauVector[FAU_INDICES.HEAD_PITCH];
    const currentAU1 = fauVector[FAU_INDICES.AU1_INNER_BROW_RAISE];
    const currentAU2 = fauVector[FAU_INDICES.AU2_OUTER_BROW_RAISE];
    const currentAU4 = fauVector[FAU_INDICES.AU4_BROW_LOWERER];
    const currentAU5 = (fauVector[FAU_INDICES.AU5_LID_OPEN_LEFT] + fauVector[FAU_INDICES.AU5_LID_OPEN_RIGHT]) * 0.5;
    const currentAU12 = (fauVector[FAU_INDICES.AU12_SMILE_LEFT] + fauVector[FAU_INDICES.AU12_SMILE_RIGHT]) * 0.5;
    const currentAU15 = (fauVector[FAU_INDICES.AU15_FROWN_LEFT] + fauVector[FAU_INDICES.AU15_FROWN_RIGHT]) * 0.5;
    const currentAU25 = fauVector[FAU_INDICES.AU25_JAW_OPEN];

    // Cập nhật giá trị vào Ring Buffer
    const idx = this.head;
    this.yawHistory[idx] = currentYaw;
    this.pitchHistory[idx] = currentPitch;
    this.timeHistory[idx] = timestamp;
    this.au1History[idx] = currentAU1;
    this.au4History[idx] = currentAU4;

    this.head = (this.head + 1) % this.windowSize;
    if (this.count < this.windowSize) {
      this.count++;
    }

    // Sao chép chỉ số hành động vào cache
    const au = this._resultCache.actionUnits;
    au.innerBrowRaise = currentAU1;
    au.outerBrowRaise = currentAU2;
    au.browLowerer = currentAU4;
    au.lidOpen = currentAU5;
    au.smile = currentAU12;
    au.frown = currentAU15;
    au.jawOpen = currentAU25;

    // Phân tích chuyển động động học của đầu nếu đủ tối thiểu 8 frames (~130ms)
    let headShake = false;
    let headNod = false;
    let forwardTilt = false;
    let yawAmp = 0;
    let pitchDelta = 0;
    let crossings = 0;

    if (this.count >= 8) {
      // 1. Phân tích Dao động Lắc đầu (Head Shake - Yaw Zero Crossings)
      let minYaw = Infinity;
      let maxYaw = -Infinity;
      let sumYaw = 0;

      for (let i = 0; i < this.count; i++) {
        const y = this.yawHistory[i];
        sumYaw += y;
        if (y < minYaw) minYaw = y;
        if (y > maxYaw) maxYaw = y;
      }

      const meanYaw = sumYaw / this.count;
      yawAmp = (maxYaw - minYaw);

      if (yawAmp >= this.minShakeAmplitude) {
        let lastSign = 0;
        // Quét tuần tự theo thứ tự thời gian
        const startIdx = this.count < this.windowSize ? 0 : this.head;
        for (let step = 0; step < this.count; step++) {
          const bufferIdx = (startIdx + step) % this.windowSize;
          const diff = this.yawHistory[bufferIdx] - meanYaw;
          const sign = diff > 0.03 ? 1 : (diff < -0.03 ? -1 : 0);
          if (sign !== 0) {
            if (lastSign !== 0 && sign !== lastSign) {
              crossings++;
            }
            lastSign = sign;
          }
        }
        if (crossings >= this.minShakeCrossings) {
          headShake = true;
        }
      }

      // 2. Phân tích Gật đầu (Head Nod - Pitch Downward Excursion)
      let minPitch = Infinity;
      let maxPitch = -Infinity;
      for (let i = 0; i < this.count; i++) {
        const p = this.pitchHistory[i];
        if (p < minPitch) minPitch = p;
        if (p > maxPitch) maxPitch = p;
      }
      pitchDelta = maxPitch - minPitch;

      // Khi gật đầu, pitch sẽ có biên độ thay đổi đáng kể và quay về lại vị trí
      if (pitchDelta >= this.minNodAmplitude) {
        headNod = true;
      }

      // 3. Phân tích Nhoài đầu về trước (Forward Tilt: pitch hơi hướng xuống)
      if (currentPitch < -0.06 && currentPitch > -0.35) {
        forwardTilt = true;
      }

      // 4. Trích xuất vector 16D NMM cho mô hình học máy On-Device Random Forest
      this.nmmVector[0] = currentAU1;
      this.nmmVector[1] = currentAU2;
      this.nmmVector[2] = currentAU4;
      this.nmmVector[3] = currentAU5;
      this.nmmVector[4] = currentAU12;
      this.nmmVector[5] = currentAU15;
      this.nmmVector[6] = currentAU25;
      this.nmmVector[7] = currentPitch;
      this.nmmVector[8] = currentYaw;
      this.nmmVector[9] = fauVector[FAU_INDICES.HEAD_ROLL] || 0;
      this.nmmVector[10] = yawAmp;
      this.nmmVector[11] = crossings;
      this.nmmVector[12] = pitchDelta;
      this.nmmVector[13] = pitchDelta;
      this.nmmVector[14] = Math.abs(currentAU2 - currentAU1);
      this.nmmVector[15] = Math.sqrt(yawAmp * yawAmp + pitchDelta * pitchDelta);

      this._resultCache.mlPrediction = predictNonManualMarker(this.nmmVector);
    } else {
      this.nmmVector[0] = currentAU1;
      this.nmmVector[1] = currentAU2;
      this.nmmVector[2] = currentAU4;
      this.nmmVector[3] = currentAU5;
      this.nmmVector[4] = currentAU12;
      this.nmmVector[5] = currentAU15;
      this.nmmVector[6] = currentAU25;
      this.nmmVector[7] = currentPitch;
      this.nmmVector[8] = currentYaw;
      this.nmmVector[9] = fauVector[FAU_INDICES.HEAD_ROLL] || 0;
      this.nmmVector[10] = 0;
      this.nmmVector[11] = 0;
      this.nmmVector[12] = 0;
      this.nmmVector[13] = 0;
      this.nmmVector[14] = Math.abs(currentAU2 - currentAU1);
      this.nmmVector[15] = 0;

      this._resultCache.mlPrediction = predictNonManualMarker(this.nmmVector);
    }

    this._resultCache.motion.headShake = headShake;
    this._resultCache.motion.headNod = headNod;
    this._resultCache.motion.forwardTilt = forwardTilt;
    this._resultCache.motion.yawAmplitude = parseFloat(yawAmp.toFixed(3));
    this._resultCache.motion.pitchDelta = parseFloat(pitchDelta.toFixed(3));

    // Phân giải Cú pháp Ngữ pháp VSL (VSL Grammatical Decision Logic)
    let marker = GrammaticalMarkers.NEUTRAL;
    let confidence = 0;

    // Ưu tiên 1: Phủ định (Negation)
    // Người điếc biểu thị phủ định bằng: Lắc đầu có tính chu kỳ, hoặc hạ khóe miệng bĩu môi (AU15)
    if (headShake) {
      marker = GrammaticalMarkers.NEGATION;
      confidence = Math.min(1.0, 0.70 + (yawAmp / 0.3) * 0.3);
    } else if (currentAU15 > 0.50 && yawAmp > 0.06) {
      marker = GrammaticalMarkers.NEGATION;
      confidence = 0.72;
    }
    // Ưu tiên 2: Khẳng định (Affirmation - Gật đầu)
    else if (headNod && !headShake) {
      marker = GrammaticalMarkers.AFFIRMATION;
      confidence = Math.min(1.0, 0.65 + (pitchDelta / 0.25) * 0.35);
    }
    // Ưu tiên 3: Câu hỏi Yes/No (Polar Question)
    // Đặc trưng: Nhướng mày (AU1+AU2), mở to mắt (AU5), có thể kèm đầu nhoài trước
    else if (currentAU1 > 0.40 && currentAU2 > 0.30) {
      marker = GrammaticalMarkers.POLAR_QUESTION;
      const browConfidence = (currentAU1 + currentAU2) * 0.5;
      confidence = Math.min(1.0, 0.60 + browConfidence * 0.35 + (forwardTilt ? 0.05 : 0));
    }
    // Ưu tiên 4: Câu hỏi Wh- (Wh-question: Ai, Gì, Ở đâu, Khi nào, Tại sao)
    // Đặc trưng: Cau mày (AU4 Corrugator co thắt), mắt nheo (AU5 thấp), đầu chúi nhẹ
    else if (currentAU4 > 0.42) {
      marker = GrammaticalMarkers.WH_QUESTION;
      confidence = Math.min(1.0, 0.60 + currentAU4 * 0.40);
    }
    // Ưu tiên 5: Mệnh đề điều kiện / Topic (Conditional Clause)
    // Nhướng mày nhẹ ở mức vừa phải nhưng kéo dài
    else if (currentAU1 > 0.30 && !headShake && !headNod) {
      marker = GrammaticalMarkers.CONDITIONAL_TOPIC;
      confidence = 0.58;
    }

    // Hợp nhất suy luận (Fusing Rules + Machine Learning Model)
    const ml = this._resultCache.mlPrediction;
    if (marker === GrammaticalMarkers.NEUTRAL && ml.predictedMarker !== GrammaticalMarkers.NEUTRAL && ml.confidence >= 0.75) {
      marker = ml.predictedMarker;
      confidence = ml.confidence;
    } else if (marker !== GrammaticalMarkers.NEUTRAL && ml.predictedMarker === marker) {
      confidence = Math.min(1.0, confidence * 0.75 + ml.confidence * 0.25);
    }

    this._resultCache.grammaticalMarker = marker;
    this._resultCache.confidence = parseFloat(confidence.toFixed(2));

    return this._resultCache;
  }
}
