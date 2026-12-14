# Mẹ: `src/avatar/scene/` — Thiết lập Sân khấu 3D (Three.js Scene & WebGL)

## Vai trò
Quản lý toàn bộ lớp hạ tầng dựng hình Three.js WebGL cho Avatar 3D: khởi tạo `Scene`, cấu hình `PerspectiveCamera` theo tỷ lệ khung hình giải phẫu Humanoid (10–18% khoảng thoáng đỉnh đầu), hệ thống ánh sáng chân dung 3 điểm (Key / Fill / Rim), phát hiện software renderer (SwiftShader/llvmpipe) để giới hạn `pixelRatio`, cùng các thao tác resize, render đơn khung và giải phóng GPU.

## Danh sách file Con
| File | Chức năng duy nhất |
|---|---|
| `threeSceneSetup.js` | Khởi tạo scene/camera/renderer/lighting, `detectSoftwareRenderer`, `resizeThreeViewport`, `renderThreeFrame`, `disposeThreeRenderer` |

## Luồng dữ liệu
- **Đầu vào:** `HTMLCanvasElement` và kích thước `(w, h)` từ `ThreeAvatarRenderer`.
- **Đầu ra:** `{ scene, camera, renderer }` được gắn vào facade `src/avatar/threeAvatarRenderer.js`.
- **Ai gọi:** `src/avatar/threeAvatarRenderer.js`.
