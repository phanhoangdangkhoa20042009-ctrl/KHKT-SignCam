### ĐỢT 3: TÓM TẮT & POSTER (PHỤ LỤC IIIb & VII - ẨN DANH TUYỆT ĐỐI)

[ĐIỀN VÀO: Phụ lục IIIb -> Báo cáo tóm tắt (BẮT BUỘC KHÔNG QUÁ 300 CHỮ - tự đếm chữ)]
Tên dự án dự thi: Hệ thống trợ năng đa phương thức ứng dụng thị giác máy tính, trí tuệ nhân tạo biên và phần cứng nhúng hỗ trợ giao tiếp cho người khiếm thính, khiếm thị (SignCam)
Lĩnh vực dự thi: Máy tính
Tóm tắt kết quả:
- Mục tiêu: Nghiên cứu hệ thống trợ năng đa phương thức tại biên kết hợp mũ ESP32-S3, hỗ trợ người khiếm thính giao tiếp ngôn ngữ ký hiệu (VSL), luyện nói, trợ thính và giúp người khiếm thị tránh vật cản.
- Phương pháp nghiên cứu: Phát triển ứng dụng 8 chế độ chạy MediaPipe, ONNX Runtime ngoại tuyến: lọc One-Euro, vector 162 chiều, phân đoạn 35 bước; nhận diện lai (DTW, SignNet, SignNet2), giải mã VSL, Avatar 3D, DSP trợ thính, EfficientDet.
- Quá trình thực hiện: Xây dựng phần mềm Vite/TypeScript, gói Android, đường ống PyTorch/ONNX và mũ ESP32-S3 FreeRTOS tích hợp OV2640, TFT ST7735 tiếng Việt, micro INMP441, loa MAX98357A.
- Kết quả chính: Đạt 618/618 Vitest, 103/106 Pytest, ổn định 4 ngoại vi. Trên VOYA_VSL thực, DBA DTW đạt 100%, SignNet INT8 đạt 86,13% Top-1, 100% Top-3 (0,40 ms); SignNet2 INT8 (1,19 ms) phủ 102 ký hiệu giáo trình trên dữ liệu tổng hợp. Trình duyệt 14–56 FPS; thực nghiệm: [Điền số liệu thực tế: ...].
- Ý nghĩa/Kết luận: Giải pháp giúp người khiếm thính, khiếm thị giao tiếp tự chủ, bảo mật tại biên, sẵn sàng thử nghiệm thực địa.

[ĐIỀN VÀO: Phụ lục VII -> Poster điện tử đúng 04 trang (Viết gạch đầu dòng súc tích + gợi ý chèn sơ đồ/hình ảnh kèm chú thích nguồn chuẩn)]
Tên dự án dự thi: Hệ thống trợ năng đa phương thức ứng dụng thị giác máy tính, trí tuệ nhân tạo biên và phần cứng nhúng hỗ trợ giao tiếp cho người khiếm thính, khiếm thị (SignCam)
Lĩnh vực dự thi: Máy tính

