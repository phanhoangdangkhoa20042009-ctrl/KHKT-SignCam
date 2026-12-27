# NỘI DUNG POSTER ĐIỆN TỬ 04 TRANG — SIGNCAM HAT

> **Trạng thái:** Đã rà soát lần 2 & chốt triển khai Bước 2.
> **Giả định đầu vào đang áp dụng (do chưa có thông tin bổ sung ở Bước 0):**
> - `PHAN_I`: Khổ trình chiếu ngang **16:9 (`33,867 × 19,05 cm`)**; cỡ chữ: tên đề tài ≥ 32 pt, tiêu đề mục ≥ 22 pt, nội dung ≥ 14 pt, chú thích ≥ 11 pt.
> - `NAM_HOC`: Để trống `NĂM HỌC ..........` trên banner đầu Trang 1.
> - `GIA_LINH_KIEN`: Chưa có → **bỏ hẳn tiêu chí "Chi phí"** khỏi toàn bộ poster và bảng so sánh.
> - `DO_CHINH_XAC_VSL`: Chưa có số đo trên camera thật → ghi **"Đang thử nghiệm thực địa"**, không đưa ra con số.
> - **Mục tiêu tỷ trọng:** ≥ 80% diện tích nội dung cho 2 chức năng cốt lõi *(Dịch VSL hai chiều + Dẫn đường khiếm thị)*; 60% hình/sơ đồ — 40% chữ; mỗi thẻ ≤ 4 ý, mỗi ý ≤ 15 từ; 0 thuật ngữ nội bộ; 100% ẩn danh KHKT.

---

## TRANG 1 — MỤC TIÊU & PHƯƠNG PHÁP NGHIÊN CỨU

### 1.1. Đầu trang (Header — học bố cục file mẫu)
- **Banner cuộc thi** *(hình viên thuốc, nền `#0EA5E9`, chữ trắng đậm)*:
  > **CUỘC THI NGHIÊN CỨU KHOA HỌC, KỸ THUẬT DÀNH CHO HỌC SINH TRUNG HỌC CƠ SỞ VÀ TRUNG HỌC PHỔ THÔNG CẤP QUỐC GIA**
  > **NĂM HỌC ..........**
- **Tên đề tài** *(≥ 32 pt, đậm, màu `#1E3A8A`)*:
  > **SignCam Hat — Hệ Sinh Thái Trợ Lý AI Đa Giác Quan**
- **Thông tin ẩn danh** *(2 bên dưới tên đề tài)*:
  - Trái: **LĨNH VỰC:** Hệ thống nhúng
  - Phải *(khung bo góc viền xanh)*: **MÃ SỐ DỰ ÁN:** `...................`

### 1.2. Khối "VẤN ĐỀ THỰC TIỄN" *(Thẻ trắng, 3 ý)*
- Người khiếm thính khó giao tiếp tại trường học, bệnh viện, nơi công cộng.
- Người khiếm thị dễ gặp nguy hiểm do thiếu cảnh báo vật cản kịp thời.
- Găng tay cảm biến vướng víu; ứng dụng đám mây cần mạng, dễ lộ ảnh.

### 1.3. Khối "MỤC TIÊU & CÂU HỎI NGHIÊN CỨU" *(Thẻ nổi bật viền xanh đậm)*
- **Câu hỏi nghiên cứu:** Có thể tạo một chiếc mũ gọn nhẹ, xử lý AI ngay trên thiết bị, giúp người khiếm thính **"cất tiếng nói"** và người khiếm thị **"thấy lối đi"** mà không cần găng tay hay Internet không?
- **Mục tiêu cốt lõi:** Chế tạo mũ AI xử lý cục bộ cho người khiếm thính và khiếm thị.

### 1.4. Khối chính "PHƯƠNG PHÁP & CÔNG NGHỆ" *(Sơ đồ 2 trụ cột — chiếm trọng tâm Trang 1)*

