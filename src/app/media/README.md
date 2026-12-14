# Phân hệ Mẹ: `src/app/media/` — Quyền Camera & Luồng Video

## Vai trò phân hệ Mẹ
Tập trung hóa luồng xin quyền Camera/Micro, tái sử dụng duy nhất 1 `MediaStream` khi chuyển giữa các tab dùng camera, gắn luồng tới đúng phần tử `<video>` đang hiển thị và dựng lớp phủ hướng dẫn khi thiếu quyền hoặc lỗi thiết bị.

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `cameraPermissionFlow.js` | Kiểm tra chế độ cần camera, tái sử dụng stream/ESP32 opt-in, xin quyền `getUserMedia` an toàn (không chặn định tuyến), đồng bộ `srcObject` và hiển thị banner cấp quyền/lỗi camera. |

## Đầu vào / Đầu ra
- **Đầu vào**: Instance `app` (`SignCamApp`), cấu hình `prevConfig`/`config` và tương tác bấm nút của người dùng.
- **Đầu ra**: Luồng video ổn định trên thẻ `<video>` tương ứng hoặc lớp phủ `.signcam-media-perm-overlay` / `cameraStandbyOverlay` dễ hiểu bằng tiếng Việt.
