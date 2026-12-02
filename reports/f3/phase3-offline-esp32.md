# Phase 3 - Offline / WS ESP32 khong co thiet bi (2026-11-11)

## Test
- tests/e2e/phase3-offline-esp32.spec.ts, 2 passed (15.4s).
- IoT diag: WiFi SoftAP WebSocket 'Chua phat hien (Dung Standalone / Simulator)', Web Bluetooth (NUS): TRINH DUYET HO TRO, Powerbank 100%, PWM IR 220/255, I2S SAN SANG, TRANG THAI TONG THE: STANDALONE_READY. Khong bao KET NOI TOT.
- Ket noi ESP32 ws://192.168.4.1:81: timeout ve false, app khong crash, toast = 'Da chuyen sang giao dien Skeuomorphic Doodle Studio', khong chua 'Da ket noi ESP32'.

## Sua
- src/hardware/iotTester.js:77-78 va src/infrastructure/hardware/iotTester.js:77-78: overallStatus = wifiPingOk ? 'PASSED' : 'STANDALONE_READY'. Truoc sua dung (wifiPingOk || bleSupported) nen headless co navigator.bluetooth la bao PASSED sai su that. bleSupported chi noi trinh duyet ho tro BLE, khong phai da ket noi BLE.
- Test 2 sua loi test: btnSettingConnectEsp nam ngoai modal IoT (app.html:1392), khong mo modal truoc de tranh modal chan click.

## Chua do duoc
- BLE NUS: headless khong bam duoc requestDevice picker. Can may that moi ket luan ket noi BLE, NUS 6e400001-b5a3-f393-e0a9-e50e24dcca9e, filter SignCam / ESP32.
- WS ESP32 that, ngat/noi lai WS, mat mang/offline, camera/mic bi tu choi: chua test, lam tiep o Phase 3.

## Buoc tiep
- Chay Vitest + build hoi quy sau sua iotTester.
- Profile bottleneck Learn (RAF ~24 FPS, p50 49.9ms) truoc khi sua lag.
