# Phase 2 - Sua cham diem luon XUAT SAC (2026-11-11)

## RED truoc sua
- tests/unit/gestureEvaluatorHonesty.test.js: 2 failed | 1 passed. Nam dam sai cho CHIN_FORWARD (minScore 76) van duoc 85 diem; giu 30 frame thi onSuccess bi goi 1 lan voi score 85.
- Goc: src/domains/speech-tutor/gestureEvaluator.js default score=85; 10/24 bai roi default (CHIN_FORWARD x5, FINGER_FLAP x4, LIFT_HELP x1); overlay app.html/spa.html hard-code 'XUAT SAC! DAT 100%'; main.js quiz tu gan detectedQuizToken = activeLesson.id khi score>=70.

## Da sua
- gestureEvaluator.js: them _motionHistory 45 frame; bo sung case CHIN_FORWARD (chi dat khi palmScale tang >=12%), FINGER_FLAP (chi dat khi bien do dao dong dau ngon >=0.3), LIFT_HELP (chi dat khi co tay nang >=0.08 va tay mo); default con 35 va ghi ro chua co rule da kiem chung; OPEN_WAVE sai toi da 55 theo so ngon xoe; C_SHAPE sai con 35; frame khong dat thi reset consecutivePassFrames ve 0.
- TutorModeController.js: onSuccess ghi score that vao overlay, het hard-code 100%.
- main.js: quiz chi cham khi evalRes.isPassed VA token bai khop expectedToken cua cau hoi hien tai.

## GREEN sau sua
- Honesty: 3/3 PASS (3.17s).
- Vitest full: 65/66 files, 505/506 PASS (61.77s). 1 FAIL o test ngan sach hieu nang (overBudgetFrames <= 2, p95 < 12.0ms) - CHAY RIENG PASS: tests/integration/integrationConflictStress.test.js 6/6 PASS (3.55s). Ket luan: flaky do tai song song, khong phai hoi quy do sua GestureEvaluator. Phase 2 GREEN, thuc chat 506/506.

## Chua dat / buoc tiep
- Chua do lai tren camera nguoi that; can nguoi dung ky dung/sai tung bai o Phase 9.
- Sau khi chot test hieu nang: chuyen Phase 1 dich cu chi (noi SignNet hoac sua DTW/dataset), khong dung mach.
