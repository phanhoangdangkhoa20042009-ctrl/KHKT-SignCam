# KỊCH BẢN THUYẾT TRÌNH KHKT (5 PHÚT) & BỘ CÂU HỎI PHẢN BIỆN
**Dự án:** Mũ thông minh AI SignCam Hat – Trợ lý đa giác quan cho người khuyết tật  
**Lĩnh vực:** Hệ thống nhúng  
**Thời lượng mục tiêu:** 5 phút (khớp 12 slide)  
**Quy chế ẩn danh:** Không nêu tên học sinh, giáo viên hướng dẫn, tên trường hoặc đơn vị dự thi.

---

## PHẦN 1. LỜI THUYẾT TRÌNH KHỚP 12 SLIDE (5 PHÚT)

### Slide 1 — Trang bìa & Giới thiệu sản phẩm *(0:00 – 0:20)*
> Kính thưa Ban Giám khảo, chúng em xin trình bày dự án **Mũ thông minh AI SignCam Hat – Trợ lý đa giác quan cho người khuyết tật**, lĩnh vực **Hệ thống nhúng** — kết hợp mũ gắn **Raspberry Pi 4 Model B** và **Camera OV5647** kết nối không dây với **App SignCam trên điện thoại** cùng **nền tảng Web mở miễn phí**.

### Slide 2 — Vấn đề thực tiễn & 4 hạn chế hiện có *(0:20 – 0:50)*
> Người khiếm thính gặp nhiều khó khăn khi giao tiếp ở trường học, bệnh viện vì ít người nghe hiểu Ngôn ngữ ký hiệu Việt Nam (VSL); còn người khiếm thị dễ gặp nguy hiểm do thiếu thiết bị cảnh báo vật cản rảnh tay.
>
> Các giải pháp hiện nay có bốn hạn chế: **găng tay cảm biến** vướng víu; **AI đám mây** cần Internet và dễ lộ hình ảnh riêng tư; **thiết bị thương mại** đắt đỏ, đơn chức năng; và người đối diện khó giao tiếp ngay nếu chưa cài phần mềm chuyên dụng.

### Slide 3 — Câu hỏi nghiên cứu & 5 tiêu chí thiết kế *(0:50 – 1:15)*
> Nhóm đặt câu hỏi: *Làm thế nào xây dựng chiếc mũ thông minh gắn Raspberry Pi 4 kết nối không dây với điện thoại cài App xử lý AI tại chỗ và kèm Web mở, giúp người khiếm thính giao tiếp rảnh tay và người khiếm thị đi lại an toàn?*
>
> Từ đó đề ra **5 tiêu chí TC-01 đến TC-05**: Riêng tư ngoại tuyến trên điện thoại; Phần cứng gọn nhẹ kết nối hoàn toàn không dây; Nhận diện khớp bàn tay và vai dịch hai chiều kèm Robot 3D; Dẫn đường cảnh báo vật cản cho người mù; và Mở rộng dịch trực tiếp, học miễn phí qua Web.

### Slide 4 — Khung 4 cục sản phẩm & Kiến trúc không dây *(1:15 – 1:50)*
> Sản phẩm nổi bật với **4 phần rõ ràng**: Đầu vào từ camera và micro trên mũ; **Raspberry Pi 4 trên mũ** chỉ làm nhiệm vụ thu và truyền **không dây (Wi-Fi)** sang **App SignCam trên điện thoại** xử lý toàn bộ AI tại chỗ, rồi trả kết quả ngược về phát loa và hiện chữ tiếng Việt có dấu trên vành mũ — trao lại sự tự chủ, an toàn và riêng tư.
>
> Song song, **phiên bản Web SignCam** giúp bất kỳ ai mở trình duyệt mọi lúc đều có thể đưa camera dịch trực tiếp người ký hiệu mà **không cần cài App** (kể cả khi người khiếm thính không mang mũ), đồng thời **học ngôn ngữ ký hiệu và luyện phát âm miễn phí**.

