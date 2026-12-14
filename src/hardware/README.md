# Phân hệ Cha: `src/hardware/` — Giao Tiếp Phần Cứng Mũ SignCam ESP32-S3 & Quyền Thiết Bị

## Vai trò phân hệ Cha
Quản lý giao tiếp cục bộ giữa ứng dụng Web/Android và phần cứng mũ thông minh SignCam ESP32-S3 (qua WebSocket WiFi và Web Bluetooth BLE NUS), quản lý trạng thái quyền Camera/Micro đa nền tảng và bộ tự kiểm tra chẩn đoán thiết bị IoT.

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `protocol.js` | Định nghĩa giao thức và mã lệnh (`CmdType`) trao đổi gói tin giữa Web/Mobile và ESP32-S3. |
| `esp32Controller.js` | `ESP32Controller` (gộp từ `src/iot/`): kết nối WebSocket tới ESP32-S3, gửi lệnh điều khiển đèn/màn hình/âm thanh và nhận trạng thái phản hồi từ phần cứng. |
| `mediaPermissionManager.js` | Quản lý tập trung 5 trạng thái quyền Camera & Micro (`prompt`, `granted`, `denied`, `no-device`, `unsupported`) trên Desktop và Android WebView/PWA. |
| `iotTester.js` | Bộ chẩn đoán tự động các phân hệ phần cứng ESP32-S3 (WebSocket WiFi, BLE NUS, PWM IR LED, pin, I2S Audio). |
| `devices/deviceHub.js` | Trung tâm theo dõi trạng thái thiết bị ngoại vi và mức pin từ nguồn Powerbank USB-C. |
| `transports/wsTransport.js` | Lớp truyền tải WebSocket (`WebSocketTransport`) kết nối luồng ảnh và lệnh điều khiển ESP32-S3 qua WiFi SoftAP/LAN. |
| `transports/bleTransport.js` | Lớp truyền tải Web Bluetooth Nordic UART Service (`bleTransport`) điều khiển ESP32-S3 không dây tầm gần. |

## Tham chiếu phần cứng bắt buộc
- Mọi thay đổi liên quan đến chân GPIO, TFT ST7735, INMP441, MAX98357A hoặc nguồn điện đều **BẮT BUỘC** đối chiếu `docs/HARDWARE_SIGNCAM.md` và KHÔNG chỉnh sửa `firmware/` khi chưa có phê duyệt.
