# Phase 3 - Robot avatar (2026-11-11)

## Do pixel rieng tutorAvatarCanvas
- Test: tests/e2e/phase3-robot-pixel.spec.ts 1 passed (21.9s), dung locator.screenshot() rieng tren #tutorAvatarCanvas 340x250, khong dung screenshot toan trang va khong dung getContext('2d') tren canvas WebGL.
- s1: hash=3188515603 len=66900
- s2: hash=1587520463 len=66299
- s3: hash=1394383377 len=65152
- changed12=true, changed23=true.

## Ket luan
- Renderer CO chuyen dong o headless. Ket qua 'no-ctx' truoc do la loi phuong phap do, da ghi nhan cong khai.
- CHUA chung minh tren may that cua user: neu may that dung, goc con lai la WebGL/Three load fail hoac dispose tren thiet bi do, phai do lai o Phase 9.

## Log SignNet
- Warning Fallback/Mock xuat phat tu loadModel() signNetInference.js:94 khi ort chua san sang, return false. predict() van throw khi session null, khong dich bang Mock.
- Da sua wording log thanh: SignNet chua chay, chi DTW/static tiep tuc, KHONG dich bang Mock/Fallback.

## Huong dan dat tay tung buoc - CHUA CO
- Search 'handGuide|placementGuide|guideStep' tren 1415 file: 0 ket qua.
- quizHintText (TutorModeController.js:106,116,125) chi ghi 'Goi y: ' + q.hint cua tung cau quiz - goi y noi dung cu chi, khong phai huong dan dat tay.
- signAvatar.js:379-382 frame.hint la hint cua khung animation robot mau, khong phan hoi tay that.
- Chi co tutorAccuracyText (DomRegistry.js:177): khong tay thi 'Dua ban tay vao khung hinh', score>=75 thi 'BAN DANG LAM DUNG!', con lai 'Can chinh: ' + feedback. Day la badge 3 trang thai, khong co buoc 1 dat tay -> buoc 2 giu yen -> buoc 3 bat dau ky.

## Vitest sign-recognition sau sua log SignNet
- Toan thu muc: 21/22 files, 117/118 PASS (56.51s). 1 FAIL duy nhat: vslBeamSearchDecoder.test.js:150, 100 buoc het 35.43ms > nguong 25ms - CHAY RIENG PASS: 10/10 PASS (1.55s, tests 23ms). Ket luan: flaky do tai song song, khong phai hoi quy do sua log SignNet. Phase 3 dong o muc headless + unit.
- File muc tieu xanh: coverageMatrix 3/3, dtwHonesty 3/3, baselineDataset 4/4, realVslTemplates 4/4, aslFingerspelling 5/5, resampler 3/3, studio 2/2.

## Chua dat
- Huong dan dat tay tung buoc chua lam (ghi o tren, khong tinh badge tutorAccuracyText la da lam).
- Chua do FPS khi avatar chay, chua kiem tra may that.
- Buoc tiep: Phase 4 guong khau hinh. Khong complete som.

## 2026-11-12 tiep tuc - chot tam den che than
- Chay avatar-torso-dark.spec.ts tren may that: 1 passed (19.5s).
- AVATAR_CHEST={"hasThree":true,"hasChest":true,"chestHex":"f8fafc"} - chestMesh (than robot) dung ceramicWhiteMat trang su f8fafc, KHONG phai titanium den 1e293b.
- Ket luan: spec PASS ngay, van de "tam den che than" khong con ton tai trong code hien tai. src/avatar/threeAvatarRenderer.js:170 gan chestMesh = ceramicWhiteMat, titaniumMat 0x1e293b chi dung cho khung xuong (brow/ear/frame), khong dung cho chest.
- Ghi nhan: spec avatar-torso-dark kiem tra #heroAvatarCanvas (hero), khong phai #tutorAvatarCanvas, nhung ca hai deu dung chung ThreeAvatarRenderer + cung mot bo vat lieu ceramicWhiteMat nen ket luan ap dung cho ca hai.

