# 🧠 PROJECT MEMORY & KNOWLEDGE HUB (TencentDB Agent Memory Standard)
> Dự án: **SignCam v2.9 (suachuadanhda)** — Hệ sinh thái Trợ lý AI Đa Giác Quan KHKT 2026
> Chủ nhiệm đề tài: **Khoa Phan** (`Develop by KhoaPhan`)
> Phiên bản trí nhớ: **v2.0 (Tổng Hợp Toàn Bộ Lịch Sử Resume & Tri Thức Phần Cứng Thật)**

---

## 📌 L1: THÔNG TIN CHỦ NHIỆM & NGUYÊN TẮC LÀM VIỆC
- **Chủ nhiệm:** Khoa Phan.
- **Phong cách làm việc:** Trực diện, hành động trước (Action-first), không báo cáo lý thuyết sáo rỗng, làm đúng yêu cầu, không tự ý refactor phá hoại mã nguồn đang chạy.
- **Ngôn ngữ bắt buộc:** Tiếng Việt chuẩn 100% trên toàn bộ giao diện và phát âm giọng nói (TTS). Khóa triệt để phát âm tiếng Anh hay tiếng bồi.
- **Thẩm mỹ giao diện:** Cao cấp (ThreeUI + Awesome Design Skills), WebGL 3D, Cyber/Neon/Modern HSL dark/light modes, chuyển trang mượt mà không delay giả tạo.
- **Khóa Cứng Thiết Bị:** 100% sử dụng phần cứng ESP32-S3 (Camera, Loa, Mic, Màn). Cấm tuyệt đối lấy webcam, mic hay loa của máy tính laptop.

---

## 🏛️ L2: KIẾN TRÚC HỆ THỐNG & CODE-GRAPH
- **Mã nguồn chính:** Vanilla JavaScript (ES6+ Modules), Three.js (WebGL 3D Avatar), MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), Vite 5.4.
- **Hosting & Deploy:** Firebase Hosting (`suachuadanhda-bnh.web.app`), target `/` và `/spa`.
- **Cổng kết nối:**
  - Vite Dev Server: `http://localhost:5173/` (`app/dich-pov`, `app.html`)
  - Hardware Bridge Daemon (`scripts/web_viewer.py`): Port 5000 (`http://127.0.0.1:5000/`) kết nối qua USB COM8 (921600 baud).
  - ESP32 Standalone: SoftAP `SignCam-AI` (Pass: `12345678`), Web Port 80 (`http://192.168.4.1/`), WebSocket Port 81 (`ws://192.168.4.1:81`).
- **Bộ kiểm thử tự động:** Vitest (74 test files, 541 tests PASS 100%) + pytest (45 tests PASS).

---

## ⚡ L3: BẢN ĐỒ NGOẠI VI PHẦN CỨNG THẬT & CƠ CHẾ HOẠT ĐỘNG (ĐÃ XÁC THỰC)
Bo mạch: **ESP32-S3-WROOM-1 CAM (N16R8 — 16MB Flash / 8MB Octal PSRAM OPI)**.

### 1. Camera OV2640 (DVP 8-bit Parallel Bus)
- **Ánh xạ chân FPC:**
  - `XCLK = 15`, `SIOD = 4`, `SIOC = 5`, `PWDN = -1`, `RESET = -1`
  - D0..D7: `11, 9, 8, 10, 12, 18, 17, 16`
  - `VSYNC = 6`, `HREF = 7`, `PCLK = 13`
- **Pipeline chạy mượt mà 100% không bao giờ lỗi `FB-OVF` (Đã xác thực ở Bước 5021 - 5105):**
  - Cấu hình: `xclk_freq_hz = 10000000` (10MHz), `pixel_format = PIXFORMAT_RGB565`, `frame_size = FRAMESIZE_QVGA` (320x240), `fb_count = 2`, `fb_location = CAMERA_FB_IN_PSRAM`, `grab_mode = CAMERA_GRAB_LATEST`.
  - Nén frame sang JPEG qua hàm phần cứng: `frame2jpg(fb, 80, out_buf, out_len)`.
  - **Yêu cầu sống còn:** Bắt buộc phải có `-DBOARD_HAS_PSRAM` trong `platformio.ini` để cấp phát bộ đệm RGB565 trong 8MB PSRAM (`psram > 0`).

