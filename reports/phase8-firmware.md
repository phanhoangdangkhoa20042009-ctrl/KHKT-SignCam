# Phase 8 - Firmware ESP32-S3 (2026-11-11)

## Phat hien cot loi - firmware hien tai chi la USB test
- firmware/src/main.cpp: 8443 bytes, lastWrite 11/11/2026 22:07:26. Header: 'SignCam V2.0 - USB Direct Camera Test (Zero-WiFi)', stream JPEG qua USB Serial 921600.
- firmware.bin: len=398688, lastWrite 11/11/2026 22:02:19 - CU HON source 5 phut, chua chua main.cpp moi nhat. Lan do truoc nua len=409120 la mot ban bin khac.
- platformio.ini: [env:esp32s3_cam] espressif32, board lolin_s3, arduino, lib_deps WebSockets ^2.4.1 + Adafruit GFX + ST7735/ST7789 - nhung WebSockets khong duoc dung trong main.cpp.

## Co that trong main.cpp
- esp_camera_init() :81, pin map khop config.h: XCLK 15, SIOD 4, SIOC 5, D0-D7 11/9/8/10/12/18/17/16, VSYNC 6, HREF 7, PCLK 13.
- PIXFORMAT_RGB565, FRAMESIZE_QVGA, fb_count=2, CAMERA_FB_IN_DRAM, CAMERA_GRAB_LATEST, frame2jpg quality 30 CHROMA_420, buffer tinh 24KB.
- Giao thuc Serial: SNAP/CAPTURE, STREAM_ON/OFF, PING, STATUS, LED_ON/OFF; frame: >>>IMAGE_START:len:JPEG:w:h ... <<<IMAGE_END>>>.

## CHUA CO - ghi cong khai
- WebSocket server port 81: KHONG CO. WiFi AP/STA: KHONG CO. BLE NUS: KHONG CO. Select-String main.cpp chi tra camera/Serial.
- config.h co AP_SSID SignCam-AI-Hat, WS_PORT 81, IR_LED, I2S loa/mic, TFT nhung main.cpp KHONG include config.h - cau hinh chet. config.h:35 canh bao xung dot GPIO 7/8/9 camera/loa/TFT.
- Ket luan: web app cho ESP32 qua WS port 81 + BLE thi firmware nay khong dap ung duoc. Chi luong USB Serial test camera la co that.

## Doi chieu phia web - 2 client, 2 hop dong khac nhau
- DeviceHub/wsTransport (src/hardware): WS mac dinh ws://192.168.4.1:81, binaryType blob, mo ket noi gui 'f', nhan binary = frame JPEG, nhan string = status, sau moi message lai gui 'f' (pull model). Lenh text: f, ir:<0-255>, play:<id>, bat, mic. BLE NUS 6e400001/002/003, filter namePrefix SignCam/ESP32, send them ky tu xuong dong, nhan bat:<pct>,<1/0>.
- esp32Controller (src/iot/esp32Controller.js:31-38,169-172): WS ws://${ip}/ws (khong co :81), JSON {cmd:'led'|'cam_res'|'cam_quality'|'status'|'reboot'|'ping'}, stream http://${ip}/stream, snapshot /snapshot, scan fetch http://${ip}/signcam_id tra {device:'SignCam'}. Khong tuong thich voi DeviceHub.
- Ket luan: firmware moi phai chon 1 hop dong lam chuan, hoac ho tro ca 2. Hien tai ca 2 deu khong co phia firmware.

## Pin map - 3 ban mau thuan, chua chot
- Ban A config.h + main.cpp + camera_test.ino: cam XCLK 15, SIOD 4, SIOC 5, D 11/9/8/10/12/18/17/16, VSYNC 6, HREF 7, PCLK 13; mic 40/41/42; TFT 12/11/10/9/14; IR 3.
- Ban B all_hardware_test + tft_simple_test: cam nhu ban A, nhung TFT CS 37/DC 38/RST 21/MOSI 35/SCLK 36; mic 40/41/42.
- Ban C PLAN.md:221 khoa: cam XCLK 10, SIOD 40, SIOC 39, D 15/17/18/16/14/12/11/48, VSYNC 38, HREF 47, PCLK 13; mic SCK 4/WS 5/SD 6; TFT SCLK 36/MOSI 35/CS 34/DC 33/RST 21; IR 2.
- Khong viet firmware moi truoc khi chot ban nao la phan cung that. Dang doc docs/hardware.md + chay pio run baseline de lay them bang chung.