- Trang 1: Mục tiêu & Phương pháp nghiên cứu
  - **Đặt vấn đề & Mục tiêu nhân văn:**
    - Khắc phục rào cản giao tiếp một chiều giữa người khiếm thính và cộng đồng do khác biệt trật tự ngữ pháp VSL – tiếng Việt, đồng thời hỗ trợ người khiếm thị nhận diện vật cản, định hướng di chuyển trong đời sống hằng ngày.
    - Thiết kế hệ thống trợ năng đa phương thức chạy ngoại tuyến tại biên (Edge-AI), bảo đảm quyền riêng tư dữ liệu camera/micro tại chỗ và kết nối mũ đeo nhúng ESP32-S3 chi phí hợp lý.
  - **Phương pháp nghiên cứu & Kiến trúc thuật toán:**
    - Tổ chức phần mềm đa nền tảng (Web/PWA Vite + Android Capacitor 8.5.2) gồm 8 chế độ chuyên biệt: dịch góc nhìn thứ nhất (`pov-speak`), Avatar 3D (`pov-avatar`), quan sát đối diện (`observer`), học ký hiệu (`learn`), luyện phát âm (`speech-tutor`), dẫn đường khiếm thị (`blind`), trợ thính (`hearing`) và cài đặt (`settings`).
    - Tiền xử lý thị giác: hạ phân giải khung hình xuống 256×192, lọc `OneEuroFilter`, bám sát người ký hiệu chính `PrimarySignerTracker` (trọng số 0,45 tâm + 0,35 diện tích + 0,20 thời gian), kiểm soát nhiễu qua Quality Gate 3 và lọc tay người đối diện (Ego-filter).
    - Nhận diện VSL lai đa tầng: trích xuất vector 162 chiều bất biến xoay/tỉ lệ -> phân đoạn chuyển động `MotionSegmenter` (Top-20 năng lượng khớp, FSM 3 trạng thái) -> nội suy tuyến tính 35 bước thời gian -> kết hợp 8 luật tĩnh (độ trễ 0), Sakoe-Chiba DTW (`band = 7`, phân cụm hình bàn tay), `SignNet INT8` (1D-CNN + Bi-LSTM, 161 lớp `VOYA_VSL`) và `SignNet2 INT8` (SpatialProjection + MS-TCN giãn nở `[1,2,4]` + Bi-GRU + Attention, 102 lớp giáo trình) -> `DecisionGate` (`margin >= 0,10`), `VslBeamSearchDecoder` (`beam = 8`), thích nghi phương ngữ Bắc/Trung/Nam và bộ chuyển đổi ngữ pháp VSL FST hai chiều.
    - Trợ năng đa giác quan đi kèm: Avatar 3D VRM (`Three.js` + `Kalidokit`, dự phòng 2D Canvas), bộ lọc trợ thính Web Audio DSP (thông dải 220–3600 Hz, nén `-28 dB`, lọc nhiễu phổ), luyện nói (`FaceLandmarker` 478 điểm + dò cao độ YIN F0 70–600 Hz), `AcousticGuardian` cảnh báo âm thanh khẩn cấp và dẫn đường khiếm thị (`EfficientDet-Lite0`, radar 180°, ước lượng thời gian va chạm TTC, 12 mẫu rung xúc giác).
  - **Gợi ý chèn sơ đồ/hình ảnh (Trang 1):**
    - `[Gợi ý chèn Sơ đồ 1.1: Sơ đồ khối tổng thể hệ thống SignCam từ mũ đeo ESP32-S3 -> lõi xử lý Edge-AI 8 chế độ -> các kênh phản hồi thị giác/âm thanh/xúc giác]`
      *Chú thích nguồn: "Sơ đồ do nhóm tác giả tự thiết kế."*
    - `[Gợi ý chèn Sơ đồ 1.2: Luồng thuật toán nhận diện ký hiệu VSL (256×192 -> 162-D -> MotionSegmenter 35 bước -> DTW / SignNet2 INT8 -> Beam Search & FST)]`
      *Chú thích nguồn: "Sơ đồ thuật toán do nhóm tác giả tự thiết kế."*

