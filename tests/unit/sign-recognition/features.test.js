import { describe, it, expect } from 'vitest';
import { extractHandFeatures, HAND_FEATURE_DIM, extractFingertipMicroVelocities } from '@/recognition/features/handFeatures.js';
import { extractPovArm, extractPovFrameVector, isEgoHand, POV_FRAME_DIM } from '@/recognition/features/povFeatures.js';
import { extractObserverArm, extractObserverFrameVector, OBSERVER_FRAME_DIM } from '@/recognition/features/observerFeatures.js';
import { extractFaceNonManualFeatures } from '@/vision/faceEngine.js';
import { kinematicInfillHandLandmarks } from '@/vision/kinematicInfiller.js';

describe('features - Kinematic Arm & Hand Extraction', () => {
  it('Ego-filter phân biệt chính xác tay người đeo mũ và tay người đối diện', () => {
    // Tay người đeo mũ (POV): Cổ tay ở đáy khung hình (y = 0.8), ngón tay vươn lên (y = 0.4)
    const egoHand = Array.from({ length: 21 }, (_, i) => ({
      x: 0.5,
      y: 0.8 - (i * 0.02),
      z: 0
    }));
    expect(isEgoHand(egoHand)).toBe(true);

    // Tay người đối diện thò vào từ phía trên: Cổ tay ở đỉnh khung hình (y = 0.1), ngón tay chúc xuống (y = 0.4)
    const foreignHand = Array.from({ length: 21 }, (_, i) => ({
      x: 0.5,
      y: 0.1 + (i * 0.02),
      z: 0
    }));
    expect(isEgoHand(foreignHand)).toBe(false);
  });

  it('Bàn tay rỗng trả về vector 69 chiều toàn số 0', () => {
    const empty = extractHandFeatures(null);
    expect(empty).toHaveLength(HAND_FEATURE_DIM);
    expect(empty.every(x => x === 0)).toBe(true);
  });

  it('Vector POV trích xuất đúng 162 chiều', () => {
    const povVec = extractPovFrameVector(null, null);
    expect(povVec).toHaveLength(POV_FRAME_DIM);
    expect(povVec).toHaveLength(162);
  });

  it('Vector Observer trích xuất đúng 162 chiều', () => {
    const obsVec = extractObserverFrameVector(null, null, null);
    expect(obsVec).toHaveLength(OBSERVER_FRAME_DIM);
    expect(obsVec).toHaveLength(162);
  });
});

describe('Task 1.3 (Ý tưởng 3): Trích xuất đặc trưng phi thủ ngữ (NMF) từ Face Mesh', () => {
  // Tạo giả lập 478 điểm mốc khuôn mặt
  const createMockFace = () => {
    const lms = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    // 1: sống mũi, 152: cằm
    lms[1] = { x: 0.5, y: 0.4, z: 0 };
    lms[152] = { x: 0.5, y: 0.8, z: 0 }; // faceScale = 0.4
    // 13: môi trên, 14: môi dưới
    lms[13] = { x: 0.5, y: 0.60, z: 0 };
    lms[14] = { x: 0.5, y: 0.65, z: 0 }; // height = 0.05
    // 61: khóe trái, 291: khóe phải
    lms[61] = { x: 0.45, y: 0.62, z: 0 };
    lms[291] = { x: 0.55, y: 0.62, z: 0 }; // width = 0.10 => MAR = 0.5
    // Lông mày & mắt
    lms[70] = { x: 0.42, y: 0.28, z: 0 }; // chân mày trái
    lms[159] = { x: 0.42, y: 0.35, z: 0 }; // mắt trái (khoảng cách 0.07)
    lms[300] = { x: 0.58, y: 0.28, z: 0 }; // chân mày phải
    lms[386] = { x: 0.58, y: 0.35, z: 0 }; // mắt phải (khoảng cách 0.07)
    // Đầu trong lông mày (55, 285)
    lms[55] = { x: 0.47, y: 0.29, z: 0 };
    lms[285] = { x: 0.53, y: 0.29, z: 0 };
    return lms;
  };

  it('trích xuất đúng MAR và tỷ lệ lông mày với khuôn mặt chuẩn', () => {
    const face = createMockFace();
    const nmf = extractFaceNonManualFeatures(face);
    expect(nmf).not.toBeNull();
    expect(nmf.mar).toBeCloseTo(0.5, 1);
    expect(nmf.browRaise).toBeGreaterThan(0);
    expect(nmf.isQuestionYesNo).toBe(false);
  });

  it('nhận diện nhướng mày biểu thị câu hỏi Yes/No (isQuestionYesNo = true)', () => {
    const face = createMockFace();
    // Nhướng mày lên cao: y giảm từ 0.28 xuống 0.20
    face[70].y = 0.20;
    face[300].y = 0.20;
    const nmf = extractFaceNonManualFeatures(face);
    expect(nmf.isQuestionYesNo).toBe(true);
  });

  it('nhận diện cau mày biểu thị câu hỏi Wh- (isQuestionWh = true)', () => {
    const face = createMockFace();
    // Cau mày: hai đầu lông mày khép sát lại gần nhau
    face[55].x = 0.49;
    face[285].x = 0.51; // khoảng cách chỉ còn 0.02
    const nmf = extractFaceNonManualFeatures(face);
    expect(nmf.isQuestionWh).toBe(true);
  });
});