## Sketch khac - khong co WS/BLE
- camera_test.ino: chi HTTP 80, AP SignCam-AI/12345678, hardcode STA ca nhan - phai xoa, khong tai dung.
- all_hardware_test, tft_simple_test, camera_usb_test: chi test cam/TFT/mic qua Serial, 0 WS/BLE/WiFi.
- git: khong co tren may (CommandNotFound), khong doi chieu duoc lich su config.h/main.cpp.

## Pin map - them ban D tu docs, va xung dot noi bo trong docs
- Ban D docs/hardware.md:17: Camera D0-D7 = 11, 9, 8, 10, 12, 46, 17, 16 - D5 la 46, khac config.h:16/main.cpp:63 D5=18 (config.h ghi da xac thuc chup JPEG that qua USB). Camera ban A la ban duy nhat co bang chung chay that.
- docs/hardware.md:23 mic SCK 4 / WS 5 / SD 6 trung SIOD 4 / SIOC 5 cua camera o dong 20 cung tai lieu - khong chay dong thoi duoc. Ban A mic 40/41/42 khong trung, hop ly hon.
- docs/hardware.md:22 loa BCLK 7 / LRC 8 / DIN 9 trung HREF 7, D2 8, D1 9 cua camera - dung canh bao xung dot o config.h:35, phai tach khoi khi test.
- docs/hardware.md:21,24 + hardware_schematic_bom.md: IR GPIO 2, TFT 36/35/34/33/21 - khop ban C PLAN.md, khac config.h IR 3 / TFT 12/11/10/9/14 va khac all_hardware_test TFT CS 37 / DC 38. Config.h tu mau thuan: GPIO 3 vua la CHARGE_STAT_PIN vua la IR_LED_PIN.
- docs/hardware.md:11-12 ghi main.cpp co readBatteryPercent()/isBatteryCharging() - main.cpp that 224 dong khong co 2 ham nay. Tai lieu mo ta mot main.cpp khac.
- .git o goc du an: False, khong co git repo, khong doi chieu lich su duoc.
- pio run -e esp32s3_cam: dang doc log tam de chot PASS/FAIL, chua ket luan.

## Grep xac nhan 2 diem lech docs
- readBatteryPercent/isBatteryCharging: chi co o docs/hardware.md:11 va PLAN.md:222, KHONG co trong firmware/include/config.h, firmware/src/main.cpp, docs/hardware_schematic_bom.md. Tai lieu mo ta ham khong ton tai trong code that.
- D5=46: chi co o docs/hardware.md:17. config.h:16 CAM_PIN_D5=18, main.cpp:23 Y7_GPIO_NUM=18. Khong co file code nao dung 46 cho D5.
- pio run -e esp32s3_cam: dang doc lai log tam de chot PASS/FAIL, chua ket luan.

## pio run baseline - FAILED (moi truong build, khong phai PASS)
- pio run -e esp32s3_cam: [FAILED] Took 198.21 seconds, exit code 1.
- Assembler: Fatal error can't create .pio/build/esp32s3_cam/lib2d9/WiFi/WiFiAP.cpp.o, WiFiMulti.cpp.o, WiFiSTA.cpp.o, WiFiGeneric.cpp.o, WiFiScan.cpp.o va libec8/NetworkClientSecure/ssl_client.cpp.o, NetworkClientSecure.cpp.o - No such file or directory.
- WebSockets: .pio/libdeps/esp32s3_cam/WebSockets/src/WebSockets.h:43:10 fatal error: WebSocketsVersion.h: No such file or directory, compilation terminated; SocketIOclient.cpp.o va WebSockets.cpp.o Error 1.
- Ket luan: baseline KHONG PASS. Loi o tang .pio/build + libdeps WebSockets hong/thieu header, chua chung minh duoc main.cpp bien dich sach o thoi diem nay. firmware.bin cu khong the doi chieu bang lan build nay.
- Dang kiem tra: WebSocketsVersion.h co ton tai khong, cac thu muc lib2d9/libabd/libec8 con khong, dung luong o dia trong.