#### Trụ cột 1 — Dịch Ngôn ngữ Ký hiệu Việt Nam (VSL) hai chiều *(Trả lại tiếng nói)*
- **Chiều 1 (Người khiếm thính → Người nghe):**
  `Camera dưới vành mũ nhìn tay` → `AI nhận diện ký hiệu VSL` → `Loa đọc tiếng Việt & màn hình nhỏ hiện chữ`
- **Chiều 2 (Người nghe → Người khiếm thính):**
  `Micro thu lời nói tiếng Việt` → `Hiển thị chữ lớn rõ ràng` → `Robot 3D biểu diễn lại bằng ký hiệu VSL`

#### Trụ cột 2 — Dẫn đường cho người khiếm thị *(Thêm "đôi mắt" an toàn)*
- **Luồng hỗ trợ di chuyển:**
  `Camera hướng phía trước` → `AI nhận diện vật cản & đồ vật` → `Cảnh báo bằng giọng nói tiếng Việt và rung`

### 1.5. Ô nhỏ "CHỨC NĂNG BỔ TRỢ" *(1–2 dòng ở chân Trang 1)*
> **Chức năng bổ trợ:** Học ký hiệu VSL, luyện phát âm cho người khiếm thính và trợ thính lọc ồn — tích hợp chung trên cùng một ứng dụng.

---

## TRANG 2 — QUÁ TRÌNH THỰC HIỆN

### Tiêu đề trang *(thanh viên thuốc `#1E3A8A`)*
> **QUÁ TRÌNH THỰC HIỆN**

### Bố cục 4 bước nối mũi tên *(học phong cách Quy trình 1 → 2 → 3 → 4 từ file mẫu)*

#### Bước 1 — Nghiên cứu tài liệu & thu thập dữ liệu ký hiệu
- *Hình minh họa (sơ đồ vector):* Từ điển VSL chuẩn + video công khai → Tách riêng người ký giữa tập huấn luyện và tập kiểm tra.
- Tham chiếu từ điển VSL chuẩn và video người ký hiệu công khai.
- Tách riêng người ký giữa tập huấn luyện và tập kiểm tra.
- Đảm bảo đánh giá khách quan, không trùng lặp dữ liệu người ký.

#### Bước 2 — Chế tạo phần cứng mũ SignCam Hat *(Hình lớn nổi bật)*
- *Hình minh họa chính:* Bản vẽ tổng thể từ `docs/poster/charts/ANH-01.svg`
  *(Chú thích: **Bản vẽ kỹ thuật** — Bố trí linh kiện cân bằng trên mũ SignCam Hat.)*
- Gắn mạch **ESP32-S3-WROOM-1 N16R8** và camera **OV2640 (640×480)** lên vành mũ.
- Tích hợp micro **INMP441**, loa **MAX98357A** và màn hình **ST7735** 1,44 inch.
- Vận hành đồng thời **4/4 mô-đun phần cứng**, hiển thị chữ tiếng Việt có dấu.

#### Bước 3 — Xây dựng trí tuệ nhân tạo (AI) cho 2 chức năng cốt lõi
- *Hình minh họa (sơ đồ 3 nhánh vector):* Nhận diện 2 góc nhìn · Robot 3D 379 ký hiệu · Nhận diện vật cản ngoại tuyến.
- Nhận diện ký hiệu từ hai góc nhìn: người đeo mũ và người đối diện.
- Dựng Robot 3D biểu diễn **379 ký hiệu VSL** theo video bài giảng thật.
- Xây dựng mô-đun nhận diện vật cản, đồ vật cho người khiếm thị.

#### Bước 4 — Hoàn thiện ứng dụng & bảo vệ quyền riêng tư
- *Hình minh họa (sơ đồ luồng riêng tư):* Camera / Micro → Xử lý cục bộ trên thiết bị → Không gửi máy chủ *(trợ lý trực tuyến tắt mặc định)*.
- Giao diện chữ lớn, tương phản cao, thao tác thuận tiện khi di chuyển.
- Xử lý cục bộ trên thiết bị, chỉ dùng trực tuyến khi người dùng tự bật.
- Không tự động gửi hình ảnh hay giọng nói người dùng lên máy chủ.