### 2. Màn hình TFT ST7735 1.44" 128x128 SPI (Normally White)
- **Ánh xạ chân Hàng Trên (Đã nối dây):**
  - `SCL (SCLK) = GPIO 12`
  - `SDA (MOSI) = GPIO 11`
  - `CS = GPIO 10`
  - `DC = GPIO 9`
  - `RES (RST) = GPIO 14`
  - `VCC = 3.3V`, `BLK = 3.3V`, `GND = GND`
- **Khởi tạo:** `Adafruit_ST7735 g_tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST);`
  `g_tft.initR(INITR_144GREENTAB); g_tft.setRotation(3);` (chế độ Ngang lật 180° theo yêu cầu).
- **⚠️ NGUYÊN NHÂN GỐC RỄ XUNG ĐỘT PHẦN CỨNG (CAMERA vs MÀN HÌNH):**
  - GPIO 12 = Camera D4 = TFT SCLK
  - GPIO 11 = Camera D0 = TFT MOSI
  - GPIO 10 = Camera D3 = TFT CS
  - GPIO 9  = Camera D1 = TFT DC
  - *Khi Camera chạy DVP bus, tín hiệu video tốc độ cao MHz trên GPIO 12, 11, 10, 9 sẽ bơm thẳng vào chân SPI của màn hình ST7735 khiến màn hình bị nhiễu loạn thanh ghi và trắng xóa (Normally White). Đồng thời, tải trở kháng của màn hình làm méo tín hiệu dữ liệu camera.*

### 3. Loa MAX98357A (I2S Channel 0 DAC)
- **Ánh xạ chân Hàng Dưới:**
  - `DIN = GPIO 1`
  - `BCLK = GPIO 2`
  - `LRC = GPIO 39`
  - `VIN = 5V` (lấy từ chân 5V ESP32), `SD = VIN`, `GAIN = NC`
- **Âm lượng:** Mặc định **30%** (`g_speaker_vol = 0.30f`). Chỉ mở max khi người dùng yêu cầu.
- **Truyền âm thanh giọng nói:** Handshake `READY:AUDIO` / `DONE:AUDIO` qua USB Serial, chia chunk 512 bytes với khoảng nghỉ 14ms (khớp nhịp I2S DMA, không bị rè/mất gói).

### 4. Micro INMP441 (I2S Channel 1 ADC)
- **Ánh xạ chân Hàng Dưới:**
  - `SCK = GPIO 40`
  - `WS = GPIO 41`
  - `SD = GPIO 42`
  - `VDD = 3.3V` (Tuyệt đối không cắm 5V), `L/R = GND` (Kênh Trái)
- **Trạng thái:** Đọc liên tục, xuất telemetry `>>>MIC_RMS:<rms>:<peak>` (RMS: 3000-17000, Peak: 12000-32500).

### 5. Cấu hình Nguồn & Bảo Vệ Brownout
- Thêm `WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);` trong `setup()` và ghi đè `extern "C" void esp_brownout_init(void) {}` để triệt tiêu hoàn toàn ngắt BOD khi dòng sụt áp trên cổng USB.

---

## 📱 L4: KẾT NỐI ỨNG DỤNG ANDROID NATIVE (APK)
- **Tập tin APK:** [SignCamAI-debug.apk](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/apk/SignCamAI-debug.apk) (~98MB).
- **Giao tiếp hai chiều:**
  - **Chiều ESP32 -> Điện thoại:** Truyền MJPEG Stream (`/stream.mjpg` hoặc `http://192.168.4.1/stream`) và âm thanh mic vào điện thoại để xử lý AI.
  - **Chiều Điện thoại -> ESP32:** Gửi kết quả dịch hiển thị lên màn hình (`/display?text=...` hoặc `DISP:<text>`) và gửi giọng nói ra loa (`/play_pcm` hoặc `AUDIO:<samples>`).

---

## 🔧 L5: FIRMWARE KNOWLEDGE — ĐÃ XÁC THỰC 100% (Cập nhật 2026-11-19)

> **Ảnh xác thực thực tế:** Màn hình hiển thị "SIGNCAM / AI IOT HAT V2.0 / Man ST7735: OK / Loa MAX98: OK / Mic INMP44: OK / AP: SignCam-AI / IP: 192.168.4.1"
> **Mic live log:** `>>>MIC_RMS:9617-13278:29184-32768` — Mic INMP441 đang đọc tín hiệu chính xác.

