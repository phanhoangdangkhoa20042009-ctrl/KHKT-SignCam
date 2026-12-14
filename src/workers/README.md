# Phân hệ Cha: `src/workers/` — Web Worker Kết Xuất Đồ Họa Ngoài Luồng Chính

## Vai trò phân hệ Cha
Tách biệt luồng vẽ đồ họa 60 FPS (Skeleton Canvas, Radar Sonar) khỏi Main UI Thread bằng giao thức `OffscreenCanvas` (Transferable Objects) để tránh nghẽn giao diện khi chạy suy luận AI.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `renderWorker.js` | Entrypoint Web Worker nhận `OffscreenCanvas` và dữ liệu khung xương/radar để kết xuất nền song song với Main Thread. |

## Ghi chú hiện trạng
- Hiện `renderWorker.js` đã có bài test tích hợp xác nhận giao thức truyền thông điệp; việc nối trực tiếp vào đường dẫn render mặc định trên mọi trình duyệt được quản lý theo khả năng hỗ trợ `OffscreenCanvas`.