---

## TRANG 3 — KẾT QUẢ

### Tiêu đề trang *(thanh viên thuốc `#1E3A8A`)*
> **KẾT QUẢ THỰC NGHIỆM & KIỂM CHỨNG**

### 3.1. Dải 4 thẻ chỉ số nổi bật *(100% nằm trong bảng số liệu được phép)*

| Thẻ | Chỉ số nổi bật | Diễn giải ngắn |
|---|---|---|
| 1 | **379 ký hiệu VSL** | Robot 3D · **153/153** tư thế đạt kiểm định giải phẫu · **0** vi phạm giới hạn khớp · **56 FPS** *(đo trên trình duyệt headless)* |
| 2 | **11/20 nhóm vật thể** | Nhận diện ngoại tuyến phục vụ dẫn đường cho người khiếm thị |
| 3 | **4/4 mô-đun phần cứng** | Chạy đồng thời trên mũ *(ESP32-S3-WROOM-1 N16R8, OV2640 640×480, INMP441, MAX98357A, ST7735)* |
| 4 | **Đang thử nghiệm thực địa** | Độ chính xác dịch ký hiệu trên camera thật đang tiếp tục đo đạc |

### 3.2. Bảng so sánh giải pháp *(3 cột, đã bỏ tiêu chí "Chi phí" do chưa có `GIA_LINH_KIEN`)*

| Tiêu chí | SignCam Hat | Găng tay cảm biến | Ứng dụng đám mây |
|---|---|---|---|
| **Vướng tay** | Không (đeo mũ gọn nhẹ) | Có (vướng dây, cản trở cử động) | Không (cần cầm điện thoại) |
| **Cần Internet** | Không *(chỉ dùng trực tuyến khi tự bật)* | Không / Hạn chế | Bắt buộc có mạng |
| **Quyền riêng tư** | Cao *(xử lý cục bộ trên thiết bị)* | Trung bình | Thấp *(gửi ảnh lên máy chủ)* |
| **Khiếm thính & Khiếm thị** | Hỗ trợ đồng thời cả hai nhóm | Chỉ hỗ trợ khiếm thính | Thường tách rời từng nhóm |

### 3.3. Hình ảnh giao diện thực tế *(3 ảnh thật, nén JPEG ~85%, cạnh dài ≤ 2000 px)*
1. **`docs/poster/screenshots/ANH-03.png`**
   - *Chú thích:* **Hình 1.** Giao diện dịch ký hiệu VSL góc nhìn thứ nhất thành câu tiếng Việt.
2. **`docs/poster/screenshots/ANH-04.png`**
   - *Chú thích:* **Hình 2.** Robot 3D biểu diễn ký hiệu VSL trực quan từ lời nói tiếng Việt.
3. **`docs/poster/screenshots/ANH-05.png`**
   - *Chú thích:* **Hình 3.** Chế độ dẫn đường khiếm thị với ra-đa cảnh báo khoảng cách vật cản.

---

## TRANG 4 — Ý NGHĨA, KẾT LUẬN & HƯỚNG PHÁT TRIỂN

### Tiêu đề trang *(thanh viên thuốc `#1E3A8A`)*
> **Ý NGHĨA, KẾT LUẬN & HƯỚNG PHÁT TRIỂN**

### 4.1. Khối lớn nhất trang — Ý NGHĨA NHÂN VĂN *(Nổi bật trung tâm, 3 thẻ con)*
- **Với người khiếm thính:** Tự tin giao tiếp ở trường học, bệnh viện mà không cần phiên dịch viên.
- **Với người khiếm thị:** Thêm **"đôi mắt"** cảnh báo vật cản kịp thời, tự đi lại an toàn hơn.
- **Với xã hội:** Thu hẹp khoảng cách số, bảo vệ trọn vẹn quyền riêng tư người khuyết tật.

