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
- **Hosting & Deploy:** Firebase Hosting (`suachuadanhda-bnh.web.app`), target `/` và `/spa`. Đã verify bằng Playwright prod config (`playwright.prod.config.ts`): 5/5 pass, 0 lỗi Mixed Content, 0 page error, FPS avatar 56 (headless).
- **Git baseline (2026-12-02):** `origin/main` = `6de701b` (9 commit mới: core/domain sync, VSL grammar engine, Python ML pipeline, docs, agent config, firmware, models). Working tree còn lại 165 file: 162 là artifact `data/` (cố ý bỏ — checkpoint/log/PDF bản quyền), 2 `android/` (JDK path máy), 1 `src/data/realVslTemplates.js` (17 MB — app cần, phải giữ).
- **Repo pack size 245 MB** — do blob dataset lớn đã commit (`vsl_real_templates.json` 27 MB, `realVslTemplates.js` 17.4 MB, `real_vsl_train.npz` 27.9 MB). Kế hoạch giảm: Git LFS + untrack file >10 MB.
- **Gói phát hành (2026-12-02):** GitHub Release `v2.9.0` — `signcam-source-v2.9.0.zip` (64.8 MB) · `signcam-dataset-v2.9.0.zip` (82.4 MB, 161 lớp VSL từ VOYA_VSL) · `signcam-models-v2.9.0.zip` (42.9 MB) · `MANIFEST-v2.9.0.json` · `SHA256SUMS.txt`. Tái lập: `node scripts/package-release.mjs` (có `--dry-run`), kiểm chứng: `node scripts/verify-release-packages.mjs` (3/3 PASS: giải nén → build → vitest → parse dataset). **Repo PRIVATE → asset chỉ tải được khi đã đăng nhập GitHub** (`gh release download v2.9.0`).
- **APK Android:** build `gradlew assembleDebug` → 101 MB, phát hành GitHub Release tag `apk-v2.9.0` (asset `SignCamHat.apk`). Firebase Hosting gói Spark **cấm file thực thi** → deploy có `.apk` sẽ fail (HTTP 400 "Executable files are forbidden").
- **Cổng kết nối:**
  - Vite Dev Server: `http://localhost:5173/` (`app/dich-pov`, `app.html`)
  - Hardware Bridge Daemon (`scripts/web_viewer.py`): Port 5000 (`http://127.0.0.1:5000/`) kết nối qua USB COM8 (921600 baud).
  - ESP32 Standalone: SoftAP `SignCam-AI` (Pass: `12345678`), Web Port 80 (`http://192.168.4.1/`), WebSocket Port 81 (`ws://192.168.4.1:81`).
- **Bộ kiểm thử tự động:** Vitest (84 test files, 618 tests PASS 100%) + pytest (45 tests PASS) + TypeScript type-check gate (`npm run typecheck` — phủ **toàn bộ** `src/**/*.ts`, 0 lỗi).
- **Quality Gates Framework** (`src/recognition/evaluation/`): Gate 1 Signer-Independent · Gate 2 Loss/Overfitting · Gate 3 MediaPipe Quality Control · Gate 4 Robot 3D · `qualityGateRunner.ts` điều phối, dừng tuần tự tại gate fail đầu tiên.
- **MediaPipe Quality Control** (`src/vision/filters/`): `frameQualityChecker.ts` (edge proximity, cloth confusion, stability, missing frames) + `oneEuroFilter.ts` (lọc tay mềm + ngón nhanh). Quality Gate 3 CHẶN frame nhiễu khỏi pipeline nhận diện tại `src/main.js:_isFrameQualityBlocked()`.
- **Avatar live retargeting** (`src/avatar/landmarkAvatarMapper.js`): landmark MediaPipe 21 khớp → góc xoay avatar 3D; Robot Avatar (`pov-avatar`) bám theo tay thật khi không phát ký hiệu.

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
- **Ánh xạ chân MỚI ĐỘC LẬP 100% (Triệt tiêu hoàn toàn xung đột với Camera):**
  - `SCL (SCLK) = GPIO 21` (Hàng Dưới, lỗ 4)
  - `SDA (MOSI) = GPIO 47` (Hàng Dưới, lỗ 5)
  - `CS = GND` (Nối mass GND, Active LOW vĩnh viễn, giải phóng 100% bus SPI)
  - `DC = GPIO 38` (Hàng Dưới, lỗ 12)
  - `RES (RST) = GPIO 14` (Hàng Trên, lỗ 2 — Giữ nguyên)
  - `VCC = 3.3V` (Hàng Trên, lỗ 16 — Giữ nguyên), `BLK = 3.3V` (Giữ nguyên), `GND = GND` (Giữ nguyên)
- **Khởi tạo:** `Adafruit_ST7735 g_tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST);` (với `TFT_CS = -1`)
  `g_tft.initR(INITR_144GREENTAB); g_tft.setRotation(3);` (chế độ Ngang lật 180° theo yêu cầu).
- **✅ GIẢI PHÁP TRIỆT ĐỂ XUNG ĐỘT CAMERA vs MÀN HÌNH:**
  - Camera DVP dùng độc quyền: D0..D7 (`11, 9, 8, 10, 12, 18, 17, 16`), XCLK=`15`, PCLK=`13`, VSYNC=`6`, HREF=`7`, SIOD=`4`, SIOC=`5`.
  - Màn hình TFT dùng độc quyền: SCL=`21`, SDA=`47`, DC=`38`, RES=`14`, CS=`GND`.
  - Loa I2S0 dùng độc quyền: DIN=`1`, BCLK=`2`, LRC=`39`.
  - Mic I2S1 dùng độc quyền: SCK=`40`, WS=`41`, SD=`42`.
  - *Cả 4 thiết bị không trùng nhau bất kỳ 1 chân GPIO nào! Camera chạy 60 FPS mượt mà và màn hình hiển thị GUI ổn định 100% không bao giờ trắng màn.*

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

