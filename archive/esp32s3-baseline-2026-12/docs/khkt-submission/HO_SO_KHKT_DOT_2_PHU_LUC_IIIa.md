### ĐỢT 2: BÁO CÁO KẾT QUẢ CHÍNH (PHỤ LỤC IIIa - ẨN DANH TUYỆT ĐỐI)

[ĐIỀN VÀO: Phụ lục IIIa -> Toàn bộ báo cáo (Định dạng vừa vặn tối đa 15 trang A4, Times New Roman cỡ 13, giãn dòng đơn)]

BÁO CÁO KẾT QUẢ THỰC HIỆN DỰ ÁN

**Tên dự án dự thi:** Hệ thống trợ năng đa phương thức ứng dụng thị giác máy tính, trí tuệ nhân tạo biên và phần cứng nhúng hỗ trợ giao tiếp cho người khiếm thính, khiếm thị (SignCam)

**Lĩnh vực dự thi:** Máy tính

---

## 1. Vấn đề nghiên cứu cần giải quyết

### 1.1. Bối cảnh thực tiễn và giá trị nhân văn – xã hội

Tại Việt Nam, người khiếm thính, khiếm thanh (`[Điền số liệu thống kê thực tế theo nguồn chính thống về số lượng người khiếm thính/khiếm thị: ...]`) và người khiếm thị vẫn gặp nhiều rào cản trong tiếp cận giáo dục, y tế, dịch vụ công và giao tiếp cộng đồng. Người khiếm thính giao tiếp chủ yếu bằng Ngôn ngữ ký hiệu Việt Nam (VSL) có cấu trúc ngữ pháp thị giác – không gian riêng (trật tự Thời gian – Chủ ngữ – Tân ngữ – Động từ – Phủ định, kết hợp biểu cảm khuôn mặt), trong khi đa số người nghe không hiểu ký hiệu. Ngược lại, người khiếm thính khó tiếp nhận lời nói trong môi trường nhiễu ồn và dễ bỏ lỡ tín hiệu cảnh báo an toàn như còi báo cháy, tiếng gõ cửa, trẻ khóc hay tiếng kêu cứu. Với người khiếm thị hoặc đa khuyết tật, nhu cầu nhận biết vật cản phía trước, định vị đồ vật sinh hoạt và tiếp cận bài học ký hiệu qua âm thanh mô tả vẫn thiếu giải pháp đồng bộ.

Từ góc độ nhân văn, một hệ thống trợ năng bền vững cần trao quyền giao tiếp hai chiều trực tiếp cho người khuyết tật mà không phụ thuộc phiên dịch viên, tôn trọng tuyệt đối quyền riêng tư sinh trắc học (hình ảnh khuôn mặt, bàn tay, giọng nói) và có chi phí phổ cập để học sinh, người lao động thu nhập thấp hoặc cơ sở giáo dục chuyên biệt ở khu vực hạn chế Internet đều tiếp cận được.

### 1.2. Hạn chế của các giải pháp hỗ trợ hiện hành

1. **Găng tay cảm biến (Data Glove):** Cồng kềnh, dễ đứt dây cảm biến uốn/IMU khi cử động liên tục và không thu nhận được chỉ dấu phi thủ công trên khuôn mặt (nhướng mày, lắc đầu, khẩu hình) vốn mang ý nghĩa ngữ pháp bắt buộc trong VSL.
2. **Ứng dụng AI đám mây (Cloud Vision/ASR):** Gửi luồng video và âm thanh lên máy chủ từ xa gây trễ phản hồi mạng, tiêu tốn băng thông, ngừng hoạt động khi mất Internet và tiềm ẩn nguy cơ lộ lọt dữ liệu cá nhân nhạy cảm.
3. **Nhầm lẫn góc nhìn không gian (Perspective Ambiguity):** Các mô hình nhận dạng phổ biến chỉ huấn luyện ở góc nhìn người đối diện. Khi đặt camera trên thiết bị đeo của người khiếm thính (góc nhìn thứ nhất — POV), bàn tay bị đảo hướng, tay người đối diện dễ lọt từ mép trên khung hình và thiếu khớp vai – khuỷu tay, làm giảm mạnh độ chính xác.
4. **Phân mảnh theo từng nhóm khuyết tật:** Các công cụ dịch ký hiệu, máy trợ thính, luyện phát âm và dẫn đường khiếm thị thường tách rời thành nhiều thiết bị, ứng dụng riêng lẻ.

### 1.3. Câu hỏi nghiên cứu và hệ tiêu chí thiết kế

Nghiên cứu giải quyết câu hỏi: *Làm thế nào để xây dựng một hệ sinh thái trợ năng đa phương thức xử lý thị giác máy tính và âm thanh ngay tại thiết bị biên (Edge-AI), hoạt động ngoại tuyến cho tác vụ cốt lõi, phân tách chính xác góc nhìn POV/Đối diện và tích hợp được phần cứng đeo đầu chi phí thấp hiển thị tiếng Việt có dấu?*

| Nhóm tiêu chí | Mã | Yêu cầu thiết kế kỹ thuật và sử dụng |
| :--- | :---: | :--- |
| **Riêng tư & Ngoại tuyến** | TC-01 | Xử lý luồng camera, tọa độ khớp và âm thanh DSP cục bộ trên thiết bị người dùng; không gửi dữ liệu sinh trắc học ra ngoài trong các tác vụ cốt lõi. |
| **Hiệu năng & Độ chính xác** | TC-02 | Khung ngân sách mục tiêu 60 FPS (`16,66 ms`/khung) kèm điều phối tải thích ứng; nhận dạng lai 3 tầng (quy tắc tĩnh + DTW phân tầng + ONNX INT8) triệt tiêu lặp từ. |
| **Đa góc nhìn & Ngữ pháp VSL** | TC-03 | Tách biệt luồng đặc trưng 162 chiều cho POV (lọc tay đối diện, ngoại suy cẳng tay ảo) và Đối diện (khớp vai–khuỷu–cổ tay thật); chuyển ngữ VSL hai chiều và phương ngữ Bắc/Trung/Nam. |
| **Bao trùm đa khuyết tật** | TC-04 | Hợp nhất 8 chế độ hỗ trợ người khiếm thính (dịch VSL, Avatar 3D, trợ thính DSP, cảnh báo âm thanh), người luyện phát âm (F0 YIN + khẩu hình 3D) và người khiếm thị (nhận diện vật thể, TTC, rung xúc giác, bài học âm thanh). |
| **Phần cứng đeo công thái học** | TC-05 | Vận hành đồng thời 4 ngoại vi trên `ESP32-S3 N16R8` (Camera OV2640 VGA, TFT tiếng Việt có dấu, micro INMP441, loa 3W), phân bố đối trọng trước–sau và cấp nguồn `5V USB-C` ổn định. |
| **Tiếp cận & Trung thực UI** | TC-06 | Hỗ trợ 4 cỡ chữ (14–20 px), 3 giao diện tương phản, nhãn ARIA, phím tắt và báo cáo trung thực giới hạn nhận diện (không tạo cảnh báo giả). |

