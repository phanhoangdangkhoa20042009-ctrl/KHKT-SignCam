# E5 - Ket qua audit nut (2026-11-11)

- Test: tests/e2e/e5-buttons-audit.spec.ts, 2 passed (6.5m).
- CSV: test-results/e5-buttons.csv, 648 dong du lieu (649 dong ke ca header).
- CLICKED_JS: 584. SKIPPED_DANGEROUS: 64 (8 nut nguy hiem x 8 route, khong bam). CLICK_FAIL: 0.
- CHANGED (toast/modal doi): 280. SILENT: 304. Trong do HIDDEN+SILENT 269, VISIBLE+SILENT 35 dong / 25 nut unique.
- Console error: 21, gom camera NotSupportedError (moi truong headless, khong phai loi app) va TypeError: this.app.povDatasetStore.getAllSamples is not a function (lap lai, can truy goc va sua).
- Luu y do luong: header cuoi test bi ghi de thanh 5 cot route,button,outcome,changed,after trong khi moi dong co 6 truong route,button,visible,outcome,changed,after. Phan loai phai tach theo vi tri, khong dung Import-Csv truc tiep.
- VISIBLE+SILENT chua duoc ket luan la nut chet: chi so toast/modal khong bat duoc doi icon (btnFlipCamera, btnToggleAudio), doi pose text (btnHeroNextStep/PlayPause/PrevStep/Replay), doi bai hoc (btnTutorNextStep/PlayPause/PrevStep/Replay), mo modal da mo (btnOpenSettings). Can kiem tra rieng tung nut bang chi so dung cua no truoc khi ghi FAIL.
- Pham vi da chot: 81 nut (76 nut nhay kep + 5 nut btnBlindEnv nhay don o app.html:934-938) + 5 nut landing index.html (btnFontSm/Md/Lg, btnToggleContrast, btnToggleHaptic) + 1 nut dong btnAddCustomChip.
