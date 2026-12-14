# VSL v4 Phase 6 — Android Native Prep Report & JS Bridge Contract

- **Date:** 2026-12-14
- **Worker:** `v4-p6-android-prep`
- **Scope Lock:** `capacitor.config.json`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/vn/signcam/app/MainActivity.java`, `android/app/build.gradle`, and this report only. Zero changes to `src/`, `public/`, `dist/`, `firmware/`, or `tests/e2e/`. No `npm run build` or `npx cap sync android` executed yet (deferred to final Wave per D6).
- **Dependencies Added:** **0** (pure standard Android Java + existing Capacitor 8 `BridgeActivity` / `BridgeWebChromeClient`).

---

## 1. Files Modified

| File | Summary of Changes |
|---|---|
| [`capacitor.config.json`](../../capacitor.config.json) | Preserved default `androidScheme` (`https`, keeping `localStorage` & `window.isSecureContext === true` intact per D5); added `"android": { "allowMixedContent": true }` so Android WebView allows `ws://192.168.4.1:81` and `http://192.168.4.1` from `https://localhost`. |
| [`android/app/src/main/AndroidManifest.xml`](../../android/app/src/main/AndroidManifest.xml) | Scoped legacy `BLUETOOTH` & `BLUETOOTH_ADMIN` with `android:maxSdkVersion="30"`; added `ACCESS_WIFI_STATE`; removed redundant `ACCESS_FINE_LOCATION` (since `BLUETOOTH_SCAN` uses `neverForLocation` and geolocation is unused); declared optional `<uses-feature ... android:required="false" />` (`camera`, `camera.autofocus`, `microphone`, `bluetooth`, `bluetooth_le`); added `<queries><intent><action android:name="android.intent.action.TTS_SERVICE" /></intent></queries>` for Android 11–16 (API 30–36) TTS service visibility; kept `usesCleartextTraffic="true"` and `@xml/network_security_config`. |
| [`android/app/src/main/java/vn/signcam/app/MainActivity.java`](../../android/app/src/main/java/vn/signcam/app/MainActivity.java) | Implemented Edge-to-Edge `WindowInsets` (`targetSdk=36`), `FLAG_KEEP_SCREEN_ON`, `OnBackPressedCallback` with JS interception + 2s double-back minimize guard, Activity lifecycle JS events (`resume`/`pause`/`stop`) + TTS cleanup, queued `BridgeWebChromeClient.onPermissionRequest` runtime permission flow (`CAMERA` + `RECORD_AUDIO`), `WebSettings` overrides (`MIXED_CONTENT_ALWAYS_ALLOW`, `mediaPlaybackRequiresUserGesture=false`, `domStorageEnabled=true`), and `@JavascriptInterface` bridges (`window.SignCamAndroidTTS`, `window.SignCamAndroidBridge`). |
| [`android/app/build.gradle`](../../android/app/build.gradle) | Bumped `versionCode` `1 -> 2` and `versionName` `"2.9.0" -> "2.9.1"`. |

---

## 2. Exact JS Bridge API Contract (For Wave 2 Workers)

Wave 2 workers (`src/audio/tts.js`, `src/camera/cameraManager.js`, `src/app/events/globalEventBinder.js`) MUST wire to the exact interfaces below. Always feature-detect (`typeof window !== 'undefined' && window.SignCamAndroid...`) so web browsers continue working identically.

### 2.1 Native Vietnamese TTS — `window.SignCamAndroidTTS`

Exposed via `webView.addJavascriptInterface(..., "SignCamAndroidTTS")`. Uses Android `TextToSpeech` initialized with `Locale.forLanguageTag("vi-VN")` (fallback `Locale.forLanguageTag("vi")`). All calls are thread-safe and run synchronized behind `ttsLock`.