### 4.2. Khối "KẾT LUẬN" *(3 ý gắn với số liệu đã đo)*
1. Chế tạo mũ SignCam gọn nhẹ, chạy ổn định **4/4 mô-đun phần cứng**.
2. Robot 3D: **379 ký hiệu**, **153/153** tư thế đạt, **56 FPS** *(đo trên trình duyệt headless)*.
3. Dẫn đường khiếm thị nhận diện ngoại tuyến **11/20 nhóm vật thể**.

### 4.3. Khối "HẠN CHẾ TRUNG THỰC" *(3 ý)*
1. Một số ký hiệu cần dừng ngắn cuối động tác để máy nhận chắc chắn.
2. Một số từ còn ít người ký, cần mở rộng ≥ 3 người mỗi từ.
3. Nhận diện vật thể mới phủ **11/20 nhóm**; cần thử nghiệm thực địa thật.

### 4.4. Khối "HƯỚNG PHÁT TRIỂN" *(3 ý)*
1. Mở rộng dữ liệu ký hiệu VSL theo ba miền Bắc – Trung – Nam.
2. Thu gọn bo mạch và tối ưu pin để mũ nhẹ, đeo thoải mái hơn.
3. Bổ sung nhận diện vật cản ngoài trời và mở rộng nhóm đồ vật.

### 4.5. Chân trang — TÀI LIỆU THAM KHẢO *(chữ nhỏ 11 pt)*
1. *Từ điển Ngôn ngữ Ký hiệu Việt Nam (VSL)* — Viện Khoa học Giáo dục Việt Nam (VNIES) & Trung tâm CED.
2. *Google MediaPipe Tasks Vision* — Thư viện mã nguồn mở nhận diện điểm mốc bàn tay (Giấy phép Apache-2.0).
3. *Đề tài "Speak Your Mind"* — Trường Đại học Bách Khoa TP.HCM (HCMUT).
4. *Dự án "Look & Tell"* — Tham khảo luồng dịch ngôn ngữ ký hiệu hai chiều (Giấy phép Apache-2.0).

---

## GHI CHÚ RÀ SOÁT TRƯỚC KHI SANG BƯỚC 2
- **Kiểm tra ẩn danh:** 0 tên học sinh/GV/trường/tỉnh/URL/QR/KhoaPhan.
- **Kiểm tra số liệu:** 100% khớp bảng số liệu được phép (`379`, `0 vi phạm khớp`, `153/153`, `56 FPS (đo trên trình duyệt headless)`, `11/20`, `4/4`). 0 số cấm (`Vitest`, `pytest`, `1.039`, `94,2%`, `55–60 FPS`, `14,5 ms`, `161 lớp`, `"100% ngoại tuyến"`, `"khảo sát người dùng"`).
- **Kiểm tra thuật ngữ:** 0 từ nội bộ (`GPIO`, `SPI`, `I2S`, `PSRAM`, `BLE`, `DTW`, `SLERP`, `Gate`, `BACKLOG`, `vid33`, `vector 162 chiều`).
- **Lưu ý nhỏ về hình `ANH-01.svg` (dùng ở Bước 2):** Bản gốc `docs/poster/charts/ANH-01.svg` có 3 nhãn nhỏ chứa chữ kỹ thuật (`SPI · I2S`, `8MB PSRAM`, `WiFi / BLE`). Sang Bước 2, tôi sẽ tạo bản ảnh nén trong `docs/poster/electronic/assets/` (giữ nguyên không sửa `docs/poster/charts/ANH-01.svg`) — nếu Chủ nhiệm muốn che/làm gọn luôn 3 nhãn kỹ thuật nhỏ đó trong bản ảnh dùng trên poster điện tử cho sạch hoàn toàn, xin xác nhận khi duyệt.