*Bảng 1: Hệ tiêu chí kỹ thuật và sử dụng của hệ thống SignCam (Nguồn: Nhóm tác giả xây dựng từ phân tích thực trạng).*

---

## 2. Thiết kế và phương pháp nghiên cứu

### 2.1. Phân tích – so sánh phương án công nghệ

| Khía cạnh | Phương án loại bỏ | Phương án SignCam lựa chọn | Cơ sở kỹ thuật |
| :--- | :--- | :--- | :--- |
| **Thu nhận cử chỉ** | Găng tay Flex/IMU | Camera góc rộng (mũ đeo/điện thoại) + MediaPipe cục bộ | Không cản trở vận động, thu đồng thời bàn tay, dáng người và biểu cảm khuôn mặt. |
| **Thực thi mô hình AI** | Cloud Inference | Edge-AI cục bộ trên WASM/WebGL (MediaPipe + ONNX Runtime Web INT8) & Android Capacitor | Độ trễ suy luận mức mili-giây, chạy ngoại tuyến và bảo mật hình ảnh tại chỗ. |
| **Phân loại VSL** | Chỉ DTW hoặc chỉ Deep Learning | Kiến trúc lai 3 tầng: Quy tắc hình học tĩnh + DTW Sakoe-Chiba + ONNX (`SignNet`/`SignNet2`) qua `DecisionGate` | Quy tắc tĩnh 0 trễ; DTW thích nghi mẫu ít cá nhân; ONNX INT8 mở rộng vốn từ 102–161 ký hiệu. |
| **Vi điều khiển đeo đầu** | MCU RAM nội nhỏ không đủ đệm VGA | `ESP32-S3-WROOM-1 N16R8` (2 nhân 240 MHz, 16 MB Flash, 8 MB Octal OPI PSRAM), FreeRTOS 2 nhân | PSRAM chứa 2 bộ đệm `RGB565 VGA` chống tràn (`FB-OVF`); 2 nhân tách Wi-Fi/WS (Core 0) khỏi Camera/TFT/Audio (Core 1). |

*Bảng 2: So sánh và lựa chọn phương án công nghệ (Nguồn: Phân tích kỹ thuật của nhóm tác giả).*

### 2.2. Kiến trúc tổng thể hệ thống đa phương thức

Hệ thống SignCam (phần mềm `v2.9.0`, firmware `2026-11-19-STABLE-ALL4`) gồm ba lớp liên kết chặt chẽ:

1. **Lớp phần cứng đeo đầu (Mũ thông minh ESP32-S3):** Tích hợp Camera `OV2640` đặt ở mép lưỡi trai (hướng nhìn POV), màn hình `TFT ST7735` 1,44 inch hiển thị câu dịch tiếng Việt có dấu trực tiếp cho người đối diện, micro `INMP441` và loa `MAX98357A` 3W. Bo mạch phát mạng Wi-Fi nội bộ SoftAP (`SignCam-AI`, địa chỉ `192.168.4.1`, HTTP cổng `80`, WebSocket cổng `81`) và hỗ trợ cầu nối USB Serial `921600` baud qua máy chủ cục bộ (`127.0.0.1`, cổng `5000`).
2. **Lớp ứng dụng AI biên (`signcam-studio`):** Xây dựng trên `Vite 5.4`, `ES6+ JS / TypeScript 5.6`, đóng gói hoàn toàn cục bộ tệp WASM của `@mediapipe/tasks-vision` (`/wasm/`), `onnxruntime-web` (`/ort-wasm/`) và 14 tệp mô hình không nén tổng `50,42 MiB` (`52,87 MB` thập phân trong `public/models/`; gói nén `42,93 MiB`) không gọi CDN ngoài cho suy luận AI. Ứng dụng được đóng gói thành APK Android qua `Capacitor 8.5.2` (`vn.signcam.app`) với cấu hình cho phép giao tiếp nội bộ tới `192.168.4.1`.
3. **Kiến trúc 8 chế độ (`UserModes`) và quản lý tài nguyên:** Bộ định tuyến SPA quản lý 8 chế độ độc lập: `pov-speak` (Dịch POV ra giọng nói), `pov-avatar` (Dịch POV & Avatar 3D), `observer` (Quan sát đối diện), `learn` (Học ký hiệu), `speech-tutor` (Luyện phát âm), `blind` (Dẫn đường khiếm thị), `hearing` (Trợ thính DSP & Cảnh báo âm thanh) và `settings` (Cài đặt). Khi chuyển chế độ, `ResourceRegistry.disposeScope()` giải phóng camera, ngữ cảnh âm thanh và mô hình không sử dụng; các bộ suy luận nặng được nạp lười (lazy-load) theo đúng chế độ đang bật.

> **[GỢI Ý CHÈN HÌNH 1]** *(Chừa khung ~6,5 cm để chèn Sơ đồ kiến trúc 3 lớp: Mũ ESP32-S3 ↔ SoftAP HTTP/WS & USB Serial ↔ Ứng dụng Edge-AI 8 chế độ)*
>
> *Hình 1: Sơ đồ kiến trúc tổng thể hệ thống SignCam đa phương thức (Nguồn: Sơ đồ do nhóm tác giả tự thiết kế).*