| Method | Signature | Behavior & Safety Guarantees |
|---|---|---|
| `isAvailable()` | `() => boolean` | Returns `true` ONLY when Android `TextToSpeech` initialized with `SUCCESS` AND Vietnamese (`vi-VN` or `vi`) voice data is installed/supported. If `false`, JS should fall back to Web Speech API / audio clips. |
| `speak(text, rate, pitch)` | `(text: string, rate: number, pitch: number) => boolean` | Sanitizes `text` (strips ASCII control chars, converts `\r/\n/\t` to space, trims, clamps length to `<= 500` chars; returns `false` if empty). Guards `NaN`/`Infinity` and clamps `rate` to `[0.5, 2.0]` (default `1.0`) and `pitch` to `[0.5, 2.0]` (default `1.0`). Uses `TextToSpeech.QUEUE_FLUSH`. Returns `true` if queued with `TextToSpeech.SUCCESS`. |
| `stop()` | `() => void` | Immediately stops any active native TTS utterance (also called automatically by native `onPause()` and `onStop()`). |
| `isSpeaking()` | `() => boolean` | Returns `true` if native `TextToSpeech` is currently speaking. |

**Recommended `src/audio/tts.js` usage:**
```js
const nativeTts = typeof window !== 'undefined' ? window.SignCamAndroidTTS : null;
if (nativeTts && typeof nativeTts.isAvailable === 'function' && nativeTts.isAvailable()) {
  const ok = nativeTts.speak(text, this.rate ?? 1.0, this.pitch ?? 1.0);
  if (ok) return true;
}
```

### 2.2 Native Platform & Mixed-Content Bridge — `window.SignCamAndroidBridge`

Exposed via `webView.addJavascriptInterface(..., "SignCamAndroidBridge")`.

| Method | Signature | Return Value |
|---|---|---|
| `isAndroidMixedContentAllowed()` | `() => boolean` | Always returns `true` inside the SignCam Android APK (both `capacitor.config.json` and `WebSettings.MIXED_CONTENT_ALWAYS_ALLOW` are active). |
| `isNativeApp()` | `() => boolean` | Always returns `true` inside the SignCam Android APK. |
| `getNetworkHint()` | `() => "wifi" \| "cellular" \| "ethernet" \| "other" \| "none" \| "unknown"` | Queries Android `ConnectivityManager` / `NetworkCapabilities` (API 24+). Useful to warn user when not on Wi-Fi before connecting to ESP32 SoftAP (`192.168.4.1`). |
| `getAppVersion()` | `() => string` | Returns Android `PackageInfo.versionName` (`"2.9.1"`). |

**Recommended `src/camera/cameraManager.js` & `src/audio/tts.js` mixed-content guard:**
```js
const isAndroidMixedAllowed = Boolean(
  typeof window !== 'undefined' &&
  window.SignCamAndroidBridge &&
  typeof window.SignCamAndroidBridge.isAndroidMixedContentAllowed === 'function' &&
  window.SignCamAndroidBridge.isAndroidMixedContentAllowed()
);
// When isAndroidMixedAllowed === true, allow ws://192.168.4.1:81 and http://192.168.4.1
// even though window.location.protocol === 'https:' (Capacitor https://localhost).
```

### 2.3 System Back Navigation — `window.__signcamHandleBack` & `signcam:android-back`

Native `OnBackPressedCallback` evaluates JS synchronously on each Android system Back gesture/press:
1. If `typeof window.__signcamHandleBack === 'function'` and it returns strictly `true` -> **handled** (native stays on current screen).
2. Otherwise, native dispatches:
   ```js
   new CustomEvent('signcam:android-back', {
     cancelable: true,
     detail: { source: 'android' }
   })
   ```
   If any listener calls `event.preventDefault()` -> **handled** (native stays on current screen).
3. If **unhandled** (`false`):
   - If `webView.canGoBack()` is `true` -> native calls `webView.goBack()`.
   - Otherwise (at root page) -> native enforces a **2-second double-back guard**: first press shows Toast `"Nhấn Quay lại lần nữa để thu nhỏ SignCam"`, second press within `2000ms` calls `moveTaskToBack(true)` so the user never accidentally kills the app.

**Recommended `globalEventBinder.js` wiring:**
```js
window.addEventListener('signcam:android-back', (event) => {
  // 1. Close open modal / drawer / settings panel -> event.preventDefault(); return;
  // 2. If not on default 'pov-speak' mode -> switchMode('pov-speak'); event.preventDefault(); return;
  // 3. Leave unhandled on root 'pov-speak' so Android's double-back guard handles minimize cleanly.
});
```

### 2.4 Activity Lifecycle Events — `signcam:app-lifecycle`

