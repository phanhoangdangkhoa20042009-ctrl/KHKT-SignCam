# HỒ SƠ DỰ THI NGHIÊN CỨU KHOA HỌC, KỸ THUẬT — ĐỢT 1

- **Tên dự án dự thi:** Mũ thông minh AI SignCam Hat – Trợ lý đa giác quan cho người khuyết tật
- **Lĩnh vực dự thi:** Hệ thống nhúng
- **Học sinh 1 (Trưởng nhóm):** Phan Hoàng Đăng Khoa — THPT Chuyên Nguyễn Tất Thành
- **Học sinh 2 (Thành viên):** A Nguyễn Phúc San — THPT Chuyên Nguyễn Tất Thành
- **Người hướng dẫn nghiên cứu:** Huỳnh Thị Thùy Trâm — THPT Chuyên Nguyễn Tất Thành

---

### PHIẾU IVd (PHIẾU ĐỒNG Ý THAM GIA NGHIÊN CỨU)

- **Mục tiêu của dự án:** Chế tạo **Mũ thông minh AI SignCam Hat** gắn trực tiếp **Raspberry Pi 4 Model B** và **Camera OV5647**, kết nối **không dây (Wi-Fi)** với **App SignCam trên điện thoại** (xử lý toàn bộ AI ngoại tuyến) và kèm **phiên bản Web mở miễn phí**, giúp người khiếm thính giao tiếp ngôn ngữ ký hiệu Việt Nam (VSL) hai chiều rảnh tay và hỗ trợ cảnh báo vật cản cho người khiếm thị.
- **Thao tác người tham gia thực hiện:** Hoàn toàn tự nguyện, không xâm lấn: đội thử mũ không dây thực hiện cử chỉ tay (dịch VSL), trải nghiệm Robot 3D, đi thử quãng ngắn ở hành lang an toàn nghe cảnh báo vật cản hoặc trải nghiệm dịch/học ký hiệu trực tiếp trên trình duyệt Web; có quyền dừng bất cứ lúc nào.
- **An toàn và bảo mật thông tin:** Hệ thống chỉ dùng nguồn điện áp thấp an toàn, kết nối hoàn toàn không dây qua Wi-Fi, chỉ nhận diện khớp bàn tay và vai (không lưu hình ảnh cá nhân), toàn bộ xử lý AI chạy trực tiếp trên điện thoại và ẩn danh hoàn toàn dữ liệu khảo sát.

---

### PHIẾU IVc (XÁC NHẬN CƠ QUAN NGOÀI NHÀ TRƯỜNG — NẾU CÓ)

- **Ý tưởng hình thành:** Xuất phát từ rào cản giao tiếp hằng ngày của người khiếm thính và nguy cơ va chạm của người khiếm thị. Nhóm xây dựng mũ thông minh gắn **Raspberry Pi 4 Model B** + **Camera OV5647** kết nối không dây với **App điện thoại** xử lý AI tại chỗ, kết hợp **phiên bản Web** cho phép bất kỳ ai mở trình duyệt dịch trực tiếp người ký hiệu mà không cần cài App và học ký hiệu, luyện phát âm miễn phí mọi lúc.
- **Thiết bị và công cụ sử dụng:** Mũ gắn Raspberry Pi 4 Model B (4GB), Camera OV5647 (5MP), màn hình mini TFT ST7735, micro INMP441, loa MAX98357A và nguồn cấp; điện thoại cài App SignCam; trình duyệt Web; các thư viện mã nguồn mở MediaPipe, ONNX Runtime, Three.js và Picamera2.
- **Tính độc lập:** Nhóm học sinh tự chủ thiết kế tổng thể phần cứng trên mũ, luồng truyền nhận không dây, giao diện App điện thoại và phiên bản Web mở, kiểm thử tự động toàn bộ chức năng cốt lõi.
