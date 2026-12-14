# Phase -1 Baseline Verification Report — KHKT-SignCam

- **Branch:** `chore/repo-restructure-2026-12`
- **Snapshot Commit:** `f92053a` (`chore: snapshot VSL v4 + mobile UX work before restructure`; 986 files; 0 files >50 MB; 0 raw `.mp4`; 0 secrets)
- **Date:** 2026-12-14

## Summary Matrix

| Gate | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | **PASS** (0 errors) |
| Vitest Unit/Integration | `npx vitest run` | **PASS** — **131/131 files, 1,104/1,104 tests** |
| Pytest Python ML & Bridge | `.\.venv\Scripts\pytest.exe src\khkt_signcam\ tests\test_esp32_bridge_token_proxy.py -q` | **PASS** — **186 passed, 3 skipped, 0 failed** |
| Production Build | `npm run build` | **PASS** (`built in 6.48s`) |
| Release Dry-Run | `node scripts/package-release.mjs --dry-run` | **PASS** (source 1,343 / 212.3 MB; dataset 516 / 282.8 MB; models 22 / 72.6 MB) |
| Playwright 5-Spec Suite | `npx playwright test responsive a11y routes mode-switching e6-toast-360` | **86/89 PASS + 2/3 retry PASS (88/89 verified)**; **0 layout/a11y/route/diff failures**. All 3 failures in run 1 & 1 failure in retry hit Windows `UNKNOWN: open mobile-audit-latest.json` at `tests/e2e/helpers/mobileAuditHelper.ts:1208` (logged as `[M-15]` for Phase 1 atomic-write fix). |

---

## Verbatim Outputs

### 1. Typecheck (`npm run typecheck` — exit 0)
```text

> signcam-studio@2.9.0 typecheck
> tsc -p tsconfig.typecheck.json


```

### 2. Vitest (`npx vitest run` — exit 0, tail)
```text
   [33m[2m✓[22m[39m Baseline Dataset & DatasetStore Seeding[2m > [22mDatasetStore tự động nạp mẫu cơ bản khi bộ nhớ trống [33m359[2mms[22m[39m
   [33m[2m✓[22m[39m Baseline Dataset & DatasetStore Seeding[2m > [22mresetToDefault() khôi phục lại kho mẫu đầy đủ [33m492[2mms[22m[39m
 [32m✓[39m tests/unit/sign-recognition/realVslTemplates.test.js [2m([22m[2m5 tests[22m[2m)[22m[33m 10353[2mms[22m[39m
   [33m[2m✓[22m[39m Real VSL Templates (Huấn luyện từ dữ liệu người Điếc VOYA_VSL)[2m > [22mTất cả 161 biểu mẫu trọng tâm có cấu trúc 35 timesteps x 162 chiều [33m10108[2mms[22m[39m

[2m Test Files [22m [1m[32m131 passed[39m[22m[90m (131)[39m
[2m      Tests [22m [1m[32m1104 passed[39m[22m[90m (1104)[39m
[2m   Start at [22m 15:36:18
[2m   Duration [22m 24.56s[2m (transform 10.66s, setup 0ms, collect 36.64s, tests 37.16s, environment 57ms, prepare 50.32s)[22m

```

### 3. Pytest (`.\.venv\Scripts\pytest.exe src\khkt_signcam\ tests\test_esp32_bridge_token_proxy.py -q` — exit 0, tail)
```text
src/khkt_signcam/tests/test_vsl_lightning.py::test_fast_dev_run_with_trainer
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\pytorch_lightning\trainer\connectors\data_connector.py:434: The 'train_dataloader' does not have many workers which may be a bottleneck. Consider increasing the value of the `num_workers` argument` to `num_workers=11` in the `DataLoader` to improve performance.

