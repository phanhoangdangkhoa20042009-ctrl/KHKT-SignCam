# Phân hệ Cha: `src/infrastructure/` — Tầng Hạ Tầng Tích Hợp Gemini Opt-In & Bộ Đệm Mạng

## Vai trò phân hệ Cha
Đóng gói toàn bộ lớp giao tiếp với dịch vụ Gemini Multimodal ở chế độ **Opt-in** (mặc định tắt, chỉ kích hoạt khi người dùng chủ động bật tính năng hỗ trợ nâng cao), đi kèm cơ chế kiểm soát hạn mức, cache ngữ nghĩa và hàng đợi ngoại tuyến để đảm bảo trải nghiệm mượt và bảo vệ API key.

## Cấu trúc Cha → Mẹ → Con
| Tệp Con (`gemini/`) | Vai trò đơn nhiệm |
|---|---|
| `geminiConfig.js` | Cấu hình quản lý Gemini, chính sách Offline-Capable, timeout và số lần thử lại an toàn. |
| `geminiOrchestrator.js` | Bộ điều phối tác vụ đa phương thức trung tâm cho các truy vấn Gemini Opt-in. |
| `multimodalFusionCoordinator.js` | Điều phối hợp nhất đa tri giác giữa các luồng cảm biến on-device và tầng suy luận ngữ cảnh. |
| `semanticCache.js` | Bộ nhớ đệm ngữ nghĩa ngăn gọi API lặp lại cho cùng chuỗi cử chỉ hoặc câu hỏi, giảm độ trễ và tiết kiệm token. |
| `rateLimiter.js` | Bộ giới hạn tốc độ cửa sổ trượt (`Sliding Window Rate Limiter`) chống lỗi HTTP 429 Too Many Requests. |
| `persistentQueue.js` | Hàng đợi lưu bền vững khi mất kết nối mạng, tự động đồng bộ khi có Internet trở lại. |

## Quy tắc bảo mật KHKT
- Dữ liệu camera/micro/landmark mặc định **KHÔNG BAO GIỜ** đi qua thư mục này; chỉ gửi khi người dùng chủ động kích hoạt chế độ Opt-in.