## Kiem tra libdeps + build dir - xac nhan hong
- WebSocketsVersion.h: Test-Path False - khong ton tai trong .pio/libdeps/esp32s3_cam/WebSockets/src.
- .pio/build/esp32s3_cam/lib2d9 exists=False, libabd exists=False, libec8 exists=False - cac thu muc dich .o da bien mat, giai thich loi Assembler can't create .o.
- O D: Used 42772725760, Free 64600403968 (~60GB trong) - khong phai het dia.
- Ket luan: libdeps WebSockets hong/thieu + build dir thieu thu muc con. Huong sua: pio pkg install -e esp32s3_cam de khoi phuc libdeps, khong xoa tay .pio.

## pio pkg install - Already up-to-date nhung header van thieu
- pio pkg install -e esp32s3_cam: 'Resolving esp32s3_cam dependencies... Already up-to-date.'
- Test-Path WebSocketsVersion.h sau install: van False.
- Ket luan: PlatformIO tin thu vien WebSockets da cai du nen khong cai lai, trong khi header that da mat khoi .pio/libdeps/esp32s3_cam/WebSockets/src - cai dat hong ma pkg install thuong khong tu phat hien. Chay lai pio run luc nay chac chan van FAIL cung loi WebSockets.h:43.
- Huong sua: ep cai lai rieng WebSockets - chi xoa thu muc .pio/libdeps/esp32s3_cam/WebSockets, khong dung toan bo .pio, khong dung source, roi pio pkg install lai va kiem tra header.

## Ep xoa WebSockets + pkg install - van Already up-to-date, header van thieu
- WEBSOCKETS_DIR_AFTER_REMOVE exists=False - thu muc WebSockets da xoa that.
- pio pkg install -e esp32s3_cam: Resolving esp32s3_cam dependencies... Already up-to-date.
- WEBSOCKETS_VERSION_H exists=False sau install.
- Ket luan: resolver khong phat hien thu vien thieu, loi o tang cache/lock cua PlatformIO, khong phai do xoa chua du. Khong chay lai pio run luc nay vi chac chan van FAIL cung loi WebSockets.h:43.
- Huong sua: kiem tra libdeps + pkg list + cache global, roi ep cai lai bang --force.

## Kiem tra libdeps/pkg list/cache + pkg install --force - van khong khoi phuc duoc WebSockets
- .pio/libdeps/esp32s3_cam: Get-ChildItem PathNotFound - toan bo thu muc libdeps cua env da bien mat, khong chi rieng WebSockets.
- pio pkg list -e esp32s3_cam: crash UnicodeEncodeError 'charmap' codec cp1252 trong click.echo - loi hien thi CLI tren Windows, khong phai loi firmware, can ep PYTHONIOENCODING=utf-8.
- Cache global C:\Users\ADMIN\.platformio\lib\WebSockets: False - khong co ban du phong de copy sang.
- pio pkg install --force: go framework-arduinoespressif32, esp32s3-libs, tool-esptool, tool-mkfatfs, tool-mklittlefs, tool-mkspiffs, toolchain-riscv32-esp, toolchain-xtensa-esp-elf va platform espressif32@8.0.0, roi cai lai espressif32@8.0.0 va bat dau cai lai toolchain-riscv32-esp. Ket qua cuoi: WEBSOCKETS_VERSION_H van False, exit code 1.
- Ket luan: --force KHONG khoi phuc duoc WebSockets, toolchain co the chua cai lai xong. Chua chay lai pio run.

