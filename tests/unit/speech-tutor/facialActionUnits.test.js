import { describe, it, expect } from 'vitest';
import {
  extractFacialActionUnits,
  FAU_INDICES,
  FAU_VECTOR_DIM
} from '@/recognition/features/facialActionUnits.js';

function createMockFaceLandmarks(modifications = {}) {
  // Tạo khung 468 mốc cơ bản cho khuôn mặt thẳng bình thường
  const landmarks = new Array(468);
  for (let i = 0; i < 468; i++) {
    landmarks[i] = { x: 0.5, y: 0.5, z: 0 };
  }

  // Tọa độ chuẩn mắt: Khoảng cách IPD = 0.20
  // Mắt trái: center (0.40, 0.40)
  landmarks[33] = { x: 0.35, y: 0.40, z: 0 };  // Khóe ngoài trái
  landmarks[133] = { x: 0.45, y: 0.40, z: 0 }; // Khóe trong trái
  landmarks[159] = { x: 0.40, y: 0.38, z: 0 }; // Mi trên trái
  landmarks[145] = { x: 0.40, y: 0.42, z: 0 }; // Mi dưới trái

  // Mắt phải: center (0.60, 0.40)
  landmarks[362] = { x: 0.55, y: 0.40, z: 0 }; // Khóe trong phải
  landmarks[263] = { x: 0.65, y: 0.40, z: 0 }; // Khóe ngoài phải
  landmarks[386] = { x: 0.60, y: 0.38, z: 0 }; // Mi trên phải
  landmarks[374] = { x: 0.60, y: 0.42, z: 0 }; // Mi dưới phải

  // Lông mày trung tính:
  // Đầu trong trái (55), đuôi ngoài trái (70)
  landmarks[55] = { x: 0.46, y: 0.34, z: 0 };  // Y=0.34 -> Cách eyeLine(0.40) là 0.06 / IPD(0.20) = 0.30
  landmarks[70] = { x: 0.34, y: 0.36, z: 0 };  // Y=0.36 -> Cách eyeLine(0.40) là 0.04 / IPD(0.20) = 0.20
  // Đầu trong phải (285), đuôi ngoài phải (300)
  landmarks[285] = { x: 0.54, y: 0.34, z: 0 };
  landmarks[300] = { x: 0.66, y: 0.36, z: 0 };

  // Trán & Cằm
  landmarks[10] = { x: 0.50, y: 0.20, z: 0 };   // Trán
  landmarks[152] = { x: 0.50, y: 0.70, z: 0 };  // Cằm

  // Miệng trung tính:
  landmarks[13] = { x: 0.50, y: 0.55, z: 0 };  // Môi trên giữa
  landmarks[14] = { x: 0.50, y: 0.57, z: 0 };  // Môi dưới giữa
  landmarks[61] = { x: 0.44, y: 0.56, z: 0 };  // Khóe trái
  landmarks[291] = { x: 0.56, y: 0.56, z: 0 }; // Khóe phải

  // Áp dụng các thay đổi tùy biến
  for (const [idxStr, pt] of Object.entries(modifications)) {
    const idx = parseInt(idxStr, 10);
    landmarks[idx] = { ...landmarks[idx], ...pt };
  }

  return landmarks;
}

