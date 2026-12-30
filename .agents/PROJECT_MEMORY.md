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
- **Khóa Cứng Thiết Bị (Cập nhật 2026-12-29):** Trung tâm phần cứng hiện tại là **Raspberry Pi 4 Model B (4GB, Bookworm 64-bit) + Camera OV5647 + ST7735 SPI0 + INMP441/MAX98357A I2S** (đã bỏ ESP32-S3/OV2640). Luôn giữ Camera điện thoại / Webcam làm fallback khi chưa kết nối Pi 4B.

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
  - RPi 4B Standalone (`scripts/rpi4_edge/`): Hotspot `SignCam-AI`, IP `192.168.4.1`, mDNS `signcam.local`, HTTP `:80`, WebSocket `:81`, SQLite WAL (`data/rpi4_edge.sqlite3`).
  - Gemini Live Token Proxy (`scripts/gemini_proxy/`): `http://127.0.0.1:5000/`.
- **Bộ kiểm thử tự động (2026-12-14, nhánh `chore/repo-restructure-2026-12`):** Vitest (**137 test files, 1,154/1,154 tests PASS**) + pytest (**218 passed, 3 skipped**) + Playwright Mobile+A11y+E2E (**89/89 PASS**, desktop 1280×800 diffs `0.00–0.61%`) + TypeScript type-check gate (`npm run typecheck` — phủ **toàn bộ** `src/**/*.ts`, 0 lỗi).
- **Cấu trúc chuẩn hóa (2026-12-14):** Bản đồ chi tiết tại [`docs/architecture/DIRECTORY_MAP.md`](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/docs/architecture/DIRECTORY_MAP.md) & [`CHI_MUC_KIEN_TRUC.md`](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/CHI_MUC_KIEN_TRUC.md). Root `93 → 40` tệp; `src/` `25 → 23` thư mục cấp 1 (`src/iot/` → `src/hardware/`, `src/styles/` → `src/ui/styles/`); `scripts/{build,bench,esp32_bridge,hardware,ops,data}`; `tests/{unit/<domain>,integration,e2e,e2e_vsl_pipeline,fixtures}`; `docs/{architecture,hardware/camera-reference,khkt-submission,plans,poster}`; `archive/cleanup-2026-12/` cách ly `130` tệp (`26.98 MB`, hoàn tác qua `restore.ps1`); **19** tệp khổng lồ đã tách `<= 400L` (6 JS lõi, 6 UI JS, 4 CSS/39 partials, 3 Python ML, 0 circular imports); Q4 đồng bộ byte-for-byte `app.html` ↔ `spa.html` qua `scripts/build/sync-spa-html.mjs`.
- **Quality Gates Framework** (`src/recognition/evaluation/`): Gate 1 Signer-Independent · Gate 2 Loss/Overfitting · Gate 3 MediaPipe Quality Control · Gate 4 Robot 3D · `qualityGateRunner.ts` điều phối, dừng tuần tự tại gate fail đầu tiên.
- **MediaPipe Quality Control** (`src/vision/filters/`): `frameQualityChecker.ts` (edge proximity, cloth confusion, stability, missing frames) + `oneEuroFilter.ts` (lọc tay mềm + ngón nhanh). Quality Gate 3 CHẶN frame nhiễu khỏi pipeline nhận diện tại `src/main.js:_isFrameQualityBlocked()`.
- **Avatar live retargeting** (`src/avatar/landmarkAvatarMapper.js`): landmark MediaPipe 21 khớp → góc xoay avatar 3D; Robot Avatar (`pov-avatar`) bám theo tay thật khi không phát ký hiệu.

---

