# Implementation Plan: Quality Gates + MediaPipe Quality Control (FIX) + HTTPS Camera + Avatar Live Retargeting

## [Overview]
Dung ban deploy Firebase da tri hai loi chan build va bo sung phan con thieu cua yêu cầu "Quality Gates Framework + MediaPipe Quality Control": sua toan bo logic sai trong FrameQualityChecker, 4 Quality Gate ( dang chua bao gio duoc bien dich ), them test Vitest, cam Mixed Content tren HTTPS, va noi landmark MediaPipe vao avatar 3D.

## [Types]
### Moi / sua
- `src/recognition/evaluation/qualityGates.ts`
  - `QualityGateThresholds`: them `maxEdgeProximity: number` (nguong per-frame, mac dinh 0.80).
- `src/vision/filters/frameQualityTypes.ts`
  - `FrameQualityConfig`: them `maxLandmarkMovement: number` (mac dinh 0.05 - nguong chuyen dong toi da cho landmark stability).
  - Xoa khai bao trung `MediaPipeLandmark`.
- `src/vision/filters/frameQuality.ts` -> thanh shim `export * from './frameQualityTypes.js'` (truoc day la file trung lap chet).
- `src/avatar/landmarkAvatarMapper.js` (moi): ham tra ve `{ side, shoulder:{x,y,z}, elbow, wrist, fingers{thumb..pinky}, reach, palmLength }`.

## [Files]
### Sua
- `src/recognition/evaluation/qualityGate3.ts` - bo khai bao `warnings` trung lap (loi SyntaxError), dung nguong `maxEdgeProximity`.
- `src/recognition/evaluation/qualityGateRunner.ts` - bo `await` trong constructor (loi SyntaxError), dung gate da khoi tao de giu thresholds, truyen `valPerClassMetrics`.
- `src/recognition/evaluation/qualityGate2.ts` - overfitting gap tinh tren val metrics that (truoc day valAcc = trainAcc => gap luôn 0), canh bao khi thieu val metrics, check NaN/Infinity.
- `src/recognition/evaluation/qualityGate1.ts` - shuffle deterministic (seeded PRNG), kiem tra signer overlap giua train/val/test, canh bao tap train rong.
- `src/vision/filters/frameQualityChecker.ts` - sua `edgeProximity` bi dao nguoc (tay o giua khung bi coi "sat mep"), `overallQuality` chi tinh tren tay thuc su phat hien, thang do stability, cloth confusion khong con bao loi nam tay hop le, dung import path, `checkPose` mac dinh visibility.
- `src/vision/filters/frameQualityTypes.ts` - them config moi, xoa interface trung.
- `src/vision/filters/frameQuality.ts` - chuyen thanh shim.
- `src/vision/handEngine.js` - One-Euro loc TAT CA hai tay (truoc chi loc tay 0), dem frame thu, tach `checkQuality()` (goi sau khi co pose), `getFrameCounter()`/`getLastQualityFlags()`.
- `src/main.js` - Quality Gate 3 chan frame nhieu khoi pipeline (co toast), `lastQualityFlags`, `_isFrameQualityBlocked()`, `_connectAvatarLandmarks()`, bat live mirror o mode Robot Avatar, bao loi Mixed Content khi doi mode.
- `src/camera/cameraManager.js` - `CameraManager.isSecureContext()`, chan ESP32 USB/IoT tren HTTPS bang loi `MIXED_CONTENT_BLOCKED` ro rang.
- `src/avatar/threeAvatarRenderer.js` - `updateLandmarks()`, `setLiveMirror()`, `_applyLiveHand()`, `_resetArmToRest()`.
- `src/avatar/VRMAvatarEngine.js` - forward `updateLandmarks()` / `setLiveMirror()`.
- `src/ui/render/signAvatar.js` - `updateLandmarks()` (co pending khi VRM chua nap), `setLiveMirror()`, xoa landmark khi `stop()`.

### Moi
- `src/avatar/landmarkAvatarMapper.js`
- `tests/unit/vision/frameQualityChecker.test.js`
- `tests/unit/vision/oneEuroFilter.test.js`
- `tests/unit/evaluation/qualityGates.test.js`
- `tests/unit/avatar/landmarkAvatarMapper.test.js`
- `playwright.prod.config.ts`
- `tests/e2e/production-camera.spec.ts`
- `tests/e2e/vrm-landmark-integration.spec.ts`

## [Functions]
- `FrameQualityChecker.checkHand()` - tinh `edgeProximity` dung chieu (0 = xa mep), chan khi confidence < `minHandConfidence`.
- `FrameQualityChecker.detectClothConfusion()` - them dieu kien `palmLength` de nam tay hop le khong bi bao loi.
- `FrameQualityChecker.computeStability()` - quy doi bang `maxLandmarkMovement` thay vi he so 50 hard-code.
- `HandEngine.checkQuality(frameIdx, timestamp, left, right, pose, w, h)` - moi, tra `MediaPipeQualityFlags`.
- `HandEngine.detect()` - loc One-Euro cho moi bong tay.
- `SignCamApp._isFrameQualityBlocked(flags)` - moi.
- `SignCamApp._connectAvatarLandmarks(left, right)` - moi.
- `CameraManager.isSecureContext()` - moi.
- `mapHandToArmPose(landmarks, options)` / `mapHandsToAvatar(...)` / `solveFingerCurls(...)` - moi (module mapper).
- `ThreeAvatarRenderer.updateLandmarks(input)` / `setLiveMirror(enabled)` - moi.

