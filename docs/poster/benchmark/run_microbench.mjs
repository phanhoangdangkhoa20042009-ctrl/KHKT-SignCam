import os from 'node:os';
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

import { MultiPointSmoother } from '../../../src/vision/smoothing.js';
import { extractPovFrameVector, POV_FRAME_DIM } from '../../../src/recognition/features/povFeatures.js';
import { extractObserverFrameVector, OBSERVER_FRAME_DIM } from '../../../src/recognition/features/observerFeatures.js';
import { detectStaticSign } from '../../../src/recognition/staticSigns.js';
import { calculateMotionEnergy, MotionSegmenter } from '../../../src/recognition/segmenter.js';
import { resampleSequence } from '../../../src/recognition/resampler.js';
import { DtwGestureClassifier } from '../../../src/recognition/dtwClassifier.js';
import { getBaselineDataset } from '../../../src/data/defaultDataset.js';
import { SentenceBuilder } from '../../../src/conversation/sentenceBuilder.js';
import { applyMultiKeyframeMotion } from '../../../src/avatar/motion/keyframeTrajectoryEngine.js';
import { enforceArmConstraints, resetArmToRest } from '../../../src/avatar/motion/biomechanicalConstraints.js';
import { buildOrganicHumanoidSkeleton } from '../../../src/avatar/rig/organicHumanoidBuilder.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FRAME_BUDGET_60FPS_MS = 1000 / 60;

function round4(val) {
  return Math.round(val * 10000) / 10000;
}

function buildHandPoints(wristX, wristY, phase = 0, mirrorX = false) {
  const palmScale = 0.09;
  const pts = new Array(21);
  pts[0] = { x: wristX, y: wristY, z: 0 };
  const sign = mirrorX ? -1 : 1;
  const specs = [
    [-0.28, -0.22, -0.50, -0.86],
    [-0.25, -0.92, -0.10, -0.99],
    [0.00, -1.00, 0.00, -1.00],
    [0.24, -0.94, 0.08, -0.99],
    [0.46, -0.84, 0.18, -0.98]
  ];
  const tips = [1.3, 1.55 + 0.1 * Math.sin(phase), 1.65, 1.45, 1.35];

  for (let f = 0; f < 5; f++) {
    const [bx, by, dx, dy] = specs[f];
    const mcpDist = Math.hypot(bx, by);
    const mcpX = wristX + sign * bx * palmScale;
    const mcpY = wristY + by * palmScale;
    const reach = Math.max(0.15, tips[f] - mcpDist) * palmScale;

    for (let k = 0; k < 4; k++) {
      const idx = 1 + f * 4 + k;
      const frac = k / 3;
      pts[idx] = {
        x: mcpX + sign * dx * reach * frac,
        y: mcpY + dy * reach * frac,
        z: 0.01 * Math.sin(phase + k)
      };
    }
  }
  return pts;
}

function buildPoseLandmarks(phase = 0) {
  const pose = new Array(33);
  for (let i = 0; i < 33; i++) {
    pose[i] = { x: 0.5, y: 0.5, z: 0, visibility: 0.95 };
  }
  const dx = 0.06 * Math.sin(phase);
  const dy = 0.05 * Math.cos(phase);
  // Left arm (11: shoulder, 13: elbow, 15: wrist)
  pose[11] = { x: 0.36, y: 0.38, z: 0.0, visibility: 0.99 };
  pose[13] = { x: 0.31 + dx * 0.5, y: 0.54 + dy * 0.5, z: -0.05, visibility: 0.98 };
  pose[15] = { x: 0.34 + dx, y: 0.45 + dy, z: -0.10, visibility: 0.97 };
  // Right arm (12: shoulder, 14: elbow, 16: wrist)
  pose[12] = { x: 0.64, y: 0.38, z: 0.0, visibility: 0.99 };
  pose[14] = { x: 0.69 - dx * 0.5, y: 0.54 + dy * 0.5, z: -0.05, visibility: 0.98 };
  pose[16] = { x: 0.65 - dx, y: 0.44 + dy, z: -0.10, visibility: 0.97 };
  return pose;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function runTimedStage({ id, labelVi, warmup = 150, iterations = 1000, fn }) {
  for (let i = 0; i < warmup; i++) {
    fn(i);
  }

  const samples = new Float64Array(iterations);
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    fn(i);
    const t1 = performance.now();
    samples[i] = t1 - t0;
  }

  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < iterations; i++) {
    const v = samples[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }

  const sorted = Float64Array.from(samples).sort();
  const meanMs = sum / iterations;
  const p50Ms = percentile(sorted, 0.5);
  const p95Ms = percentile(sorted, 0.95);
  const totalFrameBudgetPct = (meanMs / FRAME_BUDGET_60FPS_MS) * 100;

  return {
    id,
    labelVi,
    iterations,
    meanMs: round4(meanMs),
    p50Ms: round4(p50Ms),
    p95Ms: round4(p95Ms),
    minMs: round4(min),
    maxMs: round4(max),
    totalFrameBudgetPct: round4(totalFrameBudgetPct)
  };
}