## ⚡ L3: BẢN ĐỒ NGOẠI VI PHẦN CỨNG THẬT & CƠ CHẾ HOẠT ĐỘNG (LỊCH SỬ ESP32 CŨ — ĐÃ NGỪNG DÙNG TỪ 2026-12-29)
> **Lưu ý:** Toàn bộ cấu hình Raspberry Pi 4 Model B (4GB) + OV5647 hiện hành xem tại [`docs/HARDWARE_SIGNCAM.md`](file:///c:/Users/Admin/.gemini/antigravity/scratch/KHKT-SignCam/docs/HARDWARE_SIGNCAM.md) và [`.agents/rules/03-rpi4-hardware-and-edge.md`](file:///c:/Users/Admin/.gemini/antigravity/scratch/KHKT-SignCam/.agents/rules/03-rpi4-hardware-and-edge.md). Mục L3/L5 bên dưới chỉ lưu lại làm hồ sơ lịch sử ESP32-S3 cũ.

Bo mạch cũ: **ESP32-S3-WROOM-1 CAM (N16R8 — 16MB Flash / 8MB Octal PSRAM OPI)**.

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

## 📱 L4: KẾT NỐI ỨNG DỤNG ANDROID NATIVE (APK) & BẢO MẬT WEBVIEW (Cập nhật 2026-12-14)
- **Tập tin APK:** `android/app/build/outputs/apk/debug/app-debug.apk` (`v2.9.1`, `111.19 MB`, Android Gradle lint 0 errors; bản release cũ `apk/SignCamAI-debug.apk` ~98 MB).
- **Giao tiếp hai chiều:**
  - **Chiều ESP32 -> Điện thoại:** Truyền MJPEG Stream (`/stream.mjpg` hoặc `http://192.168.4.1/stream`) và âm thanh mic vào điện thoại để xử lý AI.
  - **Chiều Điện thoại -> ESP32:** Gửi kết quả dịch hiển thị lên màn hình (`/display?text=...` hoặc `DISP:<text>`) và gửi giọng nói ra loa (`/play_pcm` hoặc `AUDIO:<samples>`).
- **Bảo mật WebView (Phase 1 — 2026-12-14):** Đã vá `H-03` (origin allowlist cho `onPermissionRequest`, bỏ nhánh catch-all cấp quyền lạ) và `M-11` (sửa hàng đợi `activePermissionRequest` + `allowBackup="false"`). Mục `H-02` (chuyển sang loopback relay `127.0.0.1` để tắt global cleartext HTTP/`MIXED_CONTENT_ALWAYS_ALLOW` mà không làm hỏng ESP32 SoftAP `192.168.4.1`) được ghi vào `BACKLOG.md` chờ thực hiện riêng.
- **Tài liệu & Script đồng hành:** `scripts/build/build-apk.{bat,sh}`, `docs/capacitor.md`.

---

## 🔧 L5: FIRMWARE KNOWLEDGE — BASELINE XÁC THỰC & TRẠNG THÁI V4 (Cập nhật 2026-12-14)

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

### Cơ Chế Coexistence Màn Hình ST7735 & Camera OV2640 Triệt Để (Cập Nhật 2026-12-14):
1. **Khóa 100% sơ đồ dây độc lập (xem `docs/HARDWARE_SIGNCAM.md`)**: Màn hình ST7735 (`SCLK=21`, `MOSI=47`, `CS=GND/-1`, `DC=38`, `RST=14`), Camera OV2640 (`D0..D7: 11,9,8,10,12,18,17,16`, `XCLK=15`, `PCLK=13`, `VSYNC=6`, `HREF=7`, `SIOD=4`, `SIOC=5`), Loa MAX98357A (`DIN=1`, `BCLK=2`, `LRC=39`), Mic INMP441 (`SCK=40`, `WS=41`, `SD=42`).
2. **Software SPI 5 tham số mặc định (`TFT_USE_HW_HSPI=0`) + tùy chọn `SPIClass(HSPI)` trên đúng chân `21/47` (`TFT_USE_HW_HSPI=1`)**: Không trùng bất kỳ chân DVP/PSRAM nào.
3. **Đa lõi an toàn (`FW_VERSION="2026-12-14-VSL-V4-TFTBOT"`)**: Core 0 chạy độc quyền `g_ws_server.loop()` (`wifi_ws_task`, stack 8192) nhận `WStype_BIN` copy vào PSRAM double-buffer (`2 × 25,088 B`); CHỈ Core 1 vẽ `g_tft.*` (vùng robot `Y=0..97`, phụ đề tiếng Việt có dấu `Y=99..127` khi `botmode=on`; giữ Size 3 khi `botmode=off`) và gửi ack `bot:ack:<frameId>` qua hàng đợi mutex về Core 0. *(Chưa nạp/đo trên thiết bị thật do không có COM8 trong phiên 2026-12-14; backup tại `firmware/backups/main_pre_tftbot_20261214.cpp`.)*
4. **Cắt giảm đỉnh sụt áp RF & CPU**: `setCpuFrequencyMhz(160);`, `WiFi.setTxPower(WIFI_POWER_2dBm);` giữ ray 3.3V ổn định.
5. **Ảnh kiểm chứng camera thực tế (baseline trước đó)**: [camera_solution2_test.jpg](file:///C:/Users/ADMIN/.gemini/antigravity/brain/2c34e347-febd-4acb-b11e-e834b7a66d80/camera_solution2_test.jpg) và [camera_after_display.jpg](file:///C:/Users/ADMIN/.gemini/antigravity/brain/2c34e347-febd-4acb-b11e-e834b7a66d80/camera_after_display.jpg) (13.3 KB).

### Brownout Fix (2 lớp bảo vệ):
```cpp
// Lớp 1: Ghi đè symbol hệ thống (trước setup())
extern "C" void esp_brownout_init(void) {}

// Lớp 2: Tắt register trực tiếp (đầu setup())
WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);
```

### File Firmware Chính Thức & Kế Hoạch Tách Module (Q3 Hoãn):
- **main.cpp:** [`firmware/src/main.cpp`](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/firmware/src/main.cpp) (`1,904L`, `FW_VERSION="2026-12-14-VSL-V4-TFTBOT"`, **Build PlatformIO PASS — VẪN ĐANG CHỜ TEST VẬT LÝ TRÊN COM8**; backup pre-V4 tại `firmware/backups/main_pre_tftbot_20261214.cpp`; known-good 4 thiết bị tại tag `firmware-working-20261119` / `firmware/backups/main_working_20261119_all4devices.cpp`).
- **platformio.ini:** Có `-DBOARD_HAS_PSRAM`, `-DCONFIG_ESP_SYSTEM_BROWNOUT_INTR=0`, board `lolin_s3`.
- **Nạp firmware:** PlatformIO env `esp32s3_cam`, COM8, 921600 baud (Build PASS 2026-12-14: RAM 20.8%, Flash 16.9%; **chưa nạp/đo trên mạch thật**).
- **Tách file firmware (Q3-Deferred):** Giữ nguyên chỉ đọc trong đợt tái cấu trúc 2026-12; bản thiết kế tách 7 mô-đun lưu tại [`reports/repo-audit/FIRMWARE_SPLIT_PLAN.md`](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/reports/repo-audit/FIRMWARE_SPLIT_PLAN.md) (chỉ thực hiện SAU khi xác nhận v4 chạy ổn định trên phần cứng COM8 thật).

---

## ⛔ BẢO VỆ NGUYÊN VẸN (ANTI-DESTRUCTION CONTRACT)
1. Tuyệt đối không tự ý xóa, sửa hoặc làm thay đổi logic các module đã test pass nếu chưa có sự chỉ đạo cụ thể của Chủ nhiệm.
2. Không tắt `-DBOARD_HAS_PSRAM` trong `platformio.ini` vì sẽ làm hỏng Camera.
3. Không để Camera và Màn hình cùng chiếm dụng đồng thời 4 chân GPIO 12, 11, 10, 9. Mọi thay đổi phần cứng phải tra cứu [docs/HARDWARE_SIGNCAM.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/docs/HARDWARE_SIGNCAM.md).
4. Không comment/xóa `g_camera_ready = initCameraHardware()` để fix màn hình — phải dùng Software SPI + CS HIGH thay thế.
5. Không đảo thứ tự khởi tạo: TFT → Loa → Mic → Camera (đảo = màn hình trắng hoặc camera fail).

---

## 🧠 L6: VẤN ĐỀ HIỆN TẠI & BACKLOG (Cập nhật 2026-12-14)

> **Baseline kiểm chứng tổng hợp (2026-12-14 — Repo Audit & Restructure `chore/repo-restructure-2026-12`):** `Vitest: 1,154/1,154 PASS (137 files)` · `TypeScript typecheck: 0 errors` · `Python pytest: 218 passed, 3 skipped` · `npm run build: PASS` · `Playwright E2E: 89/89 PASS (desktop 1280×800 diffs 0.00–0.61%)` · `PlatformIO: SUCCESS (RAM 20.8%, Flash 16.9% — v4 FW chờ test COM8 thật)` · `Android Gradle: lint 0 errors, APK 111.19 MB`.

### 🟢 VẤN ĐỀ ĐÃ HOÀN THÀNH & NÂNG CẤP CỐT LÕI (VERIFIED PASS)
| ID | Vấn đề / Hạng mục | Kết quả & Số liệu đã kiểm chứng | File/Module chính | Trạng thái |
|---|---|---|---|---|
| RR | **Repo Audit, Security Hardening & Modular Restructure (`chore/repo-restructure-2026-12`)** | Vá bảo mật Phase 1 (`C-01..C-04`, `H-01/H-03..H-07/H-12`, 21 tệp lỗi `++ b/`, XSS, bridge loopback+CORS/CSRF, UART sanitize, `DomRegistry` 12 duplicate keys); Root `93→40` tệp; cách ly 130 tệp (`26.98 MB`) vào `archive/cleanup-2026-12/`; Q1 hợp nhất `src/iot/`→`src/hardware/` & `src/styles/`→`src/ui/styles/` (`25→23` thư mục); Q4 đồng bộ `app.html`↔`spa.html`; tách **19** tệp khổng lồ `<= 400L` (6 JS lõi + 6 UI JS + 4 CSS/39 partials + 3 Python ML, 0 circular imports). **1,154/1,154 Vitest · 218 pytest · 89/89 Playwright PASS** | `docs/architecture/DIRECTORY_MAP.md`, `reports/repo-audit/`, `src/`, `scripts/`, `tests/`, `android/` | ✅ **HOÀN THÀNH (Local branch — chờ duyệt push/deploy)** |
| MOB | **Mobile-First UX/UI & WCAG 2.2 (9 trang × 7 viewport)** | 0 tràn ngang, 0 chồng lấn, 0 bị che, 0 nút `<44px`, 0 `blind<56px`, 0 chữ `<12px`, desktop diff `0.00–0.35%`; `!important` `1628→1208` (`index.html` `39→0`); focus trap + 151 icons `aria-hidden`; **89/89 Playwright PASS** | `index.html`, `app.html`, `spa.html`, `src/ui/themes/`, `src/ui/a11y/focusTrap.js` | ✅ **HOÀN THÀNH** |
| V4 | **VSL v4 Phases 0–6 (2-Chiều Câu + POV/Obs + 168 YT + Latency + TFT Bot + Android APK)** | Chiều B unintended `letter_*`: `75.42%→0.00%`, phủ `377/379`; Chiều A N=69 Obs `0%→49.28%`, POV45 `0%→47.83%`, Beam WER `73.7%→0.0%`; 168 YT nguồn thật (`vsl_youtube_sources.json`), `vsl_clean_templates.json`, SignNet v4 INT8 (POV45 `0%→41.03%` test); E8 `0/12→12/12`; Firmware `2026-12-14-VSL-V4-TFTBOT` + `TftAvatarStreamer` + `app-debug.apk` `111.19 MB` (0 lint errors). *(Chưa đo trực tiếp trên ESP32/Android thật)* | `reports/vsl-v4/FINAL.md`, `src/conversation/`, `src/recognition/`, `src/hardware/tftAvatarStreamer.js`, `firmware/src/main.cpp`, `android/` | ✅ **CODE & BUILD PASS (Chờ test thiết bị thật)** |
| W1 | Quy trình PRE-TASK PROTOCOL | Đã tích hợp Bước 0–3 bắt buộc vào `GEMINI.md` | `GEMINI.md`, `.agents/PROJECT_MEMORY.md` | ✅ **HOÀN THÀNH** |
| UX1 | UX/UI lag khi chuyển ứng dụng/tab | Trung tâm hóa vòng đời 8 mode qua `TabLifecycleManager` | `src/main.js`, `src/core/lifecycle/TabLifecycleManager.js` | ✅ **HOÀN THÀNH** |
| UX2 | Ô hướng dẫn ESP32-S3 camera dialog | Thêm nút dismiss lưu `localStorage` | `src/main.js` (`_showMixedContentNotice`) | ✅ **HOÀN THÀNH** |
| P1 | **Phase 1 — Zero-Leak Gemini Live Proxy** | Ephemeral token proxy (Cloudflare Worker + ESP32 bridge), BYOK session-only (chặn `AQ.`), `spa.html` ↔ `app.html` đồng bộ 100%; **0 leaked keys** (656 files + `dist/`); **24/24 pytest**, **105/105 Vitest** PASS | `proxy/cloudflare-worker/`, `scripts/esp32_bridge/`, `src/blind/gemini-live/`, `app.html`, `spa.html` | ✅ **HOÀN THÀNH** |
| P2 | **Phase 2 — Dual 3D VSL Pipeline + 379-Sign Motion Library + Gate 1–3** | 33/33 local videos trích xuất (`41,218` frames, `0` NaN); `vsl_robot_motion_library.json` (379 signs, 3,032 keyframes, 14,712 unit quaternions, 0 ROM violations); `lesson_templates.json` (379 templates `(20,11)`); ONNX FP32/INT8 100% argmax parity (`max_abs_diff=1.91e-6`, `cos=0.999877`). Gate 1 (36 multi-signer classes, signer/video disjoint): Test Top-1 `38.46%` / Top-5 `58.97%` / Val Top-1 `66.67%`. Gate 2 báo trung thực few-shot overfitting (`overfitting_detected: true`, 0 leakage). Gate 3: 395/395 local + 50/50 QIPEDC PASS. **134/134 pytest** (+3 skipped) & **203/203 Vitest** PASS | `src/khkt_signcam/`, `public/models/{vsl_robot_motion_library.json,lesson_templates.json,signnet_vsl_*.onnx,signnet_vsl_manifest.json}`, `models/model_registry.json` | ✅ **HOÀN THÀNH** |
| R1 / P3 | **Phase 3 — Robot Avatar 3D Quaternion SLERP + 153-Pose Gate 4 + 100% Coverage** | Đã sửa triệt để lỗi đóng băng hero avatar trên `/app/robot-avatar`, xoay đúng lòng bàn tay hướng `+Z`, 0 cắt khớp cổ tay, ghép câu đa token mượt. **Gate 4:** `poses=153 samples=612 nan=0 elbowZ=0 wristX=0 wristZ=0 palmN=0 elbowFlex=0 clips=0`, 20 core signs `nearIdentical=0`. **96/96 Vitest** PASS + kiểm chứng trực quan DevTools PASS cả 5 ký hiệu chuẩn & chuỗi câu (0 console/page/network errors) | `src/avatar/{motion,poses,rig,scene}/`, `src/avatar/threeAvatarRenderer.js`, `src/ui/controllers/AvatarHeroController.js` | ✅ **HOÀN THÀNH & ĐÃ NÂNG CẤP** |
| V1 | **Đồng bộ video bài giảng VSL (`lesson_chao` + 24/24 core videos)** | Đã sửa embed YouTube sai của `lesson_chao` ("Xin chào" chuẩn Trung tâm đào tạo NNKH Hà Nội, hết nhầm "Xin lỗi / Sorry") và đồng bộ toàn vẹn 24/24 video bài giảng cốt lõi (`curriculumVideoIntegrity.test.js` 5/5 PASS + kiểm chứng trực tiếp `/app/hoc-ky-hieu` 0 lỗi) | `src/data/curriculum/vslCorpusLessons.js`, `tests/curriculumVideoIntegrity.test.js` | ✅ **HOÀN THÀNH & ĐÃ ĐỒNG BỘ** |
| P4 | **Phase 4 — Hybrid Continuous Gesture Evaluator (0–100%)** | Ma trận hiệu chuẩn: Exact `98–100%`, Noise ±5–8% `99–100%`, Left-hand/Scale/Tilt Invariance `98–100%`, Single-Error `79–82%` kèm gợi ý tiếng Việt cụ thể, Wrong/Static `10–44%` bị chặn, phủ **222/222 entries** (`0` fallthrough). **58/58 Vitest** PASS | `src/speechTutor/gestureEvaluator.js`, `tests/gestureEvaluatorCalibration.test.js` | ✅ **HOÀN THÀNH** |
| RPI4-DB | **RPi4B (4GB) + OV5647 Full-Stack SQLite/IndexedDB & 24/24 Web Lecture VSL Training (2026-12-27)** | Backend SQLite WAL (`scripts/rpi4_edge/database.py` + REST/WS `:80/:81` `/api/signs/sync`, `/api/lessons`, `/api/device/config`, `/signcam_id`) đồng bộ 2 chiều với Frontend IndexedDB (`src/data/edgeDatabaseClient.js`, `DatasetStore`, `Rpi4EdgeController`, `MobileControllerUI`); trích xuất thêm 16 video bài giảng YouTube (`16.679` frames MediaPipe 3D), phủ **24/24 (100%)** mẫu bài giảng cốt lõi Web trong `lesson_templates.json` (`384` mẫu) & `vsl_clean_templates.json` (`122` mẫu Observer+POV45, `3.48 MB`, 0 leakage). **1.166/1.166 Vitest (140 files) · 228 pytest · Typecheck 0 lỗi · Build PASS** | `scripts/rpi4_edge/`, `src/data/edgeDatabaseClient.js`, `src/hardware/rpi4Controller.js`, `scripts/extract_landmarks_from_videos.py`, `public/models/` | ✅ **HOÀN THÀNH & BACKUP GITHUB** |

### 🟡 VẤN ĐỀ CHỜ NÂNG CẤP & BACKLOG NGOÀI PHẠM VI (Chi tiết tại `BACKLOG.md`)
| ID | Vấn đề | Root Cause / Ghi chú | Trạng thái |
|----|--------|----------------------|------------|
| R2 | Dịch ký hiệu khi tay im lặng (trạng thái tĩnh / fingerspelling) | Pipeline DTW phụ thuộc vận tốc; cần bổ sung mode pose-only riêng | ⏳ CHỜ NÂNG CẤP |
| B1 | Deploy Cloudflare Worker proxy cho `suachuadanhda-bnh.web.app` | Cần user nạp key AI Studio đã rotate qua `wrangler secret put GEMINI_API_KEY` + set `VITE_GEMINI_TOKEN_PROXY_URL` | ⏳ BACKLOG |
| B2 | Thu thập ≥3 người ký độc lập / lớp cho nhóm `vid33` | Giảm khoảng cách few-shot overfitting ở Gate 2 (hiện train có 1 signer/class) | ⏳ BACKLOG |
| B3 | Dọn dẹp `realVslTemplates.js` (17MB) & repo pack 245MB | Nối 161 VOYA DBA centroids vào `DatasetStore` hoặc gỡ file thừa + dọn Git LFS | ⏳ BACKLOG |
| B4 | Đồng bộ token `VslQuizEngine` (`'chao'`, `'cuu'`, `'kham_benh'`) với `activeLesson.signKey` | Phát hiện khi audit curriculum/quiz; ghi backlog giữ nguyên Scope Lock | ⏳ BACKLOG |
| B5 | Tinh chỉnh nhẹ `yeu_thuong` (ILY) & test phần cứng thật ESP32 COM8 + Android ADB | Nạp/đo v4 FW `2026-12-14-VSL-V4-TFTBOT` trên COM8 thật & APK `v2.9.1` trên máy Android thật | ⏳ CHỜ THIẾT BỊ VẬT LÝ |
| B8–B14 | **7 hạng mục chờ quyết định sau Repo Audit 2026-12** | Xóa vĩnh viễn `archive/cleanup-2026-12/` (26.98 MB); tách firmware theo `FIRMWARE_SPLIT_PLAN.md` sau test COM8; Q5 ORT WASM dedup (`86.94–100.93 MB`); dọn npm thừa (`@wokwi/elements`, `kalidokit`); dọn model thừa (`base.glb`, `base.vrm`, `signnet2_fp32`); Android `H-02` loopback relay; sửa pre-existing prod CSS chunk order flip (`RT-CSS-04`) | ⏳ CHỜ QUYẾT ĐỊNH CHỦ DỰ ÁN |

---

## 📋 BACKLOG CHI TIẾT
Xem file `BACKLOG.md` tại root dự án cho danh sách đầy đủ, tiêu chí nghiệm thu, và trạng thái cập nhật.
