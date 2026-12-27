# NỘI DUNG POSTER ĐIỆN TỬ 04 TRANG (V3 ĐỒNG BỘ — TỐI ƯU CHỮ LỚN) — SIGNCAM HAT

> **Cuộc thi:** Cuộc thi Nghiên cứu Khoa học, Kỹ thuật dành cho học sinh THCS và THPT **CẤP TỈNH — NĂM HỌC 2025 – 2026**  
> **Tên đề tài:** Mũ Thông Minh AI SignCam Hat — Trợ Lý Đa Giác Quan Cho Người Khuyết Tật  
> **Slogan 3 trụ cột:** **CẤT TIẾNG · HIỂU LỜI · THẤY VẬT**  
> **Lĩnh vực:** Hệ thống nhúng · **Mã số dự án:** `...........................`

---

## TRANG 1 — VÌ SAO CÓ SIGNCAM, MỤC TIÊU & NGUYÊN LÝ CỐT LÕI

- **Số liệu thực tế tại Việt Nam:**
  - **`≈ 2,5 triệu`** người suy giảm thính lực, nghe – nói tại Việt Nam.
  - **`≈ 2 triệu`** người mù và suy giảm thị lực tại Việt Nam.
  - **`> 6,2 triệu`** người khuyết tật tại Việt Nam **cần sử dụng thiết bị hỗ trợ**.
- **Thực trạng 3 nhóm:**
  1. **Người câm & khó khăn về nói:** Muốn bày tỏ suy nghĩ nhưng ký hiệu tay rất ít người xung quanh hiểu được.
  2. **Người khiếm thính:** Khó nghe lời giảng ở lớp hay lời bác sĩ dặn khi đi khám; thiếu phiên dịch đồng hành.
  3. **Người khiếm thị:** Khó tự tìm và nhận biết các đồ vật thường dùng hằng ngày (chai nước, cái ly, chìa khóa, điện thoại).
- **Mục tiêu đề tài:**
  > Tạo chiếc mũ gọn nhẹ giúp người câm **“cất tiếng nói”**, người khiếm thính **“hiểu lời nói”** và người khiếm thị **“nhận diện được đồ vật thường dùng”** ngay tại chỗ không cần găng tay hay Internet.
- **Nguyên lý 3 luồng đồng bộ màu ngang (CẤT TIẾNG · HIỂU LỜI · THẤY VẬT):**
  1. **CẤT TIẾNG (Tím):** Camera OV5647 nhìn bàn tay → **Google MediaPipe 21 khớp tay** → Loa đọc tiếng Việt & màn hình TFT 1,44" hiện chữ.
  2. **HIỂU LỜI (Xanh dương):** Micro INMP441 thu lời nói → Chuyển ngữ VSL → Phụ đề chữ lớn & **Robot 3D biểu diễn 379 ký hiệu**.
  3. **THẤY VẬT (Xanh ngọc):** Gọi tên vật cần tìm → **EfficientDet-Lite0** nhận diện `11/20` nhóm đồ vật thường dùng → Loa chỉ khoảng cách, hướng giờ & rung.

---

## TRANG 2 — CẤU TẠO MŨ THÔNG MINH & QUÁ TRÌNH THỰC HIỆN

- **Sơ đồ cấu tạo mũ thông minh khổ lớn (6 linh kiện gắn gọn trên mũ, đôi tay tự do):**
  1. **Camera góc rộng OV5647** *(5MP · Hồng ngoại đêm)*
  2. **Màn hình màu TFT ST7735 1,44"** *(Hiển thị chữ Việt có dấu)*
  3. **Micro thu âm số INMP441** *(Thu giọng nói tiếng Việt)*
  4. **Raspberry Pi 4 Model B** *(4GB RAM · Bộ xử lý AI)*
  5. **Mạch khuếch đại Loa MAX98357A** *(Phát giọng nói tiếng Việt)*
  6. **Nguồn 5V & Kết nối không dây** *(Wi-Fi · Bluetooth)*