### 2.3. Thiết kế thuật toán thị giác máy tính, nhận dạng VSL và NLP hai chiều

#### 2.3.1. Tiền xử lý, theo dõi chủ thể chính và kiểm soát chất lượng khung hình

Khung hình đầu vào được `FrameSource` thu nhỏ xuống `256 × 192` pixel trên canvas ngoại màn hình (giảm 6 lần số điểm ảnh so với VGA `640 × 480`) và gán dấu thời gian tăng đơn điệu nghiêm ngặt. Tọa độ 21 khớp mỗi bàn tay từ `HandEngine` đi qua bộ lọc `OneEuroFilter` (bộ lọc thông thấp thích ứng theo vận tốc và gia tốc) để giảm rung tay mà không gây trễ pha. `PrimarySignerTracker` chọn đúng người ký hiệu chính bằng hàm trọng số (`0,45 × tâm khung + 0,35 × diện tích + 0,20 × liên tục thời gian`) kết hợp ái lực cổ tay – khuôn mặt trong chế độ Quan sát. Trước khi phân loại, Cổng chất lượng 3 (`FrameQualityChecker`) loại bỏ khung hình có bàn tay sát mép (`edgeProximity > 0,9`), nhiễu quần áo hoặc độ ổn định khớp thấp (`landmarkStability < 0,35`).

#### 2.3.2. Trích xuất vector đặc trưng 162 chiều theo hai góc nhìn POV và Đối diện

- **Góc nhìn thứ nhất (`povFeatures.js`):** Hàm `isEgoHand()` loại bỏ tay người đối diện thò vào từ mép trên (`wrist.y < 0,15 && middleTip.y > wrist.y + 0,15`). Thuật toán ngoại suy vector cẳng tay – vai ảo từ cổ tay (`P0`) và khớp gốc ngón giữa (`P9`) tạo 10 chiều/tay, kết hợp chuẩn hóa bất biến tỷ lệ – góc quay (`scaleInvariant`, `rotationInvariant`), phản chiếu tay trái và 4 chiều khoảng cách liên tay thành vector `162 chiều`.
- **Góc nhìn đối diện (`observerFeatures.js`):** Bổ sung `PoseLandmarker` trích xuất trực tiếp khớp vai – khuỷu – cổ tay thật (`11–13–15`, `12–14–16`) vào cùng không gian `162 chiều`.

#### 2.3.3. Phân đoạn chuyển động liên tục và bộ phân loại lai 3 tầng

`MotionSegmenter` tính năng lượng trên 20 chiều biến thiên mạnh nhất (`Top-20 energy`), vận hành theo FSM 3 trạng thái (`IDLE`, `GESTURING`, `COOLDOWN`) với ngưỡng khởi phát `0,032` (`0,030` trong pipeline), ngưỡng dừng `0,014` và cơ chế tách điểm uốn liên tục (`inflectionDipThreshold = 0,026`, `overlapFrames = 6`). Mỗi đoạn cử chỉ (`6–75` khung hình) được nội suy tuyến tính về `35 bước thời gian` (`[1, 35, 162]`) và đi qua 3 tầng phân loại:

1. **Tầng 1 — Quy tắc hình học tĩnh (`staticSigns.js`):** Khi tay đứng yên, nhận dạng 0 độ trễ 8 ký hiệu tĩnh phổ biến (`chao_ban`, `tuyet_voi`, `dong_y`, `khong_dong_y`, `yeu_thuong`, `goi_cho_toi`, `chien_thang`, `chu_y`) cùng `FingerspellingDebouncer` (`120 ms`).
2. **Tầng 2 — DTW phân tầng Sakoe-Chiba (`dtwClassifier.js`):** Lọc cụm hình dạng tay (`HandShapeClusters`) khi tập mẫu > 12 lớp, sau đó tính DTW băng Sakoe-Chiba (`band = 7`) với trọng số giải phẫu (`armWeight = 3,5`, `handWeight = 1,0`, `interWeight = 1,5`), phạt hướng cosine (`0,65` khi `cosSim < 0,3`) và Thoát sớm (`minFrames = 18`).
3. **Tầng 3 — Mạng nơ-ron biên ONNX INT8 (`SignNetInference`):**
   - **`SignNet` (`signnet_int8.onnx`, 307,3 KB):** `1D-CNN (162→128→64)` + `Bi-LSTM` 2 tầng (`hidden = 64`), phân loại 161 lớp cử chỉ người điếc thật từ `VOYA_VSL`.
   - **`SignNet2` (`signnet2_int8.onnx`, 2,10 MiB / 2,20 MB):** `SpatialProjection (162→128)` + `MS-TCN` (`dilations = [1, 2, 4]`) + `Bi-GRU` 2 tầng (`hidden = 128`) + `TemporalAttentionPool`, đầu ra 2 cấp (10 chủ đề / 102 ký hiệu giáo trình).

Mọi dự đoán phải vượt qua `DecisionGate` (`confidence >= 0,65–0,70`, `margin >= 0,10`, khóa `Latch Lock` `1000 ms`) và `GestureSpamGuard` (sàn cách quãng `1200 ms`, xác nhận `>= 3` khung) trước khi ghép câu.

#### 2.3.4. Giải mã VSL hai chiều, Avatar 3D và điều phối ngân sách khung hình

