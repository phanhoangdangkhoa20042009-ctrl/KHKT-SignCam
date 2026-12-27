# Troubleshooting — KHKT-SignCam (Raspberry Pi 4 Model B + OV5647)

## Các Sự Cố Thường Gặp & Cách Khắc Phục

### 1. Không có tiếng phát ra (TTS / Loa trên mũ)
**Nguyên nhân:** Loa máy tính bị tắt tiếng hoặc thiết bị Raspberry Pi 4B chưa kết nối.
**Cách khắc phục:**
- Nhấn nút âm lượng trên thanh công cụ ứng dụng.
- Kiểm tra kết nối tới Raspberry Pi 4 Model B (`ws://192.168.4.1:81` hoặc `ws://signcam.local:81`).
- Trên Pi 4B, kiểm tra thiết bị âm thanh ALSA bằng lệnh `aplay -l` và xác nhận `dtoverlay=googlevoicehat-soundcard` đã bật.

### 2. Không nhận diện ký hiệu (MediaPipe) hoặc góc nhìn bị hẹp
**Nguyên nhân:** Tay sát mép khung hình, ánh sáng yếu, hoặc camera OV5647 đang chạy sai mode 16:9 crop.
**Cách khắc phục:**
- Đưa tay vào vùng trung tâm khung hình và đảm bảo đủ ánh sáng.
- Xác nhận `scripts/rpi4_edge/config.py` đang khóa mode sensor binning 4:3 **`640×480 @ 58.9fps`** (Full FoV 4:3) thay vì `1080p`.

### 3. Camera không mở trên trình duyệt
**Nguyên nhân:** Chưa cấp quyền camera trình duyệt hoặc truy cập trang HTTPS gọi luồng HTTP nội bộ (Mixed Content).
**Cách khắc phục:**
- Cấp quyền Camera/Micro trong trình duyệt rồi tải lại trang.
- Kết nối trực tiếp qua ứng dụng Android APK hoặc truy cập giao diện PWA phục vụ cục bộ từ Raspberry Pi 4B (`http://192.168.4.1` / `http://signcam.local`).

### 4. Không kết nối được Raspberry Pi 4 Model B (`SignCam-AI`)
**Nguyên nhân:** Điện thoại chưa vào đúng Hotspot `SignCam-AI`, dịch vụ `signcam-edge.service` chưa chạy hoặc sụt áp nguồn.
**Cách khắc phục:**
- Kiểm tra Wi-Fi `SignCam-AI` (IP tĩnh `192.168.4.1`), mở thử `http://192.168.4.1/status`.
- Chạy `sudo systemctl status signcam-edge.service` và `vcgencmd get_throttled` (phải bằng `0x0`, dùng nguồn chuẩn USB-C `5V/3A`).

### 5. Lỗi hiển thị màn hình phụ đề TFT ST7735 1.44"
**Nguyên nhân:** Chưa bật Hardware SPI0 hoặc nối nhầm chân DC/RST.
**Cách khắc phục:**
- Kiểm tra `/boot/firmware/config.txt` có `dtparam=spi=on` và hệ thống nhận `/dev/spidev0.0`.
- Đối chiếu đúng pinout 40-pin BCM: `SCLK=GPIO11`, `MOSI=GPIO10`, `CE0=GPIO8`, `DC=GPIO25`, `RST=GPIO27`, `VCC/BLK=3.3V`.

### 6. Build lỗi (Vite / WASM) hoặc Playwright test lỗi
- Chạy `node scripts/build/sync-spa-html.mjs --write` rồi `npm run build`.
- Kiểm tra thư mục `public/ort-wasm/` đã có đủ tệp WASM (`node scripts/build/copy-wasm.mjs`).
- Chạy `npm run dev` trước khi chạy E2E Playwright.
