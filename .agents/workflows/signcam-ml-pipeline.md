++ b/.agents/workflows/signcam-ml-pipeline.md
# Workflow: SignCam ML Pipeline
# Data -> Train -> Eval -> Export -> Deploy -> Monitor -> Retrain

## Principles
- Data-centric: Chat luong data quyet dinh gioi han tren cua model
- Reproducibility: Versioning cho Code + Data + Model + Config
- Evidence-based: Moi iteration co metrics that (mAP, latency, VRAM, FPS)

## Phase 1: DATA (Roboflow / CVAT / Label Studio)
- Annotation guidelines: Viet truoc khi gan nhan (IOU threshold, occlusion rules, class boundaries)
- Split: Train/Val/Test theo video/ngay/camera rieng biet (KHONG random frame)
- Augmentation: Mosaic, MixUp, SAHI (cho vat the nho) — tune tung phep mot
- Background images: 0-10% tap du lieu (khung hinh khong co vat the)
- Quality audit: FiftyOne (mistakenness), Cleanlab/CleanVision (auto detect label errors)

## Phase 2: TRAIN (hf-llm-trainer + Unsloth)
- Transfer learning: Freeze backbone (freeze=10/23), lr0=0.001, unfreeze sau
- Model selection: YOLO26n/RF-DETR-N baseline -> scale up neu can
- Hardware: hf-mem (VRAM check truoc khi thue GPU) — 70B can ~160GB VRAM
- Tracking: W&B / MLflow 3.x / TensorBoard — log metrics moi epoch
- Early stopping: patience=10, min_delta=0.001 val loss

## Phase 3: EVAL (hf-community-evals + Promptfoo)
- Metrics: mAP@50, mAP@50:95, AP per class (dac biet class hiem), APs/APm/APl
- Confusion matrix: Background FN (bo sot), Background FP (bao dong gia)
- Slice-level: Ban dem, go xa, vat the nho, che khuat
- Promptfoo eval: YAML config, matrix models, red-teaming 157 plugins

## Phase 4: EXPORT (ONNX -> INT8)
- FP32 ONNX -> ORT quantization (PTQ hoac QAT)
- INT8 latency benchmark: <14.5ms tren CPU, <2ms tren GPU (SignNet target)
- Model size: <3MB cho Edge (SignNet INT8 = 2.1MB)
- Registry: models/model_registry.json (version, hash, metrics, commit)

## Phase 5: DEPLOY (public/models/ + Firebase)
- Copy WASM/ORT files: scripts/copy-wasm.mjs
- Build: npm run build (verify 0 errors, bundle size <500KB gzipped main)
- Deploy: firebase deploy
- Smoke test: Playwright prod config tren live URL

## Phase 6: MONITOR DRIFT (Evidently + PSI/KS)
- PSI (Population Stability Index) > 0.2 = canh bao
- KS test p-value < 0.05 = phan bo thay doi
- Track per-camera, per-class de tranh trung binh che khuat loi cuc bo
- Embedding drift (hieu qua hon pixel): Vector shift detection

## Phase 7: RETRAIN (Active Learning)
- Chi thu thap "ca kho" (hard examples): confidence lấp lửng, FP/FN confirmed
- Active learning loop: Edge push hard cases -> Label -> Retrain -> A/B test -> OTA update
- Chi cap nhat khi model moi THANG model hien tai tren CUNG bo test data

## Skills Mapping
- hf-mem: VRAM estimation
- hf-llm-trainer: SFT/DPO/GRPO training
- hf-datasets: Data loading/processing
- hf-community-evals: Standard evals
- MLOps-agent-skills: Airflow 3.x, Evidently 0.7+, Great Expectations 1.x
- Orchestra-Research: Unsloth, SkyPilot, W&B, Ray Data