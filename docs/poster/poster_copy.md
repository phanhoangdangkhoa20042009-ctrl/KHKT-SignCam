# NỘI DUNG POSTER KHOA HỌC — SIGNCAM HAT (3 TẤM CHỮ U)

> **Quy cách:** Cánh trái `45 × 150 cm` | Tấm giữa `100 × 150 cm` | Cánh phải `45 × 150 cm`
> **Ngôn ngữ:** 100% tiếng Việt có dấu · Đọc lướt 60–90 giây · Tỷ lệ 70% trực quan / 30% chữ

---

## TẤM GIỮA — PHẦN ĐỈNH (`120–150 cm`)

### TEN_DE_TAI
SignCam Hat — Hệ Sinh Thái Trợ Lý AI Đa Giác Quan

### LINH_VUC
Hệ thống nhúng

### TÓM TẮT

Rào cản giao tiếp khiến người khiếm thính khó hòa nhập học tập, y tế.
Người khiếm thị cũng thiếu thiết bị cảnh báo vật cản khi đi lại.
Đề tài xây dựng **SignCam Hat**, hệ sinh thái trợ lý AI đa giác quan,
gồm mũ thông minh **ESP32-S3** và ứng dụng xử lý trực tiếp trên thiết bị.

Mũ gắn camera **OV2640 (640×480)**, micro **INMP441**, loa **MAX98357A**
cùng màn hình **ST7735** hiển thị tiếng Việt có dấu.
Ứng dụng tích hợp **8 chế độ** (`7` trợ năng và `1` cài đặt):
dịch ký hiệu góc nhìn thứ nhất, dịch đối diện,
chuyển lời nói thành **Robot Avatar 3D**, học ký hiệu,
luyện phát âm, trợ thính lọc ồn và trợ năng khiếm thị.

Kết quả kiểm chứng đạt thư viện Robot **379 ký hiệu VSL**
với **3.032 keyframes**, **14.712 unit quaternions**, **0 vi phạm khớp**.
Kiểm định giải phẫu đạt **153/153 pose (100%)** ở tốc độ **56 FPS**
trên trình duyệt headless; hoàn thành **24/24 bài học cốt lõi**.
Nhận diện khiếm thị phủ ngoại tuyến **11/20 nhóm vật thể**.
Kiểm thử đạt **1.039/1.039 Vitest**, **103 pytest (3 bỏ qua)**, **0 lỗi TypeScript**.
Toàn bộ dữ liệu camera, micro xử lý cục bộ, bảo vệ quyền riêng tư.

<!-- TOM_TAT_WORD_COUNT: 209 / 250 -->

---

## CÁNH TRÁI (`45 × 150 cm` — MỤC 1 ĐẾN MỤC 4)

### MỤC 1. ĐẶT VẤN ĐỀ

- Người khiếm thính gặp trở ngại lớn khi giao tiếp hằng ngày.
- Người khiếm thị cần cảnh báo vật cản, tìm đồ dùng ngoại tuyến.
- Nhiều công cụ hiện nay chỉ dịch một chiều, thiếu ngữ cảnh thực tế.
- Thiết bị trợ năng chuyên dụng thường đắt đỏ và cồng kềnh khi đeo.

### MỤC 2. HẠN CHẾ GIẢI PHÁP HIỆN CÓ

- Găng tay cảm biến đắt, vướng víu, cản trở cử động tự nhiên.
- Ứng dụng đám mây phụ thuộc mạng, tốn phí định kỳ, ngại lộ ảnh.
- Giải pháp cũ thường tách rời khiếm thính và khiếm thị.

#### BẢNG `BANG-01`: So sánh định tính SignCam Hat với các hướng tiếp cận hiện có

| Tiêu chí | Găng tay cảm biến | Ứng dụng đám mây | SignCam Hat |
| :--- | :--- | :--- | :--- |
| Chi phí | Cao | Phí định kỳ / phụ thuộc mạng | Thấp |
| Ngoại tuyến | Hạn chế | Không | Có (trên thiết bị) |
| Riêng tư | Trung bình | Thấp (gửi máy chủ) | Cao (lưu cục bộ) |
| 2 góc nhìn | Không | Một chiều | Có (POV & Đối diện) |
| Đa trợ năng | Không | Đơn chức năng | 8 chế độ tích hợp |

### MỤC 3. MỤC TIÊU & TIÊU CHÍ KỸ THUẬT

- Mũ **ESP32-S3** hai nhân, **8 MB PSRAM**, chạy đủ `4/4` ngoại vi.
- Camera **OV2640 640×480**, micro **INMP441**, loa **MAX98357A**, màn hình **ST7735**.
- Hiển thị tiếng Việt có dấu trực tiếp trên vành mũ nhỏ gọn.
- AI chạy ngoại tuyến; chỉ dùng **Gemini Live** khi người dùng tự bật.
- Giao diện chữ lớn, tương phản cao, thao tác thuận tiện khi di chuyển.

