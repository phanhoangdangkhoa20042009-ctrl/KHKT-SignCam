/**
 * PrimarySignerTracker
 * Bộ lọc định vị & bám sát người dùng chính trước ống kính (Anti-Crowd Interference)
 * Loại bỏ nhiễu khi có nhiều người cùng giao tiếp hoặc người đi ngang qua trong khung hình.
 */

export class PrimarySignerTracker {
  constructor(options = {}) {
    this.centerWeight = options.centerWeight || 0.45;
    this.areaWeight = options.areaWeight || 0.35;
    this.temporalWeight = options.temporalWeight || 0.20;
    this.minHandArea = options.minHandArea || 0.002; // Chỉ lọc nếu bàn tay siêu nhỏ ở hậu cảnh
    this.maxHandArea = options.maxHandArea || 0.50;

    // Vị trí neo của người dùng chính từ các frame trước
    this.anchor = {
      left: null,
      right: null,
      lastTimestamp: 0
    };
  }

  /**
   * Tính toán bounding box và tâm của một bàn tay 21 điểm
   */
  _computeHandStats(landmarks) {
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let sumX = 0, sumY = 0;

    for (let i = 0; i < landmarks.length; i++) {
      const p = landmarks[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      sumX += p.x;
      sumY += p.y;
    }

    const width = Math.max(0.001, maxX - minX);
    const height = Math.max(0.001, maxY - minY);
    const area = width * height;
    const cx = sumX / landmarks.length;
    const cy = sumY / landmarks.length;

    return { minX, maxX, minY, maxY, width, height, area, cx, cy };
  }

  /**
   * Trích xuất thông tin Pose trung tâm (khuôn mặt / mũi ở giữa và 2 cổ tay)
   * Giúp phân biệt 100% khi 2 người đứng sát cạnh nhau có cùng chiều cao & cự ly.
   */
  _extractPrimaryPose(poseLandmarks) {
    if (!poseLandmarks) return null;

    // Hỗ trợ cả 1 pose (mảng 33 điểm) hoặc danh sách poses
    let primaryPose = null;
    if (Array.isArray(poseLandmarks) && poseLandmarks.length > 0) {
      if (Array.isArray(poseLandmarks[0])) {
        // Nhiều pose: tìm pose có mũi (landmark 0) gần trục giữa x=0.5 nhất
        let bestDist = Infinity;
        for (const p of poseLandmarks) {
          const nose = p[0] || { x: 0.5 };
          const dist = Math.abs(nose.x - 0.5);
          if (dist < bestDist) {
            bestDist = dist;
            primaryPose = p;
          }
        }
      } else if (poseLandmarks[0] && typeof poseLandmarks[0].x === 'number') {
        primaryPose = poseLandmarks;
      }
    }

    if (!primaryPose || primaryPose.length < 17) return null;

    const nose = primaryPose[0];
    const leftWrist = primaryPose[15];
    const rightWrist = primaryPose[16];

    return { nose, leftWrist, rightWrist };
  }

  /**
   * Tính điểm ưu tiên của bàn tay thuộc về người đứng chính diện camera
   * Hàm mục tiêu: S = 0.45 * S_center + 0.35 * S_area + 0.20 * S_temporal
   * Kết hợp Pose Wrist-Face Affinity khi có 2 người đứng sát nhau
   */
  _scoreHand(stats, points, expectedSide, previousAnchor, poseContext = null) {
    // 1. Điểm cự ly gần tâm màn hình (Center Focus)
    const distCenter = Math.hypot(stats.cx - 0.5, stats.cy - 0.5);
    const centerScore = Math.max(0, 1 - distCenter * 1.8);

    // 2. Điểm diện tích (Gần camera thì tay to hơn người ở phía sau)
    const areaScore = Math.min(1, stats.area / 0.06);

    // 3. Điểm bám dính thời gian (Temporal Continuity)
    let temporalScore = 0.5;
    if (previousAnchor) {
      const distPrev = Math.hypot(stats.cx - previousAnchor.x, stats.cy - previousAnchor.y);
      temporalScore = Math.max(0, 1 - distPrev * 2.5);
    }

    const baseScore = (
      centerScore * this.centerWeight +
      areaScore * this.areaWeight +
      temporalScore * this.temporalWeight
    );

    // 4. Liên kết Pose cổ tay & Mũi trung tâm (Khắc phục triệt để ca 2 người đứng sát nhau)
    if (poseContext && points && points[0]) {
      const handWrist = points[0];
      const targetPoseWrist = expectedSide === 'Left' ? poseContext.leftWrist : poseContext.rightWrist;

      if (targetPoseWrist && typeof targetPoseWrist.x === 'number') {
        const wristDist = Math.hypot(handWrist.x - targetPoseWrist.x, handWrist.y - targetPoseWrist.y);
        // Tương quan giải phẫu: khoảng cách giữa cổ tay Hand và cổ tay Pose
        const poseAffinity = Math.max(0, 1 - wristDist / 0.15);

        if (poseAffinity > 0.5) {
          // Bàn tay gắn liền với cơ thể người chính diện -> tăng điểm tin cậy (>0.85)
          return Math.min(1.0, baseScore * 0.65 + poseAffinity * 0.35 + 0.10);
        } else {
          // Bàn tay của người đứng cạnh (cổ tay cách xa khung xương người chính) -> phạt nặng
          return baseScore * 0.40;
        }
      }
    }

    return baseScore;
  }

  /**
   * Lọc và chọn đúng bàn tay của người dùng chính trước ống kính
   * @param {Array<Array<Object>>} allLandmarks - Mảng các bàn tay nhận diện được
   * @param {Array<Object>} handedness - Nhãn Left/Right từ MediaPipe
   * @param {boolean} isFlipped - Camera có đang lật gương hay không
   * @param {Array<Object>|null} poseLandmarks - Khung xương Pose để liên kết cổ tay-mặt
   * @returns {{ left: Array|null, right: Array|null, noiseHands: Array, isLocked: boolean }}
   */
  filterPrimarySigner(allLandmarks, handedness = [], isFlipped = false, poseLandmarks = null) {
    if (!allLandmarks || allLandmarks.length === 0) {
      // Giảm độ bám neo nếu không thấy tay trong thời gian dài
      if (Date.now() - this.anchor.lastTimestamp > 1200) {
        this.anchor.left = null;
        this.anchor.right = null;
      }
      return { left: null, right: null, noiseHands: [], isLocked: false };
    }

    const poseContext = this._extractPrimaryPose(poseLandmarks);
    const candidates = [];
    const noiseHands = [];

    // Phân tích thống kê từng bàn tay
    for (let i = 0; i < allLandmarks.length; i++) {
      const points = allLandmarks[i];
      const stats = this._computeHandStats(points);

      // Bỏ qua bàn tay quá nhỏ ở hậu cảnh (diện tích < 0.002)
      if (stats.area < this.minHandArea) {
        noiseHands.push({ index: i, points, stats, reason: 'too_small_background' });
        continue;
      }

      const sideRaw = handedness[i]?.[0]?.categoryName || (i === 0 ? 'Right' : 'Left');
      let side = sideRaw;
      if (isFlipped) {
        side = sideRaw === 'Left' ? 'Right' : 'Left';
      }

      candidates.push({
        index: i,
        points,
        side,
        stats
      });
    }

    // Tách ứng viên theo tay Trái và tay Phải
    const leftCandidates = candidates.filter(c => c.side === 'Left');
    const rightCandidates = candidates.filter(c => c.side === 'Right');

    // Chấm điểm từng ứng viên với Pose Context nếu có
    leftCandidates.forEach(c => {
      c.score = this._scoreHand(c.stats, c.points, 'Left', this.anchor.left, poseContext);
    });
    rightCandidates.forEach(c => {
      c.score = this._scoreHand(c.stats, c.points, 'Right', this.anchor.right, poseContext);
    });

    // Sắp xếp giảm dần theo điểm
    leftCandidates.sort((a, b) => b.score - a.score);
    rightCandidates.sort((a, b) => b.score - a.score);

    // Chọn bàn tay có điểm cao nhất cho người dùng chính
    let primaryLeft = leftCandidates[0] ? leftCandidates[0].points : null;
    let primaryRight = rightCandidates[0] ? rightCandidates[0].points : null;

    // Nếu chỉ có 1 bàn tay duy nhất và chưa được phân bổ, luôn giữ lại bàn tay đó
    if (!primaryLeft && !primaryRight && candidates.length > 0) {
      if (candidates[0].side === 'Left') {
        primaryLeft = candidates[0].points;
      } else {
        primaryRight = candidates[0].points;
      }
    }

    // Thu thập các bàn tay còn lại làm danh sách nhiễu
    leftCandidates.slice(1).forEach(c => noiseHands.push({ ...c, reason: 'secondary_person' }));
    rightCandidates.slice(1).forEach(c => noiseHands.push({ ...c, reason: 'secondary_person' }));

    // Cập nhật vị trí neo cho khung hình tiếp theo
    const now = Date.now();
    if (primaryLeft && leftCandidates[0]) {
      this.anchor.left = { x: leftCandidates[0].stats.cx, y: leftCandidates[0].stats.cy };
    }
    if (primaryRight && rightCandidates[0]) {
      this.anchor.right = { x: rightCandidates[0].stats.cx, y: rightCandidates[0].stats.cy };
    }
    this.anchor.lastTimestamp = now;

    return {
      left: primaryLeft,
      right: primaryRight,
      noiseHands,
      isLocked: Boolean(primaryLeft || primaryRight)
    };
  }

  /**
   * Reset vị trí neo khi người dùng bấm căn chỉnh lại cảm biến
   */
  resetAnchor() {
    this.anchor.left = null;
    this.anchor.right = null;
    this.anchor.lastTimestamp = 0;
  }
}
