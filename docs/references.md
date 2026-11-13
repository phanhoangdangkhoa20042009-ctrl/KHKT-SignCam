# 📚 Tài Liệu Tham Khảo & Tính Pháp Lý Bản Quyền (References & Licensing)

## 1. Các đề tài nghiên cứu tham chiếu
Dự án SignCam v2 được phát triển dựa trên việc khảo sát và học hỏi có chọn lọc các công trình nghiên cứu đi trước tại Việt Nam:

1. **Đề tài "Speak Your Mind" (SYM) - Trường Đại học Bách Khoa TP.HCM (HCMUT):**
   - *Ý tưởng:* Sử dụng camera gắn trên nón kết hợp nhận diện điểm mốc bàn tay qua MediaPipe và ứng dụng di động để chuyển đổi ngôn ngữ ký hiệu sang giọng nói và văn bản thời gian thực.
   - *Tính kế thừa:* Kế thừa giải pháp thiết kế mũ đội đầu công thái học (Ergonomics) và tích hợp góc nhìn thứ nhất (POV).

2. **Luận văn tốt nghiệp ĐH Bách Khoa: `thanhsang298/Viet-Nam-Sign-Language-Recognition-using-Hand-MediaPipe-framework-and-LSTM-model`:**
   - *Ý tưởng thuật toán:* Biểu diễn khung xương bàn tay kép (Relative coordinates theo cổ tay + Absolute coordinates trong không gian) và chuẩn hóa chuỗi thời gian thành cửa sổ **35 timesteps**.
   - *Từ vựng y tế:* Tham chiếu 10 nhãn ký hiệu phòng chống dịch và y tế thông dụng (Cách ly, Cảm ơn, Corona, Ho, Khẩu trang, Lây lan, Mọi người, Rửa tay, Sốt, Xà phòng).
   - *Ghi chú bản quyền:* Repo tham chiếu không có giấy phép mở (No License = All Rights Reserved). SignCam v2 **KHÔNG sao chép bất kỳ dòng mã nguồn nào hoặc file model.h5** của tác giả; toàn bộ thuật toán được viết mới 100% bằng JavaScript ES Modules hiện đại chạy trực tiếp trên GPU trình duyệt thông qua MediaPipe Tasks Vision và Dynamic Time Warping (DTW) kết hợp Decision Gate.

3. **Dự án `khooinguyeen/Sign-Language-Translator` (Look & Tell):**
   - Giấy phép mã nguồn: **Apache License 2.0** (Hợp pháp cho tái sử dụng và nghiên cứu khoa học).

4. **Từ điển Ngôn ngữ Ký hiệu Việt Nam (VSL):**
   - Tham chiếu bộ từ điển chuẩn do Viện Khoa học Giáo dục Việt Nam (VNIES) và Trung tâm Nghiên cứu Giáo dục Người Khiếm Thính (CED) ban hành.

5. **Nền tảng công nghệ cốt lõi:**
   - Google MediaPipe Tasks Vision (Apache-2.0 License).
   - Web Audio API & Web Speech Synthesis / Recognition (W3C Standard).
   - Web Bluetooth API & Nordic Semiconductor UART Service (NUS).
