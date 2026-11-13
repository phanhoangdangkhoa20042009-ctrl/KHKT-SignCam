/**
 * wristCentricNormalizer: Chuẩn hóa tọa độ bàn tay bất biến kích thước & khoảng cách
 * Kế thừa giải thuật từ repo Vietnamese-Sign-Language-Recognition:
 * 1. Tịnh tiến gốc cổ tay (Landmark 0) về gốc tọa độ (0, 0, 0).
 * 2. Tính độ dài chuẩn cơ sở (Palm Base Scale): Khoảng cách giữa cổ tay (0) và khớp gốc ngón giữa (9).
 * 3. Chuẩn hóa toàn bộ 21 điểm mốc: P_norm = (P - Wrist) / PalmScale.
 * Nhờ đó, người dùng đứng gần (30cm) hay đứng xa camera (1.5m), vector đặc trưng vẫn hoàn toàn bất biến!
 */

export function normalizeHandLandmarksWristCentric(landmarks, isFlipped = false) {
  if (!landmarks || landmarks.length < 21) return null;

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];

  // Tính khoảng cách cổ tay - gốc ngón giữa trong không gian 3D
  const dx = middleMcp.x - wrist.x;
  const dy = middleMcp.y - wrist.y;
  const dz = (middleMcp.z || 0) - (wrist.z || 0);
  const palmDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  
  // Tránh chia cho 0, đặt ngưỡng an toàn tối thiểu
  const palmScale = Math.max(0.01, palmDist);

  const normalized = [];

  for (let i = 0; i < 21; i++) {
    const pt = landmarks[i];
    let relX = (pt.x - wrist.x) / palmScale;
    const relY = (pt.y - wrist.y) / palmScale;
    const relZ = ((pt.z || 0) - (wrist.z || 0)) / palmScale;

    // Hỗ trợ lật trục X nếu ở chế độ gương soi hoặc thuận tay trái
    if (isFlipped) {
      relX = -relX;
    }

    normalized.push({
      x: Number(relX.toFixed(4)),
      y: Number(relY.toFixed(4)),
      z: Number(relZ.toFixed(4))
    });
  }

  return normalized;
}

/**
 * Trích xuất vector 63 chiều phẳng từ 21 điểm mốc đã chuẩn hóa
 */
export function extractWristCentricVector(landmarks, isFlipped = false) {
  const norm = normalizeHandLandmarksWristCentric(landmarks, isFlipped);
  if (!norm) return null;

  const vec = new Float32Array(63);
  for (let i = 0; i < 21; i++) {
    vec[i * 3]     = norm[i].x;
    vec[i * 3 + 1] = norm[i].y;
    vec[i * 3 + 2] = norm[i].z;
  }
  return vec;
}

/**
 * Chuẩn hóa vị trí cổ tay so với tâm ngực và độ rộng vai (Torso-Anchored)
 * @param {Object} wristPoint - Tọa độ cổ tay {x, y, z}
 * @param {Array} poseLandmarks - Mảng 33 điểm Pose (landmarks 11 và 12 là hai vai)
 * @returns {Object|null} Tọa độ chuẩn hóa {x, y, z}
 */
export function normalizeTorsoAnchoredWrist(wristPoint, poseLandmarks, isFlipped = false) {
  if (!wristPoint || !poseLandmarks || poseLandmarks.length < 13) {
    return { x: 0, y: 0, z: 0 };
  }

  const leftShoulder = poseLandmarks[11];
  const rightShoulder = poseLandmarks[12];
  if (!leftShoulder || !rightShoulder) {
    return { x: 0, y: 0, z: 0 };
  }

  // Tâm ngực giữa 2 vai
  const chestCenterX = (leftShoulder.x + rightShoulder.x) / 2;
  const chestCenterY = (leftShoulder.y + rightShoulder.y) / 2;
  const chestCenterZ = ((leftShoulder.z || 0) + (rightShoulder.z || 0)) / 2;

  // Chiều rộng vai
  const dx = rightShoulder.x - leftShoulder.x;
  const dy = rightShoulder.y - leftShoulder.y;
  const dz = (rightShoulder.z || 0) - (leftShoulder.z || 0);
  const shoulderWidth = Math.max(0.05, Math.sqrt(dx * dx + dy * dy + dz * dz));

  let relX = (wristPoint.x - chestCenterX) / shoulderWidth;
  const relY = (wristPoint.y - chestCenterY) / shoulderWidth;
  const relZ = ((wristPoint.z || 0) - chestCenterZ) / shoulderWidth;

  if (isFlipped) {
    relX = -relX;
  }

  return {
    x: Number(relX.toFixed(4)),
    y: Number(relY.toFixed(4)),
    z: Number(relZ.toFixed(4))
  };
}

/**
 * Trích xuất vector hệ tọa độ kép (Dual Coordinate Vector) 66 chiều:
 * - 63 chiều: Tọa độ ngón tay chuẩn hóa theo cổ tay (Local Handshape)
 * - 3 chiều: Tọa độ cổ tay chuẩn hóa theo xương ức/vai (Global Semantic Location)
 */
export function extractDualCoordinateVector(handLandmarks, poseLandmarks, isFlipped = false) {
  const handVec = extractWristCentricVector(handLandmarks, isFlipped);
  if (!handVec) return null;

  const dualVec = new Float32Array(66);
  dualVec.set(handVec, 0);

  const wrist = handLandmarks[0];
  const anchored = normalizeTorsoAnchoredWrist(wrist, poseLandmarks, isFlipped);
  dualVec[63] = anchored ? anchored.x : 0;
  dualVec[64] = anchored ? anchored.y : 0;
  dualVec[65] = anchored ? anchored.z : 0;

  return dualVec;
}
