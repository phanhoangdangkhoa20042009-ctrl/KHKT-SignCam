# Phân hệ Mẹ: `src/app/ui/` — Gắn Sự Kiện Toàn Cục & HUD Hội Thoại

## Vai trò phân hệ Mẹ
Tách lớp gắn sự kiện DOM toàn cục và dịch vụ hiển thị HUD/hội thoại ra khỏi vỏ điều phối `src/main.js`, giúp mã nguồn giao diện gọn gàng, dễ bảo trì và tránh trùng lặp hàm chọn giọng nói.

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `globalEventBinder.js` | Gắn toàn bộ sự kiện nút bấm, thanh trượt, hộp thoại và phím tắt bàn phím được chia thành 10 nhóm chuyên biệt. |
| `conversationHudService.js` | Quản lý Toast, nhãn theo dõi bàn tay theo thời gian thực, chip phản hồi nhanh tùy chỉnh, danh sách hội thoại an toàn XSS, gợi ý từ tiếp theo, cảnh báo âm thanh và chọn giọng nói (ủy quyền sạch về `SettingsController`). |

## Đầu vào / Đầu ra
- **Đầu vào**: Instance `app` (`SignCamApp`) với bảng ánh xạ DOM `app.dom` và các sự kiện tương tác của người dùng.
- **Đầu ra**: Các trình lắng nghe sự kiện hoạt động đồng bộ và giao diện HUD/hội thoại cập nhật theo thời gian thực.
