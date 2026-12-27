# KỊCH BẢN THUYẾT TRÌNH KHKT (5 PHÚT) & BỘ CÂU HỎI PHẢN BIỆN
**Dự án:** Hệ thống trợ năng đa phương thức ứng dụng thị giác máy tính, trí tuệ nhân tạo biên và phần cứng nhúng hỗ trợ giao tiếp cho người khiếm thính, khiếm thị (Mũ thông minh AI SignCam Hat)  
**Lĩnh vực:** Máy tính / Hệ thống nhúng  
**Thời lượng mục tiêu:** 5 phút (0:00 – 5:00 | ~785 từ lời nói, khớp 12 slide)  
**Quy chế ẩn danh:** Không nêu tên học sinh, giáo viên hướng dẫn, tên trường hoặc đơn vị dự thi.

---

## PHẦN 1. LỜI THUYẾT TRÌNH KHỚP 12 SLIDE (5 PHÚT)

### Slide 1 — Trang bìa & Giới thiệu sản phẩm *(0:00 – 0:18 | ~45 từ)*
> **[DEMO: Đeo/cầm nguyên mẫu Mũ thông minh SignCam Hat trên tay]**
>
> Kính thưa Ban Giám khảo, chúng em xin trình bày dự án **SignCam Hat** – hệ thống trợ năng đa phương thức kết hợp **trí tuệ nhân tạo biên** và **mũ thông minh đeo đầu**, hỗ trợ giao tiếp hai chiều cho người khiếm thính, luyện phát âm và dẫn đường cho người khiếm thị.

### Slide 2 — Vấn đề nghiên cứu & 4 hạn chế hiện hành *(0:18 – 0:50 | ~85 từ)*
> Tại Việt Nam, người khiếm thính gặp rào cản lớn khi giao tiếp hằng ngày vì đa số người nghe không biết Ngôn ngữ ký hiệu Việt Nam (VSL), còn người khiếm thị lại thiếu thiết bị cảnh báo vật cản tích hợp.
>
> Các giải pháp hiện nay vướng bốn hạn chế: **găng tay cảm biến** cản trở cử động và mất biểu cảm khuôn mặt; **AI đám mây** phụ thuộc Internet và dễ lộ dữ liệu sinh trắc học; **camera thông thường** nhầm lẫn giữa góc nhìn người đeo và người đối diện; và các công cụ trợ năng bị **phân mảnh rời rạc**.

### Slide 3 — Câu hỏi nghiên cứu & 6 tiêu chí thiết kế *(0:50 – 1:12 | ~60 từ)*
> Từ thực tiễn đó, nhóm đặt câu hỏi: *Làm thế nào xử lý thị giác và âm thanh ngay tại thiết bị biên, tách chuẩn hai góc nhìn giao tiếp và tích hợp mũ đeo đầu chi phí thấp?*
>
> Chúng em cụ thể hóa thành sáu tiêu chí **TC-01 đến TC-06**: Riêng tư ngoại tuyến, ngân sách khung hình 60 FPS, không gian đặc trưng 162 chiều, 8 chế độ đa khuyết tật, phần cứng 4 ngoại vi độc lập và giao diện tiếp cận trung thực.

### Slide 4 — Kiến trúc 3 lớp & 8 chế độ trợ năng *(1:12 – 1:45 | ~85 từ)*
> Hệ thống gồm ba lớp liên kết chặt chẽ:
> - **Lớp phần cứng:** Mũ thông minh dùng vi điều khiển `ESP32-S3 N16R8`, phát mạng nội bộ kết nối không dây hoặc cáp USB cục bộ.
> - **Lớp ứng dụng AI biên:** Chạy ngoại tuyến 100% trên trình duyệt và ứng dụng Android, đóng gói sẵn mô hình tại chỗ.
> - **Kiến trúc 8 chế độ:** Hợp nhất dịch góc nhìn thứ nhất, Robot Avatar 3D, quan sát đối diện, học ký hiệu, luyện phát âm, dẫn đường khiếm thị, trợ thính lọc ồn và cài đặt, có bộ quản lý vòng đời tự giải phóng tài nguyên khi chuyển chế độ.

