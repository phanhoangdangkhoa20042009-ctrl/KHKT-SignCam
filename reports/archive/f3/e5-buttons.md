# Phase 3 - E5 bam du nut toan app (2026-11-11)

## Ket qua chinh
- tests/e2e/e5-buttons-audit.spec.ts: 2 passed (7.0m), E5_ROWS=648, E5_ERRORS=13, tat ca 13 loi la camera NotSupportedError o headless. 0 CLICK_FAIL. 8 nut DANGEROUS bi bo qua theo thiet ke: btnClearData, btnResetDefaultDataset, btnInstallApk, btnConnectBle, btnSettingConnectBle, btnConnectEspWs, btnSettingConnectEsp, btnBlindSosAlarm. Landing index.html: 5 nut deu co mat (btnFontSm, btnFontMd, btnFontLg, btnToggleContrast, btnToggleHaptic).
- Phan bo CSV: VISIBLE+SILENT=35, VISIBLE+CHANGED=76, HIDDEN+SILENT=261. SILENT mot minh khong phai nut chet vi test chinh chi do toast + modal .active.

## Kiem tra lai bang chi so rieng
- tests/e2e/e5-visible-silent.spec.ts: 1 passed (2.2m), 25 dong, 19 CHANGED_SPECIFIC, 6 SILENT_SPECIFIC.
- 19 nut song that: btnBlindNightMode, btnStartFindObject, 4 nut Hero, btnTranslateToAvatar, btnEditLessonLink, btnEditSpeechLessonLink, 4 nut Tutor, btnOpenSettings, btnRecordStudio, btnSettingOpenIotDiag, btnClearHistory, btnFlipCamera, btnToggleAudio.

## Retest 6 nut con lai - probe dung co che
- tests/e2e/e5-silent-retest.spec.ts sau sua: PASS trong bo 2 passed (31.1s). DayMode NIGHT -> DAY dung badge + class active (probe cu sai vi mobilityAssistant.mode la undefined). Finder Start -> Stop doi display nguoc nhau. SpeakEnvironment TTS 0 -> 1, SpeakLesson2 TTS 0 -> 2, Phoneme TTS 0 -> 1 'Ao / An' - ca 3 deu chi goi tts.speak / speakAnnouncement nen probe toast cu khong do duoc.
- btnMicAvatarTranslate la loi that duy nhat: headless SpeechRecognition chi tra onend, khong onstart/onerror/throw, ma UI chi doi trong onstart o AvatarHeroController.js:136-142 nen nut im lang, catch start() chi console.warn.

## Sua Mic Avatar
- src/ui/controllers/AvatarHeroController.js: them setMicListeningUi/resetMicUi, doi UI lac quan ngay sau start() (:183-186), onerror reset UI + toast loi, onend reset UI va neu !micStarted && !micGotResult thi toast 'Khong the bat dau nhan dien giong noi. Vui long kiem tra quyen micro va thu lai.', catch start() cung reset UI + toast do.
- Sau sua tests/e2e/e5-mic-diagnose.spec.ts: MIC_DIAG_AFTER_CLICK toast dung cau bao loi micro tren, icon 'mic', text 'Noi'.

## Chua dat / gioi han
- Micro that + SpeechRecognition tren may that chua test duoc. Headless chi chung minh nut khong con im lang va bao loi trung thuc khi onstart khong fire.
- 8 nut DANGEROUS chua bam trong E5 vi co tac dung phu (xoa du lieu, ket noi BLE/ESP32 that, SOS).

## Buoc tiep
- Chay Vitest + build hoi quy sau sua AvatarHeroController.
- E6 audit bang mat 8 mode: screenshot 4 viewport/mode + console log + checklist ky ten.
