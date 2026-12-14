# Phân hệ Mẹ: `src/recognition/features/` — Trích Xuất Đặc Trưng 162 Chiều, Biến Đổi Góc Nhìn & Ngữ Pháp NMM

## Vai trò phân hệ Mẹ
Biến đổi 21 mốc bàn tay, khung xương cơ thể và 468/478 mốc khuôn mặt thành vector đặc trưng chuẩn hóa bất biến khoảng cách/góc nhìn (`162` chiều), đồng thời giải mã ngữ pháp phi thủ công (NMM) và động từ chuyển hướng 3D trong VSL.

## Các tệp Con
| Tệp Con | Vai trò đơn nhiệm |
|---|---|
| `geometry.js` | Các hàm hình học cốt lõi (`dist2D`, `dist3D`, góc khớp) dùng chung cho trích xuất đặc trưng và tay tĩnh. |
| `handFeatures.js` | Trích xuất biểu diễn kép của bàn tay: tọa độ tương đối theo cổ tay (`Landmark 0`) và góc gập ngón tay. |
| `wristCentricNormalizer.js` | Chuẩn hóa tọa độ bất biến kích thước & khoảng cách bằng cách tịnh tiến gốc cổ tay về `(0, 0, 0)` và chia theo tỷ lệ lòng bàn tay. |
| `povFeatures.js` | Trích xuất vector 162 chiều góc nhìn thứ nhất kèm bộ lọc `Ego-Filter` loại bỏ bàn tay người đối diện thò từ phía trên khung hình. |
| `observerFeatures.js` | Trích xuất vector 162 chiều góc nhìn thứ ba kết hợp tọa độ vai, khuỷu, cổ tay từ `PoseLandmarker` và 2 bàn tay. |
| `viewpointTransform.js` | Phép biến đổi hình học cứng **SO(3)** (`det = +1`, KHÔNG lật gương) chuyển đổi chuẩn xác giữa góc nhìn Observer và POV trên lược đồ 162 chiều. |
| `facialActionUnits.js` | Trích xuất 10 chỉ số FACS Action Units và 3 góc Euler đầu từ MediaPipe FaceMesh phục vụ biểu cảm VSL. |
| `nonManualGrammar.js` | Bộ giải mã cú pháp phi thủ công VSL (câu hỏi, phủ định, nhấn mạnh) từ biểu cảm mặt và chuyển động đầu. |
| `nonManualGrammarModel.js` | Mô hình phân loại nội tuyến cú pháp phi thủ thế (Zero-GC, chạy cục bộ). |
| `spatialLocusTracker.js` | Định vị không gian ký hiệu 3D và phân giải ngữ pháp động từ chuyển hướng trong VSL. |
