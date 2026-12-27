# BÁO CÁO KẾT QUẢ THỰC HIỆN DỰ ÁN KỸ THUẬT

**Tên dự án:** Mũ thông minh AI SignCam Hat – Trợ lý đa giác quan cho người khuyết tật  
**Lĩnh vực dự thi:** Hệ thống nhúng  

---

## 1. Vấn đề nghiên cứu cần giải quyết

### 1.1. Bối cảnh thực tiễn và giá trị nhân văn

Trong cuộc sống hằng ngày, **người khiếm thính** thường rơi vào cảnh cô lập khi đến trường học, bệnh viện hay nơi công cộng vì đa số người nghe không biết Ngôn ngữ ký hiệu Việt Nam (VSL). Cùng lúc đó, **người khiếm thị** phải đối mặt với nhiều nguy cơ va chạm các vật cản phía trước khi tự đi lại mà thiếu một công cụ cảnh báo kịp thời, rảnh tay.

Xuất phát từ lòng trắc ẩn và mong muốn giúp người yếu thế tự tin hòa nhập, nhóm nghiên cứu xây dựng ==Mũ thông minh AI SignCam Hat== kết hợp ==ứng dụng di động và nền tảng Web chạy trí tuệ nhân tạo tại chỗ==, tập trung giải quyết **hai nhu cầu cốt lõi**:
- ==Giao tiếp hai chiều rảnh tay cho người khiếm thính== (dịch ngôn ngữ ký hiệu sang tiếng Việt có dấu và giọng nói; chuyển lời nói người nghe thành chữ lớn và Robot 3D).
- ==Dẫn đường, cảnh báo vật cản an toàn cho người khiếm thị== bằng giọng nói tiếng Việt và nhịp rung định hướng.

### 1.2. Hạn chế của các giải pháp hiện có

| Tiêu chí | Găng tay cảm biến | Ứng dụng AI đám mây | Thiết bị thương mại đơn lẻ | SignCam Hat (Đề tài) |
|---|---|---|---|---|
| **Sự tiện lợi** | Vướng víu, cản trở cử động tay | Phải cầm điện thoại liên tục | Cồng kềnh, chỉ làm 1 việc | ==Đeo mũ rảnh tay, kết nối không dây== |
| **Quyền riêng tư** | Trung bình | Thấp (gửi hình ảnh lên máy chủ) | Tùy nhà sản xuất | ==Xử lý tại chỗ trên điện thoại, riêng tư== |
| **Khả năng tiếp cận** | Chỉ người đeo dùng được | Bắt buộc có Internet ổn định | Giá rất cao (hàng chục triệu) | ==Có App cho người đeo & Web mở mọi lúc== |
| **Đối tượng hỗ trợ** | Chỉ người khiếm thính | Thường tách rời từng nhóm | Đơn chức năng | ==Hỗ trợ cả khiếm thính & khiếm thị== |

### 1.3. Câu hỏi nghiên cứu và hệ tiêu chí thiết kế

**Câu hỏi nghiên cứu:**  
*Làm thế nào để xây dựng một chiếc mũ thông minh gắn Raspberry Pi 4 kết nối không dây với điện thoại (cài App xử lý AI tại chỗ) và kèm nền tảng Web mở, giúp người khiếm thính giao tiếp rảnh tay và người khiếm thị di chuyển an toàn?*

**Bảng 1. Hệ tiêu chí thiết kế của sản phẩm SignCam Hat**

| Mã | Nhóm tiêu chí | Yêu cầu thiết kế kỹ thuật | Cách kiểm chứng |
|---|---|---|---|
| **TC-01** | **Riêng tư & Ngoại tuyến** | Toàn bộ hình ảnh và âm thanh từ mũ được ==xử lý trực tiếp trên điện thoại==, không tự động gửi lên máy chủ ngoài. | Chạy ứng dụng khi tắt Internet, kiểm tra chức năng cốt lõi hoạt động bình thường. |
| **TC-02** | **Phần cứng gọn & Không dây** | Gắn trực tiếp **Raspberry Pi 4 Model B**, **Camera OV5647**, màn hình mini, micro, loa và nguồn cấp trên mũ; ==kết nối hoàn toàn không dây (Wi-Fi)== sang điện thoại. | Kiểm tra truyền hình ảnh, âm thanh hai chiều ổn định không cần dây nối điện thoại. |
| **TC-03** | **Nhận diện cử chỉ hai chiều** | Sử dụng thư viện **MediaPipe** nhận diện ==khớp bàn tay và vai== (góc nhìn người đeo & đối diện), dịch sang tiếng Việt có dấu và minh họa lại bằng ==Robot 3D (379 ký hiệu)==. | Kiểm tra nhận diện ký hiệu, hiển thị chữ có dấu trên màn hình mũ và phát giọng nói. |
| **TC-04** | **Dẫn đường khiếm thị** | Camera phát hiện vật cản phía trước ngay trên thiết bị, phát cảnh báo bằng ==giọng nói tiếng Việt và nhịp rung==; từ chối rõ những đồ vật chưa hỗ trợ. | Thử nghiệm nhận diện vật thể thông dụng và phản hồi cảnh báo theo khoảng cách. |
| **TC-05** | **Mở rộng cộng đồng qua Web** | Phiên bản ==Web SignCam== cho phép bất kỳ ai mở trình duyệt dịch trực tiếp người ký hiệu ==không cần cài App==, đồng thời học ký hiệu và luyện phát âm miễn phí mọi lúc. | Mở trình duyệt trên điện thoại/máy tính thử dịch camera trực tiếp và truy cập bài học. |