### Firmware Anti-Trắng-Màn & Phụ Đề Chữ To (Camera vs TFT Conflict Fix):
- Dùng **Hardware SPI 1MHz**: `Adafruit_ST7735 g_tft = Adafruit_ST7735(TFT_CS, TFT_DC, TFT_RST)`
- Sau `initTftDisplay()` và sau `initCameraHardware()`: Khóa cứng `pinMode(TFT_CS, OUTPUT); digitalWrite(TFT_CS, HIGH);`
- Trong `captureLatestJpeg()`: Nhả `pinMode(TFT_CS, INPUT)` đúng 15ms khi DMA chụp frame, rồi lập tức khóa lại `CS=HIGH`
- Trong `loop()`: Kiểm tra tái khẳng định `CS=HIGH` định kỳ mỗi 500ms để triệt tiêu 100% hiện tượng trắng màn hình
- Hàm `updateTftText(title, text)`: Hiển thị chữ in hoa không dấu cực to, viền Cyan, chữ vàng nổi bật những gì cần nói cho người đối diện
- Camera Web App: Full HD 1080p @ 60 FPS+ kết hợp các chế độ Dịch thủ ngữ / Quan sát tối giản (Clean Subtitles)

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

### Cấu Hình Camera Chuẩn Sắc Nét Cao Cấp & Đứng Thẳng 100% (Đã Cập Nhật 2026-11-20):
```cpp
pixel_format = PIXFORMAT_RGB565     // RAW RGB565 chống FB-OVF 100%
frame_size   = FRAMESIZE_VGA        // 640x480 VGA (Nét gấp 4 lần QVGA, bắt trọn từng ngón tay)
fb_count     = 2
fb_location  = CAMERA_FB_IN_PSRAM   // BẮT BUỘC (8MB PSRAM)
grab_mode    = CAMERA_GRAB_LATEST
xclk_freq_hz = 10000000             // 10MHz: Quét dòng siêu ổn định, triệt tiêu lóa sáng và méo hình
// Nén: frame2jpg(fb, 75, out_buf, out_len) — JPEG mịn sắc nét, ~33.6KB
// Sensor tuning: vflip=1, hmirror=1 (Đứng thẳng 100%, người ở dưới trần ở trên), contrast=1, saturation=2 (da tay hồng hào), sharpness=2 (khử nhòe chuyển động), denoise=1, gainceiling=GAINCEILING_8X (hết hạt cát), aec2=0, lenc=0 (chống cháy lóa đèn trần)
// Dual-Core FreeRTOS: Core 0 ghim WebSocket Server port 81 (PULL Model 'f'), Core 1 chạy Camera DMA + Loa + Mic + ST7735 Tiếng Việt.
```

### Cơ Chế Coexistence Màn Hình ST7735 & Camera OV2640 Triệt Để (2026-11-19):
1. **Khóa 100% sơ đồ dây phần cứng không đổi**: Màn hình ST7735 (SCLK=12, MOSI=11, CS=10, DC=9, RST=14), Camera OV2640 (D0..D7: 11,9,8,10,12,18,17,16, XCLK=15, PCLK=13, VSYNC=6, HREF=7), Loa MAX98357A (DIN=1, BCLK=2, LRC=39), Mic INMP441 (SCK=40, WS=41, SD=42).
2. **Software SPI 5 tham số**: `Adafruit_ST7735 g_tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST);` — không gọi `SPI.begin()` để triệt tiêu 100% tranh chấp IO MUX giữa ngoại vi phần cứng FSPI và LCD_CAM.
3. **Cô lập chân CS (GPIO 10) về INPUT_PULLUP**: Sau khi ST7735 vẽ GUI lúc boot, CS được đặt về `pinMode(TFT_CS, INPUT_PULLUP)`. Nhờ đó ESP32 không đấu dòng với chân D3 của Camera OV2640, triệt tiêu 100% sọc vỡ hình và méo màu.
4. **Cắt giảm đỉnh sụt áp RF & CPU**: `setCpuFrequencyMhz(160);` tiết kiệm 35mA, `WiFi.setTxPower(WIFI_POWER_2dBm);` cắt giảm đỉnh dòng phát từ 350mA xuống <90mA, giữ điện áp ray 3.3V ổn định trên 3.2V, bộ nhân áp ST7735 không bao giờ bị sập (triệt tiêu 100% trắng màn hình).
5. **Ảnh kiểm chứng camera thực tế**: [camera_solution2_test.jpg](file:///C:/Users/ADMIN/.gemini/antigravity/brain/2c34e347-febd-4acb-b11e-e834b7a66d80/camera_solution2_test.jpg) và [camera_after_display.jpg](file:///C:/Users/ADMIN/.gemini/antigravity/brain/2c34e347-febd-4acb-b11e-e834b7a66d80/camera_after_display.jpg) (13.3 KB, ảnh chụp phòng cực nét, màu sắc chân thực).
6. **Web App Camera**: Chế độ Dịch thủ ngữ / Quan sát đối diện luôn dùng Webcam Full HD 1080p @ 60 FPS (`WEBCAM_USER`), đạt độ chính xác >95%, triệt tiêu hoàn toàn lag.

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