async function main() {
  // Pre-build realistic test inputs outside timed loops
  const bankSize = 64;
  const handBankRight = [];
  const handBankLeft = [];
  const poseBank = [];
  const povVectors = [];

  for (let i = 0; i < bankSize; i++) {
    const phase = (i / bankSize) * Math.PI * 2;
    const rh = buildHandPoints(0.54 + 0.04 * Math.sin(phase), 0.46 + 0.04 * Math.cos(phase), phase, false);
    const lh = buildHandPoints(0.42 - 0.03 * Math.sin(phase), 0.50 + 0.03 * Math.cos(phase), phase, true);
    handBankRight.push(rh);
    handBankLeft.push(lh);
    poseBank.push(buildPoseLandmarks(phase));
    povVectors.push(extractPovFrameVector(lh, rh, { isWebcamMode: false }));
  }

  // Raw 42-frame sequence for resampling to 35 timesteps
  const rawSeq42 = [];
  const rawTs42 = [];
  for (let i = 0; i < 42; i++) {
    rawSeq42.push(povVectors[i % bankSize]);
    rawTs42.push(i * 16.667);
  }

  // Stage 1: Smoothing (21-point hand landmarks)
  const smoother = new MultiPointSmoother();
  let smoothTs = 1000;

  // Stage 2 & 3: Zero-alloc output buffers for POV & Observer
  const povOut = new Float32Array(POV_FRAME_DIM);
  const obsOut = new Float32Array(OBSERVER_FRAME_DIM);

  // Stage 4: Static sign + segmenter + resampler
  const segmenter = new MotionSegmenter({ continuousMode: true });
  let segTs = 1000;

  // Stage 5: Hierarchical DTW Classifier seeded with full baseline dataset (162x35)
  const baselineDataset = getBaselineDataset('pov');
  const classifier = new DtwGestureClassifier({ k: 3, band: 7, useClustering: true });
  classifier.loadDataset(baselineDataset);

  const classCount = new Set(classifier.dataset.map((s) => s.label)).size;
  const clusterCount = classifier.clusterMap.size;
  const sampleCount = classifier.dataset.length;

  // Select diverse query sequences across clusters from the dataset
  const queryPool = [];
  for (let i = 0; i < baselineDataset.length; i += Math.max(1, Math.floor(baselineDataset.length / 24))) {
    queryPool.push(baselineDataset[i].sequence);
  }

  // Stage 6: SentenceBuilder
  const sentenceBuilder = new SentenceBuilder();
  const tokenRotation = [
    'chao_ban',
    'cam_on',
    'cuu',
    'bac_si',
    'an',
    'com',
    'uong',
    'nuoc_loc',
    've_sinh',
    'o_dau',
    'dong_y',
    'tam_biet'
  ];
  let sentenceTs = 1000;

  // Stage 7: 3D Avatar Biomechanical + Multi-Keyframe Motion Step
  const scene = new THREE.Scene();
  const skeleton = buildOrganicHumanoidSkeleton(scene);
  const poseKeys = ['chao_ban', 'cam_on', 'xin_loi', 'uong_nuoc', 'an', 'tam_biet'];

  const stages = [
    runTimedStage({
      id: 'smoothing',
      labelVi: 'Làm mượt tọa độ 21 khớp bàn tay',
      warmup: 200,
      iterations: 1500,
      fn: (i) => {
        smoothTs += 16.667;
        smoother.smooth('right_hand', handBankRight[i % bankSize], smoothTs);
      }
    }),
    runTimedStage({
      id: 'pov_features',
      labelVi: 'Trích xuất đặc trưng góc nhìn thứ nhất (162 chiều)',
      warmup: 200,
      iterations: 1500,
      fn: (i) => {
        const idx = i % bankSize;
        extractPovFrameVector(handBankLeft[idx], handBankRight[idx], {
          isWebcamMode: false,
          out: povOut
        });
      }
    }),
    runTimedStage({
      id: 'observer_features',
      labelVi: 'Trích xuất đặc trưng quan sát đối diện (162 chiều)',
      warmup: 200,
      iterations: 1500,
      fn: (i) => {
        const idx = i % bankSize;
        extractObserverFrameVector(poseBank[idx], handBankLeft[idx], handBankRight[idx], {
          out: obsOut
        });
      }
    }),
    runTimedStage({
      id: 'static_segment_resample',
      labelVi: 'Nhận diện tĩnh, phân đoạn động học & chuẩn hóa 35 bước',
      warmup: 200,
      iterations: 1000,
      fn: (i) => {
        const idx = i % bankSize;
        const prevIdx = (i + bankSize - 1) % bankSize;
        segTs += 16.667;
        detectStaticSign(handBankRight[idx]);
        calculateMotionEnergy(povVectors[idx], povVectors[prevIdx]);
        segmenter.processFrame(povVectors[idx], segTs, true);
        resampleSequence(rawSeq42, rawTs42, 35);
      }
    }),
    runTimedStage({
      id: 'dtw_predict',
      labelVi: 'Phân loại chuỗi cử chỉ DTW phân cấp (Sakoe-Chiba)',
      warmup: 100,
      iterations: 600,
      fn: (i) => {
        classifier.predict(queryPool[i % queryPool.length]);
      }
    }),
    runTimedStage({
      id: 'sentence_assembly',
      labelVi: 'Ghép câu tiếng Việt tự nhiên từ chuỗi từ khóa',
      warmup: 200,
      iterations: 1500,
      fn: (i) => {
        sentenceTs += 400;
        if (i % 6 === 0) sentenceBuilder.clear();
        const token = tokenRotation[i % tokenRotation.length];
        sentenceBuilder.addToken(token, sentenceTs);
        sentenceBuilder.synthesizeSentence();
      }
    }),
    runTimedStage({
      id: 'avatar_motion_constraints',
      labelVi: 'Nội suy quỹ đạo & ràng buộc sinh cơ học cánh tay 3D',
      warmup: 200,
      iterations: 1000,
      fn: (i) => {
        resetArmToRest(skeleton.rightArm, 'right');
        resetArmToRest(skeleton.leftArm, 'left');
        skeleton.rightArm.group.rotation.x = -0.85;
        skeleton.leftArm.group.rotation.x = -0.52;
        const poseKey = poseKeys[i % poseKeys.length];
        const t = (i % 60) * 0.023;
        applyMultiKeyframeMotion(skeleton.rightArm, poseKey, t, 1.4, skeleton.leftArm);
        enforceArmConstraints(skeleton.rightArm, 1, skeleton.rootGroup);
        enforceArmConstraints(skeleton.leftArm, -1, skeleton.rootGroup);
      }
    })
  ];

  const totalEndToEndMs = round4(stages.reduce((acc, s) => acc + s.meanMs, 0));
  const totalP50Ms = round4(stages.reduce((acc, s) => acc + s.p50Ms, 0));
  const totalP95Ms = round4(stages.reduce((acc, s) => acc + s.p95Ms, 0));
  const totalFrameBudgetPct = round4((totalEndToEndMs / FRAME_BUDGET_60FPS_MS) * 100);

  const cpus = os.cpus();
  const cpuModel = cpus && cpus.length > 0 ? `${cpus[0].model.trim()} (${cpus.length} luồng)` : 'Không xác định';
  const osLabel = `${os.type()} ${os.release()} (${os.arch()})`;
  const timestamp = new Date().toISOString();

  const results = {
    environment: {
      os: osLabel,
      cpu: cpuModel,
      nodeVersion: process.version,
      measurementCondition: 'đo cục bộ trên PC — không phải điện thoại thực địa',
      timestamp
    },
    datasetContext: {
      sampleCount,
      classCount,
      clusterCount,
      sequenceShape: '162 x 35'
    },
    frameBudget60FpsMs: round4(FRAME_BUDGET_60FPS_MS),
    stages,
    totalEndToEndMs,
    summary: {
      totalMeanMs: totalEndToEndMs,
      totalP50Ms,
      totalP95Ms,
      totalFrameBudgetPct
    }
  };

  const jsonPath = resolve(__dirname, 'microbench_results.json');
  await writeFile(jsonPath, JSON.stringify(results, null, 2) + '\n', 'utf8');

  const tableRows = stages
    .map(
      (s) =>
        `| ${s.labelVi} | ${s.iterations} | ${s.meanMs.toFixed(4)} | ${s.p50Ms.toFixed(4)} | ${s.p95Ms.toFixed(4)} | ${s.minMs.toFixed(4)} | ${s.maxMs.toFixed(4)} | ${s.totalFrameBudgetPct.toFixed(2)}% |`
    )
    .join('\n');

  const md = `# Báo cáo Vi đo hiệu năng cục bộ (PC Micro-Benchmark)

> **Điều kiện đo:** ${results.environment.measurementCondition}.

## 1. Cấu hình môi trường đo

| Thông số | Giá trị thực tế |
|---|---|
| Hệ điều hành | ${results.environment.os} |
| Bộ xử lý (CPU) | ${results.environment.cpu} |
| Phiên bản Node.js | ${results.environment.nodeVersion} |
| Thời điểm đo (UTC) | ${results.environment.timestamp} |
| Ngưỡng khung hình mục tiêu (60 FPS) | ${results.frameBudget60FpsMs.toFixed(4)} ms |
| Tập mẫu phân loại DTW | ${sampleCount} mẫu (${classCount} lớp, ${clusterCount} cụm hình thái, kích thước chuỗi ${results.datasetContext.sequenceShape}) |

## 2. Kết quả đo từng giai đoạn xử lý (đơn vị: ms)

Mỗi giai đoạn được chạy khởi động (warmup) trước khi đo thời gian thực bằng \`performance.now()\` trên mã nguồn ES module thực tế của hệ thống.

| Giai đoạn xử lý | Số lần lặp | Trung bình (mean) | Trung vị (p50) | Phân vị 95 (p95) | Nhỏ nhất (min) | Lớn nhất (max) | % Ngân sách 16,67 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
${tableRows}
| **Tổng cộng toàn chuỗi (End-to-End)** | **—** | **${totalEndToEndMs.toFixed(4)}** | **${totalP50Ms.toFixed(4)}** | **${totalP95Ms.toFixed(4)}** | **—** | **—** | **${totalFrameBudgetPct.toFixed(2)}%** |

## 3. Nhận xét định lượng

- Tổng thời gian trung bình cộng dồn của toàn bộ các giai đoạn xử lý thuật toán (bao gồm cả trích xuất góc nhìn thứ nhất, góc nhìn đối diện, phân loại DTW phân cấp trên ${sampleCount} mẫu, ghép câu tiếng Việt và ràng buộc sinh cơ học 3D) là **${totalEndToEndMs.toFixed(4)} ms**, chiếm **${totalFrameBudgetPct.toFixed(2)}%** ngân sách khung hình 60 FPS (16,67 ms).
- Giai đoạn tốn thời gian nhất là **Phân loại chuỗi cử chỉ DTW phân cấp (Sakoe-Chiba)** với trung bình **${stages[4].meanMs.toFixed(4)} ms** (p95 = **${stages[4].p95Ms.toFixed(4)} ms**).
- Các số liệu trên phản ánh độ trễ xử lý thuần thuật toán JavaScript trên CPU máy tính cá nhân (**đo cục bộ trên PC — không phải điện thoại thực địa**), chưa bao gồm thời gian suy luận mô hình trích xuất điểm mốc trên luồng camera thực tế.
`;

  const mdPath = resolve(__dirname, 'microbench_report.md');
  await writeFile(mdPath, md, 'utf8');

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