---

## 2. Thiết kế và phương pháp nghiên cứu

### 2.1. Khung 4 thành phần cốt lõi của sản phẩm

| Thành phần | Nội dung cốt lõi của hệ thống SignCam Hat |
|---|---|
| **1. Đầu vào** | Hình ảnh ==bàn tay, vai== người khiếm thính và không gian phía trước người mù (từ **Camera OV5647** trên mũ hoặc camera điện thoại/Web); giọng nói tiếng Việt người đối diện (từ **Micro INMP441**). |
| **2. Xử lý** | **Raspberry Pi 4 trên mũ** truyền không dây hình ảnh và âm thanh sang ==App SignCam trên điện thoại==. Điện thoại xử lý toàn bộ AI cục bộ bằng thư viện **MediaPipe** (nhận diện khớp bàn tay, vai và vật cản), **ONNX Runtime** (phân loại ký hiệu) và **Three.js** (điều khiển Robot 3D). |
| **3. Đầu ra** | Kết quả dịch được điện thoại gửi không dây ngược về mũ để ==phát giọng nói qua loa mini== và ==hiển thị chữ tiếng Việt có dấu trên màn hình vành mũ==; đồng thời phát cảnh báo giọng nói + nhịp rung cho người khiếm thị. |
| **4. Ý nghĩa nhân văn** | Giúp người khiếm thính **cất lên tiếng nói rảnh tay**, người khiếm thị **thêm đôi mắt an toàn**, bảo vệ tuyệt đối quyền riêng tư và mở cơ hội học ngôn ngữ ký hiệu miễn phí cho cộng đồng qua Web. |

### 2.2. Kiến trúc phần cứng trên mũ và kết nối không dây

Hệ thống phần cứng được thiết kế theo nguyên lý **tối giản và hoàn toàn không dây** với điện thoại:
- **Bộ trung tâm trên mũ:** ==Raspberry Pi 4 Model B (4GB RAM)== kết hợp **nguồn cấp** gắn trực tiếp trên mũ. Thiết bị này đóng vai trò cầu nối thông minh: **chỉ thu hình ảnh từ camera, thu âm thanh từ micro truyền qua Wi-Fi sang điện thoại**, đồng thời **nhận văn bản và âm thanh phản hồi từ điện thoại** để hiển thị ra màn hình và phát loa.
- **4 thiết bị ngoại vi gắn trực tiếp trên mũ:**
  1. **Camera góc rộng OV5647 (5MP):** Gắn mép trước vành mũ, thu trọn khung hình bàn tay người đeo và cảnh vật phía trước (cấu hình qua thư viện **Picamera2**).
  2. **Màn hình mini TFT ST7735 (1,44 inch):** Gắn mặt trước vành mũ, hiển thị rõ chữ tiếng Việt có dấu giúp người đối diện dễ dàng đọc nội dung ngay lập tức.
  3. **Micro số INMP441:** Gắn vành trước mũ, thu giọng nói người đối diện gửi không dây về điện thoại chuyển thành phụ đề lớn và cử chỉ Robot 3D.
  4. **Loa mini MAX98357A:** Gắn bên hông mũ, phát giọng nói tiếng Việt kết quả dịch ký hiệu và cảnh báo vật cản cho người mù.

### 2.3. Kiến trúc phần mềm: App Điện thoại (Xử lý AI) và Phiên bản Web mở rộng

Để vừa tối ưu hiệu năng cho người dùng đeo mũ, vừa lan tỏa dễ dàng ra cộng đồng, phần mềm được tổ chức thành **hai kênh bổ trợ lẫn nhau**:

