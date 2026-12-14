# Phân hệ Mẹ: `src/app/lifecycle/` — Vòng Đời Chế Độ & Nạp Lười Phân Hệ

## Vai trò phân hệ Mẹ
Quản lý việc khởi tạo lười các mô-đun nặng (ONNX, Three.js Avatar, Hearing DSP, 4 Controller chuyên trách) và điều phối chuyển đổi/dọn dẹp giữa 8 chế độ hoạt động của SignCam.

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `lazySubsystemLoader.js` | Nạp động theo nhu cầu (`dynamic import`) và lưu cache promise cho ONNX engines, `ThreeAvatarRenderer`, `HearingDspEngine`, `AvatarHeroController`, `TutorModeController`, `SpeechTutorController` và bộ phân hệ Khiếm thị. |
| `modeOrchestrator.js` | Điều phối chuyển tab (`applyModeSwitch`), dọn dẹp tab cũ (`disposePreviousMode`), xử lý ẩn/hiện tab (`visibilitychange`), router, pipelines, STT, `VocabExplorer`, hiệu chỉnh cảm biến và chế độ thuận tay trái. |

## Đầu vào / Đầu ra
- **Đầu vào**: Instance `app` (`SignCamApp`), `modeId` và cấu hình chế độ trong `MODE_CONFIGS`.
- **Đầu ra**: Các thực thể phân hệ được khởi tạo đúng lúc, trạng thái DOM/workspace đồng bộ và tài nguyên chế độ cũ được giải phóng sạch sẽ.
