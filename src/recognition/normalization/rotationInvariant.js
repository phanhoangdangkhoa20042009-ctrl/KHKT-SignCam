/**
 * Rotation Invariant Normalization for Hand Landmarks
 * Chuẩn hóa quay bàn tay về khung chuẩn (canonical frame) trước khi chạy DTW
 * Tham khảo: "Signer-independent sign language recognition with feature normalization" (Journals TUBITAK)
 *          "Skeleton-Based Data Augmentation for Sign Language Recognition" (MDPI)
 */

import { dist3D } from '../features/geometry.js';

/**
 * Ước tính mặt phẳng bàn tay (palm plane) từ 3 điểm mốc:
 * - Wrist (0): cổ tay
 * - Index MCP (5): gốc ngón trỏ
 * - Pinky MCP (17): gốc ngón út
 * Trả về vector pháp tuyến (normal) của mặt phẳng bàn tay
 */
export function estimatePalmNormal(landmarks) {
  if (!landmarks || landmarks.length < 18) {
    return { x: 0, y: 0, z: 1 };
  }

  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];

  const v1 = {
    x: indexMcp.x - wrist.x,
    y: indexMcp.y - wrist.y,
    z: (indexMcp.z || 0) - (wrist.z || 0)
  };
  const v2 = {
    x: pinkyMcp.x - wrist.x,
    y: pinkyMcp.y - wrist.y,
    z: (pinkyMcp.z || 0) - (wrist.z || 0)
  };

  const normal = {
    x: v1.y * v2.z - v1.z * v2.y,
    y: v1.z * v2.x - v1.x * v2.z,
    z: v1.x * v2.y - v1.y * v2.x
  };

  const len = Math.hypot(normal.x, normal.y, normal.z);
  if (len < 1e-6) return { x: 0, y: 0, z: 1 };

  return { x: normal.x / len, y: normal.y / len, z: normal.z / len };
}

/**
 * Ước tính vector hướng "tiến" của bàn tay (forward direction)
 * Từ cổ tay (0) trung bình của 2 MCP (5, 17) → chỉ về phía ngón tay
 */
export function estimatePalmForward(landmarks) {
  if (!landmarks || landmarks.length < 18) {
    return { x: 0, y: -1, z: 0 };
  }

  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];

  const forward = {
    x: (indexMcp.x + pinkyMcp.x) / 2 - wrist.x,
    y: (indexMcp.y + pinkyMcp.y) / 2 - wrist.y,
    z: ((indexMcp.z || 0) + (pinkyMcp.z || 0)) / 2 - (wrist.z || 0)
  };

  const len = Math.hypot(forward.x, forward.y, forward.z);
  if (len < 1e-6) return { x: 0, y: -1, z: 0 };

  return { x: forward.x / len, y: forward.y / len, z: forward.z / len };
}

/**
 * Ước tính vector "right" của bàn tay (từ pinky MCP -> index MCP)
 */
export function estimatePalmRight(landmarks) {
  if (!landmarks || landmarks.length < 18) {
    return { x: 1, y: 0, z: 0 };
  }

  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];

  const right = {
    x: indexMcp.x - pinkyMcp.x,
    y: indexMcp.y - pinkyMcp.y,
    z: (indexMcp.z || 0) - (pinkyMcp.z || 0)
  };

  const len = Math.hypot(right.x, right.y, right.z);
  if (len < 1e-6) return { x: 1, y: 0, z: 0 };

  return { x: right.x / len, y: right.y / len, z: right.z / len };
}
/**
 * Tạo ma trận quay từ khung tọa độ bàn tay (palm frame) về khung chuẩn (canonical frame)
 * Canonical frame: forward = (0, -1, 0), up = (0, 0, 1), right = (1, 0, 0)
 * Trả về ma trận 3x3 (row-major) để nhân với vector điểm mốc
 */
