# VSL v4 — Phase 6 Final Android Sync, Lint, Test & APK Build Verification

- **Date:** 2026-12-14
- **Agent:** `v4-p6-apk-builder`
- **Upstream Build:** `npm run build` (#165, `dist/` built at `2026-12-14T14:14:24`)
- **App Version:** `vn.signcam.app` — `versionCode 2`, `versionName "2.9.1"`
- **Overall Result:** **PASS** (0 Lint Errors, 18 Lint Warnings, Unit Tests PASS, `assembleDebug` PASS, 3/3 HTML SHA256 parity across `dist/` → `assets/public/` → `app-debug.apk`)
- **Real Android Device Test:** **CHƯA TEST TRÊN MÁY ANDROID THẬT** (0 devices attached via ADB; mobile Android viewport/WebView behavior is covered in parallel via Playwright mobile emulation in `v4-final-playwright-verifier`)

---

## 1. Scope & Changes Made in `android/`

Only 2 Android Gradle property files were edited to fix the 2 `[PropertyEscape]` Lint Errors discovered on the first `gradlew.bat lint` run (zero edits to `src/`, `firmware/`, or `tests/`):

| File | Line | Before | After | Reason |
|---|---:|---|---|---|
| `android/gradle.properties` | 13 | `org.gradle.java.home=C:\\Users\\ADMIN\\jdk-21` | `org.gradle.java.home=C\:\\Users\\ADMIN\\jdk-21` | Android Lint `[PropertyEscape]` error: unescaped `:` in `.properties` Windows path |
| `android/local.properties` | 1 | `sdk.dir=C:/Users/ADMIN/android-sdk` | `sdk.dir=C\:/Users/ADMIN/android-sdk` | Android Lint `[PropertyEscape]` error: unescaped `:` in `.properties` Windows path |

> Note: `android/local.properties` is gitignored (local machine SDK pointer), while `android/gradle.properties` is tracked.

---

## 2. `dist/` Verification & `npx cap sync android` (Tasks 1–2)

### Verbatim Command Output

```text
DIST_OK: dist\index.html | 85335 bytes | 2026-12-14T14:14:24 | SHA256=FCDEE9830054B493550DA1FB9F1AFEB1D38413972BCE1D05395F98557D8E86D2
DIST_OK: dist\app.html | 143597 bytes | 2026-12-14T14:14:24 | SHA256=E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9
DIST_OK: dist\spa.html | 143597 bytes | 2026-12-14T14:14:24 | SHA256=E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9
=== RUNNING npx cap sync android ===
√ Copying web assets from dist to android\app\src\main\assets\public in 189.57ms
√ Creating capacitor.config.json in android\app\src\main\assets in 2.09ms
√ copy android in 214.94ms
√ Updating Android plugins in 3.25ms
√ update android in 56.06ms
[info] Sync finished in 0.337s
CAP_SYNC_EXIT=0
```

### Byte-for-Byte SHA256 Parity (`dist/` ↔ `assets/public/` ↔ `app-debug.apk`)

| File | Bytes | SHA256 (`dist/` & `assets/public/` & inside `app-debug.apk`) | Match |
|---|---:|---|---|
| `index.html` | 85,335 | `FCDEE9830054B493550DA1FB9F1AFEB1D38413972BCE1D05395F98557D8E86D2` | **TRUE (3-way)** |
| `app.html` | 143,597 | `E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9` | **TRUE (3-way)** |
| `spa.html` | 143,597 | `E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9` | **TRUE (3-way)** |

Verbatim parity & APK zip verification outputs:

```text
=== SHA256 PARITY CHECK ===
index.html | dist=85335 bytes (FCDEE9830054B493550DA1FB9F1AFEB1D38413972BCE1D05395F98557D8E86D2) | android=85335 bytes (FCDEE9830054B493550DA1FB9F1AFEB1D38413972BCE1D05395F98557D8E86D2) | MATCH=True
app.html | dist=143597 bytes (E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9) | android=143597 bytes (E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9) | MATCH=True
spa.html | dist=143597 bytes (E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9) | android=143597 bytes (E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9) | MATCH=True

APK_ENTRY_OK: assets/public/index.html | uncompressed=85335 bytes | compressed=22971 bytes | SHA256=FCDEE9830054B493550DA1FB9F1AFEB1D38413972BCE1D05395F98557D8E86D2
APK_ENTRY_OK: assets/public/app.html | uncompressed=143597 bytes | compressed=40731 bytes | SHA256=E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9
APK_ENTRY_OK: assets/public/spa.html | uncompressed=143597 bytes | compressed=40731 bytes | SHA256=E98F3BAD6364EE0A7CA185057B43342B17D44DB5CB43594FF64C933057E62CF9
APK_MODELS_COUNT=21 | UNCOMPRESSED_MB=72.5533 | COMPRESSED_MB=54.8349
```

---

## 3. Android Bundled Models & Assets Inventory (Task 3)

Location: `android/app/src/main/assets/public/models/`

| # | Model File (relative to `models/`) | Exact Bytes | Size (MB, MiB) |
|---:|---|---:|---:|
| 1 | `audionet_int8.onnx` | 114,685 | 0.1094 MB |
| 2 | `avatar\vrm\base.glb` | 3,773,916 | 3.5991 MB |
| 3 | `avatar\vrm\base.vrm` | 3,773,916 | 3.5991 MB |
| 4 | `efficientdet_lite0.tflite` | 13,836,895 | 13.1959 MB |
| 5 | `face_landmarker.task` | 3,758,596 | 3.5845 MB |
| 6 | `gesture_recognizer.task` | 8,373,440 | 7.9855 MB |
| 7 | `hand_landmarker.task` | 7,819,105 | 7.4569 MB |
| 8 | `lesson_templates.json` | 605,226 | 0.5772 MB |
| 9 | `mouthnet_int8.onnx` | 326,783 | 0.3116 MB |
| 10 | `pose_landmarker.task` | 5,777,746 | 5.5101 MB |
| 11 | `real_vsl_templates.json` | 17,212,846 | 16.4154 MB |
| 12 | `signnet_int8.onnx` | 314,686 | 0.3001 MB |
| 13 | `signnet_vsl_fp32.onnx` | 1,104,556 | 1.0534 MB |
| 14 | `signnet_vsl_int8.onnx` | 298,308 | 0.2845 MB |
| 15 | `signnet_vsl_manifest.json` | 3,736 | 0.0036 MB |
| 16 | `signnet2_fp32.onnx` | 19,632 | 0.0187 MB |
| 17 | `signnet2_fp32.onnx.data` | 2,741,144 | 2.6142 MB |
| 18 | `signnet2_int8.onnx` | 2,198,001 | 2.0962 MB |
| 19 | `visionnet_int8.onnx` | 43,715 | 0.0417 MB |
| 20 | `vsl_clean_templates.json` | 2,360,928 | 2.2516 MB |
| 21 | `vsl_robot_motion_library.json` | 1,619,788 | 1.5448 MB |

- **Total `models/`:** **21 files** — `76,077,648` bytes (**`72.5533 MB`** uncompressed; **`54.8349 MB`** compressed inside APK)
- **Total `android/app/src/main/assets/public/`:** **76 files** — `232,862,313` bytes (**`222.0748 MB`** uncompressed)

---

## 4. Android Gradle Suite (`lint`, `test`, `assembleDebug`) (Task 4)

### 4.1 Initial Run (Caught 2 `[PropertyEscape]` Lint Errors)
On the initial run of `.\gradlew.bat lint test assembleDebug --console=plain`:
- `:app:test` and `:app:assembleDebug` PASSED.
- `:app:lintDebug` FAILED with `2 errors, 18 warnings`:
  1. `android\gradle.properties:13` — `[PropertyEscape]` (`C:\\Users\\ADMIN\\jdk-21` -> `C\:\\Users\\ADMIN\\jdk-21`)
  2. `android\local.properties:1` — `[PropertyEscape]` (`C:/Users/ADMIN/android-sdk` -> `C\:/Users/ADMIN/android-sdk`)

### 4.2 Post-Fix Verification Run (Verbatim Output)

Command:
```powershell
Push-Location android; try { .\gradlew.bat :app:lintAnalyzeDebug --rerun :app:lintReportDebug --rerun --console=plain; Write-Output "LINT_RERUN_EXIT=$LASTEXITCODE"; .\gradlew.bat lint test assembleDebug --console=plain; Write-Output "GRADLE_EXIT=$LASTEXITCODE" } finally { Pop-Location }
```

Verbatim excerpt (key tasks & final build result):
```text
> Task :app:lintAnalyzeDebug

> Task :app:lintReportDebug
Wrote HTML report to file:///C:/Users/ADMIN/Downloads/KHKT-SignCam/android/app/build/reports/lint-results-debug.html

BUILD SUCCESSFUL in 48s
102 actionable tasks: 2 executed, 100 up-to-date
LINT_RERUN_EXIT=0

> Configure project :app
WARNING: Using flatDir should be avoided because it doesn't support any meta-data formats.

> Configure project :capacitor-cordova-android-plugins
WARNING: Using flatDir should be avoided because it doesn't support any meta-data formats.
...
> Task :app:lintReportDebug UP-TO-DATE
> Task :app:lintDebug
> Task :app:lint
> Task :capacitor-android:lintDebug
> Task :capacitor-android:lint
> Task :capacitor-cordova-android-plugins:lintDebug
> Task :capacitor-cordova-android-plugins:lint
...
> Task :app:testDebugUnitTest UP-TO-DATE
> Task :app:testReleaseUnitTest UP-TO-DATE
> Task :app:test UP-TO-DATE
...
> Task :app:packageDebug UP-TO-DATE
> Task :app:createDebugApkListingFileRedirect UP-TO-DATE
> Task :app:assembleDebug UP-TO-DATE
> Task :capacitor-android:assembleDebug UP-TO-DATE
> Task :capacitor-cordova-android-plugins:assembleDebug UP-TO-DATE

BUILD SUCCESSFUL in 13s
193 actionable tasks: 3 executed, 190 up-to-date
GRADLE_EXIT=0
```

### 4.3 Android Lint Summary (`android/app/build/reports/lint-results-debug.txt`)

- **Errors:** **`0`**
- **Warnings:** **`18`**

| Lint Issue ID | Count | Files / Summary |
|---|---:|---|
| `UnusedResources` | 7 | `activity_main.xml`, `config.xml`, `ic_launcher_background.xml`, `ic_launcher_foreground.xml`, `strings.xml` (`package_name`, `custom_url_scheme`), `styles.xml` (`AppTheme.NoActionBar`) — default Capacitor scaffold resources |
| `MonochromeLauncherIcon` | 2 | `mipmap-anydpi-v26/ic_launcher.xml`, `ic_launcher_round.xml` (adaptive icon missing monochrome tag) |
| `UnusedAttribute` | 1 | `AndroidManifest.xml:46` (`BLUETOOTH_SCAN` `usesPermissionFlags="neverForLocation"` API 31+ vs minSdk 24) |
| `ManifestOrder` | 1 | `AndroidManifest.xml:41` (`<uses-permission>` after `<application>`) |
| `AndroidGradlePluginVersion` | 1 | `gradle-wrapper.properties:3` (Gradle 8.14.3 vs 8.14.9) |
| `GradleDependency` | 1 | `app/build.gradle:35` (`androidx.appcompat:appcompat` 1.7.1 vs 1.8.0) |
| `InsecureBaseConfiguration` | 1 | `res/xml/network_security_config.xml:3` (`cleartextTrafficPermitted="true"` — intentional for local ESP32 SoftAP `192.168.4.1` WS/HTTP) |
| `ObsoleteSdkInt` | 1 | `res/drawable-v24` (unnecessary with minSdk 24) |
| `IconDipSize` | 1 | `res/drawable-land-xxxhdpi/splash.png` (splash dip size variance across densities) |
| `IconDuplicatesConfig` | 1 | `res/drawable/splash.png` (identical to `drawable-land-mdpi/splash.png`) |
| `IconLocation` | 1 | `res/drawable/splash.png` (bitmap in densityless `drawable/`) |

### 4.4 Android Unit Test Results (`test`)

- `testDebugUnitTest`: `com.getcapacitor.myapp.ExampleUnitTest.addition_isCorrect` — **1/1 PASS** (`0 failures`, `0 errors`, `0.006s`)
- `testReleaseUnitTest`: `com.getcapacitor.myapp.ExampleUnitTest.addition_isCorrect` — **1/1 PASS** (`0 failures`, `0 errors`, `0.007s`)

### 4.5 Debug APK Artifact (`assembleDebug`)

- **Path:** `C:\Users\ADMIN\Downloads\KHKT-SignCam\android\app\build\outputs\apk\debug\app-debug.apk`
- **Size:** `116,591,778` bytes (**`111.1906 MB`**)
- **Modified:** `2026-12-14T14:17:06`
- **SHA256:** `1384CED7BAD67FC379FB87EBBC4DC4AEE4F9AD32DB0DBCC200C53757401B44CE`

---

## 5. ADB Device Check (Task 5)

Command:
```powershell
& 'C:\Users\ADMIN\android-sdk\platform-tools\adb.exe' devices -l
```

Verbatim Output:
```text
* daemon not running; starting now at tcp:5037
* daemon started successfully
List of devices attached

ADB_EXIT=0
```

- **Status:** **0 devices attached** → **CHƯA TEST TRÊN MÁY ANDROID THẬT**.
- **Parallel Coverage:** Playwright mobile Android emulation is running in parallel via `v4-final-playwright-verifier`.
- **Backlog note (non-blocking, out of Phase 6 scope):** Consider fixing the 18 non-fatal Lint warnings in a future Android polish pass (e.g. moving `<uses-permission>` before `<application>`, scoping `network_security_config.xml` cleartext strictly to RFC1918/SoftAP `192.168.4.1` + `localhost`, and adding monochrome adaptive icon layers).