### Slide 5 — AI Biên: Tách 2 góc nhìn 162-D & Phân loại lai 3 tầng *(1:45 – 2:20 | ~95 từ)*
> Điểm cốt lõi ở thuật toán thị giác là **chuẩn hóa hai góc nhìn vào cùng không gian 162 chiều**. Ở góc nhìn người đeo (POV), hệ thống lọc bỏ tay người đối diện thò vào từ mép trên và ngoại suy cẳng tay ảo; ở góc nhìn đối diện, hệ thống lấy trực tiếp khớp vai – khuỷu – cổ tay thật, qua bộ lọc mượt thích ứng và cổng kiểm tra chất lượng khung hình.
>
> Chuỗi cử chỉ được phân đoạn theo năng lượng chuyển động và đi qua **bộ phân loại lai ba tầng**: quy tắc tĩnh không độ trễ, đối sánh DTW thích nghi mẫu ít và mạng nơ-ron biên lượng tử hóa `INT8`.

### Slide 6 — Ngữ pháp VSL hai chiều, Robot 3D & Trợ năng Âm thanh / Khiếm thị *(2:20 – 2:52 | ~85 từ)*
> Để giao tiếp tự nhiên, hệ thống tích hợp **giải mã VSL hai chiều** theo trật tự ngữ pháp Việt Nam và phương ngữ ba miền, điều khiển **Robot 3D** diễn hoạt **379 ký hiệu** nội suy mượt, đạt **153/153 tư thế** không lỗi giải phẫu.
>
> Song song, phân hệ **Trợ thính** lọc tạp âm và cảnh báo tiếng báo cháy, trẻ khóc; phân hệ **Luyện phát âm** đo cao độ giọng nói theo thời gian thực cùng khẩu hình 3D; còn phân hệ **Khiếm thị** phát hiện vật cản tại chỗ, cảnh báo bằng giọng nói và **12 nhịp rung xúc giác**.

### Slide 7 — Phần cứng Mũ thông minh ESP32-S3 N16R8 *(2:52 – 3:20 | ~75 từ)*
> **[DEMO: Chỉ vào từng vị trí camera, màn hình TFT, loa, micro và sạc dự phòng rời trên mũ]**
>
> Trên phần cứng mũ, nhóm thiết kế sơ đồ chân **độc lập 100%**, tránh toàn bộ chân bộ nhớ đệm mở rộng để chạy đồng thời bốn ngoại vi: camera `OV2640` góc rộng ở mép lưỡi trai, màn hình màu `1,44 inch` hiển thị **tiếng Việt có dấu** cho người đối diện đọc ngay, micro kỹ thuật số và loa `3 W`. Vi điều khiển chia tải hai nhân độc lập, dùng sạc dự phòng `5 V` đặt ngoài đầu vừa an toàn nhiệt vừa làm đối trọng.

### Slide 8 — Vòng lặp cải tiến kỹ thuật từ sự cố thực tế *(3:20 – 3:48 | ~75 từ)*
> Quá trình chế tạo trải qua sáu vòng lặp sửa lỗi điển hình:
> - Màn hình mini trắng xóa khi bật camera → tách sang kênh truyền phần mềm độc lập.
> - Tràn bộ đệm và ảnh ngược `180°` → dùng hai bộ đệm ảnh trong RAM mở rộng, nén chất lượng 75 và lật cảm biến quang học.
> - Sụt áp khi bật mạng và loa → giảm công suất phát sóng và giới hạn mức loa an toàn.
> - Trên phần mềm: sửa lỗi đóng băng Robot 3D, hiệu chuẩn bộ chấm điểm `0–100%` và loại bỏ cảnh báo giả ở chế độ khiếm thị.

### Slide 9 — Kết quả kiểm thử định lượng *(3:48 – 4:20 | ~85 từ)*
> Sau kiểm chứng toàn diện, ứng dụng đạt **1.039/1.039 ca kiểm thử** (`1.154/1.154` sau tái cấu trúc), **0 lỗi** kiểm tra kiểu tĩnh và **158 ca** kiểm thử AI/bảo mật đạt yêu cầu.
>
> Trên dữ liệu chuẩn, đối sánh DTW đạt **100%**, `SignNet` đạt **86,13% Top-1 / 100% Top-3** khi chia ngẫu nhiên. Đặc biệt, khi nhóm áp dụng kỷ luật **tách tuyệt đối người ký mới** để chống học vẹt, mô hình đạt **38,46% Top-1 và 58,97% Top-5** trên tập kiểm tra — con số trung thực phản ánh thực tế cần mở rộng thêm nhiều người ký độc lập.

### Slide 10 — Giao diện thực tế & Giá trị nhân văn *(4:20 – 4:38 | ~55 từ)*
> Đây là ba giao diện thực tế đã ẩn danh gồm dịch POV trực tiếp, học ký hiệu có AI chấm điểm `0–100%` và radar dẫn đường khiếm thị `180°`.
>
> Giá trị cốt lõi của sản phẩm nằm ở tính **nhân văn và riêng tư**: rảnh hai tay, xử lý ngoại tuyến, tích hợp nút tắt camera nhanh và từ chối trung thực những đồ vật ngoài phạm vi nhận diện.