src/khkt_signcam/tests/test_vsl_lightning.py::test_vsl_lightning_module_step
src/khkt_signcam/tests/test_vsl_signnet2.py::test_signnet2_training_step
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\pytorch_lightning\core\module.py:451: You are trying to `self.log()` but the `self.trainer` reference is not registered on the model yet. This is most likely because the model hasn't been passed to the `Trainer`

src/khkt_signcam/tests/test_vsl_lightning.py::test_fast_dev_run_with_trainer
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\pytorch_lightning\trainer\connectors\data_connector.py:434: The 'val_dataloader' does not have many workers which may be a bottleneck. Consider increasing the value of the `num_workers` argument` to `num_workers=11` in the `DataLoader` to improve performance.

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
186 passed, 3 skipped, 49 warnings in 54.40s
```

### 4. Production Build (`npm run build` — exit 0)
```text

> signcam-studio@2.9.0 prebuild
> node scripts/copy-wasm.mjs

[copy-wasm] Đã copy 4 file → public/wasm
[copy-wasm] Đã copy 8 file ORT → public/ort-wasm
[copy-wasm] Bo qua copy APK (Spark plan cam file thuc thi). Dat SIGNCAM_INCLUDE_APK=1 neu da len Blaze.

> signcam-studio@2.9.0 build
> vite build

[36mvite v5.4.21 [32mbuilding for production...[36m[39m
transforming...
[32m✓[39m 219 modules transformed.
rendering chunks...
computing gzip size...
[2mdist/[22m[32mindex.html                                                    [39m[1m[2m    82.86 kB[22m[1m[22m[2m │ gzip:  18.72 kB[22m
[2mdist/[22m[32mspa.html                                                      [39m[1m[2m   137.12 kB[22m[1m[22m[2m │ gzip:  32.51 kB[22m
[2mdist/[22m[32mapp.html                                                      [39m[1m[2m   137.12 kB[22m[1m[22m[2m │ gzip:  32.51 kB[22m
[2mdist/[22m[32massets/signcam_hardware_schematic_1791087338539-D8Q7JsKm.jpg  [39m[1m[2m   779.84 kB[22m[1m[22m
[2mdist/[22m[32massets/profile-CgFUaM26.png                                   [39m[1m[2m 1,254.51 kB[22m[1m[22m
[2mdist/[22m[32massets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm              [39m[1m[2m29,520.97 kB[22m[1m[22m
[2mdist/[22m[35massets/main-Ee0RAwzM.css                                      [39m[1m[2m    42.15 kB[22m[1m[22m[2m │ gzip:   9.48 kB[22m
[2mdist/[22m[35massets/skeuomorphicDoodleTheme-Bjz_r9_u.css                   [39m[1m[2m   158.55 kB[22m[1m[22m[2m │ gzip:  25.28 kB[22m
[2mdist/[22m[36massets/onnxRuntime-DbnCmFrz.js                                [39m[1m[2m     0.79 kB[22m[1m[22m[2m │ gzip:   0.49 kB[22m
[2mdist/[22m[36massets/audioMelInference-5evewr2y.js                          [39m[1m[2m     2.22 kB[22m[1m[22m[2m │ gzip:   1.19 kB[22m
[2mdist/[22m[36massets/mouthShapeInference-BLJA7HJH.js                        [39m[1m[2m     2.47 kB[22m[1m[22m[2m │ gzip:   1.32 kB[22m
[2mdist/[22m[36massets/audioDescription-CT_jxbAD.js                           [39m[1m[2m     3.31 kB[22m[1m[22m[2m │ gzip:   1.49 kB[22m
[2mdist/[22m[36massets/speechQueue-CFyrhcwV.js                                [39m[1m[2m     3.53 kB[22m[1m[22m[2m │ gzip:   1.21 kB[22m
[2mdist/[22m[36massets/voiceGovernor-CevpeZe9.js                              [39m[1m[2m     3.93 kB[22m[1m[22m[2m │ gzip:   1.38 kB[22m
[2mdist/[22m[36massets/dsp-jE0ApgGw.js                                        [39m[1m[2m     4.90 kB[22m[1m[22m[2m │ gzip:   1.75 kB[22m
[2mdist/[22m[36massets/geminiOrchestrator-Q10VejM7.js                         [39m[1m[2m     8.80 kB[22m[1m[22m[2m │ gzip:   3.82 kB[22m
[2mdist/[22m[36massets/vendor-confetti-B5JVzsfH.js                            [39m[1m[2m    10.66 kB[22m[1m[22m[2m │ gzip:   4.28 kB[22m
[2mdist/[22m[36massets/AvatarHeroController-D5KTst-k.js                       [39m[1m[2m    12.29 kB[22m[1m[22m[2m │ gzip:   4.51 kB[22m
[2mdist/[22m[36massets/signNetInference-Ci1389ml.js                           [39m[1m[2m    12.62 kB[22m[1m[22m[2m │ gzip:   4.20 kB[22m
[2mdist/[22m[36massets/BlindModeController-DHpPt2ac.js                        [39m[1m[2m    26.65 kB[22m[1m[22m[2m │ gzip:   7.71 kB[22m
[2mdist/[22m[36massets/index-BwI0tb5Z.js                                      [39m[1m[2m    38.68 kB[22m[1m[22m[2m │ gzip:  11.93 kB[22m
[2mdist/[22m[36massets/TutorModeController-Da5Qf5Rh.js                        [39m[1m[2m    60.86 kB[22m[1m[22m[2m │ gzip:  19.76 kB[22m
[2mdist/[22m[36massets/threeAvatarRenderer-NEML_8yL.js                        [39m[1m[2m    81.61 kB[22m[1m[22m[2m │ gzip:  20.16 kB[22m
[2mdist/[22m[36massets/mobilityAssistant-CdyCfQQB.js                          [39m[1m[2m    98.78 kB[22m[1m[22m[2m │ gzip:  31.82 kB[22m
[2mdist/[22m[36massets/vendor-mediapipe-NgoSweVK.js                           [39m[1m[2m   125.30 kB[22m[1m[22m[2m │ gzip:  38.18 kB[22m
[2mdist/[22m[36massets/SpeechTutorController-BgInWLvh.js                      [39m[1m[2m   159.94 kB[22m[1m[22m[2m │ gzip:  47.56 kB[22m
[2mdist/[22m[36massets/confettiCelebration-DlK8yJaU.js                        [39m[1m[2m   196.51 kB[22m[1m[22m[2m │ gzip:  63.46 kB[22m
[2mdist/[22m[36massets/vendor-onnx-B0peBxyq.js                                [39m[1m[2m   418.29 kB[22m[1m[22m[2m │ gzip: 114.95 kB[22m
[2mdist/[22m[36massets/vendor-genai-C8MlcuCh.js                               [39m[1m[2m   420.99 kB[22m[1m[22m[2m │ gzip:  74.50 kB[22m
[2mdist/[22m[36massets/vendor-three-BmHsmduK.js                               [39m[1m[2m   542.42 kB[22m[1m[22m[2m │ gzip: 135.55 kB[22m
[2mdist/[22m[36massets/main-DArk2czr.js                                       [39m[1m[33m   614.25 kB[39m[22m[2m │ gzip: 176.45 kB[22m
node.exe : [33m
At line:1 char:1
+ & "C:\Program Files\nodejs/node.exe" "C:\Program Files\nodejs/node_mo ...
+ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: ([33m:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 
(!) Some chunks are larger than 600 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: 
https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.[39m
[32m✓ built in 6.48s[39m

```

