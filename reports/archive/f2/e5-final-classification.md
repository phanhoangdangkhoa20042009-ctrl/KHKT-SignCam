# E5 - Phan loai dut diem 25 nut VISIBLE+SILENT (2026-11-11)

- Test goc: tests/e2e/e5-buttons-audit.spec.ts, 2 passed (6.5m), 648 dong CSV.
- Test chi so rieng: tests/e2e/e5-visible-silent.spec.ts, 1 passed (2.4m), 25 dong: 19 CHANGED_SPECIFIC, 6 SILENT_SPECIFIC.
- Ket luan: 0 nut chet duoc chung minh trong 25 nut nay.

## 19 nut CHANGED_SPECIFIC
- Hero: Next/PlayPause/Prev/Replay, TranslateToAvatar (Xin chao ban -> Xin chao [1/1]).
- Tutor: Next/PlayPause/Prev/Replay.
- Blind: NightMode DAY->NIGHT, StartFindObject.
- Khac: EditLessonLink, EditSpeechLessonLink, OpenSettings, RecordStudio, SettingOpenIotDiag, ClearHistory 2->0, ToggleAudio volume_up->volume_off, FlipCamera (Tay phai -> Da lat guong (Selfie)|true|true).

## 6 nut SILENT_SPECIFIC - deu KHONG chet
- btnBlindDayMode: BlindModeController.js:115-126 setMode(DAY_VISION) + doi badge. Dang o DAY san nen DAY->DAY la no-op hop le.
- btnSpeakEnvironment: BlindModeController.js:150-156 -> readEnvironmentSummary(). src/blind/mobilityAssistant.js:366-368 chan khi isSimulated hoac UNKNOWN. UNKNOWN o headless la dung, khong phai nut chet.
- btnSpeakLesson2: BlindModeController.js:188-197 tts.speak(title + instruction). TTS khong doi text DOM nen chi so cu sai.
- btnPlayPhonemeAudio: src/main.js:932-939 tts.speak(sampleWord/phoneme/title). Khong co the audio nen no-audio la dung o headless.
- btnMicAvatarTranslate: AvatarHeroController.js:110-171, khong co SpeechRecognition thi toast bao chua ho tro. Headless khong do duoc bang DOM.
- btnStopFindObject: BlindModeController.js:231-238 -> stopFinding() + doi display Stop none / Start inline-block. stopFinding() co that o src/blind/mobilityAssistant.js:407 va src/domains/blind-assist/mobilityAssistant.js:421 -> objectFinder.stopSearch(). Chi so cu do badge/banner la sai.

## Pham vi E5 da chot
- 81 nut app.html (76 nhay kep + 5 btnBlindEnv nhay don o app.html:934-938) + 5 nut landing index.html + 1 nut dong btnAddCustomChip.
- 8 nut nguy hiem SKIPPED_DANGEROUS, khong bam mu: btnClearData, btnResetDefaultDataset, btnInstallApk, btnConnectBle, btnSettingConnectBle, btnConnectEspWs, btnSettingConnectEsp, btnBlindSosAlarm.
- Loi that da sua tu E5: SettingsController.js:129 getAllSamples() -> getSamples(), :142-143 .clear() -> .clearAll(). Verify: Vitest 503/503 PASS, build 149 modules PASS.
