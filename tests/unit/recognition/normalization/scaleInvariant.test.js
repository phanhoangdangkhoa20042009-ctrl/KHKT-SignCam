import { describe, it, expect } from 'vitest';
import {
  estimatePalmScale,
  estimateBodyScale,
  scaleFrameToUnitPalm,
  scaleSequenceToUnitPalm,
  estimateAveragePalmScale,
  normalizeLandmarksScale
} from '@/recognition/normalization/scaleInvariant.js';

describe('Scale Invariant Normalization', () => {
  function createHandAtScale(scale) {
    const landmarks = Array(21).fill(null).map(() => ({ x: 0, y: 0, z: 0 }));
    landmarks[0] = { x: 0.5, y: 0.5, z: 0 }; // wrist
    landmarks[9] = { x: 0.5, y: 0.5 - scale, z: 0 }; // middle MCP at distance = scale
    landmarks[5] = { x: 0.5, y: 0.5 - scale * 1.2, z: 0 }; // index MCP
    landmarks[17] = { x: 0.5 + scale * 0.3, y: 0.5 - scale * 0.5, z: 0 }; // pinky MCP
    return landmarks;
  }

  function createFrame162(palmScale = 0.1) {
    const frame = new Float32Array(162).fill(0);
    // Left arm
    frame[0] = 1.0; // presence
    frame[1] = 0.3 * palmScale; // wristX
    frame[2] = 0.4 * palmScale; // wristY
    frame[9] = 0.45 * palmScale; // armLength
    // Right arm
    frame[10] = 1.0;
    frame[11] = 0.7 * palmScale;
    frame[12] = 0.4 * palmScale;
    frame[19] = 0.45 * palmScale;
    // Left hand (20-88): already normalized in handFeatures.js
    frame[20] = 1.0; // presence
    // Right hand (89-157)
    frame[89] = 1.0;
    frame[157] = 1.0;
    // Inter-hand (158-161)
    frame[158] = 0.4 * palmScale; // deltaX
    frame[159] = 0.0;
    frame[160] = 0.0;
    frame[161] = 0.4 * palmScale; // distance
    return frame;
  }

  it('estimatePalmScale trả về đúng scale từ wrist-middleMCP', () => {
    const hand = createHandAtScale(0.08);
    const scale = estimatePalmScale(hand);
    expect(scale).toBeCloseTo(0.08, 3);
  });

  it('estimatePalmScale: landmark thiếu → trả về default 0.1', () => {
    expect(estimatePalmScale(null)).toBe(0.1);
    expect(estimatePalmScale([])).toBe(0.1);
    expect(estimatePalmScale([{ x: 0, y: 0 }])).toBe(0.1);
  });

  it('estimateBodyScale: pose hợp lệ → shoulder distance', () => {
    const pose = Array(33).fill(null).map(() => ({ x: 0, y: 0, z: 0, visibility: 1 }));
    pose[11] = { x: 0.3, y: 0.3, z: 0, visibility: 1 }; // left shoulder
    pose[12] = { x: 0.7, y: 0.3, z: 0, visibility: 1 }; // right shoulder
    const scale = estimateBodyScale(pose);
    expect(scale).toBeCloseTo(0.4, 3);
  });

  it('scaleFrameToUnitPalm: frame scale lớn → scale về unit', () => {
    const frame = createFrame162(0.2); // palmScale = 0.2 (lớn)
    const scaled = scaleFrameToUnitPalm(frame, 0.2);
    // Arm coords bị scale down
    expect(scaled[1]).toBeCloseTo(0.3, 3); // wristX: 0.3*0.2 / 0.2 = 0.3
    expect(scaled[2]).toBeCloseTo(0.4, 3);
    expect(scaled[11]).toBeCloseTo(0.7, 3);
    expect(scaled[12]).toBeCloseTo(0.4, 3);
    // Arm length
    expect(scaled[9]).toBeCloseTo(0.45, 3);
    // Presence KHÔNG scale
    expect(scaled[0]).toBe(1.0);
    expect(scaled[10]).toBe(1.0);
    // Hand features KHÔNG scale (đã normalize trong handFeatures.js)
    expect(scaled[20]).toBe(1.0);
    // Inter-hand scale
    expect(scaled[158]).toBeCloseTo(0.4, 3);
    expect(scaled[161]).toBeCloseTo(0.4, 3);
  });

  it('scaleFrameToUnitPalm: frame scale nhỏ → scale lên unit', () => {
    const frame = createFrame162(0.05); // palmScale = 0.05 (nhỏ)
    const scaled = scaleFrameToUnitPalm(frame, 0.05);
    expect(scaled[1]).toBeCloseTo(0.3, 3);
    expect(scaled[11]).toBeCloseTo(0.7, 3);
  });

  it('scaleSequenceToUnitPalm: normalize toàn bộ chuỗi 35 frames', () => {
    const seq = Array(35).fill(null).map(() => createFrame162(0.15));
    const scaled = scaleSequenceToUnitPalm(seq, 0.15);
    expect(scaled.length).toBe(35);
    expect(scaled[0][1]).toBeCloseTo(0.3, 3);
    expect(scaled[34][11]).toBeCloseTo(0.7, 3);
  });

  it('estimateAveragePalmScale: tính trung bình từ chuỗi landmarks', () => {
    const seq = [
      { rightHand: createHandAtScale(0.1), leftHand: null },
      { rightHand: createHandAtScale(0.12), leftHand: null },
      { rightHand: createHandAtScale(0.08), leftHand: null }
    ];
    const avg = estimateAveragePalmScale(seq);
    expect(avg).toBeCloseTo(0.1, 2);
  });

  it('normalizeLandmarksScale: scale landmarks thô về unit', () => {
    const rightHand = createHandAtScale(0.2);
    const leftHand = createHandAtScale(0.15);
    const result = normalizeLandmarksScale({ leftHand, rightHand });
    expect(result._scaleUsed).toBeCloseTo(0.2, 2);
    // Wrist tại origin
    expect(result.rightHand[0].x).toBeCloseTo(0, 5);
    expect(result.rightHand[0].y).toBeCloseTo(0, 5);
    // Middle MCP tại y = -1
    expect(result.rightHand[9].y).toBeCloseTo(-1.0, 1);
    // Left hand cũng scale theo right hand scale
    expect(result.leftHand[0].x).toBeCloseTo(0, 5);
  });

  it('normalizeLandmarksScale: pose normalize theo shoulder width', () => {
    const pose = Array(33).fill(null).map(() => ({ x: 0, y: 0, z: 0, visibility: 1 }));
    pose[11] = { x: 0.3, y: 0.3, z: 0, visibility: 1 };
    pose[12] = { x: 0.7, y: 0.3, z: 0, visibility: 1 };
    const rightHand = createHandAtScale(0.1);
    const result = normalizeLandmarksScale({ rightHand, pose });
    // Shoulder width = 1.0
    expect(result.pose[11].x).toBeCloseTo(0.3 / 0.4, 3);
    expect(result.pose[12].x).toBeCloseTo(0.7 / 0.4, 3);
  });
});