### Slide 5 — Trục lõi 1: Dịch ngôn ngữ ký hiệu hai chiều *(1:50 – 2:25)*
> Ở chức năng lõi thứ nhất, **App SignCam trên điện thoại** dùng thư viện **MediaPipe** nhận diện **21 điểm khớp bàn tay và khớp vai**, kết hợp mô hình AI chạy trên **ONNX Runtime** để nhận diện cử chỉ VSL và ghép câu tiếng Việt tự nhiên.
>
> Kết quả được gửi không dây về loa và màn hình mini trên mũ. Ở chiều ngược lại, lời nói của người nghe được chuyển thành chữ lớn và **Robot 3D dựng bằng Three.js** minh họa **379 ký hiệu VSL** mượt mà.

### Slide 6 — Trục lõi 2: Dẫn đường khiếm thị & Chức năng bổ trợ *(2:25 – 2:55)*
> Ở chức năng lõi thứ hai, camera hướng phía trước giúp điện thoại nhận diện ngoại tuyến **11/20 nhóm đồ vật sinh hoạt phổ biến**, cảnh báo vật cản bằng **giọng nói tiếng Việt và nhịp rung định hướng**; những đồ vật chưa hỗ trợ được báo thẳng để đảm bảo an toàn.
>
> Ngoài ra, hệ thống tích hợp gọn các tính năng bổ trợ: **học ký hiệu VSL, luyện phát âm trực quan và trợ thính lọc tạp âm**.

### Slide 7 — Thiết kế phần cứng gắn trên mũ (Raspberry Pi 4 + OV5647) *(2:55 – 3:25)*
> Toàn bộ phần cứng được gắn gọn trực tiếp trên mũ gồm **Raspberry Pi 4 Model B (4GB)**, **Camera góc rộng OV5647 (5MP)** ở mép vành mũ, **màn hình mini TFT ST7735 (1,44 inch)** hiển thị tiếng Việt có dấu phía trước, **micro INMP441**, **loa mini MAX98357A** và nguồn cấp.
>
> Mũ kết nối **hoàn toàn không dây (Wi-Fi)** với điện thoại — không có dây nối rườm rà, giúp người đeo cử động hai tay hoàn toàn thoải mái.

### Slide 8 — Các cải tiến kỹ thuật từ bài toán thực tế *(3:25 – 3:50)*
> Trong quá trình chế tạo, nhóm đã giải quyết bốn vấn đề thực tế:
> - Chọn khung hình chuẩn 4:3 góc rộng cho Camera OV5647 để không bị cắt mất bàn tay khi ký hiệu.
> - Tối ưu truyền khung hình mới nhất qua Wi-Fi để giảm độ trễ giữa mũ và điện thoại.
> - Hiển thị rõ chữ tiếng Việt có dấu trên màn hình mini 1,44 inch.
> - Thiết lập cơ chế báo rõ "chưa hỗ trợ" với đồ vật ngoài phạm vi nhận diện khiếm thị.

### Slide 9 — Kết quả kiểm chứng sản phẩm *(3:50 – 4:15)*
> Nhóm đã **kiểm thử tự động toàn bộ chức năng cốt lõi** trên App điện thoại, giao diện Web và luồng truyền nhận không dây của phần cứng.
>
> Kết quả nổi bật gồm thư viện **Robot 3D 379 ký hiệu VSL** chuẩn giải phẫu, nhận diện ngoại tuyến **11/20 nhóm đồ vật** cho người khiếm thị, 4 thiết bị ngoại vi trên mũ hoạt động đồng bộ, và chi phí linh kiện chính minh bạch (**Raspberry Pi 4B 3.456.000đ**, **Camera OV5647 145.130đ**).

### Slide 10 — Giao diện thực tế ẩn danh & Giá trị cộng đồng *(4:15 – 4:35)*
> Đây là các giao diện thực tế đã ẩn danh: dịch ký hiệu góc nhìn người đeo, Robot 3D biểu diễn VSL và dẫn đường khiếm thị.
>
> Điểm đáng quý nhất là tính **nhân văn và dễ tiếp cận**: xử lý riêng tư tại chỗ trên điện thoại và mở rộng hoàn toàn miễn phí trên Web để ai cũng có thể giao tiếp, học ký hiệu và luyện phát âm mọi lúc.

