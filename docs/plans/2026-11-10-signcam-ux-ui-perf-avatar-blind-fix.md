# SignCam UX/UI, Perf, Avatar, Blind Fix Implementation Plan v2

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Het lag gia tao, bot day dung du 24 bai ky hieu bang chuyen dong that, nguoi khiem thi dung duoc bang ban phim/screen reader, nhan dien co so do latency/accuracy that, bo cuc 8 route khong tran ngang.

**Architecture:** Do baseline bang Playwright truoc, sua theo root cause da chung minh, moi loi co 1 test tai hien + 1 tieu chi pass/fail do duoc, toi da 3 lan thu cho 1 loi roi dung va doi phuong an.

**Tech Stack:** Vanilla JS ES Modules, Vite 5.4, Three.js, MediaPipe Tasks Vision 0.10.14, ONNX Runtime Web, Vitest, Playwright 1.64.1. Goc: d:\Dowload\KHKT, dev http://localhost:5173.

---

## Phase 0 - Bang chung da chot (2026-11-10)

- Git: khong co tren may (khop BASELINE_STAGE0.md:14). Khoi phuc bang robocopy, khong dung git branch.
- Backup truoc sua: d:\Dowload\KHKT_backup_pre_fix_2026-11-10 (src + html + config).
- TransitionShield: src/ui/transitionShield.js:56 khoa cung 5000ms NHUNG LA CODE CHET - khong phai root cause lag dang chay. _switchMode (src/main.js:389) nhan showShield nhung khong dung, khong noi nao trong src goi transitionShield.show(), router goi _switchMode(mode,false). Chi xoa de tranh bat lai, khong tinh la da sua lag.
- Spike Playwright 2026-11-10: 3/3 passed trong 57.4s, FPS_HOC_KY_HIEU=11 (headless SwiftShader, can do lai headed), khong tran ngang o 1280, tutor canvas DOI pixel o bai 1 (65675 -> 64613 byte), HERO_POSE_TEXT chi echo nguyen van cau nhap chu khong chung minh pose dung.
- Dich cau noi -> ky hieu SAI O CONTROLLER: AvatarHeroController.executeAvatarSign (174-191) goi playSign(ca cau) 1 lan, khong tokenize, khong goi playSequence, chua thay chuan hoa dau tieng Viet - 1 cau chi ra toi da 1 pose qua _resolvePoseKey fuzzy/fallback chao_ban. Day la root cause dich sai chieu noi -> ky hieu.
- Pose thieu: SIGN_AVATAR_POSES co 27 pose, DEFAULT_CURRICULUM co 24 bai, 8 bai thieu pose: di_dau, dau_bung, bac_si, met_moi, me_oi, ban_be, hen_gap_lai, cho_mot_chut. _resolvePoseKey (signAvatar.js:168) fallback im lang ve chao_ban - day sai.
- Render gate: signAvatar.js:313-314 render() return neu threeEngine ton tai hoac ctx rong; constructor khong lay ctx 2D, nap Three luoi qua requestIdleCallback.
- Model public/models ~40MB: efficientdet_lite0.tflite 13836895, gesture_recognizer.task 8373440, hand_landmarker.task 7819105, pose_landmarker.task 5777746, face_landmarker.task 3758596, signnet_int8.onnx 314686, mouthnet_int8.onnx 326783, audionet_int8.onnx 114685, visionnet_int8.onnx 43715.
- Train transparency: signnet_evaluation_report.json 250 byte, signnet_training_log.json 353 byte - chua du de cong bo accuracy, phai doc va danh gia lai.
- Baseline cu (2026-11-05, BASELINE_STAGE0.md): Vitest 423/423, pytest 45 passed, build main JS 1581.07 kB gzip 391.15 kB, canh bao chunk > 500 kB.

## Thu tu uu tien

- P0: Phase 0 spike Playwright (FPS, pixel canvas, fake camera) + Phase 1 go delay 5s va RAF thua.
- P0: Task 2.1 bang root cause tung bai hoc (da co 8/24 thieu pose).
- P1: Task 2.2 bo sung 8 pose thieu + bo fallback im lang, doi thanh bao thieu pose ro rang; Task 2.3 UX/UI bot va trang hoc.
- P1: Phase 4 bo cuc 8 route x 4 breakpoint 360/768/1280/1440, tieu chi scrollWidth <= innerWidth.
- P2: Phase 3 khiem thi (ban phim, axe-playwright 0 critical/serious, WCAG 2.2 AA) + eval latency/accuracy + panel minh bach train chi ghi so da do.

## Definition of Done tung phase

- Moi phase: test cu routes.spec.ts + Vitest + pytest van pass, co anh before/after, co 1 vong tim loi moi, khong chi kiem tra loi cu.
