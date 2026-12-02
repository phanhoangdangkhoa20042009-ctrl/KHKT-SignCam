# KHKT SignCam — Plan V2: F-1 to F4, Eye Audit + P0 Fixes + 100% Experience

> For Claude: REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Prove with real numbers whether the system can translate everything, fix the P0 errors already visible by eye/log, then complete the 8 modes and package Firebase/Android.

**Architecture:** One continuous run F-1 → F0 → F1 → F2 → F3 → F4. Measure before, minimal fix, re-run tests, eye audit + screenshot + console before reporting. No feeling-based conclusions, no "100% complete" while any token, item or button is still unproven.

**Tech Stack:** JS/Vite + Vitest + Playwright, Python pytest for src/khkt_signcam/, ONNX Runtime Web + MediaPipe local, EfficientDet Lite0, Firebase Hosting, Capacitor/Android.

## Scope Lock (GEMINI.md 2, 3, 4)
- In scope: A–F only, in order F-1, F0, F1, F2, F3, F4.
- Out of scope: no self refactor/rename/reformat, no package install, no file delete/move, no feature expansion outside A–F, no deploy, no Capacitor/Android, no hardware without a separate approval.
- Gates: A read file + grep before edit. B state test plan, >2 files needs plan approval. C run tests, paste real output. D re-read edited files, no stubs, correct scope before reporting done.
- Security: camera/mic/landmarks LOCAL ONLY, models local, no CDN for model weights, no movement data logged beyond session, validate text before TTS.

## Continuous-run rule
- Auto-continue: next independent task in the same phase, fix inside the Task Card scope, re-run a failed test.
- Must stop and ask: Firebase deploy, new package, delete/move file, Capacitor sync / APK, ESP32/BLE/hardware, expansion outside A–F, architecture change >2 files not yet approved.
- Blocked: record reason + evidence + unblock condition, move to an independent task, return later. One failed task does not stop the whole run.

## Phases
- F-1 Freeze baseline numbers: inventory buttons (claim 76, measured 81 unique id=btn... on 2026-11-11), vocabulary 161 labels, 24 sign lessons + 46 speech lessons, 80 COCO vs 20 simulated, duplicate src trees, real minConfirmFrames=3.
- F0 Baseline + stable preview: backup by copy (git not found in PowerShell), build, Vitest, pytest, Playwright on preview, not dev.
- F1 P0: B5 SignNetInference Fallback/Mock (src/domains/sign-recognition/signNetInference.js:94), B1 coverage matrix, C1 real EfficientDet Lite0 measurement, fpsMeter in speech-tutor (SPEECH_TUTOR cameraFacing='none', src/main.js:1441,1726-1729).
- F2 Correct function: B2/B3 two viewpoints + B4 sentence chains, C2/C3 environment + find-object, D Bluetooth hearing + captions, E1 robot avatar, E2/E3 real videos checked with oEmbed 200 only.
- F3 Experience: E5 click all buttons (real count from F-1), E6 eye audit of 8 modes, lag fixes only after FPS numbers, offline/WS/BLE/camera-mic refusal tests.
- F4 Packaging: full regression, Firebase deploy suachuadanhda-bnh only on separate order, then Capacitor/Android + real ESP32/BLE only after web approval.

## Measurement standard
- FPS: headed, 3s warm-up, 5s x 3 runs per mode, report p50/p95/min + fpsMeter value.
- Recognition: 5 repeats per token per viewpoint, normal light, confusion matrix CSV, latency ms from end of gesture to text shown. Pass >=4/5 in both viewpoints.
- Detector: 5 repeats per item x 0.5/1/2/3m, score (minScore 0.40), distance error cm vs tape measure. 0 blip = UNKNOWN.
- Hearing: mic at 1/3/5m + noisy cafe/street, mouth-to-ear latency ms, STT accuracy on sample sentences.

## Evidence pack
- reports/f-1/inventory/, reports/f0/baseline/, reports/f1/, reports/f2/, reports/f3/, reports/f4/ — each with phase-report.md (final-report.md template), source CSVs, console logs, screenshots named mode_viewport_phase.png.
- Every result labelled: Automated, Headed visual, or Assisted (user + real camera/headset/ESP32/device). One type never replaces another.

## Known facts on 2026-11-11
- setSinkId: 0 hits in 1069 files — missing, not existing.
- gH-s59h_1c8: 0 hits in source HTML/curriculum files; still to purge from dist/android assets.
- signnet_int8.onnx: 314686 bytes, matches registry.