- Trang 2: Quá trình thực hiện
  - **Xây dựng phần mềm & Đường ống học máy:**
    - Phát triển 237 tệp nguồn giao diện/logic JS/TypeScript, tích hợp `MediaPipe Tasks Vision` (`/wasm/`) và `ONNX Runtime Web` (`/ort-wasm/`) cùng 14 tệp mô hình cục bộ (`50,42 MiB` / `52,87 MB`), không phụ thuộc máy chủ ngoài ở lõi nhận diện; đóng gói ứng dụng Android (`SignCamHat.apk`).
    - Xây dựng 88 tệp Python (61 mô-đun, 27 kiểm thử) dùng `PyTorch 2.15`, `PyTorch Lightning`, `scikit-learn` nạp dữ liệu thực (`VOYA_VSL` 1.932 mẫu huấn luyện / 966 mẫu kiểm thử, `InSing1`, `ASL`, `ESC-50`, `DonateACry`), đồng thời số hóa 162 trang giáo trình VSL thành bộ phân cấp 10 chủ đề / 102 ký hiệu tổng hợp động học để huấn luyện `SignNet2` 5 giai đoạn (300 epoch) và lượng tử hóa INT8.
  - **Chế tạo phần cứng nhúng ESP32-S3 (`FW_VERSION = "2026-11-19-STABLE-ALL4"`):**
    - Tích hợp 4 thiết bị ngoại vi trên vi điều khiển `ESP32-S3-WROOM-1 N16R8` (240 MHz lõi kép, 16 MB Flash, 8 MB Octal PSRAM) cấp nguồn USB-C 5V: Camera OV2640 DVP 8-bit (`XCLK=15`, `SIOD=4`, `SIOC=5`, `PCLK=13`, `VSYNC=6`, `HREF=7`, `D0..D7=11,9,8,10,12,18,17,16`), TFT ST7735 1,44" (`SCLK=21`, `MOSI=47`, `CS=GND`, `DC=38`, `RST=14`, bộ font `vietnamese_font.h` 134 ký tự tiếng Việt có dấu), Micro I2S1 INMP441 (`SCK=40`, `WS=41`, `SD=42`, 3,3V) và Loa I2S0 MAX98357A (`DIN=1`, `BCLK=2`, `LRC=39`, 5V).
  - **Khắc phục lỗi kỹ thuật & Kiểm soát chất lượng:**
    - Tách màn hình TFT sang Software SPI độc lập để triệt tiêu xung đột DVP camera và né nhóm chân khóa `GPIO 33–37` của Octal PSRAM; chuyển khung hình OV2640 sang `RGB565 VGA 640×480` trên 2 bộ đệm PSRAM kèm nén `frame2jpg(75)` để loại bỏ lỗi tràn đệm `FB-OVF`.
    - Cố định ổn định nguồn bằng giảm công suất phát Wi-Fi `2 dBm` và xử lý Brownout; phân tách FreeRTOS hai lõi (Core 0: SoftAP `192.168.4.1`, HTTP :80, WebSocket :81; Core 1: Camera, TFT, Audio, USB Serial `921600` baud).
    - Khắc phục lỗi logic phần mềm: loại bỏ điểm giả định ở `GestureEvaluator`, chỉ cho phép `VoiceObjectFinder` nhận diện trung thực 11/20 vật dụng thuộc nhãn COCO (báo không hỗ trợ với 9 vật dụng ngoài tập COCO), nối `SignNetInference` vào vòng lặp nhận diện chính và xác thực 32 ảnh chụp giao diện trên 4 kích thước màn hình.
  - **Gợi ý chèn sơ đồ/hình ảnh (Trang 2):**
    - `[Gợi ý chèn Hình 2.1: Sơ đồ phân bổ GPIO và đấu nối 4 ngoại vi trên ESP32-S3 N16R8 (tệp sơ đồ xác nhận: docs/hardware/so_do_moi_sau_khi_chuyen_day.png, minh họa tách bus SPI màn hình và tránh GPIO 33–37)]`
      *Chú thích nguồn: "Sơ đồ mạch điện tử do nhóm tác giả tự thiết kế."*
    - `[Gợi ý chèn Hình 2.2: Ảnh chụp cận cảnh thực tế bo mạch ESP32-S3 N16R8 và cụm ngoại vi (tham khảo circuit_diagrams/real_hardware/user_board_cropped.png, real_all_modules.png và chụp bổ sung ảnh nguyên mẫu đang cấp nguồn hiển thị chữ tiếng Việt có dấu trên màn hình TFT ST7735) — tuyệt đối không chụp khuôn mặt người]`
      *Chú thích nguồn: "Ảnh chụp phần cứng thực tế do học sinh tự thực hiện."*

