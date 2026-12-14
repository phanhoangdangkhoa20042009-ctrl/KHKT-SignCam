# CLAUDE — KHKT SignCam Project Configuration
# This file provides context for Claude Code / Cline when working in this project.

## Project Overview
KHKT SignCam - Vietnamese Sign Language & Arm Gesture Recognition System
- Real-time sign language recognition (60 FPS target)
- On-device processing (no external API calls for camera/mic/landmark data)
- Accessibility for deaf/hard-of-hearing AND blind users

## Stack
- Frontend: TypeScript + Vite + Three.js + ONNX Runtime Web
- ML: MediaPipe Tasks Vision, TensorFlow.js models (local only)
- Testing: Vitest (unit/integration), Playwright (E2E)
- Hardware: ESP32-S3 firmware (PlatformIO)

## Key Directories
```
src/
  audio/          # TTS, DSP, pitch, STT
  vision/         # MediaPipe Hand/Pose/Face, filters, smoothing
  recognition/    # POV/Observer pipelines, DTW, SignNet ONNX
  conversation/   # SentenceBuilder, Predictor, Vietnamese parser
  blind/          # Mobility, object finder, haptic, audio description
  ui/             # Renderers (Three.js, Canvas), controllers, effects
  camera/         # CameraManager (Webcam, ESP32 USB, WebSocket)
  hardware/       # DeviceHub, IoTTester — local only
  domains/        # ONNX inference engines (sign, audio, vision, speech)
  config/         # modes.js — 8 modes config
  data/           # Vocabulary, curriculum, visemes, dataset store
```

## Build/Test Commands
```bash
npm run dev          # Vite dev server (port 5173)
npm run build        # Production build (Vite + copy WASM)
npm run typecheck    # TypeScript strict check
npm run test         # Vitest unit/integration
npx playwright test  # E2E tests
```

## Security Boundaries (STRICT)
- Camera/mic/landmark data: LOCAL ONLY — never send to external server
- MediaPipe/TF.js models: load locally from public/models/ — no CDN weights
- User movement data: not logged, not stored beyond session
- Audio output: validate text before TTS to prevent injection

## Current Status (Baseline 2026-11-12)
- Vitest: 541/541 PASS (74 files) + pytest 45/45 PASS
- Firmware: ALL 4 DEVICES WORKING (tag: firmware-working-20261119)
- Deploy: https://suachuadanhda-bnh.web.app

## Cline/Antigravity IDE Notes
- MCP Servers configured: playwright, context7, serena, blender, sceneview, ros
- Hooks: pre_tool_use, post_tool_use, stop (require bash/WSL on Windows)
- Skills: 33 skills in .cline/skills/ (mp-*, anthropics, open-code-review)