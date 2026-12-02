# Phase 3 - Mic bi tu choi (2026-11-11)

## Test
- tests/e2e/phase3-mic-denied.spec.ts, 2 passed (13.6s).
- Luyen phat am (7.5s): P3_MIC_DENIED_SPEECH app=true, mode=speech-tutor, isSpeechPracticing=false, ctrlPracticing=false, isListening=false, feedback='Khong tim thay microphone hoac chua duoc cap quyen.', TOAST='Khong the kich hoat microphone. Vui long cap quyen truy cap mic.', BADGE='San Sang'.
- Tro thinh (5.0s): P3_MIC_DENIED_HEARING app=true, mode=hearing, dspActive=false, dspMic=false. App khong crash.

## Goc da chot
- SpeechPracticeEngine.start() o src/domains/speech-tutor/speechPracticeEngine.js:37-63 co try/catch, reject thi return false, isListening=false. SpeechTutorController.js:251-259 chi dat isSpeechPracticing=true khi ok=true, else toast mic.
- HearingDspEngine.start() o src/audio/dsp.js:51-65 goi getUserMedia audio o :58 khong co try/catch trong ham, isActive=true chi o :114 sau khi thanh cong. Pipeline Source -> Highpass 220Hz -> Lowpass 3600Hz -> Clarity 2800Hz +5dB -> Compressor -> Gain 2.2 -> Analyser -> destination o :105-112.
- src/main.js:652 dsp.start().catch(() => {}) nuot loi im lang.

## Loi phat hien
- Tro thinh mic bi tu choi: dsp.isActive=false dung, nhung khong co toast bao nguoi dung. Can sua de hien toast khi dsp.start() reject.

## Sau sua - GREEN (2026-11-11)
- Sua src/main.js:652-653: dsp.start().catch(() => { this.showToast('Khong the kich hoat microphone. Vui long cap quyen truy cap mic.'); }); Truoc sua catch rong nuot loi im lang.
- tests/e2e/phase3-mic-denied.spec.ts 2 passed (12.7s). Speech 6.7s, Hearing 5.1s, TOAST tro-thinh nay dung la 'Khong the kich hoat microphone. Vui long cap quyen truy cap mic.', dspActive=false, dspMic=false.

## Buoc tiep
- Chay Vitest + build hoi quy sau sua main.js.
- E5: bam du nut toan app theo tests/e2e/e5-buttons-audit.spec.ts, roi E6 audit bang mat 8 mode.