describe('Task 1.4 (Ý tưởng 4): Khôi phục khớp ngón tay bị che khuất bằng Kinematic Infilling', () => {
  it('tự động khôi phục đầu ngón tay bị che khuất (visibility < 0.35)', () => {
    // 21 điểm của bàn tay duỗi thẳng
    const rawHand = Array.from({ length: 21 }, (_, i) => ({
      x: 0.5,
      y: 0.8 - (i * 0.025),
      z: 0,
      visibility: 0.9
    }));
    // Giả lập đầu ngón trỏ (index 8) bị che khuất
    rawHand[8] = { x: 0, y: 0, z: 0, visibility: 0.1 };

    const infilled = kinematicInfillHandLandmarks(rawHand);
    expect(infilled).toHaveLength(21);
    // Khớp 8 được nội suy dựa trên khớp 7 và khớp 6
    expect(infilled[8].visibility).toBeGreaterThan(0.35);
    expect(infilled[8].infilled).toBe(true);
    expect(infilled[8].y).toBeLessThan(infilled[7].y); // tip nằm cao hơn DIP theo hướng vươn
  });
});

describe('Task 2.1 (Ý tưởng 6): Đo vận tốc vi mô đầu ngón tay (Sparse Fingertip Flow)', () => {
  it('trích xuất đúng vector vận tốc 10 chiều từ 5 đầu ngón tay', () => {
    const prevHand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const currHand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));

    // Ngón trỏ (8) di chuyển sang phải dx = 0.05 trong dt = 0.033s (~30 FPS)
    currHand[8] = { x: 0.55, y: 0.5, z: 0 };
    // Ngón cái (4) di chuyển lên trên dy = -0.04
    currHand[4] = { x: 0.5, y: 0.46, z: 0 };

    const vel = extractFingertipMicroVelocities(currHand, prevHand, 0.033);
    expect(vel).toHaveLength(10); // 5 tips * 2 (vx, vy)
    // Tip 4: index 0 (vx), index 1 (vy)
    expect(vel[0]).toBeCloseTo(0, 1);
    expect(vel[1]).toBeLessThan(0); // vy âm (hướng lên trên)
    // Tip 8: index 2 (vx), index 3 (vy)
    expect(vel[2]).toBeGreaterThan(1.0); // vx > 0
  });

  it('xử lý an toàn khi thiếu khung trước hoặc điểm rỗng (trả về 10 số 0)', () => {
    const emptyVel = extractFingertipMicroVelocities(null, null);
    expect(emptyVel).toHaveLength(10);
    expect(emptyVel.every(v => v === 0)).toBe(true);
  });
});