- **Quá trình thực hiện 4 bước:**
  1. **Chuẩn hóa sách VSL:** Dựa theo sách ***“Giáo trình Ngôn ngữ kí hiệu thực hành”*** (**PGS.TS Trần Thị Thiệp** chủ biên, **NXB Đại học Sư phạm**) và danh mục **Dự án QIPEDC – Bộ GD&ĐT**.
  2. **Chế tạo mũ thông minh:** Tích hợp gọn Raspberry Pi 4B, Camera OV5647, màn hình TFT, micro, loa và nguồn 5V trên mũ (nâng cấp từ nguyên mẫu ESP32-S3).
  3. **Xây dựng mô hình AI:** Phát triển bộ chuyển ngữ ký hiệu 2 góc nhìn, dựng Robot 3D `379` ký hiệu và mô hình nhận diện đồ vật thường dùng.
  4. **Đồng bộ công cụ:** Thiết kế chữ to dễ chạm; kết hợp vòm miệng 3D luyện phát âm, học ký hiệu chậm 0,5× và trợ thính lọc ồn.

---

## TRANG 3 — KẾT QUẢ KIỂM CHỨNG & TÁC DỤNG THỰC TẾ

- **Cụm 1 — Giao tiếp ký hiệu hai chiều:**
  - **`379 ký hiệu được chuyển ngữ thành công`** · **`153 tư thế được dịch thành công`** · `0` lỗi khớp · `56 FPS` (đo trên trình duyệt headless).
  - *Tác dụng:* Người câm và khiếm thính tự tin trò chuyện hai chiều ở lớp học, bệnh viện mà không cần phiên dịch viên.
- **Cụm 2 — Tìm & nhận diện đồ vật thường dùng:**
  - **`11/20 nhóm đồ vật thường dùng`** nhận diện ngoại tuyến & tìm bằng giọng nói (*Chai nước · Cái ly · Điện thoại · Chìa khóa · Bàn ghế*).
  - *Tác dụng:* Người khiếm thị chỉ cần gọi tên đồ vật, mũ đọc rõ vị trí và hướng đồng hồ để tự đưa tay lấy đúng món đồ.
- **Cụm 3 — Phần cứng trên mũ & Tự rèn luyện tại nhà:**
  - **`4/4 mô-đun chạy đồng thời trên mũ`**: **`1. Camera · 2. Màn hình TFT · 3. Micro · 4. Loa`** kèm 3 công cụ tự luyện (Vòm miệng 3D · Học ký hiệu 0,5× · Trợ thính lọc ồn).
- **Trạng thái đo thực tế:** Độ chính xác trên camera thật: *Đang thử nghiệm thực địa*.

---

## TRANG 4 — Ý NGHĨA NHÂN VĂN, KẾT LUẬN & HƯỚNG PHÁT TRIỂN

- **Ý nghĩa nhân văn (3 thông điệp trọng tâm chữ lớn):**
  - **Trao lại tiếng nói & sự tự tin cho người câm, khiếm thính**
  - **Giúp người khiếm thị dễ dàng tìm thấy đồ vật quanh mình**
  - **Gói gọn sự sẻ chia ấm áp trong chiếc mũ bình dị mỗi ngày**
- **Kết luận:**
  - Hoàn thiện mũ thông minh chạy đồng thời `4/4` mô-đun (**Camera · Màn hình TFT · Micro · Loa**), nâng cấp lên **Raspberry Pi 4B + Camera OV5647**.
  - Chuyển ngữ thành công **`379` ký hiệu**, dịch thành công **`153` tư thế** (`0` lỗi khớp, `56 FPS` đo trên trình duyệt headless).
  - Nhận diện ngoại tuyến **`11/20` nhóm đồ vật thường dùng** phục vụ người khiếm thị.
- **Hướng phát triển:**
  - Mở rộng vốn ký hiệu VSL theo cả 3 miền **Bắc – Trung – Nam**.
  - Nhận diện trọn **20/20 nhóm đồ vật sinh hoạt** và mệnh giá tiền Việt Nam.
  - Thu gọn hơn nữa cụm mạch và tăng thời lượng nguồn tích hợp trên mũ.