`SentenceBuilder` kết hợp đệm trượt (`3200–3500 ms`), hơn 100 quy tắc ngữ pháp theo 7 ngữ cảnh (y tế/khẩn cấp, chào hỏi, đồng thuận, ăn uống/sinh hoạt, chỉ đường, gia đình, học tập), chuyển đổi phương ngữ Bắc/Trung/Nam (`VslDialectAdapter` chuẩn hóa 8 khái niệm vùng miền như *mẹ, bố, cảm ơn, bạn, đồng ý, không đồng ý, uống nước, ăn cơm*) và `VslBeamSearchDecoder` (`beamWidth = 8`, trọng số ngôn ngữ `1,2`, phạt lặp `1,8`) phối hợp mô hình ngôn ngữ `Bigram/Trigram` cùng chi phí chuyển vùng giải phẫu (`HEAD_FACE`, `CHEST_HEART`, `ABDOMEN`, `NEUTRAL`). Ở chiều ngược lại, bộ phân tích FST (`vietnameseToSignParser.js`, `vsl_grammar_fst.py`) thực hiện tách từ hai lượt có dấu/không dấu, lọc hư từ, gộp cụm từ tham lam `3→2→1`, đánh vần tên riêng theo bảng chữ cái và sắp xếp câu tiếng Việt về trật tự VSL `[Thời gian][Chủ ngữ][Tân ngữ][Động từ][Phủ định]` kèm chỉ dấu phi thủ công (nhướng mày nghi vấn, lắc đầu phủ định). Chuỗi gloss được biểu diễn bằng Avatar 3D VRM (`Three.js` + `@pixiv/three-vrm` + `kalidokit`, `base.vrm`) có dự phòng 2D Canvas đồng bộ khi thiết bị không bật WebGL. Bộ điều phối `AdaptiveBudgetController` điều tiết tải theo ngưỡng khung `16,66 ms` với 3 mức (`OPTIMAL < 10 ms`, `THROTTLED 10–13,5 ms`, `CRITICAL > 13,5 ms`) trên 6 tầng ưu tiên tác vụ.

> **[GỢI Ý CHÈN HÌNH 2]** *(Chừa khung ~5,5 cm để chèn Lưu đồ xử lý từ khung hình 256×192 → One-Euro & Quality Gate → Đặc trưng 162-D → MotionSegmenter 35 bước → Phân loại 3 tầng → VSL Beam Search & TTS/TFT)*
>
> *Hình 2: Lưu đồ xử lý nhận dạng ngôn ngữ ký hiệu VSL đa tầng theo thời gian thực (Nguồn: Sơ đồ do nhóm tác giả tự thiết kế).*

### 2.4. Thiết kế các phân hệ trợ năng âm thanh, luyện phát âm và dẫn đường khiếm thị

1. **Trợ thính DSP và Cảnh báo âm thanh (`HearingDspEngine`, `AcousticGuardian`):** Chuỗi Web Audio lọc thông dải giọng nói (`HP 220 Hz → LP 3600 Hz → Peaking 2800 Hz +5 dB, Q=1,2 → Compressor -28 dB tỷ số 10:1 → Gain 2,2`) kèm trừ phổ và cổng nhiễu `-45 dB`. `AcousticGuardian` phối hợp đặc trưng YIN/ZCR/Crest Factor với Random Forest (trên `ESC-50`, `DonateACry`) và `AudioMelNet` (`audionet_int8.onnx`, 15 lớp) để nhận biết báo cháy (`2800–3400 Hz`), trẻ khóc (`360–620 Hz`), gõ cửa và tiếng hô khẩn cấp.
2. **Luyện phát âm và Học ký hiệu (`SpeechTutor`, `GestureEvaluator`):** `PitchDetector` dùng thuật toán YIN đo F0 dải `70–600 Hz` (`fftSize = 2048`, `rms >= 0,015`, ngưỡng YIN `0,15`). `FaceLandmarker` (478 điểm, 52 blendshape) chạy `analyzeMouthShape3D` đo trực tiếp độ mở hàm, độ kéo căng và độ tròn môi theo thời gian thực; mô hình `MouthShapeNet` (`mouthnet_int8.onnx`, 12 nguyên âm + 6 khẩu hình) cũng đã được đóng gói sẵn để mở rộng chấm điểm tự động. `GestureEvaluator` kiểm tra quỹ đạo chuyển động thật (`CHIN_FORWARD`, `FINGER_FLAP`, `LIFT_HELP`) thay cho điểm tĩnh.
3. **Dẫn đường Khiếm thị (`BlindMobilityAssistant`):** Chạy `EfficientDet-Lite0` cục bộ (`13,20 MiB / 13,84 MB`, ngưỡng `0,40`, chu kỳ `110 ms`) kết hợp `OpticalExpansionTracker` tính thời gian va chạm (TTC), radar không gian `180°`, **12 mẫu rung xúc giác** phân biệt qua `navigator.vibrate()` và **5 bài học ký hiệu bằng âm thanh**. Do tập COCO chỉ phủ **11/20** vật dụng sinh hoạt tham chiếu (9 vật như chìa khóa, ví, gậy, kính, đĩa, cửa, cầu thang, đồng hồ, thuốc chưa thuộc COCO), `VoiceObjectFinder` kiểm tra khớp ranh giới từ nghiêm ngặt để báo `"chưa hỗ trợ"` thay vì nhận nhầm.
4. **Bảo mật và Quyền riêng tư:** Dữ liệu camera/micro/khớp nằm trong RAM cục bộ; giao diện áp dụng `<meta name="referrer" content="no-referrer">`, `.textContent` chống XSS, nút tạm dừng camera (`track.enabled = false`) và tự động chặn `MIXED_CONTENT_BLOCKED`. Hai tính năng tùy chọn ngoài luồng ngoại tuyến được tách rõ: ghép câu Gemini API chỉ chạy khi người dùng tự cấu hình khóa API, và tổng hợp tiếng nói dự phòng trực tuyến (`no-referrer`) chỉ chạy khi loa máy tính mở mà hệ điều hành thiếu giọng tiếng Việt cục bộ.

### 2.5. Thiết kế phần cứng nhúng ESP32-S3 và Firmware đa nhân

Mũ thông minh sử dụng `ESP32-S3-WROOM-1 N16R8` (`lolin_s3`, 2 nhân `240 MHz`, `16 MB` Flash, `8 MB` Octal OPI PSRAM). Nhóm tránh toàn bộ chân hệ thống cấm dùng (`GPIO 33–37` của OPI PSRAM, `GPIO 19–20` USB Native, `GPIO 0, 45, 46, 48` Strapping/RGB LED) để thiết lập sơ đồ chân độc lập 100%:

| Khối chức năng | Linh kiện | Giao tiếp & Nguồn | Chân kết nối trên ESP32-S3 N16R8 (Kiểm chứng) | Vai trò |
| :--- | :--- | :--- | :--- | :--- |
| **Camera POV** | OV2640 2MP góc rộng | Parallel DVP 8-bit (`XCLK 10 MHz`), 3.3V | `XCLK=15, PCLK=13, VSYNC=6, HREF=7, SIOD=4, SIOC=5, D0..D7=11,9,8,10,12,18,17,16` | Thu `RGB565` VGA `640×480` vào 2 đệm PSRAM, nén `frame2jpg(75)`. |
| **Màn hình chữ Việt** | TFT 1.44" ST7735 (`128×128`) | Software SPI 4-dây, `3.3V` | `SCLK=21, MOSI=47, CS=-1 (GND), DC=38, RST=14` | Ticker nối tiếp tối đa 16 từ cỡ `36/24 px` với font nhúng 134 glyph tiếng Việt. |
| **Micro số** | INMP441 MEMS | `I2S_NUM_1` (16 kHz, 24-bit), `3.3V` | `SCK=40, WS=41, SD=42, L/R=GND` | Thu âm thanh đối diện, tính `RMS/Peak` gửi về ứng dụng. |
| **Loa khuếch đại** | MAX98357A + Loa 4Ω 3W | `I2S_NUM_0` (16 kHz, 16-bit), `5V VBUS` | `DIN=1, BCLK=2, LRC=39` (`vol=0,30`) | Phát thông báo và luồng PCM 16 kHz qua bộ đệm vòng 16 KB. |
| **Nguồn & Chỉ báo** | Powerbank USB-C 5V | `5V USB-C` trực tiếp | Không dùng TP4056/ADC rời; WS2812 `GPIO 48` | Cấp nguồn ổn định làm đối trọng sau gáy. |

*Bảng 3: Phân bổ chân GPIO kiểm chứng trên phần cứng thực tế (`FW_VERSION = 2026-11-19-STABLE-ALL4`, Nguồn: Thiết kế phần cứng của nhóm tác giả).*

Firmware chia tải theo **FreeRTOS 2 nhân**: **Core 0** chạy SoftAP `SignCam-AI` (`192.168.4.1`, công suất giảm `WIFI_POWER_2dBm` tiêu thụ đỉnh < 90 mA), HTTP cổng `80` và WebSocket cổng `81` theo **Pull Model** (chỉ nén gửi ảnh khi nhận lệnh `'f'`); **Core 1** tuần tự khởi tạo TFT, loa, micro, camera (`vflip=1, hmirror=1`), cập nhật màn hình không nháy và phục vụ giao tiếp USB Serial `921600` baud. Giao thức BLE NUS (`bleTransport.js`) và mạch LED hồng ngoại 850 nm dùng MOSFET AO3400 hiện đã có ở phía ứng dụng/sơ đồ mở rộng, chưa tích hợp vào bản `main.cpp` ổn định hiện tại (lệnh `ir:<val>` hiện điều khiển LED WS2812 tại `GPIO 48`).

> **[GỢI Ý CHÈN HÌNH 3]** *(Chừa khung ~6,5 cm để chèn Sơ đồ đấu nối Mũ ESP32-S3 từ `docs/hardware/so_do_moi_sau_khi_chuyen_day.png` — khớp Bảng 3 `21/47/-1/38/14`, `40/41/42`, `1/2/39` — hoặc vẽ lại sơ đồ sạch trực tiếp từ Bảng 3)*
>
> *Hình 3: Sơ đồ nguyên lý kết nối phần cứng Mũ thông minh SignCam ESP32-S3 N16R8 (Nguồn: Sơ đồ do nhóm tác giả tự thiết kế).*

---

## 3. Thực hiện, chế tạo và kiểm tra

### 3.1. Quá trình xây dựng phần mềm, huấn luyện mô hình và chế tạo phần cứng

1. **Phát triển ứng dụng biên và Android APK:** Hoàn thiện 237 tệp nguồn JS/TS trong `src/`, kiểm tra kiểu tĩnh TypeScript (`tsc`), đóng gói Vite thành 3 điểm vào (`index.html`, `app.html`, `spa.html`) và biên dịch qua Capacitor 8.5.2 thành tệp `SignCamHat.apk` (`101,11 MiB / 106,02 MB`).
2. **Đường ống Python ML (`src/khkt_signcam/`, `88 tệp .py` gồm `61 tệp mô-đun và 27 tệp kiểm thử`):** Tách biệt hai nhánh dữ liệu:
   - *Dữ liệu thực:* Chuẩn hóa `VOYA_VSL` (161 lớp, 1.932 huấn luyện / 966 kiểm thử dạng `(35, 162)`) để tạo tâm cụm DBA DTW và huấn luyện `SignNet`; huấn luyện các mô hình bổ trợ trên `InSing1` (6.500 mẫu, 13 lớp), `ASL` (5.080 mẫu, 26 lớp), `ESC-50` (300 tệp `.wav`, 6 lớp) và `DonateACry` (98 tệp `.wav`, 5 lớp).
   - *Dữ liệu giáo trình tổng hợp:* Bóc tách 162 trang quét *Giáo trình Ngôn ngữ ký hiệu thực hành* thành bản thể học 10 chủ đề / 102 ký hiệu (`vsl_textbook_ontology.json`), tổng hợp chuỗi động học 3D tăng cường (thời gian `±12%`, tỷ lệ/xoay `±8%`/`±8°`, đảo tay trái 20%), huấn luyện `SignNet2 INT8` (`2,10 MiB / 2,20 MB`, `1,19 ms` WASM SIMD) qua 5 giai đoạn (300 epoch, LR `1e-3 → 1e-4`; `progress.md` ghi hàm mất mát giảm từ `4,62 → 0,0058` đến `0,238 → 0,0138`). `model_registry.json` ghi nhận nội bộ `97,20%`, nhưng chưa có tệp báo cáo đánh giá độc lập lưu đĩa như `SignNet`; `test_vsl_signnet2_trained.py` mới kiểm tra phân biệt đầu ra trên kiến trúc khởi tạo, cần bổ sung ma trận nhầm lẫn trên trọng số đã huấn luyện và dữ liệu người ký thật.
