# Phân hệ Cha: `src/router/` — Bộ Định Tuyến URL Theo Chế Độ (History API Router)

## Vai trò phân hệ Cha
Ánh xạ từng chế độ (`UserMode`) sang một đường dẫn URL riêng biệt trên Web App, đảm bảo mỗi lần chuyển tuyến sẽ giải phóng (unmount) tài nguyên của chế độ cũ và hỗ trợ deep-link, reload cũng như nút Back/Forward của trình duyệt.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `routes.js` | Bảng định tuyến duy nhất ánh xạ giữa URL và `UserMode` (giữ trang Landing `/` nhẹ, không nạp camera/model). |
| `appRouter.js` | Cài đặt `AppRouter` dựa trên History API (`navigate(mode)`, `syncFromLocation()`, lắng nghe `popstate`). |
