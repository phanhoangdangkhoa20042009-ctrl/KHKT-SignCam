# 📡 BÁO CÁO NGHIÊN CỨU: KIẾN TRÚC TRUYỀN VIDEO QUA WI-FI ỔN ĐỊNH CHO SIGNCAM V2.0

> Ngày lập: 2026-11-20 | Bo mạch: ESP32-S3 N16R8 (16MB Flash, 8MB PSRAM) + Camera OV2640

## I. TỔNG QUAN VÀ TÍNH TOÁN BĂNG THÔNG
Khi SignCam hoạt động không dây qua Wi-Fi (gắn trên mũ di động), để đạt được độ phân giải cao và mượt mà mà không bị đứt kết nối, ta cần tính toán băng thông chính xác:

- Năng lực Wi-Fi 802.11n của ESP32-S3: 15 - 30 Mbps thực tế (~1,875 - 3,750 KB/s).
- SVGA (800x600) @ 25 FPS với JPEG Quality = 12: Kích thước frame ~28 KB.
  -> Lưu lượng mạng cần: 25 * 28 KB = 700 KB/s (~5.6 Mbps).
  -> Chỉ chiếm ~24% công suất Wi-Fi của ESP32-S3! Còn dư 76% băng thông dự phòng cho telemetry mic/loa và chống nhiễu sóng.

## II. 3 NGUYÊN TẮC GIỮ ĐỘ ỔN ĐỊNH 100%
1. **Phân tách 2 lõi CPU (Dual-Core Task Pinning)**:
   - Core 0: Chuyên trách Wi-Fi Stack và WebSocket/UDP Server.
   - Core 1: Chuyên trách Camera DMA, Loa MAX98357A, Mic INMP441 và Màn hình ST7735.
   - Tránh 100% hiện tượng tranh chấp CPU làm kích hoạt WDT Reset.
2. **Quản lý bộ nhớ Ring Buffer trong 8MB PSRAM**:
   - Sử dụng 2 frame buffer cố định trong PSRAM, Core 1 ghi xoay vòng.
   - Tuyệt đối không gọi malloc()/free() liên tục để chống phân mảnh RAM.
3. **Chống sụt áp RF (Brownout Protection)**:
   - Gắn tụ hóa 100uF - 220uF tại đường nguồn 5V/GND để bù dòng tức thời khi module RF phát sóng (300-500mA đỉnh).

## III. CÁC REPOSITORY THAM CHIẾU HÀNG ĐẦU
1. **Neumi/esp32_camera_webstream & engperini/Esp32-CamWebsocket**: Binary WebSocket P2P trực tiếp lên Canvas HTML5, độ trễ 80-120ms, dễ tích hợp nhất.
2. **RomanLut/hx-esp32-cam-fpv**: UDP streaming chuyên dụng cho drone FPV, độ trễ < 80ms, không bao giờ bị nghẽn do mạng.
3. **espressif/esp-webrtc-solution**: WebRTC chính hãng từ Espressif hỗ trợ Dynamic Bitrate Adaptation.