3. **Chế tạo phần cứng Mũ thông minh:** Camera `OV2640` (~12 g) gắn mép trước lưỡi trai nghiêng `40°–45°` bao quát vùng tay trước ngực; micro `INMP441` hướng về người đối diện; màn hình `TFT ST7735` và loa `MAX98357A` gắn cạnh vành mũ; `ESP32-S3` cùng pin dự phòng `5V USB-C` (~45 g) gắn sau gáy tạo thế đối trọng tự nhiên giảm mỏi cổ. Các đường nguồn được cách ly rõ (`3,3V` cho INMP441 và TFT; `5V VBUS` cho MAX98357A kèm khuyến nghị tụ lọc Low-ESR `1000 µF / 6,3V`), dây silicon mềm `28–30 AWG` luồn dọc đường may và đi tách biệt dây I2S khỏi đường cấp nguồn công suất cao.

> **[GỢI Ý CHÈN HÌNH 4]** *(Chừa khung ~6,5 cm để ghép 03 ảnh giao diện từ `reports/figures/bright_theme_main.png`, `bright_theme_tutor_final.png`, `bright_theme_blind_radar_fixed.png`; lưu ý cắt/che nhãn pill góc trên bên trái, ghi rõ KPI xem trước tĩnh và khung chờ video hoặc chụp mới ảnh sạch không chứa khuôn mặt người)*
>
> *Hình 4: Ảnh chụp giao diện hệ thống ở các chế độ trợ năng không chứa khuôn mặt người (Nguồn: Ảnh chụp màn hình do nhóm tác giả tự thực hiện).*

### 3.2. Các lỗi kỹ thuật phát sinh và giải pháp khắc phục

| TT | Lỗi phát sinh | Nguyên nhân gốc rễ | Giải pháp khắc phục & Kiểm chứng |
| :-: | :--- | :--- | :--- |
| **1** | Màn hình TFT ST7735 trắng xóa khi chạy chung Camera OV2640 | Trùng chân SPI với bus OPI PSRAM (`GPIO 33–36`) hoặc DVP Camera (`GPIO 9–12`). | Chuyển TFT sang Software SPI độc lập (`SCLK=21, MOSI=47, DC=38, RST=14, CS=-1/GND`), tăng `GPIO_DRIVE_CAP_3` (40 mA) và tinh chỉnh thanh ghi bơm áp (`0xC0, 0xC1, 0xC5`). |
| **2** | ESP32-S3 reset sụt áp (Brownout) khi bật Wi-Fi và loa đồng thời | Đỉnh dòng Wi-Fi (~350 mA) cộng dòng loa Class-D làm sụt áp đường `3.3V`. | Giảm công suất Wi-Fi xuống `WIFI_POWER_2dBm` (< 90 mA), đặt `g_speaker_vol = 0,30`, cấp `5V USB-C` và tắt Brownout 2 lớp. |
| **3** | Camera báo tràn bộ đệm (`FB-OVF`) và ảnh bị lộn ngược 180° | Khởi tạo JPEG phần cứng quá lớn làm kẹt DMA trên bộ đệm đơn. | Chuyển `PIXFORMAT_RGB565` VGA với `fb_count = 2` trong PSRAM (`CAMERA_GRAB_LATEST`), nén `frame2jpg(75)` (~24–33,6 KB) và bật `vflip=1, hmirror=1`. |
| **4** | `SignNetInference` không chạy trong vòng lặp; thiếu file lại trả logit giả | `_trySignNetFallback` chưa nối `_loop()` và Vite chặn nạp `.mjs` từ `public/`. | Thêm plugin `ortWasmStatic()`, xóa logit giả (báo lỗi tường minh khi thiếu ONNX) và nối `SignNetInference` cho mọi chuỗi 35 bước. |
| **5** | Chấm điểm Học ký hiệu mặc định 85–100% và Khiếm thị khớp nhầm tên vật ngoài COCO | `GestureEvaluator` trả mặc định `85`; `VoiceObjectFinder` khớp chuỗi con (`"chìa khóa"` → `"chi"`/`person`). | Chấm theo lịch sử động học thật (điểm nền 35 khi đứng yên) và đối chiếu ranh giới từ nghiêm ngặt trên 11/20 vật thuộc COCO. |
| **6** | `SPEECH_TUTOR` tắt camera/mặt và thân Robot 3D tối đen khó nhìn tay | Cấu hình đặt `cameraFacing='none'`, `useFace=false`; vật liệu ngực Robot `0x1e293b`. | Bật `cameraFacing='user'`, `mirrored=true`, `useFace=true` (640×480); đổi thân Robot sang trắng gốm `#f8fafc`. |

*Bảng 4: Tổng hợp các sự cố kỹ thuật phát sinh và giải pháp xử lý (Nguồn: Hồ sơ kiểm thử của nhóm tác giả).*

### 3.3. Thiết kế kịch bản kiểm thử đa điều kiện

Nhóm triển khai kiểm thử bốn tầng: **(1) Kiểm thử tự động** (`npx vitest run` kiểm tra 84 tệp hành vi, `tsc` kiểm tra kiểu tĩnh, `pytest src/khkt_signcam/` kiểm tra 27 tệp Python ML, `Playwright` chạy 39 kịch bản E2E và 32 ảnh chụp trên 4 độ phân giải `360–1440 px`); **(2) Đánh giá mô hình ngoại tuyến** (tách riêng dữ liệu thật vs tổng hợp và đo độ trễ ONNX 1 luồng); **(3) Tích hợp phần cứng & thăm dò camera thật** (chạy đồng thời 4 ngoại vi trên ESP32-S3, đo FPS trình duyệt thực tế, kiểm tra 24/24 tư thế Robot 3D, thăm dò camera POV và COCO); **(4) Biểu mẫu đo thực địa** chuẩn bị sẵn cho người dùng thật (`confusion-pov.csv`, `confusion-observer.csv`, đo khoảng cách bằng thước dây `0,5–3 m`, khảo sát trải nghiệm).

---

## 4. Kết quả, kết luận và khả năng ứng dụng

### 4.1. Kết quả kiểm thử tự động, hiệu năng mô hình và phần cứng

