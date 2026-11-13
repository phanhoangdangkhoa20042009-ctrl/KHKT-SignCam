import { describe, it, expect, beforeEach } from 'vitest';
import {
  SpatialLocusTracker,
  LocusIds,
  DIRECTIONAL_VERBS
} from '@/recognition/features/spatialLocusTracker.js';

describe('SpatialLocusTracker (3D Sign Space & Directional Verb Agreement)', () => {
  let tracker;

  // Mock PoseLandmarks với tâm ngực tại (0.50, 0.40, 0.0)
  const mockPose = new Array(20).fill(null);
  mockPose[11] = { x: 0.40, y: 0.40, z: 0.0 }; // Left Shoulder
  mockPose[12] = { x: 0.60, y: 0.40, z: 0.0 }; // Right Shoulder

  beforeEach(() => {
    tracker = new SpatialLocusTracker({ locusExpiryMs: 10000 });
  });

  it('Khởi tạo mặc định với hai thực thể nền tảng: SELF (Tôi) và FRONT (Bạn)', () => {
    const selfEntity = tracker.getEntityAtLocus(LocusIds.SELF);
    expect(selfEntity).not.toBeNull();
    expect(selfEntity.label).toBe('Tôi');

    const frontEntity = tracker.getEntityAtLocus(LocusIds.FRONT);
    expect(frontEntity).not.toBeNull();
    expect(frontEntity.label).toBe('Bạn');
  });

  it('Xác định chuẩn xác Locus không gian khi chỉ tay (Deictic Pointing) sang trái / phải', () => {
    // Chỉ tay sang bên trái người ký: X = 0.25 (nhỏ hơn chestX 0.50)
    const pointingLeft = { x: 0.25, y: 0.40, z: 0.25 };
    const locusLeft = tracker.detectPointingLocus(pointingLeft, mockPose);
    expect(locusLeft).toBe(LocusIds.LEFT);

    // Chỉ tay sang bên phải: X = 0.75 (lớn hơn chestX 0.50)
    const pointingRight = { x: 0.75, y: 0.40, z: 0.25 };
    const locusRight = tracker.detectPointingLocus(pointingRight, mockPose);
    expect(locusRight).toBe(LocusIds.RIGHT);
  });

  it('Neo thực thể (Entity Binding) vào các Locus không gian tương ứng', () => {
    // Neo "Anh Nam" vào Locus bên trái, "Chị Hà" vào Locus bên phải
    tracker.bindEntity(LocusIds.LEFT, 'nam', 'Anh Nam', 1000);
    tracker.bindEntity(LocusIds.RIGHT, 'ha', 'Chị Hà', 1000);

    expect(tracker.getEntityAtLocus(LocusIds.LEFT, 1500).label).toBe('Anh Nam');
    expect(tracker.getEntityAtLocus(LocusIds.RIGHT, 1500).label).toBe('Chị Hà');
  });

  it('Phân giải ngữ pháp Động từ Chuyển hướng: LEFT -> RIGHT (Anh Nam cho Chị Hà)', () => {
    tracker.bindEntity(LocusIds.LEFT, 'nam', 'Anh Nam', 1000);
    tracker.bindEntity(LocusIds.RIGHT, 'ha', 'Chị Hà', 1000);

    // Quỹ đạo bàn tay di chuyển từ Locus LEFT sang Locus RIGHT
    const startPoint = { x: 0.25, y: 0.40, z: 0.25 }; // Bên trái
    const endPoint = { x: 0.75, y: 0.40, z: 0.25 };   // Bên phải

    const result = tracker.resolveDirectionalAgreement('cho', startPoint, endPoint, mockPose, 1200);

    expect(result.isDirectional).toBe(true);
    expect(result.subjectLocus).toBe(LocusIds.LEFT);
    expect(result.objectLocus).toBe(LocusIds.RIGHT);
    expect(result.subject.label).toBe('Anh Nam');
    expect(result.object.label).toBe('Chị Hà');
    expect(result.synthesizedSentence).toBe('Anh Nam cho Chị Hà!');
  });

  it('Phân giải ngữ pháp Động từ Chuyển hướng: RIGHT -> SELF (Chị Hà giúp Tôi)', () => {
    tracker.bindEntity(LocusIds.RIGHT, 'ha', 'Chị Hà', 1000);

    // Quỹ đạo từ bên phải về phía ngực người ký
    const startRight = { x: 0.75, y: 0.40, z: 0.25 };
    const endChest = { x: 0.50, y: 0.40, z: 0.05 };

    const result = tracker.resolveDirectionalAgreement('giup', startRight, endChest, mockPose, 1200);

    expect(result.isDirectional).toBe(true);
    expect(result.subjectLocus).toBe(LocusIds.RIGHT);
    expect(result.objectLocus).toBe(LocusIds.SELF);
    expect(result.subject.label).toBe('Chị Hà');
    expect(result.object.label).toBe('Tôi');
    expect(result.synthesizedSentence).toBe('Chị Hà giúp đỡ Tôi!');
  });

  it('Phân giải ngữ pháp Động từ Chuyển hướng: SELF -> FRONT (Tôi hỏi Bạn)', () => {
    // Quỹ đạo từ ngực đưa thẳng ra trước mặt
    const startSelf = { x: 0.50, y: 0.40, z: 0.05 };
    const endFront = { x: 0.50, y: 0.40, z: 0.40 };

    const result = tracker.resolveDirectionalAgreement('hoi', startSelf, endFront, mockPose, 1200);

    expect(result.isDirectional).toBe(true);
    expect(result.subjectLocus).toBe(LocusIds.SELF);
    expect(result.objectLocus).toBe(LocusIds.FRONT);
    expect(result.synthesizedSentence).toBe('Tôi hỏi Bạn!');
  });

  it('Trả về isDirectional: false khi gặp động từ tĩnh hoặc không có tính chuyển hướng', () => {
    const startPoint = { x: 0.25, y: 0.40, z: 0.25 };
    const endPoint = { x: 0.75, y: 0.40, z: 0.25 };

    const result = tracker.resolveDirectionalAgreement('khoe', startPoint, endPoint, mockPose, 1200);
    expect(result.isDirectional).toBe(false);
  });

  it('Tự động giải phóng (expire) mốc không gian ngôi 3 sau thời gian chờ', () => {
    tracker.bindEntity(LocusIds.LEFT, 'nam', 'Anh Nam', 1000);

    // 5000ms sau (< 10000ms): Vẫn còn hiệu lực
    expect(tracker.getEntityAtLocus(LocusIds.LEFT, 6000)).not.toBeNull();

    // 15000ms sau (> 10000ms): Đã tự động giải phóng
    expect(tracker.getEntityAtLocus(LocusIds.LEFT, 16000)).toBeNull();
  });
});
