# Phân hệ Cha: `src/iot/` — Bộ Điều Khiển Thiết Bị ESP32-S3 Qua WebSocket

## Vai trò phân hệ Cha
Cung cấp lớp điều khiển thiết bị mũ thông minh ESP32-S3 SignCam qua WebSocket cùng mạng WiFi cho cả trình duyệt web và ứng dụng Android (Capacitor).

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `esp32Controller.js` | `ESP32Controller`: kết nối WebSocket tới ESP32-S3, gửi lệnh điều khiển đèn/màn hình/âm thanh và nhận trạng thái phản hồi từ phần cứng. |

## Liên kết liên quan
- Giao thức lệnh & lớp transport chi tiết nằm ở [`src/hardware/`](../hardware/README.md); cầu nối USB Serial máy tính nằm ở [`scripts/esp32_bridge/`](../../scripts/esp32_bridge/README.md).
