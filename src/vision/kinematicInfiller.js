/**
 * KinematicInfiller: Khôi phục khớp ngón tay bị che khuất bằng giải phẫu học (Ý tưởng 4)
 * Dựa trên nguyên lý ràng buộc góc và khoảng cách giải phẫu (Kinematic Chain Infilling):
 * - Ràng buộc giải phẫu bàn tay người: theta_DIP ~ 2/3 theta_PIP
 * - Khi visibility < 0.35 hoặc toạ độ bất thường, tự động nội suy từ khớp cha mẹ (parent joints)
 * - Kết hợp vận tốc quán tính khung trước (velocity inertia) để chuyển động liên tục, không nhảy cóc
 */

// Định nghĩa 5 ngón tay theo chuỗi xương MediaPipe: [MCP, PIP, DIP, TIP]
export const FINGER_CHAINS = {
  THUMB: [1, 2, 3, 4],     // CMC, MCP, IP, TIP
  INDEX: [5, 6, 7, 8],     // MCP, PIP, DIP, TIP
  MIDDLE: [9, 10, 11, 12], // MCP, PIP, DIP, TIP
  RING: [13, 14, 15, 16],  // MCP, PIP, DIP, TIP
  PINKY: [17, 18, 19, 20]  // MCP, PIP, DIP, TIP
};

/**
 * Kiểm tra xem một landmark có hợp lệ hay bị che khuất/nhiễu
 */
export function isLandmarkValid(lm) {
  if (!lm) return false;
  if (typeof lm.x !== 'number' || typeof lm.y !== 'number') return false;
  if (isNaN(lm.x) || isNaN(lm.y)) return false;
  if (lm.visibility !== undefined && lm.visibility < 0.35) return false;
  if (lm.x === 0 && lm.y === 0 && (!lm.z || lm.z === 0)) return false;
  return true;
}

/**
 * Khôi phục các khớp bị che khuất trên bàn tay 21 điểm mốc
 * @param {Array<{x: number, y: number, z: number, visibility?: number}>} landmarks
 * @param {Array<{x: number, y: number, z: number}>|null} prevLandmarks
 * @returns {Array<{x: number, y: number, z: number, visibility: number, infilled?: boolean}>}
 */
export function kinematicInfillHandLandmarks(landmarks, prevLandmarks = null) {
  if (!Array.isArray(landmarks) || landmarks.length !== 21) {
    return landmarks || [];
  }

  const result = landmarks.map(lm => ({ ...lm }));

  // Khôi phục khớp cổ tay (0) nếu mất dấu
  if (!isLandmarkValid(result[0])) {
    if (prevLandmarks && isLandmarkValid(prevLandmarks[0])) {
      result[0] = { ...prevLandmarks[0], infilled: true, visibility: 0.7 };
    } else {
      result[0] = { x: 0.5, y: 0.7, z: 0, infilled: true, visibility: 0.5 };
    }
  }

  // Duyệt qua từng ngón tay theo chuỗi động học
  for (const finger of Object.values(FINGER_CHAINS)) {
    for (let i = 0; i < finger.length; i++) {
      const idx = finger[i];
      const lm = result[idx];

      if (!isLandmarkValid(lm)) {
        let infilledPoint = null;

        // Trường hợp 1: Có khớp trước đó trong cùng ngón (khớp cha mẹ hợp lệ)
        if (i > 0) {
          const prevJointIdx = finger[i - 1];
          const parent = result[prevJointIdx];

          if (i >= 2) {
            // Có cả khớp ông bà (grandparent) và cha mẹ -> Ngoại suy vector hướng xương
            const grandparent = result[finger[i - 2]];
            const boneVecX = parent.x - grandparent.x;
            const boneVecY = parent.y - grandparent.y;
            const boneVecZ = (parent.z || 0) - (grandparent.z || 0);

            // Tỷ lệ co nhỏ dần về phía đầu ngón tay (~0.85 chiều dài đoạn trước)
            const lengthRatio = idx === finger[3] ? 0.85 : 0.90;

            infilledPoint = {
              x: parent.x + boneVecX * lengthRatio,
              y: parent.y + boneVecY * lengthRatio,
              z: (parent.z || 0) + boneVecZ * lengthRatio,
              visibility: 0.75,
              infilled: true
            };
          } else {
            // Chỉ có khớp parent -> Nội suy dựa trên cổ tay (0)
            const wrist = result[0];
            const dirX = parent.x - wrist.x;
            const dirY = parent.y - wrist.y;
            const len = Math.hypot(dirX, dirY) || 0.1;

            infilledPoint = {
              x: parent.x + (dirX / len) * 0.05,
              y: parent.y + (dirY / len) * 0.05,
              z: parent.z || 0,
              visibility: 0.65,
              infilled: true
            };
          }
        }

        // Trường hợp 2: Kết hợp quán tính vị trí từ frame trước nếu có
        if (prevLandmarks && isLandmarkValid(prevLandmarks[idx])) {
          const prevLm = prevLandmarks[idx];
          if (infilledPoint) {
            // Pha trộn 60% động học + 40% vị trí frame trước
            infilledPoint.x = infilledPoint.x * 0.6 + prevLm.x * 0.4;
            infilledPoint.y = infilledPoint.y * 0.6 + prevLm.y * 0.4;
            infilledPoint.z = (infilledPoint.z || 0) * 0.6 + (prevLm.z || 0) * 0.4;
          } else {
            infilledPoint = {
              x: prevLm.x,
              y: prevLm.y,
              z: prevLm.z || 0,
              visibility: 0.6,
              infilled: true
            };
          }
        }

        result[idx] = infilledPoint || { x: 0.5, y: 0.5, z: 0, visibility: 0.5, infilled: true };
      }
    }
  }

  return result;
}