- **Kênh 1 — Ứng dụng di động (App SignCam cài trên điện thoại):**  
  Đảm nhận ==toàn bộ quá trình xử lý trí tuệ nhân tạo tại chỗ== cho người dùng mang mũ. Khi kết nối Wi-Fi với mũ, App nhận luồng video và âm thanh để chạy **hai trục chức năng lõi (chiếm 80% trọng tâm)**:
  - **Trục A — Dịch ngôn ngữ ký hiệu VSL hai chiều:** Dùng thư viện **MediaPipe** trích xuất ==21 điểm khớp trên mỗi bàn tay cùng các khớp vai== để nhận biết hình dáng và chuyển động cử chỉ, kết hợp mô hình AI chạy trên **ONNX Runtime** dịch thành câu tiếng Việt tự nhiên rồi gửi ngược về loa và màn hình trên mũ. Ở chiều ngược lại, lời nói người nghe được chuyển thành chữ lớn và ==Robot 3D dựng bằng Three.js minh họa 379 ký hiệu VSL==.
  - **Trục B — Dẫn đường cho người khiếm thị:** Dùng mô hình nhận diện vật thể cục bộ phát hiện ==11/20 nhóm đồ vật sinh hoạt phổ biến== phía trước, ước lượng mức độ gần – xa để cảnh báo kịp thời bằng giọng nói tiếng Việt và nhịp rung; với các đồ vật chưa có trong tập dữ liệu, hệ thống báo rõ "chưa hỗ trợ" để đảm bảo an toàn.
  - **Các chức năng bổ trợ tích hợp gọn:** Ngoài hai trục chính, ứng dụng tích hợp thêm chế độ **học ký hiệu VSL có chấm điểm**, **luyện phát âm trực quan** và **trợ thính lọc tạp âm** trên cùng giao diện chữ lớn dễ dùng.

- **Kênh 2 — Phiên bản Web SignCam (Truy cập mọi lúc trên trình duyệt):**  
  Đây là điểm mở rộng giàu tính thực tiễn cho cộng đồng:
  - ==Dịch trực tiếp không cần cài App hay thiết bị đeo:== Bất kỳ người nghe nào (bác sĩ, giáo viên, người thân, nhân viên tiếp đón) đều có thể mở trình duyệt Web mọi lúc, **đưa camera điện thoại hướng vào người đang dùng ngôn ngữ ký hiệu để dịch ngay** — giúp giao tiếp không bị gián đoạn ngay cả khi người khiếm thính không mang theo mũ hoặc người đối diện chưa cài ứng dụng.
  - ==Học ngôn ngữ ký hiệu và luyện phát âm miễn phí mọi lúc:== Mọi người có thể truy cập Web bất kỳ lúc nào để tự học từ vựng ngôn ngữ ký hiệu qua Robot 3D trực quan và luyện phát âm hoàn toàn miễn phí, góp phần thu hẹp khoảng cách giao tiếp trong xã hội.

---

## 3. Quá trình thực hiện, chế tạo và cải tiến

### 3.1. Bảng linh kiện phần cứng chính trên nguyên mẫu

**Bảng 2. Danh mục linh kiện phần cứng chính và chi phí tham khảo**

| STT | Linh kiện chính | Vai trò trong hệ thống | Giá tham khảo (VNĐ) |
|---|---|---|---|
| 1 | **Raspberry Pi 4 Model B (4GB RAM)** | Bộ trung tâm gắn trên mũ, thu & truyền dữ liệu không dây Wi-Fi | 3.456.000 |
| 2 | **Mô-đun Camera OV5647 (5MP góc rộng)** | Ghi hình bàn tay (dịch VSL) và vật cản phía trước (khiếm thị) | 145.130 |
| 3 | **Màn hình mini TFT ST7735 (1,44 inch)** | Hiển thị phụ đề tiếng Việt có dấu trên vành mũ | ~90.000 |
| 4 | **Micro số INMP441 & Loa mini MAX98357A** | Thu giọng nói người đối diện và phát giọng nói tiếng Việt | ~150.000 |
| 5 | **Thẻ nhớ, nguồn cấp, mũ và vật tư lắp ráp** | Cấp nguồn ổn định và cố định gọn các linh kiện trên mũ | ~500.000 |

### 3.2. Các bài toán thực tế đã giải quyết trong quá trình làm sản phẩm

1. **Giữ trọn góc nhìn bàn tay dưới vành mũ:** Khi để camera ở độ phân giải chữ nhật hẹp, hai bàn tay đưa rộng dễ bị mất khung hình. Nhóm cấu hình **Camera OV5647** ở chế độ khung hình chuẩn 4:3 góc rộng (`640×480`), giúp nhìn rõ cả hai bàn tay và khớp vai đồng thời giảm độ trễ truyền không dây sang điện thoại.
2. **Giảm độ trễ khi truyền không dây sang điện thoại:** Thay vì gửi dồn khung hình gây chậm trễ, hệ thống chỉ lấy khung hình mới nhất theo nhịp xử lý của điện thoại, đảm bảo phản hồi mượt mà khi người dùng ra ký hiệu liên tục.
3. **Hiển thị tiếng Việt có dấu trên màn hình nhỏ:** Chuyển đổi văn bản tiếng Việt sang hình ảnh nét rõ trước khi gửi lên màn hình mini `1,44 inch`, giúp người đối diện dễ đọc trong khoảng cách giao tiếp thông thường.
4. **Đảm bảo tính trung thực ở chế độ khiếm thị:** Thiết lập kiểm tra chặt tên đồ vật để không đoán bừa những vật mô hình chưa học, bảo vệ an toàn cho người khiếm thị khi thử nghiệm.

