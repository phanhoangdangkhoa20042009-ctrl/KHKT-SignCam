# Phân hệ Mẹ: `src/ui/controllers/` — Các Bộ Điều Khiển Không Gian Làm Việc Theo Chế Độ

## Vai trò phân hệ Mẹ
Mỗi tệp Con chịu trách nhiệm điều phối giao diện, sự kiện DOM và trạng thái hiển thị cho một không gian làm việc (Mode) cụ thể của SignCam, giữ cho bộ điều phối trung tâm (`src/main.js` & `src/app/`) gọn nhẹ.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `index.js` | Tệp barrel tái xuất toàn bộ các Controller giao diện. |
| `AvatarHeroController.js` | Điều khiển không gian làm việc Robot Avatar 3D (dịch văn bản/giọng nói sang thủ ngữ VSL và tra cứu từ vựng). |
| `BlindModeController.js` | Điều khiển không gian Dẫn đường Khiếm thị (Camera AI Tracking, Radar Sonar 180°, tìm đồ bằng giọng nói, rung Haptic, SOS). |
| `TutorModeController.js` | Điều khiển không gian Học Ký hiệu Thủ ngữ (Sign Tutor & VSL Quiz): lộ trình 3 bước, Avatar 3D mẫu, chấm điểm cử chỉ, xử lý an toàn nhúng YouTube & chống lỗi Error 153 (`DEAD_YOUTUBE_IDS`, `YOUTUBE_EMBED_ERROR_CODES`, `buildSafeYoutubeEmbedUrl`) với fallback ngoại tuyến. |
| `SpeechTutorController.js` | Điều khiển không gian Luyện Phát Âm cho người điếc/khiếm thính: giáo trình 29 chữ cái, khẩu hình 2D/3D, sóng âm Waveform, cao độ Pitch và chấm điểm phát âm. |
| `StudioRecordingController.js` | Điều khiển Phòng thu Ghi mẫu cử chỉ (Dataset Studio): thu landmark MediaPipe, chuẩn hóa `35×162` và tăng cường dữ liệu (Data Augmentation). |
| `SettingsController.js` | Quản lý Cài đặt chung (Theme, ngôn ngữ i18n, cỡ chữ, chọn giọng TTS `populateVoiceSelect`, liên kết phần cứng/APK). |
