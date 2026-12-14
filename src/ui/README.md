# Phân hệ Cha: `src/ui/` — Giao Diện Người Dùng, Bộ Điều Khiển Không Gian Làm Việc & Kết Xuất 2D

## Vai trò phân hệ Cha
Tập hợp toàn bộ lớp giao diện trình bày của SignCam: các Controller điều khiển từng không gian làm việc (Mode Workspace), các bộ kết xuất đồ họa 2D Canvas/SVG, bộ tra cứu từ điển VSL trực quan, điều khiển di động cho ESP32, hiệu ứng chúc mừng và các bộ giao diện CSS.

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `vocabExplorer.js` | Trung tâm tra cứu và trình diễn trực quan Kho từ điển VSL (`115+` câu & cử chỉ) ngay dưới thanh trạng thái camera. |
| `mobileControllerUI.js` | Giao diện điều khiển ESP32-S3 tối ưu cho điện thoại (trình duyệt di động & Android Capacitor APK). |
| [`controllers/`](./controllers/README.md) | **[MẸ]** 6 Controller không gian làm việc chuyên trách (`AvatarHeroController`, `BlindModeController`, `SettingsController`, `SpeechTutorController`, `StudioRecordingController`, `TutorModeController`) và `index.js`. |
| [`render/`](./render/README.md) | **[MẸ]** Các bộ kết xuất đồ họa 2D/SVG (`skeletonRenderer`, `signAvatar`, facade `realisticMouthRenderer`, `speechWaveformChart`, `pitchChart`, `velocityChart`, `airflowVisualizer`). |
| `effects/` | Hiệu ứng chúc mừng pháo hoa hạt giấy (`confettiCelebration.js`) cho bài học/gamification. |
| `styles/` | Bảng định kiểu CSS nền tảng (`index.css`, gộp từ `src/styles/`): biến thiết kế (Design Tokens), bề mặt, thanh điều hướng và quy tắc bố cục cơ sở. |
| `themes/` | Bộ định kiểu chủ đề giao diện (`brightTheme.css`, `responsive.css`, `skeuomorphicDoodleTheme.css`). |
