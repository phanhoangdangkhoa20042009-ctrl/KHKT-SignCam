/**
 * ObstacleAvoidanceSystem
 * Hệ thống thông minh phát hiện, tính toán khoảng cách và cảnh báo tránh vật cản chủ động cho người khiếm thị.
 * Tích hợp thuật toán Pinhole Camera Model ước lượng cự ly (mét), phân vùng nguy cơ 3D,
 * thuyết minh điều hướng âm thanh không gian và xung rung phản hồi Haptic.
 */

// Kích thước chiều cao thực tế ước tính (mét) của các loại đối tượng
const REAL_HEIGHTS = {
  person: 1.7,
  car: 1.5,
  motorcycle: 1.15,
  bicycle: 1.0,
  bus: 2.8,
  truck: 2.6,
  dog: 0.55,
  cat: 0.35,
  horse: 1.6,
  chair: 0.85,
  couch: 0.85,
  bench: 0.75,
  'traffic light': 2.5,
  'stop sign': 2.0,
  'fire hydrant': 0.7,
  'potted plant': 0.6,
  pole: 3.0,
  stairs: 0.9,
  obstacle: 0.8
};

import { estimateForDetection, createDistanceSmoother } from '../distanceEstimator.js';

export class ObstacleAvoidanceSystem {
  constructor(options = {}) {
    this.speaker = options.speaker || null;
    this.focalLength = options.focalLength || 520; // Tiêu cự camera ước tính
    this.criticalDistance = options.criticalDistance || 1.1; // Cực độ nguy hiểm (dưới 1.1m)
    this.warningDistance = options.warningDistance || 2.6; // Cảnh báo chú ý (1.1m - 2.6m)
    this.minScore = options.minScore ?? 0.40; // Phase 5: chi tin detection co score >= 0.40, khop InfraredObjectDetector.scoreThreshold
    this.audioSpeechEnabled = options.audioSpeechEnabled !== false;
    this.hapticEnabled = options.hapticEnabled !== false;

    this.lastSpokenText = '';
    this.lastSpeechTime = 0;
    this.lastRiskLevel = 'SAFE';
    this.speechDebounceMs = options.speechDebounceMs || 10000; // Giãn cách tối thiểu 10 giây để chống spam nói liên tục

    // Lịch sử vị trí các vật thể để tính toán tốc độ tiếp cận (Time-to-Collision)
    this._trackedObjects = new Map();
    this._distanceSmoother = createDistanceSmoother(11);
    this.distanceCalibration = { focalPx: options.focalLength || 520, cameraHeightM: options.cameraHeightM || null, pitchDeg: options.pitchDeg || 0 };
  }

  setDistanceCalibration(calib) {
    if (!calib) return this.distanceCalibration;
    if (calib.focalPx) { this.distanceCalibration.focalPx = calib.focalPx; this.focalLength = calib.focalPx; }
    if (calib.cameraHeightM) this.distanceCalibration.cameraHeightM = calib.cameraHeightM;
    if (calib.pitchDeg !== undefined) this.distanceCalibration.pitchDeg = calib.pitchDeg;
    if (this._distanceSmoother) this._distanceSmoother.reset();
    return this.distanceCalibration;
  }

