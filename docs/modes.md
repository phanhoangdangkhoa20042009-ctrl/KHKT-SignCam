# 🎯 Chi Tiết 8 Chế Độ Người Dùng (SignCam Modes)

| Thuộc tính | 1. POV · Nói | 2. POV · Avatar | 3. Quan Sát (Observer) | 4. Trợ Thính | 5. Học Tập (Learn) | 6. Luyện Phát Âm (Speech Tutor) | 7. Trợ Năng Khiếm Thị (Blind) | 8. Cài Đặt (Settings) |
|---|---|---|---|---|---|---|---|---|
| **Mục đích** | Người câm nói ra loa | Người câm điếc bẩm sinh đọc chữ & xem Avatar | Người thường dịch người câm | Người nghe kém nghe rõ | Luyện phát âm & học ký hiệu | Luyện nói chuẩn âm, từ, câu tiếng Việt | Người khiếm thị đọc thủ ngữ qua âm thanh & rung | Tùy chỉnh hệ thống |
| **Đối tượng** | Câm (nghe bình thường) | Câm & Điếc bẩm sinh | Người đối diện bình thường | Khiếm thính mức độ nhẹ-vừa | Trẻ em & người mới bắt đầu | Người khiếm thính luyện nói | Người khiếm thị | Mọi người dùng |
| **Camera** | Sau điện thoại / Mũ POV | Sau điện thoại / Mũ POV | Trước máy tính / Nhìn thẳng | Không dùng camera | Trước (Selfie soi gương) | Không dùng camera | Sau điện thoại / Mũ POV | Không dùng camera |
| **Lật hình** | Không lật (scaleX 1) | Không lật (scaleX 1) | Lật gương cho tự nhiên | N/A | Lật gương (soi khẩu hình) | N/A | Không lật (scaleX 1) | N/A |
| **Vision AI** | HandLandmarker | HandLandmarker | Hand + PoseLandmarker | Không chạy | Hand + FaceLandmarker | Không chạy | HandLandmarker | Không chạy |
| **Micro** | Không dùng | Web Speech STT | Không dùng | Web Audio DSP | YIN Pitch Detector | Không dùng STT | Không dùng | Không dùng |
| **Đầu ra chính** | Loa (TTS Tiếng Việt) | Chữ to + Robot Avatar | Loa / Tai nghe + Chữ | Tai nghe Bluetooth | Điểm khớp khẩu hình & Hz | Điểm phát âm & hướng dẫn giọng nói | Audio Description + Rung Haptic | Cài đặt giao diện / thiết bị |
| **Kho mẫu** | `dataset_pov` | `dataset_pov` | `dataset_observer` | Không | `dataset_learn` | Không (`none`) | `dataset_pov` | Không (`none`) |
| **Chống nhiễu** | Ego-Filter (bỏ tay trên) | Ego-Filter | Bỏ tay < 6% khung hình | Noise Gate + Highpass | Lọc tạp âm môi trường | Không áp dụng (minConfidence 0) | Ego-Filter (bỏ tay trên) | Không áp dụng |

## Nguyên lý chống hiểu sai ý:
1. **Cách ly Dataset:** Mẫu thu thập trong góc nhìn thứ nhất (POV) không bao giờ được dùng để so khớp góc nhìn đối diện (Observer) và ngược lại.
2. **Bộ lọc Ego-Filter:** Trong góc nhìn POV, tay người đeo luôn vươn từ cạnh dưới khung hình lên. Bất kỳ bàn tay nào xuất hiện từ mép trên khung hình đều bị bỏ qua ngay lập tức để không dịch nhầm cử chỉ của người đối diện.
3. **Cửa kiểm soát Decision Gate:** Chỉ phát âm thanh khi độ tin cậy vượt ngưỡng và chênh lệch giữa nhãn đoán số 1 và số 2 (margin) lớn hơn 0.08, triệt tiêu việc nói nhầm giữa các cử chỉ gần giống nhau.
