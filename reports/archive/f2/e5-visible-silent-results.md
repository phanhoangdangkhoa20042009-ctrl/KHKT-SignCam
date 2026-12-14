# E5 - Kiem tra lai 25 nut VISIBLE+SILENT (2026-11-11)

- Test: tests/e2e/e5-visible-silent.spec.ts, 1 passed (2.4m).
- CSV: test-results/e5-visible-silent.csv, 25 dong.
- CHANGED_SPECIFIC: 9. SILENT_SPECIFIC: 16. Console error: 45 (can phan loai rieng, chu yeu camera headless).

## CHANGED_SPECIFIC (9)
- btnBlindNightMode: DAY -> NIGHT.
- btnStartFindObject: badge doi sang chai nuoc, banner dang tim.
- btnEditLessonLink, btnEditSpeechLessonLink, btnOpenSettings, btnRecordStudio, btnSettingOpenIotDiag: modal-overlay -> modal-overlay active.
- btnClearHistory: dialogueList 2 -> 0.
- btnToggleAudio: volume_up -> volume_off.

## SILENT_SPECIFIC (16, chua ket luan chet)
- Hero (5): btnHeroNextStep, btnHeroPlayPause, btnHeroPrevStep, btnHeroReplay, btnTranslateToAvatar - avatarCurrentPose giu Xin chao.
- Tutor (4): btnTutorNextStep, btnTutorPlayPause, btnTutorPrevStep, btnTutorReplay - lesson_chao khong doi.
- Blind (4): btnBlindDayMode DAY->DAY (da o DAY), btnSpeakEnvironment UNKNOWN, btnSpeakLesson2 (TTS khong doi text), btnStopFindObject.
- Khac (3): btnFlipCamera videocam|Camera: Bat, btnMicAvatarTranslate (SpeechRecognition headless), btnPlayPhonemeAudio no-audio.

## Sua ket luan sau khi doc code (2026-11-11)
- Hero 5 nut: SILENT la loi chi so. Test doc #avatarCurrentPose (app.html:341, avatar nho workspace dich) thay vi #heroAvatarCurrentPose (app.html:396). AvatarHeroController.js:202-203 ghi vao heroAvatarCurrentPose. Da sua test sang #heroAvatarCurrentPose, chua chay lai nen chua ket luan.
- btnFlipCamera: handler co that o main.js:947-948, chi so cameraToggleIcon/Label la cua nut bat/tat camera nen sai. Dang doc handler de lay trang thai facing dung.
- btnBlindDayMode DAY->DAY: no-op hop le khi da o DAY, khong phai nut chet.
- btnSpeakEnvironment (UNKNOWN, headless khong camera), btnSpeakLesson2 (TTS), btnPlayPhonemeAudio (khong co the audio), btnMicAvatarTranslate (SpeechRecognition headless): KHONG DO DUOC bang chi so hien tai, khong ghi FAIL.
- Nghi van that con lai: handler cua hero step controls va tutor step controls — dang tim not trong src truoc khi ket luan.

## Phan loai handler that (2026-11-11)
- Hero KHONG chet: main.js:893-924 bind PlayPause (pause/resume + iconHeroPlay/textHeroPlay), Prev/Next (stepBackward/stepForward), Replay (playSign currentPoseKey).
- Tutor KHONG chet: main.js:1138-1169 bind PlayPause (pause/resume + iconTutorPlay/textTutorPlay), Prev/Next (stepBackward/stepForward), Replay (playSign activeLesson.signKey).
- Step chi doi animTime: threeAvatarRenderer.js:507-515 cong/tru 0.3 va _applySignPose, khong doi pose text va khong doi lesson id. Chi so cu sai, da sua test do animTime + isPlaying + icon/text.
- Flip KHONG chet: main.js:947-953 toggleFlip + doi #activeHandLabel, cameraManager.js:69-71 lat isFlipped + luu localStorage signcam_camera_flip. Da sua chi so test sang 3 truong nay.
- btnTranslateToAvatar: phai dien #inputAvatarSpeechTranslate truoc khi bam, da them vao test.

## Ket qua chay lai voi chi so moi (2026-11-11)
- Test: tests/e2e/e5-visible-silent.spec.ts, 1 passed (2.4m), 25 dong.
- CHANGED_SPECIFIC: 19. SILENT_SPECIFIC: 6. Console error: 45.
- 10 nut vua chuyen SILENT -> CHANGED nho sua chi so: Hero Next/PlayPause/Prev/Replay, TranslateToAvatar (Xin chao ban -> Xin chao [1/1]), Tutor Next/PlayPause/Prev/Replay, FlipCamera (Tay phai -> Da lat guong (Selfie)|true|true).
- Con lai 6 SILENT: btnBlindDayMode (DAY->DAY, no-op hop le), btnSpeakEnvironment (UNKNOWN, headless khong camera), btnSpeakLesson2 (TTS, khong doi DOM), btnStopFindObject (finder chua chay tren page moi), btnMicAvatarTranslate (SpeechRecognition headless), btnPlayPhonemeAudio (no-audio, khong co the audio).
- Ket luan tam: 0 nut chet duoc chung minh trong 25 nut nay; 6 nut tren ghi KHONG DO DUOC / NO-OP, can kiem tra handler truoc khi ghi FAIL.

## Buoc tiep
- Doc handler 6 nut con lai, phan loai dut diem, roi chay E6 audit mat 8 mode x 4 viewport.