> **Chú thích `SODO-03`:** Sơ đồ chân điều khiển và nguồn 5V / 3.3V trên **ESP32-S3**.

### MỤC 4. CÂU HỎI NGHIÊN CỨU

- Làm sao nhận diện ký hiệu góc nhìn thứ nhất khi tay di chuyển nhanh?
- Làm sao chia tập kiểm thử độc lập, tránh rò rỉ dữ liệu người ký?
- Làm sao điều khiển Robot 3D mượt mà mà không vi phạm khớp người?
- Làm sao gộp trợ năng thính giác và thị giác lên một mũ nhẹ?

---

## TẤM GIỮA — THÂN & ĐÁY (`100 × 150 cm` — MỤC 5, MỤC 6 & DẢI ĐÁY `0–30 cm`)

### MỤC 5. GIẢI PHÁP — SẢN PHẨM *(Vùng tầm mắt `60–120 cm`)*

- Kết hợp mũ **ESP32-S3** gọn nhẹ với ứng dụng AI chạy cục bộ.
- Giao tiếp hai chiều tức thì qua giọng nói, chữ lớn, Robot 3D.
- Hợp nhất **7 chế độ trợ năng** và **1 chế độ cài đặt hệ thống**.

> **Chú thích `ANH-01`:** Bản vẽ kỹ thuật bố trí linh kiện trên mũ SignCam Hat.
> **Chú thích `ANH-02`:** Bản vẽ kỹ thuật sơ đồ dây nối các mô-đun **ESP32-S3**.

#### Hệ sinh thái `7 + 1 = 8` chế độ

1. **POV · Phát Loa:** Đeo mũ ký hiệu, phát giọng nói tiếng Việt qua loa.
2. **POV · Avatar Ký Hiệu:** Đổi lời nói thành chữ lớn và Robot 3D.
3. **Quan Sát Đối Diện:** Camera nhìn người đối diện, dịch ký hiệu thành giọng nói.
4. **Học Nói & Ký Hiệu:** Luyện ký hiệu VSL và khẩu hình cùng AI.
5. **Luyện Phát Âm Khiếm Thính:** Luyện chữ cái, ghép từ, câu và thanh điệu chuẩn.
6. **Trợ Năng Khiếm Thị:** Radar `180°` mô tả âm thanh, rung haptic, tìm đồ vật.
7. **Trợ Thính Lọc Ồn:** Tai nghe Bluetooth lọc ồn, khuếch đại, hiện phụ đề.
8. **Cài Đặt Hệ Thống:** Chỉnh cỡ chữ, giao diện, camera, âm thanh và ngoại vi.

### MỤC 6. PHƯƠNG PHÁP & THIẾT KẾ HỆ THỐNG

#### Quy trình xử lý AI 6 bước *(tham chiếu `SODO-01`)*

1. Thu ảnh **640×480** hoặc micro **I2S** hai nhân, triệt tiêu trễ tích lũy.
2. Trích `21` điểm mốc tay, khớp vai và lọc nhiễu theo vận tốc.
3. Chuẩn hóa chuỗi `35` khung hình thành véc-tơ `162` chiều bất biến tỷ lệ.
4. So khớp động **DTW** kèm cổng kiểm định độ ổn định hướng di chuyển.
5. Ghép từ thành câu tiếng Việt tự nhiên, phát loa hoặc hiện phụ đề.
6. Nội suy **quaternion SLERP** và khóa khớp giải phẫu cho Robot 3D.

#### Chống rò rỉ dữ liệu & Hai góc nhìn *(tham chiếu `SODO-02`)*

- Tách tập kiểm thử theo từng người ký và video độc lập hoàn toàn.
- Góc nhìn thứ nhất tự lọc tay đối diện và ngoại suy cẳng tay.
- Góc đối diện đồng bộ khung xương thân trên và cả hai bàn tay.
- Nội suy **SLERP** hướng lòng bàn tay ra trước, tránh xoắn cổ tay.

> **Chú thích `SODO-01`:** Kiến trúc giao tiếp hai chiều và quy trình AI 6 bước.
> **Chú thích `SODO-02`:** Cơ chế tách tay góc nhìn thứ nhất và đối diện.

### DẢI ĐÁY TẤM GIỮA (`0–30 cm` — THÔNG BÁO QUYỀN RIÊNG TƯ)