## [Classes]
- `QualityGateRunner` - sua constructor (khong await) va su dung instance gate.
- `QualityGate2` - them tham so `valPerClassMetrics`.
- `QualityGate1` - them `seed` vao split + kiem tra overlap.
- `FrameQualityChecker` - sua logic 4 noi dung.
- `HandEngine` - them filter theo tay, frame counter, `checkQuality`.
- `ThreeAvatarRenderer` / `VRMAvatarEngine` / `SignAvatarRenderer` - them API live mirror.
- `SignCamApp` - them quality gate + avatar wiring.

## [Dependencies]
- Khong them package nao. Dung sanh: three@0.186.1, @mediapipe/tasks-vision@0.10.14, @playwright/test@1.64.1, vitest@2.1.9.

## [Testing]
- Vitest: 4 file moi (FrameQualityChecker, OneEuroFilter, 4 Quality Gate + Runner, LandmarkAvatarMapper). File test import `.ts` truc tiep nen BIEN DICH duoc - lo SyntaxError cu cua gate3/gateRunner se bi bat ngay.
- Playwright prod: `playwright.prod.config.ts` tro `baseURL=https://suachuadanhda-bnh.web.app`; 2 spec kiem tra (a) app boot, khong loi Mixed Content, camera fallback dung; (b) avatar nhan landmark + phat hieu mode.
- Gate: `npm run build` + `npx vitest run` + `npx playwright test --config=playwright.prod.config.ts` + deploy Firebase + Playwright lai tren ban da deploy.

## [Implementation Order]
1. Sua 4 Quality Gate + 2 file type. 2. Sua FrameQualityChecker + types + shim. 3. Sua HandEngine. 4. Sua main.js (gate + avatar). 5. Sua cameraManager. 6. Them mapper + wiring avatar 3 tang. 7. Viet 4 file test Vitest. 8. Playwright prod config + 2 spec. 9. Build + vitest. 10. Deploy Firebase + Playwright kiem chung ban live.

## [Risks]
- Che do live mirror chi ap dung khi avatar KHONG phat ky hieu (khong ghi de ký hieu dang dien).
- Them `POV_AVATAR` vao nhan tay: tang chi phi MediaPipe o mode nay - can do FPS sau khi deploy.
- Gate chan frame theo nguong stability 0.35: qua manh se mat ky hieu - can tinh do lai bang du lieu that.

---

## [KET QUA HIEU CHINH & KIEM CHUNG — bo sung]

### 1. Type-check gate phu TOAN BO src/**/*.ts (11 file)
- `tsconfig.typecheck.json` (thay the `tsconfig.qualitygates.json`) — include `src/**/*.ts`, strict:false, noEmit.
- `package.json`: script `typecheck` -> `tsc -p tsconfig.typecheck.json`; devDep `typescript@5.6.3`.
- Da bat 16 loi `TS2503: Cannot find namespace 'THREE'` trong `src/avatar/types/vrmAvatar.ts` bang `import type * as THREE from 'three';`.
- Da chung minh gate bat loi that: cam file `const probe` trung -> EXIT=2 (TS2451), xoa file -> EXIT=0.

### 2. Hieu chinh metric stability (nguong chan frame)
Cong thuc CU: `1 - avgMovement/0.05` -> phat phong quang dong 0.02/frame (ky hieu nhanh hop le bi loai).
Cong thuc MOI: `consistency = netDisplacement / pathLength` (do lech thuan / do dai duong di) x ` (1 - 0.5*noiseRatio)`.
Bang mau (tests/unit/vision/frameQualityChecker.test.js):
| Hanh dong | stability | Quyet dinh |
|-----------|-----------|------------|
| Tay dung yen | 1.00 | duoc phep |
| Cu chay deu huong 0.02/frame | 0.80 | duoc phep |
| Cu chay nhanh deu huong 0.04/frame | 0.60 | duoc phep |
| Tay rung dao huong | 0.13 | BI CHAN (nguong 0.35) |

### 3. Sua test E2E stale
`tests/e2e/fps-meter-avatar.spec.ts` dung `heroAvatarRenderer.threeEngine` (khong con ton tai sau khi doi kienh truc sang `vrmEngine`) -> da doi sang `vrmEngine.getEngine()` + fallback. Ket qua tren production: FPS_AVATAR = 56 (headless Chromium), animMoved=true, isRendering=true.

### 4. Kiem chung cuoi (output that)
```
npm run typecheck  -> EXIT 0 (0 errors, 11 file TS)
npm run build      -> built in 15.54s
npx vitest run     -> Test Files 84 passed (84) | Tests 618 passed (618)
firebase deploy    -> Deploy complete
playwright prod    -> 5 passed (32.1s)
  FPS_AVATAR={"frames":278,"fps":56,"animMoved":true,"isPlaying":true,"isRendering":true}
  PROD_MIXED_CONTENT_ERRORS=[]   PROD_PAGE_ERRORS=[]
  PROD_AVATAR_LANDMARK={"hasLivePose":true,"leftSide":"left","fingersCount":5}
```
