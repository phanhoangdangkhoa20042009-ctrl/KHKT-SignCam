# Task Plan - SignCam 7 loi

## Goal
Sua 7 loi P0 bang so do, khong bao dat khi chua co bang chung.

## Phases
| Phase | Noi dung | Status | Bang chung |
|---|---|---|---|
| 0 | Tai hien 7 loi | complete | reports/phase0-repro-7-loi.md |
| 2 | Cham diem luon dung | complete | reports/phase2-gesture-scoring.md, honesty 3/3, Vitest 506/506 |
| 1 | Dich cu chi: coverage + SignNet + DTW 2 goc | in_progress | unit xong; camera that POV 3/18 co bang chung (chao_ban 93%, tuyet_voi 94%, chien_thang 92%), chua token nao du 5 lan, Observer 0/18 |
| 3 | Robot + huong dan dat tay | complete | tam den che than PASS (chest f8fafc), FPS 31, guideStep 4/4, Vitest 527/527 |
| 4 | Guong khau hinh | pending | sua SPEECH_TUTOR cameraFacing/useFace |
| 5 | Vat the nguoi mu | complete (unit) | COCO 11/20, VoiceObjectFinder 7/7, chua do camera that |
| 6 | Toc do / FPS | complete (do) | meter dung lech RAF 1 FPS, Learn 15-17 FPS p95 66.8ms - lag CHUA DAT |
| 7 | Android Capacitor | in_progress | cap doctor OK, sync 0.3s dist moi, APK CHUA DAT vi thieu Android SDK, chua test may that |
| 8 | Firmware ESP32 | complete (bien dich) | pio run SUCCESS 201.76s, firmware.bin 398672, WS 81 + BLE NUS CHUA CO - firmware USB-only |
| 9 | Hoi quy + deploy Firebase | complete | Vitest 522/523 + rieng 9/9 flaky, pytest 45/45, build 149 modules, Playwright 40/40, deploy lai 48 files sau fix ORT, link song ROOT 200 + ORT wasm 200 application/wasm 14848852 https://suachuadanhda-bnh.web.app |

## Decisions
- Thu tu: 0 -> 2 -> 1 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8 -> 9, mot mach, khong complete som.
- File cham diem live: src/domains/speech-tutor/gestureEvaluator.js (src/speechTutor/gestureEvaluator.js chi la facade re-export).
- Pipeline dich live: src/recognition/pipelines/*, ban src/domains/sign-recognition/pipelines/* la ban trung khong duoc import.

## Errors Encountered
| Error | Attempt | Resolution |
|---|---|---|
| Vitest full 1 fail overBudgetFrames | 1 | Chay rieng integrationConflictStress 6/6 PASS, ket luan flaky song song |
| search_codebase timeout 30s cho Pipeline/detectObjects | 1 | Chuyen sang Select-String hep, Get-ChildItem |
| Anh 360px bi omit do gioi han kich thuoc | 1 | Do bang code Playwright boundingBox thay vi chi soi anh |