### 5. Package Release Dry-Run (`node scripts/package-release.mjs --dry-run` — exit 0)
```text

=== source ===
  file: 1343 | tong dung luong: 212.3 MB

=== dataset ===
  file: 516 | tong dung luong: 282.8 MB

=== models ===
  file: 22 | tong dung luong: 72.6 MB

[DRY-RUN] khong tao file. Dung len thu muc release/ neu chay khong co --dry-run.

```

### 6. Playwright 5-Spec Baseline (tail + retry)
```text
        at writeCellAndFlushReport (C:\Users\ADMIN\Downloads\KHKT-SignCam\tests\e2e\helpers\mobileAuditHelper.ts:1208:6)
        at C:\Users\ADMIN\Downloads\KHKT-SignCam\tests\e2e\responsive.spec.ts:128:9

    Error Context: test-results\responsive-Matrix-1280x800-9ebbc-ov-avatar-app-robot-avatar-\error-context.md

    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results\responsive-Matrix-1280x800-9ebbc-ov-avatar-app-robot-avatar-\trace.zip
    Usage:

        npx playwright show-trace test-results\responsive-Matrix-1280x800-9ebbc-ov-avatar-app-robot-avatar-\trace.zip

    ────────────────────────────────────────────────────────────────────────────────────────────────

  3 failed
    tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] pov-speak (/app/dich-pov) 
    tests\e2e\responsive.spec.ts:84:7 › Matrix 375x667 (mobile) › audit [375x667] speech-tutor (/app/luyen-phat-am) 
    tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] pov-avatar (/app/robot-avatar) 
  86 passed (10.7m)
```