- Trang 3: Kết quả
  - **Kết quả kiểm thử phần mềm & Phần cứng đồng thời:**
    - Kiểm thử tự động đạt **618/618** bài kiểm thử Vitest (84 tệp), **0** lỗi kiểm tra kiểu TypeScript, **103/106** bài kiểm thử Pytest (3 bài bỏ qua do tệp PDF sách quét đã được tách ảnh sẵn) và **3/3** kiểm tra gói phát hành `v2.9.0`.
    - Nguyên mẫu ESP32-S3 vận hành đồng thời ổn định cả 4 ngoại vi (Camera OV2640 VGA ~24–33,6 KB/khung hình, màn hình TFT ST7735 chạy từng từ tiếng Việt tối đa 16 từ, Micro INMP441 16 kHz, Loa MAX98357A phát âm thanh 16 kHz).
  - **Kết quả định lượng các mô hình AI (phân biệt minh bạch dữ liệu thực và tổng hợp):**
    - *Dữ liệu thực tế:* Trên `VOYA_VSL` (161 lớp, 966 mẫu kiểm thử), DBA DTW đạt **100%** (tỉ số phân tách 54,26), `SignNet INT8` đạt **86,13% Top-1 / 100% Top-3** (**0,40 ms/lượt** CPU 1 luồng); `InSing1` (13 lớp, 1.950 mẫu) đạt **99,95%**; `ASL` (26 lớp, 1.016 mẫu) đạt **95,37%**; âm thanh `ESC-50` (6 lớp, 90 mẫu) đạt **82,22%**; `DonateACry` (5 lớp, 30 mẫu) đạt **43,33%**; mô hình ngôn ngữ VSL Trigram đạt **perplexity 7,67**.
    - *Dữ liệu tổng hợp/tăng cường:* `SignNet2 INT8` (102 lớp giáo trình VSL, `2,10 MiB`, **1,19 ms** WASM SIMD) được huấn luyện trên quỹ đạo động học tổng hợp 5 giai đoạn (`model_registry.json` ghi nhận nội bộ **97,20%**, chưa có báo cáo đánh giá độc lập trên người thật); `VN Tone`, `VN Currency`, `NMM` đạt **100%** và `VisionNet INT8` đạt **57%** trên tập tổng hợp (chưa đánh giá trên dữ liệu thực).
  - **Tốc độ xử lý & Phép đo thực địa:**
    - Kiểm thử Playwright đo được **14–31 FPS** (canvas Avatar) / **15–21 FPS** (chế độ Learn/Speech có camera) / **56 FPS** (Avatar headless), chưa đạt mục tiêu **60 FPS** khi bật đầy đủ MediaPipe trên trình duyệt; **24/24** tư thế Robot Avatar 3D hiển thị chính xác; phép thử camera sơ bộ xác nhận **3/18** ký hiệu POV (`chao_ban` 93%, `tuyet_voi` 94%, `chien_thang` 92%) và **4/11** vật thể COCO.
    - Dữ liệu thử nghiệm trên người dùng thực tế: `[Điền số liệu thực tế: ma trận nhầm lẫn POV/Observer 18 ký hiệu, sai số ước lượng khoảng cách 0,5–3 m, điểm luyện phát âm trực tiếp, tốc độ FPS trên thiết bị Android và khảo sát mức độ hài lòng]`.
  - **Gợi ý chèn sơ đồ/hình ảnh (Trang 3):**
    - `[Gợi ý chèn Biểu đồ 3.1: Biểu đồ so sánh độ chính xác và độ trễ suy luận (ms) giữa các mô hình trên dữ liệu thực (VOYA_VSL, InSing1, ASL, ESC-50) và thông số độ trễ/nhóm tổng hợp (SignNet2 INT8, VisionNet INT8)]`
      *Chú thích nguồn: "Biểu đồ kết quả kiểm thử do nhóm tác giả tự lập từ dữ liệu thực nghiệm."*
    - `[Gợi ý chèn Hình 3.2: Ảnh chụp giao diện ứng dụng SignCam ở các chế độ Dịch Avatar 3D VRM, Radar dẫn đường 180° và Luyện phát âm (ảnh chụp giao diện sạch, cắt bỏ nhãn slug triển khai nếu có) — không chứa khuôn mặt người]`
      *Chú thích nguồn: "Ảnh chụp giao diện hệ thống do học sinh tự thực hiện."*

