# Phase 4 - Guong khau hinh Luyen Phat Am (2026-11-11)

## RED truoc sua
- tests/unit/speech-tutor/speechTutorMirror.test.js: 2 failed. (a) SPEECH_TUTOR cameraFacing='none' thay vi 'user', useFace=false, mirrored=false. (b) _switchMode khong chua speechMirrorVideo sau _ensureCameraForMode.
- Goc: src/config/modes.js:155-174 config 'none' khien _ensureCameraForMode (main.js:484-485) return ngay, FaceEngine khong init (main.js:647), nhanh detect/setMouthLandmarks (main.js:1722-1728) khong chay. _applyModeSwitch gan mirror truoc khi camera start va chi gan khi stream da co san.

## Da sua
- src/config/modes.js:162-166: cameraFacing='user', mirrored=true, useFace=true cho SPEECH_TUTOR.
- src/main.js:443-449: sau await _ensureCameraForMode, neu modeId=SPEECH_TUTOR va cameraMgr.stream co san thi gan speechMirrorVideo.srcObject = stream va play().

## GREEN sau sua
- speechTutorMirror.test.js 2/2 PASS (1.69s).

## Camera that headed - 2026-11-12
- Test: tests/e2e/phase4-speech-live-probe.spec.ts 1 passed (4.7m), chi co 1 dong SPEECH_PROBE duy nhat - trang thai khong doi trong suot 4.6 phut do.
- Guong PASS tren camera that: cam=true, mirrorStream=true, mirrorW=640, mirrorH=480, mirrorState=4, mirrorPaused=false.
- Ha tang san sang: faceReady=true, faceLoading=false, mouthOnnx=true (mouthShapeInference.isReady()), speechOnnxLoaded=true.
- Viseme SVG tinh theo bai hoc: lesson=phoneme_a, lessonViseme=OPEN_WIDE, visemeLen=8005 khong doi. SpeechTutorController.js la file day du (drawVisemeSvg dong 168-239, loadLesson goi drawVisemeSvg(lesson.visemeType) dong 154), KHONG phai stub 464 bytes nhu ghi chu cu.
- Day noi viseme live da chot bang code: main.js:1739-1749 FaceEngine.detect -> speechPracticeEngine.setMouthLandmarks (speechPracticeEngine.js:176-182) dung analyzeMouthShape3D + evaluateMouthAgainstTarget (hinh hoc landmark), luu lastLandmarks/latestMouthEval. MouthShapeInference.predict/loadModel qua instance = 0 caller trong src - model mouthnet_int8.onnx 326783 bytes chi duoc nap qua _ensureSpeechOnnxEngines (main.js:197-202, goi o main.js:589), chua noi vao luong live.

## Chua dat (cap nhat 2026-11-12)
- Viseme live CHUA DAT: practicing=false, listening=false, hasLandmarks=false, landmarksLen=0, mouthEval=null, score=0% trong toan bo phien do - nut Bat Dau Luyen Am chua duoc bam nen nhanh detect o main.js:1739 khong chay (dieu kien isListening=true). Can do lai khi nguoi do bam luyen ngay va lam khau hinh A/O/E-I/M-B-P.
- Chua chung minh viseme doi theo mieng live va mic cham diem phan biet dung/sai tren camera that.
- Buoc tiep theo mach: Phase D tai nghe + video, hoac do lai viseme live neu nguoi do san sang. Khong complete som.
