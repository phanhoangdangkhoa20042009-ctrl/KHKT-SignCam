# Phase 1 Task 2 - Noi SignNet vao main loop (2026-11-11)

## RED truoc sua
- signNetWiring.test.js: 1 failed | 1 passed. Test doi chung PASS: chua ready thi predict() throw, khong Mock. Test wiring FAIL: main.js khong chua 'signNetInference.predict' - SignNet mo coi, 0 call-site.

## Da sua
- povPipeline.js / observerPipeline.js: them lastCompletedSequence + takeCompletedSequence(). DTW qua gate thi xoa chuoi, DTW khong qua thi giu chuoi 35x162 cho SignNet.
- main.js: _trySignNetFallback() goi predict() 1 lan/chuoi, qua cung DecisionGate cua pipeline, chi phat khi gate pass, source='signnet-real'. _updateSignNetStatus() hien REAL / dang tai tren stripAiStatus, bo ghi de 'Dang Hoat Dong'.

## GREEN sau sua
- signNetWiring.test.js 2/2 PASS, coverageMatrix.test.js 3/3 PASS, tong 5/5 PASS (3.01s).

## Chua dat
- Chua do tren camera nguoi that, chua co confusion matrix 2 goc POV/Observer, chua chung minh 161 label dung o toc do binh thuong. Coverage: coveredByDtwOrStatic=0/161, DTW 93 label nam ngoai VSL_161.
- Buoc tiep: Task 3 dtwHonesty + test 2 goc, roi Phase 3 robot. Khong complete som.