## Cai tuong minh WebSockets - DONE, header da ve
- pio pkg install -e esp32s3_cam --library 'links2004/WebSockets@^2.4.1': Library Manager Installing links2004/WebSockets @ ^2.4.1, Unpacking 0%...100%, WebSockets@2.7.3 has been installed!
- WEBSOCKETS_VERSION_H exists=True - header da ve lai trong .pio/libdeps/esp32s3_cam/WebSockets/src.
- .pio co lai build + libdeps. Packages sau --force: framework-arduinoespressif32, tool-esptoolpy, tool-mkfatfs, tool-mklittlefs, tool-mkspiffs, toolchain-riscv32-esp, toolchain-xtensa-esp32s3 co du.
- Ket luan: cach duy nhat khoi phuc duoc la cai tuong minh theo ten thu vien, pkg install thuong va --force deu khong lam duoc.

## Phat hien: 2 pio run chay dong thoi, tranh cung 1 build dir
- PID 2996: pio.exe run -d firmware -e esp32s3_cam -v (cha 13900), con scons 15604 PIOVERBOSE=1, --jobs 12.
- PID 21428: pio.exe run -e esp32s3_cam (cha 24252), con scons 13624 PIOVERBOSE=0, --jobs 12.
- Ca 2 ghi chung firmware/.pio/build/esp32s3_cam: giai thich cac loi truoc do (thu muc lib2d9/libabd/libec8 bien mat, Assembler can't create .o, build dung yen). Khong phai loi main.cpp.
- Luc 22:37:52 build dir chi co 21 file, moi nhat la libabd/WebSockets, lib841/Network, lib2d9/WiFi. firmware.bin van chua co. Chua ket luan PASS/FAIL duoc.
- Dang dung cay tien trinh thua 2996 + 15604, giu lai 21428 + 13624.

## pio run baseline 2 - FAILED 656.53s do khoa file, khong phai loi main.cpp
- pio run -e esp32s3_cam: [FAILED] Took 656.53 seconds. Loi cuoi: lib8ea/libEthernet.a - The process cannot access the file because it is being used by another process.
- WebSockets da khoi: WiFiAP, WiFiGeneric, WiFiMulti, WiFiSTA, WiFiScan, NetworkClientSecure, WebSockets SocketIOclient.cpp.o va WebSockets.cpp.o deu compile qua, khong con loi thieu WebSocketsVersion.h.
- Warning ghi lai: main.cpp:198 format '%u' nhung doi so uint32_t, jpg_collect_cb defined but not used, CORE_DEBUG_LEVEL redefined.
- Nguyen nhan lock: build moi PID 25716 (run -d firmware -e esp32s3_cam, cha 3320, scons 24296) khoi dong 22:40:02, chong len duoi build cu 21428. Build dir reset con 9 file luc 22:40:34, firmware.bin van chua co.
- Huong sua: dung cay 25716 + 24296, kiem tra 0 tien trinh pio, chay lai dung 1 build sach ghi thang ra reports/phase8-pio-single.log.

## pio run sach duy nhat - SUCCESS, baseline bien dich DA CHOT
- pio run -e esp32s3_cam: [SUCCESS] Took 201.76 seconds, log day du o reports/phase8-pio-single.log.
- RAM 10.2% (33512/327680 bytes), Flash 6.0% (393134/6553600 bytes).
- firmware.bin: len=398672, lastWrite 11/11/2026 22:45:28 - chenh 16 bytes so voi moc 398688 luc 22:02:19, cung source main.cpp USB test, nay tai lap duoc bang build sach duy nhat.
- Phase 8 DONG o muc bien dich: main.cpp compile sach, chi con warning format %u/uint32_t :198, jpg_collect_cb unused, CORE_DEBUG_LEVEL redefined.

## CHUA DAT - giu nguyen, khong lam tron
- Firmware van khong co WiFi AP, WebSocket port 81, BLE NUS - web app chua noi duoc ESP32 that.
- Pin map nhieu ban van mau thuan, chua viet firmware WS/BLE mo khi chua chot phan cung that.

## Dang lam
- Phase 9 hoi quy: Vitest + pytest, roi Playwright + npm run build, roi deploy Firebase. Khong complete som.