Retry of the 3 Windows file-lock cases (`_base_pw_retry3.log`):
```text

Running 3 tests using 1 worker

AUDIT | pov-speak    | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 1 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] pov-speak (/app/dich-pov) (3.8s)
  x  2 tests\e2e\responsive.spec.ts:84:7 › Matrix 375x667 (mobile) › audit [375x667] speech-tutor (/app/luyen-phat-am) (10.4s)
[desktop-diff] pov-avatar: raw=0.56% -> layout=0.00% | masked=[#heroAvatarCanvas(298,214,934x496), #appToast(416,68,452x62)]
AUDIT | pov-avatar   | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=5 | sub<18=0 | diff=0.00%(raw=0.56%) | pErr=0
  ok 3 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] pov-avatar (/app/robot-avatar) (6.7s)


  1) tests\e2e\responsive.spec.ts:84:7 › Matrix 375x667 (mobile) › audit [375x667] speech-tutor (/app/luyen-phat-am) 

    Error: UNKNOWN: unknown error, open 'C:\Users\ADMIN\Downloads\KHKT-SignCam\tests\e2e\artifacts\mobile-audit-latest.json'

       at helpers\mobileAuditHelper.ts:1208

      1206 |     cells: allCells,
      1207 |   };
    > 1208 |   fs.writeFileSync(REPORT_JSON_PATH, JSON.stringify(payload, null, 2), 'utf8');
           |      ^
      1209 | }
      1210 |
      1211 | export function formatAuditSummaryLine(cell: AuditCellResult): string {
        at writeCellAndFlushReport (C:\Users\ADMIN\Downloads\KHKT-SignCam\tests\e2e\helpers\mobileAuditHelper.ts:1208:6)
        at C:\Users\ADMIN\Downloads\KHKT-SignCam\tests\e2e\responsive.spec.ts:128:9

    Error Context: test-results\responsive-Matrix-375x667--efb3c-ch-tutor-app-luyen-phat-am-\error-context.md

    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results\responsive-Matrix-375x667--efb3c-ch-tutor-app-luyen-phat-am-\trace.zip
    Usage:

        npx playwright show-trace test-results\responsive-Matrix-375x667--efb3c-ch-tutor-app-luyen-phat-am-\trace.zip

    ────────────────────────────────────────────────────────────────────────────────────────────────

  1 failed
    tests\e2e\responsive.spec.ts:84:7 › Matrix 375x667 (mobile) › audit [375x667] speech-tutor (/app/luyen-phat-am) 
  2 passed (1.5m)

```