### Slide 11 — Hạn chế trung thực & Khả năng ứng dụng *(4:38 – 4:54 | ~65 từ)*
> Nhóm thẳng thắn ghi nhận bốn hạn chế cần hoàn thiện: tốc độ khung hình ở chế độ camera hoạt động đạt **14–21 FPS** (so với **56 FPS** của Avatar độc lập) do chạy chung luồng chính; một số mô hình mới huấn luyện trên dữ liệu tổng hợp; vật thể cục bộ mới phủ **11/20** đồ vật và phần khảo sát thực địa ở **Bảng 6** đang `[Chờ số liệu thực địa]`.
>
> Sản phẩm sẵn sàng ứng dụng tại **trường chuyên biệt**, **quầy tiếp đón bệnh viện – hành chính công** và **gia đình**.

### Slide 12 — Cảm ơn & Mời phản biện *(4:54 – 5:00 | ~20 từ)*
> Phần trình bày của nhóm xin kết thúc tại đây. Chúng em trân trọng cảm ơn và rất mong nhận được câu hỏi góp ý từ Ban Giám khảo.

*(Tổng lượng lời nói: ~805 từ — đọc với tốc độ tự nhiên ~160 từ/phút sẽ hoàn tất trọn vẹn đúng 5 phút, khớp thao tác cầm mẫu mũ thực tế ở Slide 1 và Slide 7).*

---

## PHẦN 2. BỘ 8 CÂU HỎI & TRẢ LỜI PHẢN BIỆN BAN GIÁM KHẢO (Q&A)

### Câu 1: Vì sao nhóm chọn camera gắn mũ (góc nhìn POV) thay vì găng tay cảm biến hay đặt điện thoại trên bàn?
**Trả lời:** Găng tay cảm biến vướng víu, dễ đứt dây uốn và **không thu được biểu cảm khuôn mặt** vốn mang nghĩa nghi vấn, phủ định trong ngôn ngữ ký hiệu VSL. Còn đặt điện thoại trên bàn buộc người khiếm thính phải đứng cố định một chỗ. Gắn camera góc rộng ở mép lưỡi trai giúp người dùng **rảnh hoàn toàn hai tay** khi di chuyển, đồng thời nhóm đã giải được bài toán nhiễu góc nhìn bằng hàm loại bỏ tay người đối diện thò vào từ mép trên khung hình và ngoại suy cẳng tay ảo về cùng không gian 162 chiều.

### Câu 2: Mục tiêu thiết kế nêu 60 FPS nhưng đo thực tế ở chế độ camera/canvas chỉ đạt 14–21 FPS, vậy có ảnh hưởng đến dịch ký hiệu không?
**Trả lời:** Nhóm báo cáo trung thực mức **14–21 FPS** khi bật đồng thời camera và nhận diện điểm mốc bàn tay trên luồng chính của trình duyệt, trong khi Avatar 3D chạy độc lập đạt **56 FPS**. Với cử chỉ tay người bình thường diễn ra trong `0,5–2,5 giây`, mức `15–20 FPS` vẫn cung cấp `10–40 khung hình` cho mỗi cử chỉ — đủ để bộ phân đoạn nội suy về 35 bước thời gian và nhận diện ổn định. Tuy nhiên, để đạt `60 FPS` mượt hơn nữa trên máy cấu hình thấp, hướng phát triển tiếp theo của nhóm là chuyển suy luận thị giác sang luồng nền (Web Worker) và tăng tốc GPU.

### Câu 3: Vì sao kết quả `SignNet` giảm từ 86,13% xuống 38,46% Top-1 khi tách người ký độc lập, còn `SignNet2` ghi nhận 97,20%?
**Trả lời:** Đây chính là điểm trung thực khoa học mà nhóm chủ động kiểm định. Mức **86,13%** xuất hiện khi chia mẫu ngẫu nhiên nên các khung hình của cùng một người ký có mặt ở cả tập huấn luyện và tập kiểm tra. Khi áp dụng **Cổng 1 tách tuyệt đối người ký mới**, độ chính xác phản ánh đúng năng lực tổng quát hóa là **38,46% Top-1 và 58,97% Top-5** trên 36 lớp đa người ký, do nhiều lớp từ vựng hiện mới có ít người mẫu. Còn **97,20%** của `SignNet2` là kết quả nội bộ trên quỹ đạo giáo trình tổng hợp, chưa có ma trận nhầm lẫn trên video người điếc thật — nhóm đã ghi rõ hạn chế này và đang mở rộng thu thập thêm tối thiểu 3–5 người ký độc lập mỗi lớp.

