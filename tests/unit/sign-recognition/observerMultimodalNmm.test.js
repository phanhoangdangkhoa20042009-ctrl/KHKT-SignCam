import { describe, it, expect } from 'vitest';
import { ObserverPipeline } from '../../../src/recognition/pipelines/observerPipeline.js';
import { PovPipeline } from '../../../src/recognition/pipelines/povPipeline.js';
import { SentenceBuilder } from '../../../src/conversation/sentenceBuilder.js';
import { GrammaticalMarkers } from '../../../src/recognition/features/nonManualGrammar.js';
import { FAU_INDICES, FAU_VECTOR_DIM } from '../../../src/recognition/features/facialActionUnits.js';
import { getBaselineDataset } from '../../../src/data/defaultDataset.js';

function createDatasetStoreMock() {
  const samples = getBaselineDataset();
  return { getSamples: () => samples };
}

function makePose(t = 0) {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.3, z: 0, visibility: 0.99 }));
  pts[11] = { x: 0.35, y: 0.35, z: 0, visibility: 0.99 };
  pts[12] = { x: 0.65, y: 0.35, z: 0, visibility: 0.99 };
  pts[13] = { x: 0.30, y: 0.50, z: -0.05, visibility: 0.99 };
  pts[14] = { x: 0.70, y: 0.50, z: -0.05, visibility: 0.99 };
  pts[15] = { x: 0.32, y: 0.42, z: -0.12, visibility: 0.99 };
  pts[16] = { x: 0.68 + 0.04 * Math.sin(t), y: 0.42, z: -0.12, visibility: 0.99 };
  return pts;
}

function makeStaticLikeHand(cx = 0.65, cy = 0.42) {
  // Ngón cái hướng lên (tip 4 cao hơn IP 3, MCP 2), 4 ngón còn lại gập
  const pts = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
  pts[0] = { x: cx, y: cy + 0.08, z: 0 };
  pts[1] = { x: cx - 0.02, y: cy + 0.04, z: 0 };
  pts[2] = { x: cx - 0.03, y: cy + 0.01, z: 0 };
  pts[3] = { x: cx - 0.03, y: cy - 0.04, z: 0 };
  pts[4] = { x: cx - 0.03, y: cy - 0.09, z: 0 };
  // Index/Middle/Ring/Pinky curled (tip.y > pip.y)
  [5, 9, 13, 17].forEach((mcp, idx) => {
    const ox = cx + idx * 0.015;
    pts[mcp] = { x: ox, y: cy, z: 0 };
    pts[mcp + 1] = { x: ox, y: cy - 0.01, z: -0.02 };
    pts[mcp + 2] = { x: ox, y: cy + 0.01, z: -0.03 };
    pts[mcp + 3] = { x: ox, y: cy + 0.04, z: -0.02 };
  });
  return pts;
}

function makeQuestionFau() {
  const v = new Float32Array(FAU_VECTOR_DIM);
  v[FAU_INDICES.AU1_INNER_BROW_RAISE] = 0.85;
  v[FAU_INDICES.AU2_OUTER_BROW_RAISE] = 0.80;
  v[FAU_INDICES.AU5_LID_OPEN_LEFT] = 0.7;
  v[FAU_INDICES.AU5_LID_OPEN_RIGHT] = 0.7;
  v[FAU_INDICES.HEAD_PITCH] = 0.05;
  v[FAU_INDICES.IPD] = 0.1;
  return v;
}

describe('Observer Multimodal (Tay + Cánh tay + Mặt NMM) & Câu dài', () => {
  it('ObserverPipeline gắn nmmState từ biểu cảm mặt (POLAR_QUESTION) vào kết quả nhận diện', () => {
    const store = createDatasetStoreMock();
    const observer = new ObserverPipeline(store);
    const pov = new PovPipeline(store);

    const hand = makeStaticLikeHand();
    const pose = makePose(0);
    const qFau = makeQuestionFau();

    let detection = null;
    for (let i = 0; i < 40; i++) {
      const ts = 1000 + i * 33;
      const res = observer.processFrame(pose, null, hand, ts, { fauVector: qFau });
      if (res) {
        detection = res;
        break;
      }
    }

    expect(detection).not.toBeNull();
    expect(detection.nmmState).toBeDefined();
    expect(detection.nmmState.marker).toBe(GrammaticalMarkers.POLAR_QUESTION);

    // PovPipeline không bị ảnh hưởng bởi NMM mặt
    const povRes = pov.processFrame(null, hand, 1000);
    expect(povRes === null || povRes.nmmState === undefined).toBe(true);
  });

  it('SentenceBuilder nối chuỗi nhiều token liên hoàn kèm NMM POLAR_QUESTION tạo câu hỏi tiếng Việt', () => {
    const builder = new SentenceBuilder({ politeMode: true });
    builder.addToken('toi', 1000);
    const res = builder.addToken('khoe', 1800, {
      grammaticalMarker: GrammaticalMarkers.POLAR_QUESTION
    });

    expect(res).not.toBeNull();
    expect(res.rawTokens.length).toBeGreaterThanOrEqual(2);
    expect(res.text).toContain('?');
  });
});