  /**
   * Tính toán khoảng cách và mức độ rủi ro từ danh sách phát hiện
   * @param {Array<Object>} detections
   * @param {number} frameWidth
   * @param {number} frameHeight
   * @returns {Object} { blips, primaryThreat, recommendedAction, safetyStatus }
   */
  evaluateObstacles(detections, frameWidth = 640, frameHeight = 480, timestamp = null) {
    const now = typeof timestamp === 'number' ? timestamp : performance.now();
    const blips = [];
    let highestThreat = null;

    // Đếm mật độ vật cản bên trái và bên phải để đề xuất hướng né
    let leftCount = 0;
    let rightCount = 0;

    for (const det of detections) {
      const box = det.box;
      const label = det.label;
      // Phase 5: bo detection diem thap — khong dung de tinh khoang cach hay ket luan an toan. Neu score khong co thi giu lai de khong vo test/caller cu, chi loc khi la so.
      if (typeof det.score === 'number' && det.score < this.minScore) continue;

      // BỘ LỌC GẬY DÒ ĐƯỜNG KHIẾM THỊ (White Cane Sweep Exclusion Filter)
      // Người khiếm thị cầm gậy dò đường quét qua lại liên tục ở tầm thấp.
      // Cây gậy có đặc trưng thanh mảnh (h/w > 4.0) và nằm ở nửa dưới khung hình (y + h > 0.60).
      const isWhiteCane = (label === 'cane') || 
        ((box.h / (box.w || 0.01) > 4.0) && ((box.y + box.h) > 0.60));
      if (isWhiteCane) {
        // Loại trừ gậy, không coi là vật cản đe dọa để chống spam còi hú/loa
        continue;
      }

      const realHeight = REAL_HEIGHTS[label] || 0.8;

      // Ước tính cự ly D = (H_real * focalLength) / (pixelHeight)
      const pixelHeight = Math.max(12, box.h * frameHeight);
      const _distEst = estimateForDetection(det, frameHeight, this.distanceCalibration);
      let distanceMeters = _distEst && _distEst.distanceM !== null && _distEst.distanceM !== undefined ? _distEst.distanceM : (realHeight * this.focalLength) / pixelHeight;
      const distanceMethod = _distEst && _distEst.distanceM !== null && _distEst.distanceM !== undefined ? _distEst.method : 'size';
      const distanceZone = _distEst ? _distEst.zone : 'unknown';
      const _smoothed = this._distanceSmoother ? this._distanceSmoother.push(label + '|' + Math.round((box.centerX || 0.5) * 10), distanceMeters) : null;
      if (_smoothed !== null && _smoothed !== undefined) distanceMeters = _smoothed;
      distanceMeters = Math.max(0.4, Math.min(8.0, Number(distanceMeters.toFixed(1))));

      // Góc lệch ngang: centerX = 0.5 là chính giữa (0°), 0.0 là -45° (trái), 1.0 là +45° (phải)
      const angleDeg = Math.round((box.centerX - 0.5) * 90);
      let sector = 'CENTER';
      if (box.centerX < 0.38) {
        sector = 'LEFT';
        leftCount++;
      } else if (box.centerX > 0.62) {
        sector = 'RIGHT';
        rightCount++;
      }

      // Ý TƯỞNG 24: Ước tính thời gian va chạm TTC = Area / (dArea/dt)
      const area = (box.w || 0.1) * (box.h || 0.1);
      const trackKey = `${label}_${sector}`;
      const prevTrack = this._trackedObjects.get(trackKey);
      let ttcSeconds = null;
      let isImminentCollision = false;

      if (prevTrack) {
        const timeDiff = now - prevTrack.time;
        if (timeDiff <= 2500) {
          const dt = timeDiff > 0 ? timeDiff / 1000 : 0.05; // Giây
          const dAreaDt = (area - prevTrack.area) / dt;
          if (dAreaDt > 0.04) { // Diện tích nở nhanh về phía camera
            ttcSeconds = Number((area / dAreaDt).toFixed(2));
            if (ttcSeconds > 0 && ttcSeconds < 1.4 && (area > 0.12 || distanceMeters < 2.8)) {
              isImminentCollision = true;
            }
          }
        }
      }
      this._trackedObjects.set(trackKey, { area, time: now, distanceMeters, centerX: box.centerX });

      // Xác định mức độ nguy cơ rủi ro
      let riskLevel = 'SAFE'; // SAFE | WARNING | DANGER
      if (isImminentCollision || distanceMeters <= this.criticalDistance) {
        riskLevel = 'DANGER';
      } else if (distanceMeters <= this.warningDistance) {
        riskLevel = 'WARNING';
      }

      const blip = {
        id: `${det.label}_${Math.round(box.centerX * 100)}`,
        label: det.vietnameseName,
        rawLabel: det.label,
        icon: det.icon,
        category: det.categoryType,
        distanceM: distanceMeters,
        angleDeg,
        sector,
        riskLevel,
        score: det.score,
        centerX: box.centerX,
        centerY: box.centerY,
        area,
        ttcSeconds,
        isImminentCollision,
        distanceMethod,
        distanceZone
      };

      blips.push(blip);

      // Tìm mối đe dọa lớn nhất (khoảng cách gần nhất hoặc đang lao tới nhanh nhất)
      if (!highestThreat) {
        highestThreat = blip;
      } else if (blip.isImminentCollision && !highestThreat.isImminentCollision) {
        highestThreat = blip;
      } else if (blip.riskLevel === 'DANGER' && highestThreat.riskLevel !== 'DANGER') {
        highestThreat = blip;
      } else if (distanceMeters < highestThreat.distanceM && (!highestThreat.isImminentCollision || blip.isImminentCollision)) {
        highestThreat = blip;
      }
    }

    // Phase 5: khong ket luan an toan khi khong co blip nao — mac dinh UNKNOWN, chi CLEAR khi co detection tin cay va deu o xa.
    let recommendedAction = 'Chưa có dữ liệu nhận diện đáng tin cậy trong lần kiểm tra này. Không kết luận an toàn — hãy bật camera, cấp quyền và di chuyển thận trọng.';
    let safetyStatus = 'UNKNOWN';
    if (blips.length > 0) {
      recommendedAction = 'Lối đi phía trước thông thoáng. Tiếp tục di chuyển an toàn.';
      safetyStatus = 'CLEAR';
    }

    if (highestThreat) {
      if (highestThreat.isImminentCollision) {
        safetyStatus = 'DANGER';
        const ttcStr = highestThreat.ttcSeconds ? `${highestThreat.ttcSeconds}s` : '1.0s';
        recommendedAction = `⚠️ NGUY CẤP: ${highestThreat.label} đang lao tới rất nhanh (va chạm trong ${ttcStr})! Hãy dừng lại hoặc né sang bên ngay!`;
      } else if (highestThreat.riskLevel === 'DANGER') {
        safetyStatus = 'DANGER';
        if (highestThreat.sector === 'CENTER') {
          const steerRight = leftCount >= rightCount;
          recommendedAction = steerRight
            ? `⚠️ CẨN THẬN: ${highestThreat.label} ${highestThreat.distanceM}m ngay trước mặt! Hãy bước sang PHẢI 2 bước.`
            : `⚠️ CẨN THẬN: ${highestThreat.label} ${highestThreat.distanceM}m ngay trước mặt! Hãy bước sang TRÁI 2 bước.`;
        } else if (highestThreat.sector === 'LEFT') {
          recommendedAction = `⚠️ Cảnh báo: ${highestThreat.label} ${highestThreat.distanceM}m bên trái! Giữ khoảng cách, lùi sang phải.`;
        } else {
          recommendedAction = `⚠️ Cảnh báo: ${highestThreat.label} ${highestThreat.distanceM}m bên phải! Giữ khoảng cách, lùi sang trái.`;
        }
      } else if (highestThreat.riskLevel === 'WARNING') {
        safetyStatus = 'CAUTION';
        const sectorText = highestThreat.sector === 'CENTER' ? 'phía trước' : (highestThreat.sector === 'LEFT' ? 'bên trái' : 'bên phải');
        recommendedAction = `Chú ý: ${highestThreat.label} cách ${highestThreat.distanceM}m ${sectorText}.`;
      }
    }

    // Kích hoạt phản hồi âm thanh & rung nếu có mối nguy
    if (highestThreat && (highestThreat.riskLevel === 'DANGER' || highestThreat.riskLevel === 'WARNING')) {
      this._triggerFeedback(highestThreat, recommendedAction, now);
    }

    return {
      blips,
      primaryThreat: highestThreat,
      recommendedAction,
      safetyStatus
    };
  }

