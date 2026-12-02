# E5 - Audit 76 nut tinh + nut dong (Phase 2/3)

Ngay: 2026-11-11. Nguon su that: app.html dem duoc 76 id btn* tinh, khong phai 81 nhu plan cu ghi. Danh sach: reports/f2/e5-buttons-81.txt (ten file giu nguyen, noi dung la 76 nut).

## Nguyen tac
- Bam tung nut tren dung route chua no (8 route trong src/router/routes.js).
- Moi nut ghi 4 cot: bam -> chuyen gi xay ra -> rong/loi hien gi -> tat/co luu khong.
- Nut im lang (khong thay doi DOM, khong toast, khong modal, khong state) = FAIL nut chet.
- Console error / pageerror khi bam = FAIL.
- Nhom nguy hiem can chan truoc khi bam: btnClearData, btnResetDefaultDataset, btnInstallApk, btnConnectBle, btnSettingConnectBle, btnConnectEspWs, btnSettingConnectEsp, btnBlindSosAlarm.

## Trang thai
- Hoi quy sau E1: Vitest 503/503 PASS, build 149 modules PASS.
- Doi chieu xong: HTML=76, DomRegistry=79.
- DA SUA KET LUAN SAI: btnQuizRestart, btnQuizSkip KHONG chet. TutorModeController.js:69-90 bind truc tiep getElementById, Skip goi quizEngine.skipQuestion(), Restart goi quizEngine.restartQuiz(), ca hai deu toast.
- DA SUA KET LUAN SAI: btnBlindEnvHome/Public/Quiet/Street/Voice CO trong app.html:934-938 dang id='...' (nhay don) nen regex id="btn..." dem thieu. Tong that 76 nut nhay kep + 5 nut nhay don = 81 nut, khop plan goc. Da bo sung 5 nut nay vao test.
- Nhom nguy hiem co handler that (SettingsController.js:116-150): btnInstallApk tai /SignCamHat.apk, btnClearData clear() 2 store, btnResetDefaultDataset resetToDefault() 2 store. Test ghi SKIPPED_DANGEROUS, khong bam.
- Dang chay tests/e2e/e5-buttons-audit.spec.ts de bam 76 nut tren 8 route, ket qua ghi test-results/e5-buttons.csv.