---

## 4. Kết quả thực hiện, hạn chế và hướng phát triển

### 4.1. Kết quả kiểm chứng sản phẩm

Nhóm đã ==kiểm thử tự động toàn bộ các chức năng cốt lõi== của ứng dụng di động, giao diện Web và luồng truyền nhận không dây của phần cứng, đạt các kết quả chính sau:
- **Phần cứng & kết nối không dây:** Hoàn thiện thiết kế mũ thông minh gắn trực tiếp **Raspberry Pi 4 Model B**, **Camera OV5647**, màn hình mini, micro, loa và nguồn cấp; truyền nhận không dây Wi-Fi hai chiều ổn định với điện thoại mà không cần dùng dây nối.
- **Dịch ngôn ngữ ký hiệu & Robot 3D:** Nhận diện ổn định khớp bàn tay và vai qua thư viện **MediaPipe**; xây dựng thư viện ==379 ký hiệu VSL== cho **Robot 3D** chuyển động mượt mà, không lỗi khớp; giao diện hiển thị chữ lớn dễ đọc.
- **Dẫn đường khiếm thị:** Nhận diện ngoại tuyến ==11/20 nhóm đồ vật sinh hoạt phổ biến== kèm cảnh báo giọng nói tiếng Việt và nhịp rung; thông báo rõ ràng với 9 nhóm đồ vật chưa hỗ trợ.
- **Nền tảng Web cộng đồng:** Hoạt động trực tiếp trên trình duyệt mà không cần cài App, hỗ trợ dịch nhanh qua camera hướng vào người ký hiệu và cho phép học ký hiệu, luyện phát âm miễn phí.
- **Các phép đo thực địa bổ sung trên nguyên mẫu lắp hoàn chỉnh:** `[Điền số liệu thực tế: độ trễ truyền không dây ... ms, độ chính xác thử nghiệm thực tế ... %, phản hồi khảo sát N=...]`.

### 4.2. Hạn chế trung thực và hướng phát triển

- **Hạn chế:** Tập dữ liệu ký hiệu VSL cần mở rộng thêm nhiều người ký ở các vùng miền khác nhau để tăng độ chính xác thực địa; mô hình dẫn đường khiếm thị mới phủ `11/20` nhóm đồ vật phổ biến và cần tiếp tục thử nghiệm thực tế dài ngày.
- **Hướng phát triển:** Thu thập thêm mẫu ký hiệu VSL theo ba miền Bắc – Trung – Nam; bổ sung nhận diện các vật cản đặc thù môi trường Việt Nam; tối ưu trọng lượng và độ gọn của cụm thiết bị trên mũ để người dùng đeo thoải mái suốt cả ngày.

### 4.3. Kết luận và khả năng ứng dụng

Dự án **Mũ thông minh AI SignCam Hat – Trợ lý đa giác quan cho người khuyết tật** đã chứng minh tính khả thi khi kết hợp phần cứng **Raspberry Pi 4 Model B + Camera OV5647** gắn trên mũ, kết nối **không dây hoàn toàn** với **App điện thoại xử lý AI tại chỗ** và **nền tảng Web mở miễn phí**. Sản phẩm giàu ý nghĩa nhân văn, bảo vệ quyền riêng tư và sẵn sàng ứng dụng tại **trường giáo dục chuyên biệt, bệnh viện, cơ quan hành chính công và gia đình**.

---

## TÀI LIỆU THAM KHẢO

1. Tổ chức Y tế Thế giới — WHO (2023–2025), *Báo cáo toàn cầu về suy giảm thính lực và thị lực* (Deafness and hearing loss; Blindness and vision impairment).
2. Tổng cục Thống kê Việt Nam (2023), *Kết quả Điều tra quốc gia về người khuyết tật Việt Nam*.
3. Google AI Edge (2024), *MediaPipe Hand Landmarker & Pose Landmarker Documentation* (https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker).
4. Raspberry Pi Ltd (2024), *Raspberry Pi 4 Model B & Picamera2 Official Documentation* (https://www.raspberrypi.com/documentation/).
5. Bộ Giáo dục và Đào tạo — Dự án QIPEDC, *Từ điển Ngôn ngữ ký hiệu Việt Nam (VSL)*.
