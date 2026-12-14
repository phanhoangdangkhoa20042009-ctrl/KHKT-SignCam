# Phân hệ Mẹ: `src/blind/hud/` — Kết Xuất HUD Canvas 2D & Bộ Chuyển Đổi DOM Khiếm Thị

## Vai trò phân hệ Mẹ
Tách toàn bộ lớp trình bày (vẽ Canvas 2D và thao tác DOM) ra khỏi logic nghiệp vụ dẫn đường trong `BlindMobilityAssistant`, đồng thời hợp nhất duy nhất logic chuyển đổi chế độ xem (`camera` / `radar` / `split`).

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `radarHudRenderer.js` | Kết xuất màn hình Radar không gian 180° (`renderBlindRadarHud`) hỗ trợ giao diện sáng, tối và Ban đêm NoIR. |
| `trackingHudRenderer.js` | Kết xuất màn hình Camera Tracking 2D (`renderBlindTrackingHud`) gồm khung Reticle, nhãn tiếng Việt/cự ly/hướng đồng hồ và mũi tên dẫn tay lấy đồ. |
| `blindDomAdapter.js` | Quản lý thao tác DOM tập trung: `applyBlindViewMode` (đã khử trùng lặp `setViewMode`), `updateBlindDomWarning` và `updateBlindFinderDom`. |

## Đầu vào / Đầu ra
- **Đầu vào**: Phần tử `<canvas>` 2D, danh sách `radarObstacles` / `detections`, chế độ hiển thị và thông điệp trạng thái từ `BlindMobilityAssistant`.
- **Đầu ra**: Khung hình đồ họa HUD 2D và cập nhật trạng thái văn bản/layout trên các phần tử DOM khiếm thị (tự bảo vệ khi chạy trong môi trường không có `document`).