## 2026-11-12 tiep tuc - do FPS khi avatar chay
- Tao tests/e2e/fps-meter-avatar.spec.ts (measure first, khong sua code nguon).
- Chay tren may that: 1 passed (14.3s).
- FPS_AVATAR={frames:157, fps:31, animSamples:158, animMoved:true, animFirst:0.00215, animLast:5.0256, isPlaying:true, isRendering:true, rafId:657}.
- Ket luan: avatar hero render loop chay 31 FPS, animTime tien trien 0.002->5.03 trong 5s (dung toc do thoi gian thuc), RAF active. 31 FPS o headless WebGL la muc on dinh, KHONG CO lag/dong bang. Khong sua code vi khong co bug.

## 2026-11-12 tiep tuc - huong dan dat tay tung buoc (DONE)
- TDD: tests/unit/gestureEvaluatorHandGuide.test.js RED (4 fail: getPlacementStep is not a function) -> GREEN (4/4 PASS).
- Them method getPlacementStep(landmarks, isLocked) vao GestureEvaluator (may trang thai 3 buoc: 1 dua tay -> 2 giu yen khoa -> 3 bat dau lam).
- Tich hop main.js: tinh guideStep truoc block hien thi, hien thi buoc huong dan trong tutorFeedbackMessage khi chua khoa landmark, hien thi evalRes.feedback (feedback cu chi) khi da khoa (buoc 3).
- Build PASS: 149 modules, main-BvcR9vFt.js 525.58 kB. Vitest full RUN PASS: 73 files/73, 527/527 tests (khong fail, khong hoi quy; them 4 test handGuide moi + acousticGuardian timing PASS luon trong full run nay).

## 2026-11-12 tiep tuc - kiem du 24 pose curriculum tren hero canvas
- Test: tests/e2e/phase3-poses-all.spec.ts 1 passed (1.6m), cung #heroAvatarCanvas, cung viewport /app/robot-avatar, moi pose goi heroAvatarRenderer.playSign(key), screenshot s1/s2 cach 800ms.
- Ket qua: 24/24 PASS - changed=true ca 24, currentPoseKey khop 24/24, isPlaying=true ca 24, animTime 2.95-3.55s. Danh sach: bac_si, ban_be, bao_nhieu_tien, cam_on, can_nuoc, chao_ban, cho_mot_chut, cuu_toi, dau_bung, di_dau, doi_bung, dong_y, giup_do, giup_toi, hen_gap_lai, khoe_khong, me_oi, met_moi, tam_biet, tuyet_voi, uong_thuoc, ve_sinh, xin_loi, yeu_thuong.
- 8 pose tung thieu (ghi chu 2026-11-10) deu PASS chay that: di_dau, dau_bung, bac_si, met_moi, me_oi, ban_be, hen_gap_lai, cho_mot_chut.
- Probe ngoai curriculum: khong_dong_y PASS (playing=true, animTime=1.076), uong_nuoc PASS (playing=true, animTime=1.091, nhanh OR can_nuoc||uong_nuoc chay duoc).
- Fix bo_oi DONE 2026-11-12: goc re la _resolvePoseKey() o src/ui/render/signAvatar.js:92 chi tra key neu co trong SIGN_AVATAR_POSES, bo_oi khong co trong 36 keys va khong co trong aliases nen return null, playSign dung o dong 197. Sua 1 dong: them 'bo_oi': 'bo_oi' vao aliases dong 178, dung mau khong_dong_y. Kiem chung: Vitest 50/50 PASS (24 resolve + 26 curriculum), Playwright phase3-poses-all 1 passed (1.6m), POSE_EXTRA bo_oi pose=bo_oi playing=true animTime=1.166. Phase 3 pose: 24/24 curriculum + 3/3 probe ngoai (bo_oi, khong_dong_y, uong_nuoc) deu PASS.
