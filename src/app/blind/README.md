# Phân hệ Mẹ: `src/app/blind/` — Cầu Nối Gemini Live Khiếm Thị

## Vai trò phân hệ Mẹ
Cô lập các thao tác cầu nối cấp ứng dụng giữa chế độ Khiếm thị (Opt-in Gemini Live Object Finder) với hàng đợi phát giọng nói và nguồn khung hình camera/ESP32.

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `geminiLiveBridge.js` | Dừng phiên Gemini Live an toàn khi rời tab (`stopIfActive`), phát lời nhắc qua `blindSpeechQueue`/`tts` (`speak`) và trích xuất ảnh JPEG kích thước tối đa 640px (`captureFrame`). |

## Đầu vào / Đầu ra
- **Đầu vào**: Instance `app` (`SignCamApp`) chứa `geminiLiveFinder`, `blindSpeechQueue`, `tts`, `cameraMgr` và `dom`.
- **Đầu ra**: Trạng thái dừng sạch, Promise chờ phát xong lời nhắc và chuỗi data URL JPEG nén để gửi khi người dùng chủ động kích hoạt Gemini Live.
