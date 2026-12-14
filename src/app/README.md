# Phân hệ Cha: `src/app/` — Vỏ Điều Phối Ứng Dụng SignCam Studio

## Vai trò phân hệ Cha
Tách toàn bộ lớp điều phối vòng đời ứng dụng khỏi tệp điểm vào `src/main.js` thành cấu trúc **Cha → Mẹ → Con** rõ ràng, giữ `src/main.js` gọn dưới 350 dòng và đảm bảo tương thích ngược 100% với giao diện công khai/nội bộ của `SignCamApp`.

## Điểm điều phối trung tâm
- `../main.js` (`SignCamApp`): Vỏ điều phối mỏng giữ trạng thái ứng dụng, đăng ký vòng đời 8 chế độ vào `TabLifecycleManager` và ủy quyền tác vụ cho 6 phân hệ Mẹ bên dưới.

## Cây phân hệ Mẹ → Con
| Phân hệ Mẹ | File Con | Vai trò chính |
|---|---|---|
| `lifecycle/` | `modeOrchestrator.js`, `lazySubsystemLoader.js` | Chuyển đổi 8 chế độ, dọn dẹp tab cũ, `visibilitychange`, nạp lười ONNX/Three/DSP/Controller. |
| `media/` | `cameraPermissionFlow.js` | Luồng xin quyền Camera & Micro, tái sử dụng 1 MediaStream ổn định, đồng bộ video & lớp phủ lỗi. |
| `render/` | `webglPoolManager.js` | Quản lý độc quyền tối đa 1 WebGL context toàn app (Hero/Tutor/Main/Mouth3D) và renderer 2D theo chế độ. |
| `loop/` | `inferenceLoopController.js` | Vòng lặp 60Hz RAF (`_loop`), khử trùng khung video `_lastVideoTime`, đo FPS, Quality Gate 3 và SignNet fallback. |
| `ui/` | `globalEventBinder.js`, `conversationHudService.js` | Gắn sự kiện DOM toàn cục, Toast, nhãn theo dõi tay, chip phản hồi nhanh, hội thoại, gợi ý từ và giọng đọc. |
| `blind/` | `geminiLiveBridge.js` | Cầu nối dừng phiên, phát lời nhắc và chụp khung hình JPEG <=640px cho Gemini Live Khiếm thị. |