Native dispatches a non-cancelable `CustomEvent` on `window` during Android lifecycle transitions:
```js
window.addEventListener('signcam:app-lifecycle', (event) => {
  const { state, timestamp } = event.detail; // state: 'resume' | 'pause' | 'stop'
  // On 'pause' | 'stop': pause RAF inference loop / release camera or WS pull cleanly.
  // On 'resume': resume inference loop if active.
});
```
- Native automatically calls `stopNativeTts()` on `onPause()` and `onStop()`, and dispatches `pause`/`stop` **before** `super.onPause()`/`super.onStop()` so JS receives the event before WebView timers suspend.
- Native automatically shuts down `TextToSpeech` and denies/clears any pending `PermissionRequest` entries on `onDestroy()`.

### 2.5 Runtime Permissions & Edge-to-Edge WindowInsets (Automatic in Native)

- **WebView `getUserMedia` permissions:** `SignCamWebChromeClient` extends `BridgeWebChromeClient` (preserving Capacitor's file chooser, alerts, console logging) and overrides `onPermissionRequest` / `onPermissionRequestCanceled` with a FIFO `ArrayDeque<PendingWebPermission>` queue. When `RESOURCE_VIDEO_CAPTURE` / `RESOURCE_AUDIO_CAPTURE` is requested, Android prompts runtime `CAMERA` / `RECORD_AUDIO` permissions via `ActivityCompat.requestPermissions` and grants (full or partial) inside `onRequestPermissionsResult`.
- **Edge-to-Edge (`targetSdk=36`):** `ViewCompat.setOnApplyWindowInsetsListener` on `android.R.id.content` applies padding for `systemBars() | displayCutout() | ime()` and zeroes those insets in the returned `WindowInsetsCompat` (avoiding both overlap with topbar/bottom nav and Chromium's `CONSUMED` recalculation bug).

---

## 3. Verbatim Gradle Compile & Unit Test Output

Command executed from repo root (`c:\Users\ADMIN\Downloads\KHKT-SignCam`):
```powershell
Push-Location android; try { .\gradlew.bat compileDebugJavaWithJavac testDebugUnitTest --console=plain } finally { Pop-Location }
```

Verbatim output (exit code `0`):
```text
Starting a Gradle Daemon, 3 busy and 3 incompatible and 1 stopped Daemons could not be reused, use --status for details

> Configure project :app
WARNING: Using flatDir should be avoided because it doesn't support any meta-data formats.

> Configure project :capacitor-cordova-android-plugins
WARNING: Using flatDir should be avoided because it doesn't support any meta-data formats.

> Task :app:preBuild UP-TO-DATE
> Task :app:preDebugBuild UP-TO-DATE
> Task :app:javaPreCompileDebug UP-TO-DATE
> Task :capacitor-android:preBuild UP-TO-DATE
> Task :capacitor-android:preDebugBuild UP-TO-DATE
> Task :capacitor-android:writeDebugAarMetadata UP-TO-DATE
> Task :capacitor-cordova-android-plugins:preBuild UP-TO-DATE
> Task :capacitor-cordova-android-plugins:preDebugBuild UP-TO-DATE
> Task :capacitor-cordova-android-plugins:writeDebugAarMetadata UP-TO-DATE
> Task :app:checkDebugAarMetadata UP-TO-DATE
> Task :capacitor-android:processDebugNavigationResources UP-TO-DATE
> Task :capacitor-cordova-android-plugins:processDebugNavigationResources UP-TO-DATE
> Task :app:processDebugNavigationResources UP-TO-DATE
> Task :app:compileDebugNavigationResources UP-TO-DATE
> Task :app:generateDebugResValues UP-TO-DATE
> Task :capacitor-android:generateDebugResValues UP-TO-DATE
> Task :capacitor-android:generateDebugResources UP-TO-DATE
> Task :capacitor-android:packageDebugResources UP-TO-DATE
> Task :capacitor-cordova-android-plugins:generateDebugResValues UP-TO-DATE
> Task :capacitor-cordova-android-plugins:generateDebugResources UP-TO-DATE
> Task :capacitor-cordova-android-plugins:packageDebugResources UP-TO-DATE
> Task :app:mapDebugSourceSetPaths UP-TO-DATE
> Task :app:generateDebugResources UP-TO-DATE
> Task :app:mergeDebugResources UP-TO-DATE
> Task :app:packageDebugResources UP-TO-DATE
> Task :app:parseDebugLocalResources UP-TO-DATE
> Task :app:createDebugCompatibleScreenManifests
> Task :app:extractDeepLinksDebug UP-TO-DATE
> Task :capacitor-android:extractDeepLinksDebug UP-TO-DATE
> Task :capacitor-android:processDebugManifest UP-TO-DATE
> Task :capacitor-cordova-android-plugins:extractDeepLinksDebug UP-TO-DATE
> Task :capacitor-cordova-android-plugins:processDebugManifest UP-TO-DATE
> Task :app:processDebugMainManifest
> Task :app:processDebugManifest
> Task :capacitor-android:compileDebugLibraryResources UP-TO-DATE
> Task :capacitor-android:parseDebugLocalResources UP-TO-DATE
> Task :capacitor-android:generateDebugRFile UP-TO-DATE
> Task :capacitor-cordova-android-plugins:compileDebugLibraryResources UP-TO-DATE
> Task :app:processDebugManifestForPackage
> Task :capacitor-cordova-android-plugins:parseDebugLocalResources UP-TO-DATE
> Task :capacitor-cordova-android-plugins:generateDebugRFile UP-TO-DATE
> Task :capacitor-android:javaPreCompileDebug UP-TO-DATE
> Task :capacitor-android:compileDebugJavaWithJavac UP-TO-DATE
> Task :capacitor-android:bundleLibCompileToJarDebug UP-TO-DATE
> Task :capacitor-cordova-android-plugins:javaPreCompileDebug UP-TO-DATE
> Task :capacitor-cordova-android-plugins:compileDebugJavaWithJavac NO-SOURCE
> Task :capacitor-cordova-android-plugins:bundleLibCompileToJarDebug UP-TO-DATE
> Task :app:preDebugUnitTestBuild UP-TO-DATE
> Task :app:javaPreCompileDebugUnitTest UP-TO-DATE
> Task :app:processDebugJavaRes NO-SOURCE
> Task :app:processDebugUnitTestJavaRes NO-SOURCE
> Task :capacitor-android:bundleLibRuntimeToJarDebug UP-TO-DATE
> Task :capacitor-android:processDebugJavaRes NO-SOURCE
> Task :capacitor-cordova-android-plugins:bundleLibRuntimeToJarDebug UP-TO-DATE
> Task :capacitor-cordova-android-plugins:processDebugJavaRes NO-SOURCE
> Task :capacitor-android:preDebugUnitTestBuild UP-TO-DATE
> Task :capacitor-android:generateDebugUnitTestStubRFile UP-TO-DATE
> Task :capacitor-android:javaPreCompileDebugUnitTest UP-TO-DATE
> Task :capacitor-android:compileDebugUnitTestJavaWithJavac NO-SOURCE
> Task :capacitor-android:processDebugUnitTestJavaRes NO-SOURCE
> Task :capacitor-android:testDebugUnitTest NO-SOURCE
> Task :capacitor-cordova-android-plugins:preDebugUnitTestBuild UP-TO-DATE
> Task :capacitor-cordova-android-plugins:processDebugUnitTestJavaRes NO-SOURCE
> Task :capacitor-cordova-android-plugins:javaPreCompileDebugUnitTest
> Task :capacitor-cordova-android-plugins:generateDebugUnitTestStubRFile UP-TO-DATE
> Task :capacitor-cordova-android-plugins:compileDebugUnitTestJavaWithJavac NO-SOURCE
> Task :capacitor-cordova-android-plugins:testDebugUnitTest NO-SOURCE
> Task :app:processDebugResources
> Task :app:compileDebugJavaWithJavac
> Task :app:bundleDebugClassesToRuntimeJar
> Task :app:bundleDebugClassesToCompileJar
> Task :app:compileDebugUnitTestJavaWithJavac UP-TO-DATE
> Task :app:testDebugUnitTest

BUILD SUCCESSFUL in 1m 44s
53 actionable tasks: 11 executed, 42 up-to-date
```

---

## 4. Remaining / Deferred Items (Per D6 — Out of Phase 6 Prep Scope)

- `npm run build` + `npx cap sync android` + `./gradlew assembleDebug` (deferred until all JS & model waves complete).
- Physical Android device verification (`adb devices` currently 0 devices): verify runtime camera/mic dialog, edge-to-edge padding on Android 15/16, `vi-VN` native TTS playback, and `ws://192.168.4.1:81` connection from `https://localhost`.
