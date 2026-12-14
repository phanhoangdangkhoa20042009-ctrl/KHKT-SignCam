# Phase 7 - Android Capacitor (2026-11-11)

## Kiem ke - DONE
- capacitor.config.json: appId vn.signcam.app, appName SignCam AI, webDir dist.
- npx cap --version: 8.5.2. package.json: @capacitor/android/cli/core ^8.5.2.
- npx cap doctor: [success] Android looking great! Installed 8.5.2, latest 8.6.0, @capacitor/ios not installed.
- AndroidManifest.xml: du quyen CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, BLUETOOTH, BLUETOOTH_ADMIN, BLUETOOTH_SCAN (neverForLocation), BLUETOOTH_CONNECT, ACCESS_FINE_LOCATION, VIBRATE, INTERNET, ACCESS_NETWORK_STATE.
- dist: build 11/11/2026 18:31, app.html 107732, index.html 75525, spa.html 106990, co models/ wasm/ assets/ fonts/ icons/.
- android/app/src/main/assets/public/index.html: True. assets/main-BWl3ka99.js 1600580 bytes.
- APK: 0 file trong android/app/build - CHUA CO APK, chua test may that.

## Sync + firmware - DONE kiem ke, CHUA build APK
- npx cap sync: finished 0.628s, copy web 271.31ms, copy android 317.51ms, update android 124.57ms.
- Firmware: firmware.bin CO, 409120 bytes, bootloader.bin 19968, partitions.bin 3072, firmware.elf 7722192, src/main.cpp CO, platformio.ini CO. firmware.ino o root False - project PlatformIO, khong phai thieu.
- CANH BAO dist cu: dist build 11/11/2026 18:31, TRUOC sua Phase 1-6 luc 21:xx. Sync vua roi copy dist cu. Phai npm run build lai roi sync lai truoc khi build APK.
- APK: van 0 file trong android/app/build.

## Build web moi - DONE, dang sync lai
- npm run build: 149 modules transformed, built in 12.10s. dist/assets/main-C8pcLckU.js 523.81 kB (cu main-BWl3ka99.js), vendor-three 526.25 kB, vendor-onnx 418.29 kB, ort-wasm-simd-threaded 29520.97 kB. prebuild copy-wasm: 4 file -> public/wasm.
- platformio.ini: [env:esp32s3_cam] platform espressif32, board lolin_s3, framework arduino, monitor_speed/upload_speed 921600, flash_mode qio, memory_type qio_qspi, lib_deps WebSockets ^2.4.1, Adafruit GFX ^1.11.9, ST7735/ST7789 ^1.10.4.
- Dang chay npx cap sync lai voi dist moi, roi moi gradlew assembleDebug.

## Cap sync lai voi dist moi - DONE
- npx cap sync: finished 0.3s, copy web assets 130.89ms, copy android 174.43ms, update android 69.88ms. Dist moi main-C8pcLckU.js da vao android assets, khong con dist cu 18:31.
- FIRMWARE_BIN: len=398688, lastWrite=11/11/2026 22:02:19. GHI NHAN: khac lan kiem ke truoc (409120 bytes) - firmware.bin da thay doi giua hai lan do, Phase 8 doi chieu lai khi doc src/main.cpp va build lai, khong bo qua.
- Dang chay gradlew assembleDebug de build APK debug.

## Build APK debug - FAIL, thieu Android SDK
- gradlew assembleDebug: BUILD FAILED in 1m 4s. Loi: SDK location not found - can ANDROID_HOME hoac sdk.dir trong android/local.properties (task :app:compileDebugJavaWithJavac).
- Khong phai loi code/sync. APK van 0 file. Dang kiem ke vi tri SDK tren may (ANDROID_HOME, ANDROID_SDK_ROOT, AppData/Local/Android/Sdk, adb/sdkmanager).

## Kiem ke SDK - KHONG CO TREN MAY
- ANDROID_HOME rong, ANDROID_SDK_ROOT rong.
- C:\Users\ADMIN\AppData\Local\Android\Sdk exists=False, C:\Android\Sdk False, Android Studio False, android-sdk (x86) False.
- android/local.properties: False. adb/platforms: exit code 1, khong co.
- Ket luan: may khong co Android SDK, khong the build APK luc nay. Khong bia sdk.dir.

## CHUA DAT - Phase 7
- Build APK debug: CHUA DAT vi thieu Android SDK. APK van 0 file.
- Test may that: CHUA LAM.
- Da xong: kiem ke Capacitor 8.5.2, cap doctor success, Manifest du quyen, build web 149 modules, cap sync 0.3s voi dist moi main-C8pcLckU.js.
- Buoc tiep: Phase 8 firmware ESP32-S3, roi Phase 9 hoi quy + deploy. Cai Android SDK xong moi quay lai build APK. Khong complete som.