| Hạng mục | Điều kiện / Tập dữ liệu | Kết quả đo đạc kiểm chứng | Ghi chú trung thực |
| :--- | :--- | :--- | :--- |
| **Kiểm thử tự động Phần mềm & ML** | `Vitest`, `tsc`, `Pytest`, `Playwright`, kiểm tra gói phát hành | • Vitest: **84/84 tệp, 618/618 test ĐẠT** (46,84 s)<br>• `tsc`: **0 lỗi**; Pytest: **103 ĐẠT, 3 BỎ QUA** (106 mục / 27 tệp)<br>• Playwright: **39 kịch bản** (32/32 ảnh chụp 4 khung hình)<br>• Kiểm tra phát hành: **3/3 ĐẠT** | 3 test Python bỏ qua có chủ đích do PDF quét không chứa JPEG thô (162 trang đã trích xuất sẵn). |
| **Mô hình trên dữ liệu THẬT** | `VOYA_VSL` (161 lớp, 966 test), `InSing1` (13 lớp, 1.950 test), `ASL` (26 lớp, 1.016 test), `ESC-50` (90/40 mẫu), `DonateACry` (30 test) | • `VOYA_VSL` DBA DTW: **100%** Top-1 (`separation_ratio = 54,26`)<br>• `SignNet INT8`: **86,13% Top-1 / 100% Top-3** (`0,40 ms` CPU)<br>• `InSing1` RF: **99,95%** (`Macro F1 = 0,9995`)<br>• `ASL` RF: **95,37%** (`Macro F1 = 95,63%`)<br>• `ESC-50` RF (90 mẫu): **82,22%**; heuristic 4 lớp (40 mẫu, `real_audio_evaluation.json`): **55,0%**<br>• `DonateACry` RF: **43,33%**; VSL Trigram perplexity **7,67** | `DonateACry` thấp do tập thật nhỏ (98 tệp); đánh giá heuristic 4 lớp bị nhiễu nền `AMBIENT`. |
| **Mô hình trên dữ liệu TỔNG HỢP** | Quỹ đạo giáo trình (102 lớp), F0 thanh điệu, HSV tiền polymer, FACS NMM | • `SignNet2 INT8` (102 lớp, `2,10 MiB / 2,20 MB`, `1,19 ms` WASM SIMD): `model_registry.json` ghi nhận nội bộ **97,20%** trên quỹ đạo tổng hợp (chưa có báo cáo độc lập lưu đĩa; `test_vsl_signnet2_trained.py` mới kiểm tra đầu ra trên kiến trúc khởi tạo)<br>• `VN Tone` / `VN Currency` / `NMM`: **100%**<br>• `VisionNet INT8`: **57,00%** | Đo trên dữ liệu tổng hợp; `SignNet2` cần bổ sung ma trận nhầm lẫn trên trọng số đã huấn luyện và video người điếc thật. |
| **FPS trình duyệt & Avatar 3D** | Mục tiêu `60 FPS` vs đo thực tế `Playwright` | • Avatar 3D (prod headless): **56 FPS**; Avatar canvas: **14–31 FPS** (Hero **31 FPS**, `24/24` tư thế)<br>• Học tập (headed): **15–19 FPS** (`p50=50–66,6 ms`, `p95=66,8 ms`)<br>• Luyện phát âm (headed): **16–21 FPS** (`p95=66,8–116,6 ms`) | Chưa đạt `60 FPS` ở các chế độ camera/canvas hoạt động (`14–21 FPS` do MediaPipe và đồ họa chạy chung luồng chính). |
| **Phần cứng ESP32-S3 & Thăm dò Camera thật** | Bo mạch `2026-11-19-STABLE-ALL4` và webcam thật | • Phần cứng: **4/4 ngoại vi chạy đồng thời ổn định** (TFT 134 glyph Việt + OV2640 VGA không `FB-OVF` + INMP441 + MAX98357A)<br>• Thăm dò POV thật: **3/18 từ mẫu** (`chao_ban` 93%, `tuyet_voi` 94%, `chien_thang` 92%)<br>• Thăm dò Khiếm thị: **4/11 vật COCO** (`person`, `chair`, `cell phone` 0,7 m, `remote`) | Còn 15/18 từ POV, 18/18 từ Đối diện và 7/11 vật COCO chưa hoàn tất lặp 5 lần trên người thật. |

*Bảng 5: Kết quả kiểm thử phần mềm, mô hình AI và phần cứng SignCam (Nguồn: Số liệu kiểm thử của nhóm tác giả).*

> **[GỢI Ý CHÈN HÌNH 5]** *(Chừa khung ~5,5 cm để chèn ảnh chụp cận cảnh ESP32-S3 N16R8 + TFT ST7735 hiển thị tiếng Việt có dấu cùng OV2640/INMP441/MAX98357A, không chứa khuôn mặt người; có thể ghép kèm `circuit_diagrams/real_hardware/real_all_modules.png`)*
>
> *Hình 5: Ảnh chụp kiểm thử phần cứng Mũ thông minh SignCam hoạt động đồng thời các ngoại vi, không chứa khuôn mặt người (Nguồn: Ảnh chụp thực nghiệm do học sinh tự thực hiện).*

| TT | Chỉ tiêu thực nghiệm hiện trường cần đo bổ sung | Kết quả thực tế ghi nhận |
| :-: | :--- | :--- |
| **1** | Ma trận nhầm lẫn đầy đủ 18 ký hiệu × 5 lần lặp ở góc nhìn POV và Đối diện `30°–45°` với người ký hiệu thật | `[Điền số liệu thực tế: tỷ lệ đúng POV (.../90), Đối diện (.../90) và độ trễ ghép câu]` |
| **2** | Sai số ước lượng khoảng cách và TTC ở chế độ Khiếm thị đo bằng thước dây tại `0,5 m; 1,0 m; 2,0 m; 3,0 m` | `[Điền số liệu thực tế: sai số khoảng cách tại 0,5–3 m và tỷ lệ cảnh báo va chạm đúng]` |
| **3** | Điểm luyện phát âm F0 + khẩu hình 3D trên người nói thật và độ trễ tai nghe Bluetooth tại `1 m; 3 m; 5 m` (đầu ra âm thanh từ điện thoại/máy tính chạy ứng dụng SignCam ở chế độ Trợ thính/Khiếm thị, không phải ESP32-S3) | `[Điền số liệu thực tế: điểm phát âm trực tiếp và độ trễ âm thanh thực địa (ms)]` |
| **4** | FPS thực tế và thời lượng pin của ứng dụng Android (`SignCamHat.apk`) kết nối Mũ ESP32-S3 | `[Điền số liệu thực tế: FPS trên điện thoại Android mục tiêu và thời lượng hoạt động liên tục]` |
| **5** | Khảo sát trải nghiệm của người khiếm thính, khiếm thị và giáo viên/người thân | `[Điền số liệu thực tế: số lượng người khảo sát (N=...) và tỷ lệ hài lòng theo từng tiêu chí]` |

