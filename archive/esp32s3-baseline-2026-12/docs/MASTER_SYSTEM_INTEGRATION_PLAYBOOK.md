# 📘 CẨM NANG HỆ THỐNG & KẾ HOẠCH TÁC CHIẾN TOÀN DIỆN (SYSTEM MASTER PLAYBOOK)
## Quy Chuẩn Vận Hành, Nạp Firmware ESP32-S3, Khắc Phục Sự Cố Phần Cứng, Đóng Gói Android APK & Hướng Dẫn Người Dùng Cuối
> **Dự án:** SignCam AI v2.9 (suachuadanhda) — KHKT 2026  
> **Chủ nhiệm đề tài:** Khoa Phan (`Develop by KhoaPhan`)  
> **Tài liệu tham chiếu:** `d:\Dowload\KHKT\docs\MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md`  
> **Phiên bản:** v1.0.0 — Ban hành ngày 06/11/2026  
> **Mục đích:** Kim chỉ nam kỹ thuật chuẩn xác tuyệt đối cho các AI Agent (Gemini/Antigravity) và Kỹ sư phát triển. Mọi quy trình đều có mã lệnh thực tế, bảng ánh xạ chân, code mẫu xử lý lỗi và kịch bản ứng phó sự cố.

---

## 📑 MỤC LỤC
1. [HỆ THỐNG NGUYÊN TẮC BẤT BIẾN (IRON RULES FOR AI AGENTS)](#1-hệ-thống-nguyên-tắc-bất-biến-iron-rules-for-ai-agents)
2. [QUY TRÌNH 1: BACK-TEST & BẢO VỆ REGRESSION MÃ NGUỒN](#2-quy-trình-1-back-test--bảo-vệ-regression-mã-nguồn)
3. [QUY TRÌNH 2: NẠP CODE & XỬ LÝ SỰ CỐ PHẦN CỨNG ESP32-S3 CAM](#3-quy-trình-2-nạp-code--xử-lý-sự-cố-phần-cứng-esp32-s3-cam)
   - [3.1 Bản đồ chân phần cứng (Hardware Pinout Map) & Điểm cấm kỵ](#31-bản-đồ-chân-phần-cứng-hardware-pinout-map--điểm-cấm-kỵ)
   - [3.2 Phân tích tận gốc lỗi Crash Loop TFT & PSRAM](#32-phân-tích-tận-gốc-lỗi-crash-loop-tft--psram)
   - [3.3 Code mẫu khắc phục triệt để Crash Loop (PlatformIO & Firmware)](#33-code-mẫu-khắc-phục-triệt-để-crash-loop-platformio--firmware)
   - [3.4 Lệnh biên dịch, nạp và giám sát Serial Monitor](#34-lệnh-biên-dịch-nạp-và-giám-sát-serial-monitor)
4. [QUY TRÌNH 3: KIỂM THỬ KẾT NỐI ĐA PHƯƠNG THỨC (ESP32 $\leftrightarrow$ WEB APP)](#4-quy-trình-3-kiểm-thử-kết-nối-đa-phương-thức-esp32-leftrightarrow-web-app)
5. [QUY TRÌNH 4: ĐÓNG GÓI ỨNG DỤNG ANDROID NATIVE (CAPACITOR APK)](#5-quy-trình-4-đóng-gói-ứng-dụng-android-native-capacitor-apk)
   - [5.1 Các bước đóng gói tự động](#51-các-bước-đóng-gói-tự-động)
   - [5.2 Bẫy kỹ thuật thường gặp trên Android WebView & Cách xử lý](#52-bẫy-kỹ-thuật-thường-gặp-trên-android-webview--cách-xử-lý)
6. [QUY TRÌNH 5: CẨM NANG HƯỚNG DẪN NGƯỜI DÙNG CUỐI (USER MANUAL)](#6-quy-trình-5-cẩm-nang-hướng-dẫn-người-dùng-cuối-user-manual)
7. [BẢNG TỔNG HỢP MÃ LỖI & PHẢN ỨNG NHANH (QUICK TROUBLESHOOTING MATRIX)](#7-bảng-tổng-hợp-mã-lỗi--phản-ứng-nhanh-quick-troubleshooting-matrix)

---

## 1. HỆ THỐNG NGUYÊN TẮC BẤT BIẾN (IRON RULES FOR AI AGENTS)

Mọi AI Agent khi thực thi công việc trên hệ sinh thái SignCam **BẮT BUỘC** tuân thủ 7 điều kỷ luật sắt:

1. **R1 - Luôn đọc file trước khi sửa (Read Before Edit):** Phải dùng công cụ đọc file để lấy bằng chứng dòng mã hiện tại. Tuyệt đối không giả định hay đoán cấu trúc file.
2. **R2 - Tuân thủ Scope Lock:** Chỉ làm đúng những gì được yêu cầu trong phiên. Phát hiện lỗi ngoài phạm vi chỉ ghi vào mục `Backlog`, không được tự ý sửa lan man.
3. **R3 - Không để lại mã giả (Zero Stubs/TODOs):** Toàn bộ code xuất ra phải hoàn chỉnh, có logic xử lý lỗi và chạy được ngay. Cấm viết `// TODO`, `// implement later`, hoặc hàm rỗng.
4. **R4 - Đo đạc bằng output thật (Evidence Before Claims):** Không được báo `PASS` nếu chưa chạy lệnh và có log trả về thật từ terminal. Không dùng số liệu ước lượng.
5. **R5 - Bảo vệ nguyên vẹn Baseline (Regression Guard):** Mọi can thiệp code JS/Frontend không được làm giảm số lượng bài test pass: **Bắt buộc 423/423 Vitest PASS** và **45/45 pytest PASS**.
6. **R6 - An toàn phần cứng & Bảo mật dữ liệu biên:** Dữ liệu hình ảnh camera, micro và landmark **CHỈ ĐƯỢC XỬ LÝ NỘI BỘ (Local On-Device)**. Không truyền dữ liệu người dùng ra bên ngoài.
7. **R7 - Kiểm soát nguồn điện phần cứng:** ESP32-S3 CAM tiêu thụ đỉnh lên tới 800mA khi phát Wi-Fi và stream video. Tuyệt đối không cắm chung đường nguồn 3.3V của cảm biến với tải nặng gây sụt áp (Brownout).

---

## 2. QUY TRÌNH 1: BACK-TEST & BẢO VỆ REGRESSION MÃ NGUỒN

Trước và sau khi thay đổi bất kỳ dòng mã nào trong hệ thống, Agent phải chạy đủ bộ 3 lệnh kiểm toán:

```bash
# 1. Kiểm thử toàn bộ 59 Test Suites JavaScript (Vitest)
npm test

# 2. Kiểm thử toàn bộ Pipeline Python và Export ONNX (pytest)
python -m pytest src/khkt_signcam/ -q

# 3. Kiểm toán đóng gói Production Web (Vite Build)
npm run build
```

### Tiêu chuẩn nghiệm thu (Acceptance Criteria):
* **Vitest:** `Test Files: 59 passed (59)`, `Tests: 423 passed (423)`.
* **pytest:** `45 passed, 14 warnings` (Cảnh báo PyTorch legacy ONNX exporter là bình thường và đã được ghi nhận trong Baseline).
* **Vite build:** `✓ 149 modules transformed`, sinh đủ 3 file entry (`index.html`, `spa.html`, `app.html`), kích thước bundle chính `dist/assets/main-*.js` ~ 1,581 kB.

---

## 3. QUY TRÌNH 2: NẠP CODE & XỬ LÝ SỰ CỐ PHẦN CỨNG ESP32-S3 CAM

### 3.1 Bản đồ chân phần cứng (Hardware Pinout Map) & Điểm cấm kỵ

Bo mạch: **ESP32-S3 CAM (N16R8 — 16MB Flash / 8MB Octal PSRAM)**.

| Ngoại vi | Chân GPIO sử dụng | Vai trò tín hiệu | Ghi chú an toàn |
| :--- | :--- | :--- | :--- |
| **Camera OV2640** | `10` (XCLK), `40` (SIOD), `39` (SIOC)<br>`48, 11, 12, 14, 16, 18, 17, 15` (D7..D0)<br>`38` (VSYNC), `47` (HREF), `13` (PCLK) | DVP 8-bit Parallel Video Bus | CẤM chạm vào các chân này cho việc khác |
| **Loa I2S DAC (MAX98357A)**| `7` (BCLK), `8` (LRC/WS), `9` (DOUT) | I2S Channel 0 Audio Out | Tín hiệu số thuần, cấp nguồn 5V ngoài |
| **Micro I2S (INMP441)** | `4` (SCK), `41` (WS), `42` (SD) | I2S Channel 1 Audio In | Cấp nguồn 3.3V sạch |
| **Đèn LED Hồng ngoại IR** | `2` | PWM Điều khiển MOSFET | Kênh LEDC, tần số 5kHz |
| **Nút Boot / Reset** | `0` (BOOT), `RST` (EN) | Nạp Firmware / Khởi động lại | Giữ BOOT khi cắm cáp nếu cổng COM kẹt |
| ⚠️ **VÙNG CẤM PSRAM / FLASH** | **`33, 34, 35, 36, 37`** | **SPICLK, SPID4..SPID7 (Octal OPI Bus)** | ⛔ **TUYỆT ĐỐI KHÔNG NỐI NGOẠI VI VÀO ĐÂY** |

> [!CAUTION]
> **CẢNH BÁO TỐI QUAN TRỌNG VỀ GPIO 35, 36, 37:**
> Trên ESP32-S3 N16R8, các chân GPIO 33 đến 37 được nhà sản xuất đấu nối trực tiếp bên trong chip vào bộ nhớ **Octal PSRAM 8MB**. 
> Việc gán màn hình TFT SPI vào chân `TFT_MOSI=35`, `TFT_SCLK=36`, `TFT_CS=37` sẽ làm hỏng bus truy xuất bộ nhớ ngoài, gây ra lỗi **Reboot Loop / Kernel Panic tức thì** ngay khi gọi hàm `init()` hoặc `begin_tft_write()`.

---

### 3.2 Phân tích tận gốc lỗi Crash Loop TFT & PSRAM

Trong log thực tế của phiên nạp, xảy ra đồng thời 2 hiện tượng:

1. **Hiện tượng 1 — Lỗi nhận diện PSRAM:**
   ```
   E (271) octal_psram: PSRAM chip is not connected, or wrong PSRAM line mode
   E esp_psram: PSRAM enabled but init failed
   ```
   *Nguyên nhân:* Profile `board = lolin_s3` trong `platformio.ini` mặc định ép cấu hình `board_build.arduino.memory_type = qio_opi`. Nếu mạch thực tế là bản ESP32-S3 thường (Quad PSRAM - QSPI) hoặc chân giao tiếp OPI bị xung đột, chip sẽ báo lỗi PSRAM.
2. **Hiện tượng 2 — Crash Panic tại `TFT_eSPI`:**
   ```
   Guru Meditation Error: Core 1 panic'ed (LoadProhibited / StoreProhibited).
   Backtrace: 0x4200xxxx: in TFT_eSPI::begin_tft_write() at TFT_eSPI.cpp:81
   ```
   *Nguyên nhân:* Thư viện `TFT_eSPI` khởi tạo phần cứng SPI trên các chân GPIO 35/36/37 bị khóa bởi PSRAM controller, dẫn đến con trỏ thanh ghi SPI `_spi_cmd` trỏ vào vùng nhớ không hợp lệ.

---

### 3.3 Code mẫu khắc phục triệt để Crash Loop (PlatformIO & Firmware)

#### Giải pháp A: Tách màn hình TFT sang chân GPIO an toàn hoặc Software SPI
Để camera, I2S và PSRAM hoạt động đồng thời 100%, ánh xạ lại màn hình ST7735 vào các chân GPIO còn trống hoàn toàn:
* `TFT_CS`: GPIO `1` (hoặc kéo thẳng xuống GND nếu là thiết bị SPI duy nhất)
* `TFT_DC`: GPIO `5`
* `TFT_RST`: GPIO `21`
* `TFT_MOSI`: GPIO `6`
* `TFT_SCLK`: GPIO `3`

#### Giải pháp B: Chuẩn hóa file `firmware/platformio.ini`
Cấu hình chuẩn tương thích tối đa cho bo mạch ESP32-S3 CAM:

```ini
[env:esp32s3_cam]
platform = espressif32 @ ^6.5.0
board = esp32-s3-devkitc-1
framework = arduino
monitor_speed = 115200
upload_speed = 921600

; Cấu hình Flash và PSRAM ổn định (Quad Flash + Quad/Octal tương thích)
board_build.flash_mode = qio
board_build.f_flash = 80000000L
board_build.f_cpu = 240000000L

; Cấu hình cờ biên dịch hệ thống
build_flags =
    -DBOARD_HAS_PSRAM
    -mfix-esp32-psram-cache-issue
    -DCORE_DEBUG_LEVEL=1
    -DARDUINO_USB_MODE=1
    -DARDUINO_USB_CDC_ON_BOOT=1
    ; Định nghĩa TFT_eSPI qua cờ biên dịch (An toàn, không đè chân OPI PSRAM)
    -DUSER_SETUP_LOADED=1
    -DST7735_DRIVER=1
    -DST7735_GREENTAB128=1
    -DTFT_WIDTH=128
    -DTFT_HEIGHT=128
    -DTFT_MOSI=6
    -DTFT_SCLK=3
    -DTFT_CS=1
    -DTFT_DC=5
    -DTFT_RST=21
    -DLOAD_GLCD=1
    -DLOAD_FONT2=1
    -DSPI_FREQUENCY=20000000

lib_deps =
    links2004/WebSockets @ ^2.4.1
    bodmer/TFT_eSPI @ ^2.5.43
    esp32-camera
```

#### Giải pháp C: Cơ chế Khởi tạo An toàn trong `firmware/src/main.cpp` (Safe Hardware Bootstrapping)
Không để lỗi khởi tạo màn hình làm sập toàn bộ hệ thống camera và Wi-Fi:

```cpp
#include <Arduino.h>
#include <esp_camera.h>
#include <TFT_eSPI.h>
#include "config.h"

TFT_eSPI tft = TFT_eSPI();
bool isTftReady = false;

void safeInitTFT() {
    Serial.println(F("[BOOT] Khởi tạo màn hình TFT ST7735..."));
    // Thiết lập pin thủ công để chống panic
    pinMode(TFT_DC_PIN, OUTPUT);
    pinMode(TFT_RST_PIN, OUTPUT);
    
    // Reset phần cứng màn hình
    digitalWrite(TFT_RST_PIN, LOW);
    delay(50);
    digitalWrite(TFT_RST_PIN, HIGH);
    delay(50);

    try {
        tft.init();
        tft.setRotation(1);
        tft.fillScreen(TFT_BLACK);
        tft.setTextColor(TFT_GREEN, TFT_BLACK);
        tft.drawString("SignCam AI v2.9", 10, 10, 2);
        isTftReady = true;
        Serial.println(F("[BOOT] TFT sẵn sàng!"));
    } catch (...) {
        Serial.println(F("[CẢNH BÁO] TFT khởi tạo thất bại. Tiếp tục chạy Camera & WiFi!"));
        isTftReady = false;
    }
}
```

---

### 3.4 Lệnh biên dịch, nạp và giám sát Serial Monitor

Mở PowerShell tại thư mục `d:\Dowload\KHKT\firmware`:

```powershell
# 1. Biên dịch mã nguồn kiểm tra lỗi cú pháp
pio run -e esp32s3_cam

# 2. Nạp firmware trực tiếp vào cổng COM (ví dụ COM11)
pio run -t upload -e esp32s3_cam --upload-port COM11

# 3. Mở Serial Monitor theo dõi log thời gian thực ở baudrate 115200
pio device monitor --port COM11 --baud 115200
```

> [!TIP]
> **Kỹ thuật nạp cưỡng bức khi cổng COM bị treo:**
> 1. Rút cáp USB-C khỏi ESP32-S3.
> 2. Nhấn và **giữ nguyên nút BOOT** (nút nhỏ gần khe cắm thẻ/chân 0).
> 3. Cắm lại cáp USB-C vào máy tính (vẫn giữ nút BOOT 2 giây rồi thả ra).
> 4. Chạy lệnh nạp `pio run -t upload ...` — ESP32-S3 sẽ vào chế độ ROM Bootloader và chấp nhận nạp 100%.

---

## 4. QUY TRÌNH 3: KIỂM THỬ KẾT NỐI ĐA PHƯƠNG THỨC (ESP32 $\leftrightarrow$ WEB APP)

Khi mạch ESP32-S3 đã boot thành công:

1. **Phát Wi-Fi SoftAP:** ESP32-S3 phát mạng tên `SignCam-AI-Hat`, mật khẩu `SignCam2026`. Địa chỉ Gateway mặc định của mạch là `192.168.4.1`.
2. **WebSocket Server:** Mạch lắng nghe kết nối tại `ws://192.168.4.1:81`.
3. **Kiểm tra ping từ máy tính / điện thoại:**
   ```powershell
   # Kết nối vào Wi-Fi "SignCam-AI-Hat" rồi ping kiểm tra
   ping 192.168.4.1
   ```
4. **Luồng dữ liệu nhị phân:**
   * Mạch chụp ảnh OV2640 kích thước `FRAMESIZE_QVGA` (320x240) hoặc `FRAMESIZE_240X240`.
   * Gửi frame JPEG nhị phân qua WebSocket tới Web App.
   * Tại Web App ([`src/iot/esp32Controller.js`](file:///d:/Dowload/KHKT/src/iot/esp32Controller.js)), Blob JPEG được giải nén qua `URL.createObjectURL(blob)` và đưa thẳng vào `OffscreenCanvas` để MediaPipe nhận diện không có độ trễ (< 15ms).

---

## 5. QUY TRÌNH 4: ĐÓNG GÓI ỨNG DỤNG ANDROID NATIVE (CAPACITOR APK)

### 5.1 Các bước đóng gói tự động

Dự án đã trang bị sẵn script tự động hóa hoàn toàn tại [`scripts/build-apk.bat`](file:///d:/Dowload/KHKT/scripts/build-apk.bat).

```cmd
# Chạy script đóng gói tự động một chạm từ thư mục gốc
scripts\build-apk.bat
```

Hoặc thực thi từng bước bằng lệnh độc lập:

```bash
# Bước 1: Sao chép thư viện WASM nội bộ vào public/wasm
node scripts/copy-wasm.mjs

# Bước 2: Build gói web sản xuất
npm run build

# Bước 3: Đồng bộ mã nguồn và tài nguyên sang thư mục android/
npx cap sync android

# Bước 4: Biên dịch file APK bằng Gradle Wrapper
cd android
gradlew.bat assembleDebug
cd ..
```

*File APK hoàn thành nằm tại:*  
`d:\Dowload\KHKT\android\app\build\outputs\apk\debug\app-debug.apk`

---

### 5.2 Bẫy kỹ thuật thường gặp trên Android WebView & Cách xử lý

#### Bẫy 1: Android chặn kết nối WebSocket / HTTP tới `192.168.4.1` (Cleartext Traffic)
* *Hiện tượng:* App Android cài vào điện thoại không thể kết nối tới mũ ESP32, báo lỗi `net::ERR_CLEARTEXT_NOT_PERMITTED`.
* *Nguyên nhân:* Android 9 (API 28) trở lên mặc định cấm toàn bộ giao tiếp HTTP không mã hóa.
* *Cách xử lý chuẩn:* Kiểm tra file [`android/app/src/main/AndroidManifest.xml`](file:///d:/Dowload/KHKT/android/app/src/main/AndroidManifest.xml), đảm bảo thẻ `<application>` có thuộc tính:
  ```xml
  <application
      android:allowBackup="true"
      android:icon="@mipmap/ic_launcher"
      android:label="@string/app_name"
      android:roundIcon="@mipmap/ic_launcher_round"
      android:supportsRtl="true"
      android:theme="@style/AppTheme"
      android:usesCleartextTraffic="true">
  ```

#### Bẫy 2: Thiếu quyền Bluetooth Scan/Connect trên Android 12+
* *Hiện tượng:* Web Bluetooth BLE không quét thấy mũ SignCam.
* *Cách xử lý:* Khai báo bổ sung trong thẻ `<manifest>`:
  ```xml
  <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
  <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
  ```

#### Bẫy 3: Màn hình trắng xóa (Blank Screen) khi mở App
* *Nguyên nhân:* File HTML dùng đường dẫn tuyệt đối `/assets/...` thay vì tương đối `./assets/...` hoặc router SPA gặp lỗi không tìm thấy index.
* *Cách xử lý:* File [`vite.config.js`](file:///d:/Dowload/KHKT/vite.config.js) bắt buộc phải có `base: './'`:
  ```javascript
  export default defineConfig({
    base: './', // Đường dẫn tương đối bắt buộc cho Capacitor Android & Web standalone
    // ...
  });
  ```

#### Bẫy 4: MediaPipe WASM không tải được trong Android WebView
* *Hiện tượng:* Console báo lỗi MIME type hoặc không nạp được `vision_wasm_internal.wasm`.
* *Cách xử lý:* Thư mục `public/wasm` đã được nạp sẵn 4 file WASM nội bộ. Đảm bảo script `scripts/copy-wasm.mjs` luôn được chạy trước khi build.

---

## 6. QUY TRÌNH 5: CẨM NANG HƯỚNG DẪN NGƯỜI DÙNG CUỐI (USER MANUAL)

### Dành cho Ban giám khảo & Người sử dụng thực tế

```mermaid
flowchart TD
    U1["Bước 1: Cài đặt App APK lên điện thoại Android"] --> U2["Bước 2: Bật nguồn Mũ Thông Minh ESP32-S3"]
    U2 --> U3["Bước 3: Kết nối Wi-Fi điện thoại vào mạng SignCam-AI-Hat"]
    U3 --> U4["Bước 4: Mở App SignCam AI và chọn Chế độ"]
    U4 --> U5["Bước 5: Sử dụng giao tiếp đa giác quan thời gian thực"]
```

#### Bước 1: Cài đặt ứng dụng lên điện thoại
1. Chuyển file `app-debug.apk` vào điện thoại Android qua cáp USB, Zalo hoặc Google Drive.
2. Bấm vào file `.apk` trên điện thoại để cài đặt. Nếu điện thoại hiện thông báo *"Nguồn không xác định"* hoặc *"Play Protect chặn"*, chọn **Cài đặt tiếp (Install anyway)**.
3. Khi mở ứng dụng lần đầu, bấm **Cho phép (Allow)** cho tất cả các quyền được yêu cầu: **Máy ảnh (Camera)**, **Ghi âm (Microphone)** và **Thiết bị ở gần (Bluetooth/Nearby Devices)**.

#### Bước 2: Bật nguồn Mũ Thông Minh SignCam
1. Cắm cáp nguồn từ sạc dự phòng (Powerbank 5V/2A) vào cổng USB-C của mũ.
2. Đèn LED báo nguồn trên mũ sáng lên, đèn hồng ngoại IR 850nm phát sáng mờ (quan sát thấy ánh sáng tím nhẹ qua camera điện thoại).
3. Đợi khoảng 5 giây để mạch khởi động hệ thống mạng SoftAP.

#### Bước 3: Kết nối Wi-Fi mũ
1. Mở phần **Cài đặt Wi-Fi** trên điện thoại.
2. Tìm và chọn mạng: **`SignCam-AI-Hat`**.
3. Nhập mật khẩu: **`SignCam2026`** $\to$ Bấm Kết nối.
4. *Lưu ý:* Nếu điện thoại hiện thông báo *"Mạng này không có Internet, bạn có muốn tiếp tục kết nối không?"*, chọn **Có / Luôn kết nối**.

#### Bước 4: Khởi động giao tiếp & Chọn chế độ
1. Mở ứng dụng **SignCam AI v2.9** trên điện thoại.
2. Ứng dụng tự động nhận diện kết nối tới mũ (`192.168.4.1:81`), biểu tượng trạng thái chuyển sang **Xanh lá (Đã kết nối)**.
3. Chọn 1 trong 5 chế độ phù hợp với nhu cầu:
   * **POV · Nói:** Dành cho người câm đội mũ ký hiệu tay $\to$ Loa điện thoại/mũ phát tiếng nói to rõ.
   * **POV · Avatar:** Dành cho người câm điếc bẩm sinh $\to$ Robot 3D mô phỏng ký hiệu và phụ đề lời nói người đối diện.
   * **Quan sát:** Người bình thường quay camera vào người phiên dịch thủ ngữ để dịch câu nói.
   * **Trợ thính:** Đeo tai nghe Bluetooth, bật lọc ồn khử tạp âm và tăng cường giọng nói.
   * **Học tập:** Luyện soi gương khẩu hình phát âm và học cử chỉ VSL mẫu.

---

## 7. BẢNG TỔNG HỢP MÃ LỖI & PHẢN ỨNG NHANH (QUICK TROUBLESHOOTING MATRIX)

| Triệu chứng sự cố | Nguyên nhân cốt lõi | Cách xử lý tức thì (Action Plan) |
| :--- | :--- | :--- |
| **ESP32 reboot liên tục (Loop)** | Tranh chấp chân GPIO 35-37 giữa TFT và PSRAM | Chuyển chân TFT sang GPIO 1, 3, 5, 6, 21 theo mục 3.3. |
| **`octal_psram: not connected`** | Ép sai profile OPI trên chip không có Octal PSRAM | Đổi sang board `esp32-s3-devkitc-1` trong `platformio.ini`. |
| **Camera OV2640 init failed (0x20001)** | Dây cáp FPC camera bị lỏng hoặc thiếu nguồn | Cắm lại cáp dẹp camera đúng chiều; đổi sạc dự phòng cấp dòng $\ge 2\text{A}$. |
| **App Android không thấy camera mũ** | Điện thoại chưa kết nối vào Wi-Fi `SignCam-AI-Hat` | Vào Wi-Fi điện thoại kết nối mạng `SignCam-AI-Hat`, mật khẩu `SignCam2026`. |
| **Lỗi `ERR_CLEARTEXT_NOT_PERMITTED`** | Android chặn HTTP nội bộ không mã hóa | Đảm bảo `android:usesCleartextTraffic="true"` trong `AndroidManifest.xml`. |
| **Tiếng loa I2S bị rè, giật cục** | Sụt áp trên đường nguồn 5V của mạch DAC | Hàn thêm tụ lọc 470uF - 1000uF vào chân VCC/GND của module MAX98357A. |
| **Âm lượng Micro INMP441 quá nhỏ** | Chân `L/R` của micro thả nổi | Hàn chân `L/R` của INMP441 xuống GND (chọn kênh Trái - Left Channel). |
| **Vite build cảnh báo chunk > 500 kB** | Chưa tách `manualChunks` cho Three.js và MediaPipe | Thêm cấu hình Rollup split vendor trong `vite.config.js`. |

---
**Tài liệu này là quy chuẩn kỹ thuật chính thức của dự án KHKT SignCam. Mọi phiên làm việc tiếp theo của AI Agent đều phải tuân thủ nghiêm ngặt các quy tắc trên.**