describe('FacialActionUnitsExtractor (FACS Action Units for VSL)', () => {
  it('Kháng lỗi an toàn khi landmarks null hoặc thiếu mốc (< 300 mốc)', () => {
    const emptyVec = extractFacialActionUnits(null);
    expect(emptyVec).toBeInstanceOf(Float32Array);
    expect(emptyVec.length).toBe(FAU_VECTOR_DIM);
    expect(emptyVec[FAU_INDICES.IPD]).toBe(0);

    const sparseLandmarks = [{ x: 0.5, y: 0.5, z: 0 }];
    const sparseVec = extractFacialActionUnits(sparseLandmarks);
    expect(sparseVec[FAU_INDICES.IPD]).toBe(0);
  });

  it('Tính toán chuẩn xác tỷ lệ khoảng cách đồng tử IPD và các góc Euler tư thế đầu', () => {
    const neutralMesh = createMockFaceLandmarks();
    const vec = extractFacialActionUnits(neutralMesh);

    // IPD giữa tâm mắt trái (0.40) và tâm mắt phải (0.60) là 0.20
    expect(vec[FAU_INDICES.IPD]).toBeCloseTo(0.20, 2);
    // Đầu thẳng: Yaw ~ 0, Roll ~ 0
    expect(vec[FAU_INDICES.HEAD_YAW]).toBeCloseTo(0, 2);
    expect(vec[FAU_INDICES.HEAD_ROLL]).toBeCloseTo(0, 2);
  });

  it('Phát hiện nhướng lông mày trong AU1 và ngoài AU2 (Eyebrow Raise)', () => {
    // Nhướng lông mày: Y của lông mày nhích lên trên (giá trị y giảm)
    const raisedBrows = createMockFaceLandmarks({
      55: { x: 0.46, y: 0.31, z: 0 },  // Nâng cao hơn 0.03
      285: { x: 0.54, y: 0.31, z: 0 },
      70: { x: 0.34, y: 0.33, z: 0 },
      300: { x: 0.66, y: 0.33, z: 0 }
    });

    const vec = extractFacialActionUnits(raisedBrows);
    // AU1 và AU2 phải được kích hoạt mạnh (> 0.5)
    expect(vec[FAU_INDICES.AU1_INNER_BROW_RAISE]).toBeGreaterThan(0.60);
    expect(vec[FAU_INDICES.AU2_OUTER_BROW_RAISE]).toBeGreaterThan(0.50);
  });

  it('Phát hiện cau mày AU4 (Corrugator - 2 đầu lông mày co thắt lại gần nhau)', () => {
    // Chau mày: Khoảng cách giữa 55 và 285 giảm mạnh
    const furrowedBrows = createMockFaceLandmarks({
      55: { x: 0.485, y: 0.35, z: 0 }, // Khoảng cách dx chỉ còn 0.03 (so với 0.08)
      285: { x: 0.515, y: 0.35, z: 0 }
    });

    const vec = extractFacialActionUnits(furrowedBrows);
    expect(vec[FAU_INDICES.AU4_BROW_LOWERER]).toBeGreaterThan(0.70);
  });

  it('Phát hiện cười kéo khóe miệng AU12 và cụp khóe miệng AU15', () => {
    // Cười: Miệng kéo bè rộng sang 2 bên
    const smilingMouth = createMockFaceLandmarks({
      61: { x: 0.41, y: 0.55, z: 0 },
      291: { x: 0.59, y: 0.55, z: 0 }
    });
    const smileVec = extractFacialActionUnits(smilingMouth);
    expect(smileVec[FAU_INDICES.AU12_SMILE_LEFT]).toBeGreaterThan(0.60);
    expect(smileVec[FAU_INDICES.AU12_SMILE_RIGHT]).toBeGreaterThan(0.60);

    // Bĩu môi / khóe miệng trễ xuống (Frown - AU15)
    const frowningMouth = createMockFaceLandmarks({
      61: { x: 0.44, y: 0.59, z: 0 },
      291: { x: 0.56, y: 0.59, z: 0 }
    });
    const frownVec = extractFacialActionUnits(frowningMouth);
    expect(frownVec[FAU_INDICES.AU15_FROWN_LEFT]).toBeGreaterThan(0.60);
    expect(frownVec[FAU_INDICES.AU15_FROWN_RIGHT]).toBeGreaterThan(0.60);
  });

  it('Hỗ trợ truyền mảng đệm sẵn có để đạt chuẩn Zero-GC hot-path', () => {
    const customBuffer = new Float32Array(FAU_VECTOR_DIM);
    const neutralMesh = createMockFaceLandmarks();
    const result = extractFacialActionUnits(neutralMesh, customBuffer);

    expect(result).toBe(customBuffer);
    expect(result[FAU_INDICES.IPD]).toBeCloseTo(0.20, 2);
  });
});