*Bảng 6: Các chỉ tiêu thực nghiệm hiện trường cần bổ sung số liệu thực tế (Nguồn: Kế hoạch thực nghiệm của nhóm tác giả).*

### 4.2. Điểm mạnh cốt lõi và ý nghĩa nhân văn – cộng đồng

Hệ thống khẳng định bốn điểm mạnh cốt lõi: *(1)* tách biệt thành công góc nhìn POV/Đối diện trên cùng không gian `162 chiều` kết hợp lọc tay đối diện (`isEgoHand`) và `PrimarySignerTracker`, giải quyết bài toán giao tiếp mặt đối mặt trong thực tế; *(2)* xử lý Edge-AI cục bộ bảo vệ quyền riêng tư sinh trắc học và vận hành không cần Internet cho tác vụ chính; *(3)* thiết kế hợp nhất 8 chế độ phục vụ đa nhóm đối tượng yếu thế (giao tiếp hai chiều cho người khiếm thính, luyện phát âm trực quan F0/khẩu hình cho người khiếm thính/nói ngọng, trợ thính lọc ồn và dẫn đường rung xúc giác cho người khiếm thị); *(4)* phần cứng ESP32-S3 phổ thông giải quyết dứt điểm xung đột bus PSRAM/DVP và hiển thị tiếng Việt có dấu trực tiếp trên màn hình gắn mũ giúp người đối diện đọc ngay mà không cần cài phần mềm.

Về giá trị nhân đạo, mỗi tính năng kỹ thuật đều hướng tới giảm sự lệ thuộc và bảo vệ phẩm giá người dùng: nút tạm dừng camera vật lý bảo vệ sự riêng tư trong không gian cá nhân; bộ đếm cảnh báo trung thực ở chế độ Khiếm thị ngăn ngừa rủi ro tin tưởng quá mức vào máy; và bộ bài học âm thanh giúp người khiếm thị vẫn học được ký hiệu cơ bản để giao tiếp cùng bạn bè khiếm thính.

### 4.3. Hạn chế hiện tại và hướng phát triển

Các hạn chế kỹ thuật ghi nhận trung thực gồm: *(1)* tốc độ khung hình ở các chế độ camera/canvas hoạt động (`14–21 FPS`: Học tập `15–19 FPS`, Luyện phát âm `16–21 FPS`, Avatar canvas `14–31 FPS`, so với `56 FPS` Avatar headless) chưa đạt `60 FPS` do MediaPipe và đồ họa chạy chung luồng chính; *(2)* `SignNet2`, `VN Tone`, `VN Currency`, `NMM` và `VisionNet` (`57%`) mới huấn luyện trên dữ liệu tổng hợp (`SignNet2` chưa có báo cáo ma trận nhầm lẫn độc lập trên trọng số đã huấn luyện và video người điếc thật); `DonateACry` đạt `43,33%`, heuristic `ESC-50` 4 lớp đạt `55,0%`; `MouthShapeInference` và `EssentialVisionInference` chưa nối thay thế hàm hình học trong vòng lặp chính, còn song song hai tệp `VoiceObjectFinder`; *(3)* tập COCO chỉ phủ 11/20 đồ vật hằng ngày; *(4)* BLE NUS và mạch LED hồng ngoại 850 nm mới sẵn sàng ở tầng ứng dụng/sơ đồ mạch, chưa nạp vào firmware `main.cpp`; *(5)* cần mở rộng đo đạc với người dùng thật theo Bảng 6.

Hướng phát triển tiếp theo tập trung vào: tinh chỉnh `SignNet2` bằng dữ liệu video người khiếm thính thật (kèm phiếu đồng ý ẩn danh); chuyển MediaPipe/ONNX sang Web Worker/WebGPU để tiệm cận `60 FPS`; huấn luyện bộ nhận diện đồ vật và tiền Việt Nam thực tế cho người khiếm thị; tích hợp BLE NUS và đèn hồng ngoại 850 nm vào firmware; và hoàn tất thử nghiệm hiện trường tại cơ sở giáo dục hòa nhập.

### 4.4. Kết luận và khả năng ứng dụng

SignCam đã chứng minh tính khả thi khoa học – kỹ thuật trong việc kết hợp thị giác máy tính biên đa góc nhìn, mô hình lượng tử hóa `INT8` + DTW thích nghi, ngữ pháp VSL hai chiều, xử lý âm thanh DSP/YIN và mũ thông minh ESP32-S3 4 ngoại vi trên một nền tảng thống nhất. Với 618/618 kiểm thử phần mềm và 103 kiểm thử Python ML đạt yêu cầu cùng nguyên mẫu phần cứng vận hành ổn định, hệ thống sẵn sàng chuyển sang thử nghiệm thực địa và có khả năng ứng dụng trực tiếp tại ba môi trường: *(i)* **cơ sở giáo dục chuyên biệt và lớp học hòa nhập** (hỗ trợ học sinh khiếm thính tự luyện phát âm, tra cứu cử chỉ qua Avatar 3D và hỗ trợ học sinh khiếm thị qua bài học âm thanh); *(ii)* **quầy tiếp đón bệnh viện, bộ phận một cửa hành chính công** (đặt máy ở chế độ Quan sát Đối diện hoặc dùng mũ POV giúp trao đổi triệu chứng y tế, thủ tục hành chính nhanh chóng, riêng tư mà không cần chờ phiên dịch); và *(iii)* **không gian sinh hoạt gia đình** để cảnh báo âm thanh nguy hiểm theo thời gian thực và hỗ trợ người khiếm thị di chuyển an toàn trong nhà.
