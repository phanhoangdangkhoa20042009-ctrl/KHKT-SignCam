# Phân hệ Cha: `src/camera/` — Quản Lý Đa Nguồn Camera & Hướng Lật Gương

## Vai trò phân hệ Cha
Trừu tượng hóa toàn bộ nguồn video đầu vào (Webcam laptop, camera trước/sau điện thoại, luồng ESP32-S3 USB/WebSocket) và xử lý đúng chiều lật gương (Mirrored / Un-mirrored) tương ứng từng chế độ POV hoặc Observer.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `cameraManager.js` | `CameraManager` & `CameraSourceType`: chọn thiết bị, cấu hình ràng buộc độ phân giải/FPS tối ưu độ trễ, lật gương cho camera selfie và tắt lật gương cho camera sau/POV mũ để giữ đúng tay trái–tay phải. |

## Lưu ý bảo trì
- Dữ liệu video chỉ xử lý cục bộ trên thiết bị; ngoại lệ duy nhất là chế độ *Tìm Đồ Thông Minh (Gemini Live)* khi người dùng chủ động bật (Opt-in).
- `scripts/benchmark-3tier-latency.mjs` kiểm tra trực tiếp cấu hình `CameraManager` ở Tầng 2.
