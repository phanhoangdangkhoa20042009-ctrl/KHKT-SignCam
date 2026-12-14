# Phân hệ Mẹ: `src/app/render/` — Quản Lý Bể WebGL & Bộ Vẽ 2D

## Vai trò phân hệ Mẹ
Đảm bảo kỷ luật tài nguyên GPU: tại mọi thời điểm chỉ tồn tại tối đa 1 WebGL context đang hoạt động trên toàn ứng dụng, đồng thời khởi tạo lười các bộ vẽ Canvas 2D theo từng chế độ.

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `webglPoolManager.js` | Quản lý vòng đời độc quyền của `heroAvatarRenderer`, `tutorAvatarRenderer`, `avatarRenderer` và `mouth3dRenderer` (gọi `WEBGL_lose_context` + thay mới canvas khi rời tab) cùng `ensure2DRenderersForMode`. |

## Đầu vào / Đầu ra
- **Đầu vào**: Instance `app` (`SignCamApp`), vai trò renderer (`'hero' | 'tutor' | 'main' | 'speech-mouth'`) và `modeId`.
- **Đầu ra**: Instance renderer WebGL/2D sẵn sàng hiển thị hoặc giải phóng sạch ngữ cảnh WebGL trước khi mở tab mới.