export function buildPalmToCanonicalMatrix(landmarks) {
  const forward = estimatePalmForward(landmarks);
  const normal = estimatePalmNormal(landmarks);
  const right = estimatePalmRight(landmarks);

  // Orthonormalize: right = normal × forward (đảm bảo right-hand rule)
  const rightOrtho = {
    x: normal.y * forward.z - normal.z * forward.y,
    y: normal.z * forward.x - normal.x * forward.z,
    z: normal.x * forward.y - normal.y * forward.x
  };

  // Ma trận quay từ palm frame -> canonical frame
  // Canonical axes: X=(1,0,0), Y=(0,-1,0), Z=(0,0,1)
  // Palm axes in world: rightOrtho, -forward, normal
  return [
    rightOrtho.x, -forward.x, normal.x,
    rightOrtho.y, -forward.y, normal.y,
    rightOrtho.z, -forward.z, normal.z
  ];
}

/**
 * Áp dụng ma trận quay 3x3 (row-major) cho một điểm
 */
function applyRotation(point, matrix) {
  const x = point.x || 0;
  const y = point.y || 0;
  const z = point.z || 0;

  return {
    x: matrix[0] * x + matrix[1] * y + matrix[2] * z,
    y: matrix[3] * x + matrix[4] * y + matrix[5] * z,
    z: matrix[6] * x + matrix[7] * y + matrix[8] * z
  };
}

/**
 * Chuẩn hóa một frame bàn tay 21 landmarks về khung chuẩn (canonical frame)
 * @param {Array} landmarks - 21 điểm MediaPipe HandLandmarker
 * @returns {Object} normalized landmarks + metadata
 */
export function normalizeHandFrame(landmarks) {
  if (!landmarks || landmarks.length < 21) {
    return {
      points: Array(21).fill({ x: 0, y: 0, z: 0 }),
      wrist: { x: 0, y: 0, z: 0 },
      scale: 1.0,
      rotation: 0,
      confidence: 0
    };
  }

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];

  // 1. Tính palm scale (khoảng cách wrist -> middle MCP)
  const scale = dist3D(wrist, middleMcp) || 0.1;

  // 2. Tính ma trận quay về khung chuẩn
  const matrix = buildPalmToCanonicalMatrix(landmarks);

  // 3. Dịch chuyển gốc về cổ tay (wrist = origin) + áp dụng quay + scale normalize
  const normalizedPoints = landmarks.map(pt => {
    const translated = {
      x: (pt.x - wrist.x) / scale,
      y: (pt.y - wrist.y) / scale,
      z: ((pt.z || 0) - (wrist.z || 0)) / scale
    };
    return applyRotation(translated, matrix);
  });

  // 4. Ước lượng góc quay trong mặt phẳng (in-plane rotation) để debug
  const indexMcpCanon = normalizedPoints[5];
  const inPlaneRotation = Math.atan2(indexMcpCanon.x, -indexMcpCanon.y);

  // 5. Confidence: dựa trên độ orthonormal của ma trận
  const det = matrix[0] * (matrix[4] * matrix[8] - matrix[5] * matrix[7])
            - matrix[1] * (matrix[3] * matrix[8] - matrix[5] * matrix[6])
            + matrix[2] * (matrix[3] * matrix[7] - matrix[4] * matrix[6]);
  const confidence = Math.min(1, Math.max(0, Math.abs(det)));

  return {
    points: normalizedPoints,
    wrist: { x: 0, y: 0, z: 0 },
    scale,
    rotation: inPlaneRotation,
    confidence,
    matrix
  };
}

/**
 * Chuẩn hóa landmarks thô (từ MediaPipe) trước khi extract features
 * Entry point chính cho pipeline mới
 * @param {Object} params - { leftHand: [], rightHand: [], pose: [] }
 * @returns {Object} landmarks đã normalize + metadata
 */
export function normalizeLandmarksBeforeFeatures({ leftHand, rightHand, pose }) {
  const result = { leftHand: null, rightHand: null, pose };

  if (leftHand && leftHand.length >= 21) {
    const norm = normalizeHandFrame(leftHand);
    result.leftHand = norm.points;
    result.leftMeta = { scale: norm.scale, rotation: norm.rotation, confidence: norm.confidence };
  }

  if (rightHand && rightHand.length >= 21) {
    const norm = normalizeHandFrame(rightHand);
    result.rightHand = norm.points;
    result.rightMeta = { scale: norm.scale, rotation: norm.rotation, confidence: norm.confidence };
  }

  return result;
}