- Trang 4: Ý nghĩa/Kết luận
  - **Giá trị nhân văn & Lợi ích cộng đồng:**
    - Giảm rào cản giao tiếp hai chiều cho người khiếm thính thông qua dịch VSL sang giọng nói/chữ hiển thị trực tiếp trên mũ và dịch lời nói sang Avatar 3D, kết hợp luyện phát âm trực quan bằng phản hồi cao độ YIN và khẩu hình 3D.
    - Nâng cao tính độc lập và an toàn di chuyển cho người khiếm thị bằng cảnh báo va chạm thời gian thực kết hợp dẫn đường âm thanh và 12 mẫu rung xúc giác phân biệt ngữ cảnh.
    - Đặt người dùng yếu thế làm trung tâm: toàn bộ luồng thị giác/âm thanh lõi chạy cục bộ không gửi máy chủ ngoài, hỗ trợ nút tắt camera tức thì và kiểm soát trung thực giới hạn nhận diện để tránh cảnh báo sai lệch.
  - **Kết luận khoa học – kỹ thuật:**
    - Đề tài chứng minh tính khả thi của việc kết hợp DTW thích nghi, mạng nơ-ron lượng tử hóa INT8 (`0,30–2,10 MiB`) và bộ giải mã ngữ pháp VSL trên thiết bị biên phổ thông cùng phần cứng ESP32-S3, được bảo chứng qua 618/618 kiểm thử Vitest và 103/106 kiểm thử Pytest.
  - **Hạn chế tồn tại & Hướng phát triển:**
    - Hạn chế cần khắc phục: hiệu năng trình duyệt mới đạt **14–31 FPS** (canvas Avatar) / **15–21 FPS** (Learn/Speech có camera) / **56 FPS** (Avatar headless), chưa đạt mục tiêu 60 FPS (cần tối ưu Worker/WebGPU); `SignNet2` mới huấn luyện trên quỹ đạo tổng hợp từ giáo trình và chưa có báo cáo đánh giá độc lập trên người thật; `EfficientDet-Lite0` chưa bao phủ 9 vật dụng đặc thù ngoài COCO (gậy, kính, cầu thang, thuốc...); giao tiếp BLE NUS và mạch LED hồng ngoại 850 nm mới dừng ở mức thiết kế phía ứng dụng/sơ đồ mạch.
    - Hướng phát triển tiếp theo: thu thập bộ dữ liệu ký hiệu từ người khiếm thính Việt Nam thực tế; huấn luyện mô hình nhận diện vật dụng chuyên biệt cho người khiếm thị; hoàn thiện tích hợp BLE tiết kiệm năng lượng lên firmware ESP32-S3 và triển khai đánh giá thực địa `[Điền số liệu thực tế: kế hoạch thử nghiệm cộng đồng và phản hồi người sử dụng]`.
  - **Gợi ý chèn sơ đồ/hình ảnh (Trang 4):**
    - `[Gợi ý chèn Sơ đồ 4.1: Sơ đồ tác động nhân văn và lộ trình phát triển tiếp theo (Edge-AI bảo mật -> Tối ưu 60 FPS WebGPU -> Dữ liệu VSL cộng đồng thực tế)]`
      *Chú thích nguồn: "Sơ đồ do nhóm tác giả tự thiết kế."*
