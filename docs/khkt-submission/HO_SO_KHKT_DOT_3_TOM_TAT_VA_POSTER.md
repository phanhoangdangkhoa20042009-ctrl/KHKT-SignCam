### ĐỢT 3: TÓM TẮT & POSTER (PHỤ LỤC IIIb & VII - ẨN DANH TUYỆT ĐỐI)

[ĐIỀN VÀO: Phụ lục IIIb -> Báo cáo tóm tắt (BẮT BUỘC KHÔNG QUÁ 300 CHỮ)]
Tên dự án dự thi: Mũ thông minh AI SignCam Hat – Trợ lý đa giác quan cho người khuyết tật
Lĩnh vực dự thi: Hệ thống nhúng
Tóm tắt kết quả:
- Mục tiêu: Chế tạo mũ thông minh gắn Raspberry Pi 4 Model B và Camera OV5647 kết nối không dây với điện thoại và Web, hỗ trợ người khiếm thính giao tiếp ngôn ngữ ký hiệu Việt Nam (VSL) hai chiều và cảnh báo vật cản cho người khiếm thị.
- Phương pháp: Raspberry Pi 4 trên mũ truyền không dây video camera và âm thanh micro sang App SignCam trên điện thoại xử lý toàn bộ AI ngoại tuyến, rồi trả kết quả về loa và màn hình mini trên mũ. Hệ thống dùng thư viện MediaPipe nhận diện khớp bàn tay và vai, ONNX Runtime phân loại cử chỉ, Three.js dựng Robot 3D và nhận diện vật cản cho người mù. Phiên bản Web giúp mọi người mở trình duyệt đưa camera dịch trực tiếp không cần cài App, đồng thời học ký hiệu và luyện phát âm miễn phí mọi lúc.
- Kết quả: Đã kiểm thử tự động toàn bộ chức năng cốt lõi; Robot 3D minh họa 379 ký hiệu VSL mượt mà; nhận diện ngoại tuyến 11/20 nhóm đồ vật cho người mù; dữ liệu xử lý riêng tư tại chỗ. Đo thực địa: [Điền số liệu thực tế: ...].
- Kết luận: Giải pháp nhân văn, rảnh tay, riêng tư, sẵn sàng ứng dụng tại trường học, bệnh viện và gia đình.

---

[ĐIỀN VÀO: Phụ lục VII -> Poster điện tử đúng 04 trang (Ẩn danh tuyệt đối)]
Tên dự án dự thi: Mũ thông minh AI SignCam Hat – Trợ lý đa giác quan cho người khuyết tật
Lĩnh vực dự thi: Hệ thống nhúng

- **Trang 1: Mục tiêu & Phương pháp nghiên cứu**
  - **Vấn đề thực tiễn:** Người khiếm thính gặp rào cản giao tiếp tại trường học, bệnh viện; người khiếm thị dễ va chạm vật cản phía trước. Găng tay cảm biến vướng víu; ứng dụng đám mây phụ thuộc mạng và dễ lộ hình ảnh riêng tư.
  - **Câu hỏi nghiên cứu:** Làm thế nào chế tạo chiếc mũ thông minh gắn Raspberry Pi 4 kết nối không dây với App điện thoại xử lý AI tại chỗ và kèm nền tảng Web mở, giúp người khiếm thính cất tiếng nói và người khiếm thị đi lại an toàn?
  - **Hai trụ cột cốt lõi:**
    - *Dịch ngôn ngữ ký hiệu VSL hai chiều:* Mũ truyền không dây hình ảnh bàn tay, vai và giọng nói về App điện thoại xử lý tại chỗ bằng thư viện MediaPipe, ONNX Runtime → trả kết quả ra loa, màn hình chữ Việt trên mũ và Robot 3D (379 ký hiệu).
    - *Dẫn đường khiếm thị:* Camera phía trước nhận diện vật cản cục bộ trên điện thoại → cảnh báo giọng nói tiếng Việt và nhịp rung.
  - **Điểm mở rộng Web SignCam:** Bất kỳ ai cũng mở được trình duyệt mọi lúc để hướng camera dịch trực tiếp người ký hiệu mà không cần cài App, đồng thời học ngôn ngữ ký hiệu và luyện phát âm miễn phí.

- **Trang 2: Quá trình thực hiện**
  - **Phần cứng gắn trực tiếp trên mũ:** Gắn **Raspberry Pi 4 Model B (4GB)**, **Camera OV5647 (5MP góc rộng)**, màn hình mini **TFT ST7735**, micro **INMP441**, loa **MAX98357A** và nguồn cấp gọn gàng trên mũ.
  - **Kết nối không dây & Xử lý trên điện thoại:** Mũ chỉ thu – truyền không dây (Wi-Fi) video, âm thanh sang **App SignCam** trên điện thoại xử lý toàn bộ AI và nhận tín hiệu ngược lại phát loa, hiện chữ tiếng Việt có dấu.
  - **Phát triển AI & Ứng dụng:** Nhận diện khớp bàn tay và vai bằng MediaPipe; dựng Robot 3D 379 ký hiệu bằng Three.js; phát triển cảnh báo vật cản khiếm thị và bản Web mở cho cộng đồng.
  - **Hình minh họa Trang 2:** Sơ đồ phần cứng & kết nối không dây Theme Sáng + bản vẽ lắp ráp trên mũ + ảnh thật bo Raspberry Pi 4B và Camera OV5647.

- **Trang 3: Kết quả thực hiện**
  - **Kiểm chứng tổng thể:** Đã kiểm thử tự động toàn bộ chức năng trên App điện thoại, Web và kết nối không dây phần cứng.
  - **Kết quả chính nổi bật:**
    - **Robot 3D:** 379 ký hiệu VSL chuyển động mượt mà, không lỗi khớp.
    - **Dẫn đường khiếm thị:** Nhận diện ngoại tuyến 11/20 nhóm đồ vật sinh hoạt; thông báo trung thực các vật chưa hỗ trợ.
    - **Mũ không dây & Web mở:** Chạy đồng thời camera, màn hình chữ Việt có dấu, micro và loa trên mũ; bản Web cho phép dịch trực tiếp và học ký hiệu, luyện phát âm miễn phí mọi lúc.
  - **Số liệu đo thực địa:** `[Điền số liệu thực tế: ...]`.
  - **Hình minh họa Trang 3:** 2 ảnh chụp giao diện thực tế ẩn danh (Dịch ký hiệu VSL & Dẫn đường khiếm thị) + sơ đồ 21 điểm khớp bàn tay MediaPipe.

- **Trang 4: Ý nghĩa nhân văn, Kết luận & Hướng phát triển**
  - **Ý nghĩa nhân văn:** Trao lại tiếng nói rảnh tay cho người khiếm thính, thêm đôi mắt cảnh báo an toàn cho người khiếm thị và bảo vệ trọn vẹn quyền riêng tư nhờ xử lý tại chỗ.
  - **Kết luận:** Hoàn thiện hệ sinh thái gồm mũ không dây Raspberry Pi 4 + Camera OV5647, App điện thoại xử lý AI cục bộ và Web mở miễn phí cho cộng đồng.
  - **Hạn chế & Hướng phát triển:** Mở rộng thêm mẫu ký hiệu theo 3 miền Bắc – Trung – Nam, bổ sung nhóm đồ vật đặc thù Việt Nam cho người khiếm thị và tiếp tục đo đạc thực địa dài ngày.
  - **Tài liệu tham khảo:** WHO (2023–2025), Tổng cục Thống kê Việt Nam (2023), Google AI Edge MediaPipe, Raspberry Pi Ltd, Từ điển VSL QIPEDC.