**"Dữ liệu camera, micro và điểm mốc bàn tay được xử lý trực tiếp trên thiết bị."**
Chế độ tìm đồ **Gemini Live** luôn tắt mặc định, chỉ chạy khi tự bật.

---

## CÁNH PHẢI (`45 × 150 cm` — MỤC 7, MỤC 8 & DẢI ĐÁY `0–30 cm`)

### MỤC 7. KẾT QUẢ THỰC NGHIỆM & KIỂM CHỨNG

#### Chỉ số kiểm chứng chính *(Big KPI Cards)*

- **379 ký hiệu VSL:** `3.032` keyframes · `14.712` unit quaternions · `0` vi phạm khớp.
- **153/153 pose đạt (100%):** Kiểm định giải phẫu Robot trên `612` mẫu, `0` lỗi.
- **56 FPS Robot Avatar:** Tốc độ dựng hình đo trên trình duyệt headless.
- **1.039/1.039 Vitest đạt:** Cùng `103` pytest đạt (`3` bỏ qua), `0` lỗi TypeScript.
- **24/24 bài học cốt lõi:** Vượt qua kiểm thử đồng bộ giáo trình luyện tập.
- **11/20 nhóm vật thể (55%):** Nhận diện EfficientDet-Lite0 (`9` nhóm chưa hỗ trợ).

#### Biểu đồ định lượng & Kết luận ngắn

- **Vị trí `BIEUDO-01`:** Tổng hợp chỉ số kiểm định và độ phủ hệ thống.
  - **Hệ thống đạt 100% an toàn giải phẫu (153 tư thế) và 1.039 kiểm thử.**
- **Vị trí `BIEUDO-02`:** *(Đo cục bộ trên PC — không phải điện thoại thực địa)*.
  - **Các bước xử lý trên PC được đo đối chiếu ngưỡng 16,67 ms (60 FPS).**

#### Ảnh chụp màn hình giao diện thực tế *(HiDPI)*

> **Chú thích `ANH-03`:** Dịch góc nhìn thứ nhất kèm khung xương và phụ đề lớn.
> **Chú thích `ANH-04`:** Robot 3D biểu diễn chuỗi ký hiệu tiếng Việt mượt mà.
> **Chú thích `ANH-05`:** Trợ năng khiếm thị với radar `180°` và cảnh báo khoảng cách.
> **Chú thích `ANH-06`:** Giao diện học ký hiệu VSL gồm `24` bài học cốt lõi.

### MỤC 8. KẾT LUẬN, HẠN CHẾ & HƯỚNG PHÁT TRIỂN

#### Kết luận

- Hoàn thiện `8` chế độ cùng mũ **ESP32-S3** chạy ổn định `4/4` ngoại vi.
- Thư viện **379 ký hiệu Robot 3D** đạt **153/153 pose**, tốc độ **56 FPS** headless.
- Đạt **1.039/1.039 Vitest**, `0` rò rỉ khóa bí mật, xử lý hoàn toàn cục bộ.

#### Hạn chế

- Một số ký hiệu cần giữ nhịp dừng ngắn cuối động tác để nhận đúng.
- Số lượng người ký độc lập mỗi từ vựng chưa đồng đều, cần mở rộng.
- Nhận diện ngoại tuyến phủ **11/20 nhóm đồ vật**; `9` nhóm nhỏ chưa có.
- Cần thử nghiệm thực địa dài ngày trên nhiều điện thoại và người dùng thật.

#### Hướng phát triển

- Mở rộng dữ liệu ký hiệu theo ba phương ngữ Bắc, Trung, Nam.
- Thu gọn bo mạch, tối ưu trọng lượng và pin để đội mũ nhẹ hơn.
- Bổ sung cơ chế tự ghi và học từ vựng mới ngay trên thiết bị.

### DẢI ĐÁY CÁNH PHẢI (`0–30 cm` — TÀI LIỆU THAM KHẢO)

1. Đề tài *Speak Your Mind (SYM)* — ĐH Bách Khoa TP.HCM (HCMUT):
   Tham chiếu thiết kế mũ công thái học và góc nhìn thứ nhất.
2. Luận văn VSL dùng MediaPipe, `35` khung hình — ĐH Bách Khoa:
   Tham chiếu tọa độ kép (không sao chép mã nguồn hay mô hình).
3. Dự án *Look & Tell* (**Apache License 2.0**):
   Tham khảo luồng dịch ngôn ngữ ký hiệu hai chiều.
4. *Từ điển VSL* — Viện VNIES & Trung tâm CED:
   Chuẩn hóa ngữ nghĩa từ vựng tiếng Việt.
5. Nền tảng mở: Google MediaPipe Tasks Vision (Apache-2.0),
   W3C Web Audio/Speech API và Nordic UART Service (BLE).