  /**
   * Kích hoạt thuyết minh giọng nói và rung xúc giác Haptic
   */
  _triggerFeedback(threat, speechText, now) {
    // 1. Rung xúc giác
    if (this.hapticEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        if (threat.riskLevel === 'DANGER') {
          navigator.vibrate([180, 70, 180, 70, 250]); // Nhịp rung dồn dập báo động
        } else {
          navigator.vibrate([90]); // Nhịp rung nhẹ nhắc nhở
        }
      } catch (e) {
        // Trình duyệt không hỗ trợ rung
      }
    }

    // 2. Thuyết minh giọng nói tiếng Việt chuẩn bản địa (Không spam, không dùng voice tiếng Anh)
    if (!this.audioSpeechEnabled) {
      return;
    }

    const isCritical = threat.riskLevel === 'DANGER';
    const isEscalation = (threat.riskLevel !== this.lastRiskLevel) && isCritical;
    const debounceLimit = isCritical ? 8000 : this.speechDebounceMs;

    // Chỉ phát âm khi có nguy cơ va chạm khẩn cấp và đã đủ khoảng cách thời gian
    if (!isEscalation && (now - this.lastSpeechTime < debounceLimit)) {
      return;
    }

    this.lastSpeechTime = now;
    this.lastSpokenText = speechText;
    this.lastRiskLevel = threat.riskLevel;

    if (this.speaker && typeof this.speaker.speak === 'function') {
      this.speaker.speak(speechText, 'vi', isCritical);
    }
  }

  /**
   * Đọc to trạng thái môi trường tức thời khi người dùng bấm phím tắt Spacebar hoặc nhấn nút Voiceover
   */
  announceCurrentEnvironment(latestEvaluation) {
    let text = 'Môi trường xung quanh: ';
    if (!latestEvaluation || !latestEvaluation.blips || latestEvaluation.blips.length === 0) {
      text += 'Chưa có dữ liệu nhận diện đáng tin cậy trong lần kiểm tra này. Không kết luận an toàn — hãy bật camera, cấp quyền và di chuyển thận trọng.';
    } else {
      const threatCount = latestEvaluation.blips.length;
      text += `Phát hiện ${threatCount} đối tượng. ${latestEvaluation.recommendedAction}`;
    }

    if (this.speaker && typeof this.speaker.speak === 'function') {
      this.speaker.speak(text, 'vi', true);
    }
  }
}