### Trình Tự Setup Bắt Buộc (KHÔNG ĐƯỢC ĐẢO THỨ TỰ):
```
1. WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0)  ← Phải là lệnh ĐẦU TIÊN trong setup()
2. initTftDisplay()       ← Màn hình PHẢI khởi tạo TRƯỚC camera
3. initSpeakerHardware()  ← I2S0: DIN=1, BCLK=2, LRC=39
4. initMicHardware()      ← I2S1: SCK=40, WS=41, SD=42
5. initCameraHardware()   ← Camera CUỐI CÙNG, sau khi TFT CS đã được set HIGH
6. WiFi.softAP(...)       ← Phát AP sau khi tất cả phần cứng sẵn sàng
7. startHttpWebServer()   ← HTTP port 80
8. g_ws_server.begin()    ← WebSocket port 81
```

### Firmware Anti-Trắng-Màn (Camera vs TFT Conflict Fix):
- Dùng **Software SPI 5-pin**: `Adafruit_ST7735 g_tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST)` — KHÔNG dùng Hardware FSPI
- Sau `initTftDisplay()` xong, `g_tft_ready = true` và CS=HIGH để lock màn hình
- Mỗi khi vẽ lên màn hình: `digitalWrite(TFT_CS, LOW)` → vẽ → `digitalWrite(TFT_CS, HIGH)`
- **TUYỆT ĐỐI không dùng Hardware SPI** khi camera DVP đang chạy (sẽ conflict GPIO 9-12)

### Lệnh Serial Hỗ Trợ (921600 baud, COM8):
| Lệnh | Mô tả |
|------|-------|
| `SNAP` / `CAPTURE` | Chụp 1 frame JPEG gửi qua USB |
| `PING` | Trả về `PONG:cam=1,heap=X,psram=Y` |
| `BEEP` | Phát tiếng bíp 1000Hz 300ms |
| `VOL:0.3` | Đặt âm lượng 30% |
| `VOL:MAX` | Mở âm lượng tối đa 100% |
| `GET_VOL` | Đọc âm lượng hiện tại |
| `ROT:3` | Xoay màn hình (0=Portrait, 1=Landscape, 2=Portrait180, 3=Landscape180) |
| `DISP:text` | Hiển thị text lên màn hình TFT |

### Cấu Hình Camera Dứt Khoát (KHÔNG ĐỔI):
```cpp
pixel_format = PIXFORMAT_RGB565     // KHÔNG dùng PIXFORMAT_JPEG (gây FB-OVF)
frame_size   = FRAMESIZE_QVGA       // 320x240
fb_count     = 2
fb_location  = CAMERA_FB_IN_PSRAM   // BẮT BUỘC (8MB PSRAM)
grab_mode    = CAMERA_GRAB_LATEST
xclk_freq_hz = 10000000             // 10MHz
// Nén: frame2jpg(fb, 80, out_buf, out_len) — Hardware JPEG, không bao giờ FB-OVF
```

### Brownout Fix (2 lớp bảo vệ):
```cpp
// Lớp 1: Ghi đè symbol hệ thống (trước setup())
extern "C" void esp_brownout_init(void) {}

// Lớp 2: Tắt register trực tiếp (đầu setup())
WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);
```

### File Firmware Chính Thức:
- **main.cpp:** [`firmware/src/main.cpp`](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/firmware/src/main.cpp) (924 dòng)
- **platformio.ini:** Có `-DBOARD_HAS_PSRAM`, `-DCONFIG_ESP_SYSTEM_BROWNOUT_INTR=0`, board `lolin_s3`
- **Nạp firmware:** PlatformIO env `esp32s3_cam`, COM8, 921600 baud

---

## ⛔ BẢO VỆ NGUYÊN VẸN (ANTI-DESTRUCTION CONTRACT)
1. Tuyệt đối không tự ý xóa, sửa hoặc làm thay đổi logic các module đã test pass nếu chưa có sự chỉ đạo cụ thể của Chủ nhiệm.
2. Không tắt `-DBOARD_HAS_PSRAM` trong `platformio.ini` vì sẽ làm hỏng Camera.
3. Không để Camera và Màn hình cùng chiếm dụng đồng thời 4 chân GPIO 12, 11, 10, 9. Mọi thay đổi phần cứng phải tra cứu [docs/HARDWARE_SIGNCAM.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/docs/HARDWARE_SIGNCAM.md).
4. Không comment/xóa `g_camera_ready = initCameraHardware()` để fix màn hình — phải dùng Software SPI + CS HIGH thay thế.
5. Không đảo thứ tự khởi tạo: TFT → Loa → Mic → Camera (đảo = màn hình trắng hoặc camera fail).