### Slide 11 — Hạn chế trung thực & Khả năng ứng dụng *(4:35 – 4:53)*
> Nhóm thẳng thắn ghi nhận cần mở rộng thêm dữ liệu người ký theo 3 miền Bắc – Trung – Nam, bổ sung thêm đồ vật quen thuộc cho người khiếm thị và tiếp tục đo kiểm thực địa trên nguyên mẫu hoàn chỉnh (`[Điền số liệu thực tế: ...]`).
>
> Sản phẩm sẵn sàng ứng dụng tại **trường giáo dục chuyên biệt, bệnh viện, quầy tiếp đón hành chính công và gia đình**.

### Slide 12 — Cảm ơn & Mời phản biện *(4:53 – 5:00)*
> Phần trình bày của nhóm xin kết thúc tại đây. Chúng em trân trọng cảm ơn và rất mong nhận được góp ý từ Ban Giám khảo.

---

## PHẦN 2. BỘ 6 CÂU HỎI & TRẢ LỜI PHẢN BIỆN BAN GIÁM KHẢO (Q&A)

### Câu 1: Vì sao Raspberry Pi 4 trên mũ không tự chạy AI luôn mà truyền không dây sang điện thoại xử lý?
**Trả lời:** Toàn bộ việc xử lý AI đặt trên **App SignCam ở điện thoại** giúp tận dụng chip xử lý và màn hình cảm ứng sẵn có của điện thoại, giảm tải nhiệt và tiết kiệm điện cho mũ, đồng thời giúp mũ chỉ tập trung thu – phát không dây ổn định (camera, micro, loa và màn hình mini).

### Câu 2: Nếu người khiếm thính quên mang mũ hoặc người đối diện chưa cài App thì giao tiếp thế nào?
**Trả lời:** Đó chính là lý do nhóm xây dựng thêm **phiên bản Web SignCam**. Bất kỳ ai chỉ cần mở trình duyệt trên điện thoại hoặc máy tính, hướng camera vào người đang dùng ngôn ngữ ký hiệu là có thể dịch ngay lập tức mà **không cần cài ứng dụng**, đồng thời mọi người có thể vào Web bất cứ lúc nào để **học ngôn ngữ ký hiệu và luyện phát âm miễn phí**.

### Câu 3: Hệ thống nhận diện những bộ phận nào của cơ thể khi dịch ngôn ngữ ký hiệu?
**Trả lời:** Hệ thống sử dụng thư viện **MediaPipe** để tập trung nhận diện **21 điểm khớp trên mỗi bàn tay và các khớp vai** — vừa giúp tốc độ xử lý nhanh trên điện thoại, vừa bảo vệ tối đa quyền riêng tư của người dùng.

### Câu 4: Mũ kết nối với điện thoại bằng dây hay không dây?
**Trả lời:** Mũ kết nối **hoàn toàn không dây qua Wi-Fi** với điện thoại: mũ truyền hình ảnh camera và âm thanh micro sang điện thoại, rồi nhận lại chữ tiếng Việt và giọng nói để hiển thị trên màn hình mini và phát ra loa, hoàn toàn gọn nhẹ và không vướng víu.

### Câu 5: Chế độ khiếm thị xử lý thế nào nếu người dùng hỏi đồ vật mà hệ thống chưa học?
**Trả lời:** Mô hình cục bộ hiện nhận diện ngoại tuyến **11/20 nhóm đồ vật sinh hoạt phổ biến**. Với những đồ vật chưa hỗ trợ, hệ thống sẽ **báo thẳng là chưa hỗ trợ** thay vì đoán bừa, đảm bảo an toàn cho người khiếm thị.

### Câu 6: Chi phí phần cứng chính của mũ khoảng bao nhiêu?
**Trả lời:** Hai linh kiện chính gồm **Raspberry Pi 4 Model B (4GB)** giá tham khảo **3.456.000 VNĐ** và **Camera OV5647 (5MP)** giá **145.130 VNĐ**, cộng màn hình mini TFT, micro, loa và phụ kiện lắp mũ — thấp hơn nhiều lần so với các thiết bị trợ năng thương mại nhập khẩu, trong khi ứng dụng di động và bản Web học ký hiệu hoàn toàn miễn phí cho cộng đồng.