### Câu 4: Màn hình TFT 1,44" bị trắng xóa khi bật camera OV2640 là lỗi phần cứng hay phần mềm, và nhóm đã khắc phục thế nào?
**Trả lời:** Đây là lỗi xung đột tài nguyên chân trên vi điều khiển `ESP32-S3 N16R8`. Ban đầu màn hình dùng chung nhóm chân hoặc chạm vào vùng chân `GPIO 33–37` vốn bị bộ nhớ đệm mở rộng OPI PSRAM chiếm cứng, dẫn đến trắng màn khi camera chạy. Nhóm đã chuyển màn hình sang **giao tiếp nối tiếp phần mềm trên các chân hoàn toàn độc lập (`21, 47, 38, 14`)**, khởi tạo màn hình trước camera, nâng dòng lái chân và giữ camera dùng hai bộ đệm ảnh trong PSRAM — kết quả cả 4 ngoại vi chạy song song ổn định.

### Câu 5: Hệ thống cam kết riêng tư ngoại tuyến, vậy chế độ tìm đồ trực tuyến tùy chọn hoạt động thế nào để không lộ khóa API và ảnh người dùng?
**Trả lời:** Toàn bộ các chế độ cốt lõi (dịch ký hiệu, Robot 3D, học tập, luyện phát âm, trợ thính, cảnh báo vật cản cục bộ) đều xử lý 100% trong bộ nhớ thiết bị, **không cần Internet**. Riêng chế độ tìm đồ thông minh trực tuyến cho người khiếm thị được đặt **mặc định tắt**, chỉ chạy khi người dùng chủ động bật, không lưu trữ lịch sử hình ảnh và sử dụng máy chủ trung gian cấp **mã phiên dùng một lần** (giới hạn thời gian 15 phút), bảo đảm không nhúng khóa bí mật vào mã nguồn ứng dụng (`0` rò rỉ khóa trên `656` tệp).

### Câu 6: Chi phí chế tạo một chiếc mũ hoàn chỉnh khoảng bao nhiêu và pin dùng được bao lâu?
**Trả lời:** Tổng chi phí linh kiện nhúng phổ thông tham khảo tại Việt Nam cho một nguyên mẫu (vi điều khiển `ESP32-S3`, camera góc rộng, màn hình `1,44 inch`, micro số, mạch khuếch đại – loa `3 W`, mũ và dây nối) rơi vào khoảng **430.000 – 720.000 VNĐ** (chưa tính sạc dự phòng). Nhóm cố ý **không gắn pin Li-Po trực tiếp trên đầu** để tránh sinh nhiệt sát thái dương và giảm tải trọng (phần đội đầu ước tính chỉ `~141–185 g`); thời lượng hoạt động tùy thuộc hoàn toàn vào dung lượng sạc dự phòng `5 V USB-C` mà người dùng mang theo trong túi áo.

### Câu 7: Ở chế độ Khiếm thị, nếu người dùng hỏi tìm đồ vật mà mô hình cục bộ chưa học (như chìa khóa hay ví) thì sao?
**Trả lời:** Mô hình phát hiện vật thể cục bộ hiện phủ **11/20 đồ vật sinh hoạt phổ biến** trong chuẩn kiểm thử. Để tránh hiện tượng AI "đoán bừa" gây nguy hiểm cho người khiếm thị, nhóm thiết kế bộ kiểm tra khớp tên vật nghiêm ngặt: nếu người dùng tìm một trong 9 vật chưa được hỗ trợ (như chìa khóa, ví, gậy, thuốc...), hệ thống sẽ **báo thẳng là chưa hỗ trợ** thay vì ép ghép sang một nhãn gần giống.

### Câu 8: Một số chỉ số thực địa ở Bảng 6 vẫn ghi `[Chờ số liệu thực địa]` — nhóm dự kiến đo đạc thế nào trước khi ứng dụng rộng rãi?
**Trả lời:** Chúng em không điền số liệu ước lượng hay giả lập vào các ô chưa đo thực địa. Kế hoạch tiếp theo của nhóm là phối hợp với cơ sở giáo dục chuyên biệt (kèm phiếu đồng ý tham gia nghiên cứu) để hoàn tất đủ 5 phép đo ở Bảng 6: ma trận nhầm lẫn 18 ký hiệu × 5 lần lặp trên người ký thật, đo sai số khoảng cách `0,5–3 m` bằng thước dây cho người khiếm thị, đo độ trễ âm thanh thực địa, kiểm thử thời lượng pin trên Android và khảo sát mức độ hài lòng của người dùng cuối.
