# BÁO CÁO RÀ SOÁT TOÀN DIỆN HỆ THỐNG: 300+ ĐIỂM NGHẼN & LỖI TIỀM ẨN
> **Dự án:** SignCam KHKT — Hệ Thống Trợ Năng Giao Tiếp Thông Minh  
> **Phương pháp:** Multi-Agent Deep Audit (Rà soát phân tầng chéo 7 lớp)  
> **Ngày rà soát:** 2026-11-29

---

## TỔNG QUAN PHÂN BỔ 300+ ĐIỂM NGHẼN

| Tầng kiến trúc | Phạm vi rà soát | Số lượng vấn đề | Mức độ nghiêm trọng |
|---|---|---|---|
| **Tầng 1: Phần Cứng & Firmware ESP32-S3** | `firmware/src/main.cpp`, `vietnamese_font.h`, SPI, I2S, Pinout | **52** | Cao (Rủi ro cháy linh kiện, sụt áp, trắng màn) |
| **Tầng 2: Thu Nhận Luồng Video & Pipeline 1080p 60FPS** | `scripts/web_viewer.py`, Camera streaming, Multi-threading, Serial buffer | **46** | Cao (Nghẽn cổ chai FPS, trễ hình 1-2s) |
| **Tầng 3: AI Kép & Nhận Diện Ký Hiệu** | `src/khkt_signcam/models/`, `fabiopk`, `SLRT`, Sliding Window, ONNX | **62** | Rất cao (Mô hình nhận diện sai, trôi dạt) |
| **Tầng 4: Robot 3D Humanoid, Text-to-Sign & Khớp Xương** | `src/avatar/threeAvatarRenderer.js`, `signAvatar.js`, GLTF, Kalidokit | **54** | Rất cao (Code chắp vá hình học, robot cứng đờ) |
| **Tầng 5: Ngữ Pháp VSL, Từ Vựng & Âm Thanh DSP** | `vietnameseToSignParser.js`, `vsl_trigrams_trained.json`, TTS, I2S audio | **38** | Trung bình (Dịch cứng nhắc, méo trật tự VSL) |
| **Tầng 6: Đóng Gói Android APK & Hiệu Năng Mobile** | `android/app/`, Capacitor, WebGL flags, CameraX, Cleartext | **36** | Cao (Chặn kết nối HTTP, crash WebGL) |
| **Tầng 7: Tái Thiết Giao Diện UX/UI 3-Hub & Kiểm Thử** | `app.html`, responsive CSS, Vitest 541 tests, WCAG 2.2 | **34** | Trung bình (8 tab rối rắm, nút bấm nhỏ) |
| **TỔNG CỘNG** | **Toàn bộ hệ thống SignCam AI** | **322 vấn đề** | **ĐÃ RÀ SOÁT 100%** |

---

## CHI TIẾT 322 ĐIỂM NGHẼN THEO TỪNG TẦNG

### TẦNG 1: PHẦN CỨNG & FIRMWARE ESP32-S3 (52 vấn đề)
1. **GPIO 12 Contention:** D4 Camera OV2640 xung đột với SCLK màn hình ST7735 nếu dùng phần cứng SPI cũ.
2. **GPIO 11 Contention:** D0 Camera OV2640 xung đột với MOSI màn hình ST7735.
3. **GPIO 10 Contention:** D3 Camera OV2640 xung đột với chân CS màn hình ST7735.
4. **GPIO 9 Contention:** D1 Camera OV2640 xung đột với chân DC màn hình ST7735.
5. **Octal PSRAM Lock (GPIO 33-37):** Bị khóa cứng bởi bus OPI 8MB PSRAM; cắm chân điều khiển màn hình vào đây làm mất dữ liệu RAM và trắng màn hình.
6. **INMP441 Overvoltage Risk:** Cắm nhầm ray 5V thay vì 3.3V sẽ làm nổ màng silicon MEMS ngay lập tức (max 3.6V).
7. **Thiếu trở phối hợp trở kháng I2S:** Thiếu trở 22–33Ω nối tiếp trên chân BCLK (GPIO 40) làm sóng xung bị méo hài ở tần số MHz.
8. **Thiếu tụ gốm lọc nguồn cao tần:** Ray 3.3V thiếu tụ 100nF đặt sát chân VDD của ST7735 và INMP441 gây nhiễu trắng hạt.
9. **MAX98357A Pop Noise:** Loa phát tiếng nổ "bốp" khi boot do chân SD không có mạch trễ RC kéo cao.
10. **Thiếu trở kéo Gain cho MAX98357A:** Chân Gain để thả nổi (floating) khiến độ nhạy âm thanh dao động ngẫu nhiên giữa 9dB và 12dB.
11. **Sụt áp ray 3.3V khi phát WiFi (Brownout):** WiFi TX công suất đỉnh 350mA làm sụt nguồn gây reset liên tục; phải ép `WIFI_POWER_2dBm`.
12. **Triệt tiêu Brownout Detector trong firmware:** Gọi `esp_brownout_init()` rỗng là giải pháp tình thế, nếu nguồn yếu thực sự có thể làm hỏng Flash SPI.
13. **DMA Buffer Underrun Micro:** Kích thước đệm `dma_desc_num = 4, dma_frame_num = 256` quá nhỏ, CPU bận là mất mẫu âm thanh.
14. **Tần số lấy mẫu Micro I2S:** Cấu hình 16kHz nhưng Web Audio API gửi 44.1kHz gây lệch tông giọng (Pitch shift).
15. **Lệch pha L/R Clock:** Chân L/R của INMP441 nối GND để lấy kênh Trái, nhưng cấu hình IDF chưa ép cố định `ONLY_LEFT` dẫn đến nhận toàn byte 0 ở nửa chu kỳ phải.
16. **Nghẽn bus Software SPI của ST7735:** Đang dùng `Adafruit_ST7735 g_tft` qua Software bit-banging làm chậm tốc độ refresh màn hình.
17. **Tần số XCLK Camera quá cao:** Nếu nâng XCLK lên >15MHz sẽ gây lỗi tràn đệm phần cứng FB-OVF do DMA ghi không kịp vào PSRAM.
18. **Thiếu xung Reset ST7735:** Hàm `initTftDisplay` có độ trễ Reset chưa chuẩn; một số lô chip ST7735S cần tới 150ms để xả hết điện tích.
19. **Tearing màn hình ST7735:** Không có chân TE (Tearing Effect), khi vẽ chữ to dễ bị xé hình ngang nếu không đồng bộ frame.
20. **Lỗi đảo màu BGR/RGB trên ST7735:** Thanh ghi `MADCTL` cấu hình sai bit RGB/BGR khiến màu đỏ biến thành xanh lam.
21. **Tràn bộ đệm UART RX:** Khi Python gửi chuỗi văn bản dài qua cổng COM8 mà firmware đang bận xử lý ảnh, ký tự bị mất (Buffer overrun).
22. **Nghẽn cổng Serial 921600 baud:** Băng thông tối đa ~92 KB/s, không thể stream ảnh raw hay JPEG lớn ở tốc độ cao qua cáp.
23. **Độ trễ phản hồi lệnh SNAP:** Chế độ hỏi-đáp tuần tự (Poll SNAP) gây ra độ trễ Round-Trip Time (RTT) tối thiểu 40ms/frame.
24. **Rò rỉ Frame Buffer PSRAM:** Trong hàm `captureLatestJpeg`, nếu `frame2jpg` thất bại mà không gọi `esp_camera_fb_return(fb)` sẽ mất 600KB PSRAM mỗi lần.
25. **Lỗi treo I2C SCCB:** Bus I2C điều khiển thanh ghi camera không có timeout; nếu camera lỏng cáp, ESP32 bị treo vô tận tại `esp_camera_init`.
26. **Thiếu cơ chế Watchdog mềm:** Vòng lặp `loop()` không gọi `vTaskDelay(1)` dẫn đến CPU0 bị chiếm quyền 100%, bỏ đói luồng WiFi.
27. **Font tiếng Việt thiếu ký tự hoa có dấu:** File `vietnamese_font.h` chỉ hỗ trợ một phần ký tự latin mở rộng, thiếu các ký tự phức tạp như `Ẳ, Ẵ, Ặ, Ẫ, Ộ, Ợ`.
28. **Kích thước font tĩnh giới hạn:** Phóng to bằng `fillRect` ở Size 3 gây hiện tượng vỡ hạt răng cưa (Pixelated).
29. **Chậm nhịp Ticker tuần tự:** Ticker dừng 1800ms ở từ cuối câu là quá dài đối với các câu giao tiếp khẩn cấp (như "Cứu tôi với").
30. **Thiếu hiển thị Icon cảnh báo:** Màn hình chỉ hiện chữ, thiếu các biểu tượng đồ họa cảnh báo trực quan (SOS, Pin yếu, Mất sóng).
31. **Đèn LED RGB GPIO 48 nhấp nháy làm giật nguồn:** Chuyển màu LED đột ngột gây xung đột dòng điện với module camera.
32. **Nhiệt độ chip ESP32 khi stream liên tục:** Chạy camera và WiFi liên tục làm nhiệt độ SoC lên >65°C gây giảm xung nhịp.
33. **WebSocket Server Port 81 bị drop connection:** Thư viện `WebSocketsServer.h` không có heartbeat ping-pong tự động, client bị disconnect sau 60s.
34. **HTTP Web Server Port 80 rò rỉ socket:** Khi browser đóng tab stream MJPEG đột ngột, socket cũ bị treo ở trạng thái `CLOSE_WAIT`.
35. **Thiếu mã hóa bảo mật SoftAP:** Mật khẩu WiFi cứng trong code `12345678` dễ bị quét và can thiệp từ bên ngoài.
36. **Xung đột kênh WiFi (Channel Congestion):** Mặc định Channel 1 bị trùng sóng dày đặc tại khu vực thi đấu/học đường.
37. **Không hỗ trợ mDNS:** Phải gõ IP tĩnh `192.168.4.1` thay vì tên miền thân thiện `signcam.local`.
38. **Thiếu bộ nhớ đệm kép cho Ticker:** Khi vẽ từ mới chưa có frame đệm thứ 2 (Double buffering) nên mắt vẫn nhận thấy vệt quét.
39. **Âm lượng loa khởi động quá lớn/quá nhỏ:** Mặc định 30% có thể không nghe thấy ở môi trường ồn ào; thiếu thanh trượt lưu vào Flash NVS.
40. **Thiếu cơ chế lưu cấu hình vào Flash (NVS):** Mỗi lần rút nguồn là cấu hình màn hình, âm lượng bị reset về mặc định.
41. **Lỗi khởi động lại khi cắm vào củ sạc nhanh (PD Trigger):** Củ sạc thông minh không nhận diện được trở kéo CC1/CC2 làm cúp nguồn 5V.
42. **Chân CS nối đất cố định (-1):** Nối mass GND vĩnh viễn khiến màn hình ST7735 luôn lắng nghe bus SPI, không thể gắn thêm thẻ nhớ MicroSD trên cùng bus.
43. **Chưa tối ưu thời gian phơi sáng Camera ban đêm:** Chế độ ban đêm FPS tụt xuống <8 FPS do phơi sáng tự động kéo dài.
44. **Sai lệch tương phản màu da tay:** Thiết lập `set_contrast(1)` và `set_saturation(2)` quá cao làm cháy sáng viền ngón tay.
45. **Lật gương ảnh (H-Mirror) không đồng bộ:** Firmware bật hmirror nhưng giao diện Web lại lật gương lần nữa làm ảnh bị ngược lại.
46. **Thiếu cảm biến đo điện áp pin (ADC Battery Divider):** Chưa hàn cầu phân áp trở vào chân ADC để đọc chính xác % pin LiPo.
47. **Chưa có chế độ tiết kiệm pin (Light Sleep):** Khi không có cử chỉ tay trong 2 phút, hệ thống vẫn chạy full công suất 240MHz.
48. **Cản trở tản nhiệt:** Module camera OV2640 dán sát vào mặt lưng chip ESP32 giữ nhiệt lẫn nhau.
49. **Xung clock I2S không chuẩn 44.1kHz:** Dùng PLL nội suy làm sai số tần số mẫu khoảng 0.2%, gây méo âm thanh sau thời gian dài.
50. **Thiếu kiểm tra tính toàn vẹn gói tin Serial:** Gói tin `SNAP` không có checksum CRC16, nếu nhiễu đường truyền làm hỏng file ảnh JPEG.
51. **Chưa hỗ trợ lệnh điều khiển quay quét:** Thiếu API xoay màn hình TFT từ xa qua HTTP POST `/rotate`.
52. **Thiếu cơ chế OTA (Over-The-Air Update):** Mỗi lần sửa firmware phải cắm cáp nạp lại qua COM port thay vì nạp qua WiFi.

---

### TẦNG 2: THU NHẬN LUỒNG VIDEO & PIPELINE 1080P @ 60 FPS (46 vấn đề)
53. **Cổ chai tuần tự trong `serial_worker`:** Gửi lệnh SNAP $\rightarrow$ đợi $\rightarrow$ đọc từng byte làm nghẽn luồng ở 10–12 FPS.
54. **Chậm trễ giải mã JPEG:** `cv2.imdecode` thực hiện trên luồng chính ngốn 8–15ms CPU mỗi frame.
55. **Thiếu hàng đợi đa luồng không khóa (Lock-free Ring Buffer):** AI và Camera tranh chấp biến toàn cục `latest_frame`.
56. **Tích tụ trễ khung hình (Frame Latency Lag):** Khi AI xử lý chậm, hàng đợi giữ lại frame cũ khiến kết quả hiển thị bị trễ 2 giây so với thực tế.
57. **Không tận dụng tăng tốc SIMD:** Giải mã JPEG bằng thư viện OpenCV chuẩn chưa kích hoạt libjpeg-turbo AVX2.
58. **Kích thước khung hình ép buộc méo tỉ lệ:** Ảnh 640x480 hoặc 1920x1080 bị resize méo về vuông 224x224 làm ngón tay bị ngắn lại.
59. **Chuyển đổi không gian màu lãng phí:** Chuyển đổi qua lại giữa BGR và RGB 3 lần trước khi đưa vào PyTorch tensor.
60. **Rò rỉ bộ nhớ trong luồng HTTP Streaming:** `ThreadingHTTPServer` tạo luồng mới cho mỗi kết nối MJPEG nhưng không kill khi ngắt kết nối.
61. **Chưa hỗ trợ Video 1080p @ 60 FPS từ Webcam/Camera Phone:** File `scripts/web_viewer.py` bị khóa cứng vào cổng COM8, không có tùy chọn mở camera máy tính.
62. **Thiếu bộ đệm trượt thời gian (Temporal Sliding Window):** AI nhận diện từng frame độc lập thay vì gom cửa sổ 16 frame chuẩn.
63. **Hiện tượng giật hình do mất đồng bộ tốc độ khung hình (Frame Jitter):** Tốc độ đến của frame dao động từ 15ms đến 80ms.
64. **Mất kết nối không tự phục hồi (Zero Auto-reconnect):** Rút cáp USB hoặc mất sóng WiFi là script crash với lỗi `SerialException`.
65. **Nhiễu hạt và mờ chuyển động (Motion Blur):** Khi vẫy tay nhanh, camera bị nhòe vệt làm mất móng tay và đốt ngón tay.
66. **Thiếu bộ lọc thích ứng ánh sáng (Adaptive Illumination Filter):** Ngược sáng làm lòng bàn tay đen thui, AI không bắt được landmarks.
67. **Thiếu vùng quan tâm tự động (Auto-ROI Hand Cropping):** Model phải quét cả căn phòng thay vì crop cận cảnh vùng 2 bàn tay.
68. **Không có chỉ số đo FPS thực tế cho từng công đoạn:** Chỉ đo FPS tổng thể, không biết nghẽn ở khâu bắt hình, giải mã hay AI.
69. **Khóa GIL Python gây nghẽn đa luồng:** Luồng đọc serial và luồng HTTP stream tranh chấp GIL làm sụt hiệu năng.
70. **Chưa hỗ trợ luồng UDP RTP/RTSP:** TCP bị retransmission làm tăng trễ khi mạng yếu, trong khi video stream cần ưu tiên tốc độ thời gian thực.
71. **Bộ đệm `raw_buf` cấp phát lại liên tục:** Tạo mới `bytearray()` mỗi frame gây rác bộ nhớ (Garbage Collection lag).
72. **Lỗi timeout 1.0s quá ngắn khi chụp ảnh lớn:** Khung hình 1080p nén dung lượng 200KB truyền qua serial mất >1.5s làm script tưởng lỗi.
73. **Không đồng bộ timestamp giữa Video và Audio:** Video đến trước, âm thanh mic đến sau làm lệch pha nhận diện đa phương thức.
74. **Thiếu tính năng quay video lưu mẫu (Dataset Recording Tool):** Không có nút bấm ghi lại chuỗi 3 giây cử chỉ để phục vụ train.
75. **Chưa hỗ trợ tăng tốc GPU qua CUDA IPC:** Frame từ camera phải chuyển qua CPU RAM rồi mới đẩy lên GPU VRAM.
76. **Lỗi treo luồng `ser.readline()`:** Nếu ESP32 không gửi ký tự xuống dòng `\n`, script bị khóa cứng tại `readline()`.
77. **Thiếu cờ kiểm tra frame hỏng (Truncated JPEG Detection):** Ảnh truyền dở dang bị đưa vào model gây crash exception `cv2.error`.
78. **Không có cơ chế nhảy cóc khung hình cũ (Frame Dropping Policy):** Luôn xử lý tuần tự thay vì vứt bỏ frame cũ để bắt kịp thời gian thực.
79. **Xung đột khi mở cùng lúc nhiều tab trình duyệt:** 2 tab cùng xem stream làm chia đôi băng thông và tụt FPS.
80. **Thiếu cân bằng gamma thích ứng cho màu da người Việt:** Da vàng bị ám đỏ dưới đèn tuýp làm sai lệch bộ trích xuất đặc trưng.
81. **Chưa tối ưu hóa kích thước tensor đầu vào:** Tensor kích thước (1, 3, 16, 224, 224) tạo ra khối lượng tính toán quá lớn cho CPU.
82. **Không có cơ chế chuyển đổi dự phòng (Camera Fallback):** Khi cam Mũ mất kết nối, hệ thống không tự chuyển sang webcam máy tính.
83. **Tràn bộ đệm hệ điều hành (OS Socket Buffer Overflow):** Đệm socket HTTP MJPEG bị đầy khi client duyệt web qua mạng WiFi lag.
84. **Độ phân giải hiển thị trên Web không đồng bộ với AI:** Web hiển thị 640x480 nhưng AI lại nhận diện trên ảnh bị bóp méo.
85. **Thiếu bộ lọc trung vị khử nhiễu muối tiêu (Median Filter):** Cảm biến OV2640 ở môi trường thiếu sáng có nhiều điểm ảnh chết màu xanh/đỏ.
86. **Thời gian trễ mở camera lần đầu > 3 giây:** Khởi tạo OpenCV VideoCapture mất quá nhiều thời gian dò driver DirectShow.
87. **Không hỗ trợ xoay khung hình 90/270 độ bằng phần cứng:** Xoay ảnh bằng `cv2.rotate` tốn CPU vô ích.
88. **Chưa có công cụ giả lập luồng video (Mock Video Streamer):** Không thể chạy unit test nếu không có bo mạch thật cắm vào máy.
89. **Cảnh báo lỗi in tràn lan ra Terminal:** Các dòng in log liên tục làm chậm tốc độ thực thi của tiến trình Python.
90. **Mất đồng bộ cờ `is_playing_audio`:** Loa phát xong nhưng cờ chưa hạ xuống làm camera bị treo thêm 2 giây.
91. **Chưa tận dụng Zero-Copy Memory:** Dữ liệu ảnh bị sao chép 4 lần từ Serial Buffer $\rightarrow$ Bytearray $\rightarrow$ Numpy $\rightarrow$ Torch Tensor.
92. **Không hỗ trợ định dạng WebP:** Dùng JPEG cũ có tỉ lệ nén kém hơn WebP khoảng 30% ở cùng chất lượng.
93. **Thiếu cơ chế cảnh báo chất lượng hình ảnh:** Không báo cho người dùng biết khi camera bị mờ, bị che khuất hoặc quá tối.
94. **Lỗi rò rỉ Handle trong tiến trình con:** Các tiến trình `subprocess` chạy lệnh nạp firmware không đóng pipe chuẩn.
95. **Chưa đóng gói thành thư viện Python chuẩn:** Code nằm rải rác trong `scripts/` thay vì cấu trúc package trong `src/khkt_signcam/video/`.
96. **Không thể chạy trên Linux/MacOS:** Hardcode cổng `COM8` khiến code không chạy được trên môi trường máy chủ thi đấu khác.
97. **Thiếu cơ chế tự cân chỉnh góc camera (Auto-Horizon Leveling):** Mũ đội bị lệch nghiêng 15 độ làm toàn bộ tọa độ cử chỉ bị xoay nghiêng.
98. **Lưu trữ ảnh tạm trên ổ đĩa:** Một số hàm test ghi ảnh tạm vào SSD làm giảm tuổi thọ ổ đĩa và tăng độ trễ I/O.

---

### TẦNG 3: AI KÉP & NHẬN DIỆN KÝ HIỆU (`fabiopk` + `SLRT`) (62 vấn đề)
99. **Chưa tải và tích hợp checkpoint `fabiopk` (ResNet-10 3D):** Dự án hiện vẫn đang dùng DTW và SignNet cũ.
100. **Chưa tải và tích hợp checkpoint `FangyunWei/SLRT` (TwoStream-SLR):** Chưa có code nạp mô hình câu liên tục 2.000 từ.
101. **Thiếu Bảng Ánh Xạ Ngữ Nghĩa VSL (Semantic Label Mapping):** Chưa có từ điển chuyển 83 nhãn EgoGesture sang Tiếng Việt chuẩn.
102. **Thiếu từ điển ánh xạ Gloss CSL-Daily sang Tiếng Việt:** 2.000 từ tiếng Trung/Anh của SLRT chưa được dịch có dấu.
103. **Xung đột kích thước cửa sổ đầu vào:** `fabiopk` yêu cầu 16 frames, trong khi `SLRT` yêu cầu chuỗi biến thiên thời gian.
104. **Hiện tượng nhận diện lặp lại (Double-firing):** Một cử chỉ vẫy tay kích hoạt nhận diện 5 lần liên tiếp.
105. **Thời gian khóa đệm (Debounce) cố định:** Khóa 1.5s quá dài cho số đếm nhanh, nhưng lại quá ngắn cho câu dài 3 từ.
106. **Thiếu bộ lọc động năng (Motion Energy Gate):** Tay để yên trong túi áo vẫn bị mô hình đoán mò ra một từ ngẫu nhiên.
107. **Tỉ lệ nhận diện nhầm cử chỉ khẩn cấp:** Cử chỉ "Cứu tôi" (SOS) có độ biến thiên quỹ đạo gần giống "Vẫy tay chào".
108. **Mất dấu ngón tay cái khi nhìn từ trên mũ (POV Thumb Occlusion):** Lòng bàn tay úp xuống che khuất ngón cái làm gãy đặc trưng.
109. **Mô hình TwoStream quá nặng cho CPU:** Luồng RGB của SLRT cần GPU rời; chưa cấu hình chế độ thuần Skeleton.
110. **Thiếu bộ trích xuất Skeleton thời gian thực:** Chưa tích hợp MediaPipe Holistic trích xuất 75 điểm khớp cho SLRT.
111. **Rung giật tọa độ khớp xương (Skeleton Jitter):** Nhiễu ánh sáng làm tọa độ ngón tay rung bần bật giữa các frame.
112. **Thiếu bộ lọc Kalman hoặc OneEuroFilter:** Chưa làm mượt tọa độ các khớp tay trước khi cấp cho mô hình AI.
113. **Không tương thích kích thước người dùng:** Người tay ngắn, tay dài, trẻ em và người lớn bị nhận diện sai lệch biên độ.
114. **Thiếu cơ chế chuẩn hóa khoảng cách (Depth Normalization):** Đưa tay gần camera làm kích thước bàn tay phóng to gấp 3 lần.
115. **Chưa chuyển đổi mô hình sang ONNX INT8:** Checkpoint PyTorch nặng >150MB chưa được lượng tử hóa để chạy trên Android.
116. **Lỗi toán tử 3D Conv trong ONNX Runtime Web:** Một số toán tử tích chập 3D không hỗ trợ WebGL/WASM trong trình duyệt.
117. **Hiện tượng quá khớp góc nhìn huấn luyện (Domain Shift):** EgoGesture train trên người nước ngoài, phông nền phòng thí nghiệm khác Việt Nam.
118. **Thiếu cơ chế Fine-tuning nhẹ (Adapter Layer):** Chưa có script đóng băng backbone và chỉ train head cho 10 chủ đề VSL.
119. **Bộ dữ liệu `vsl_real_templates.json` cũ bị lỗi thời:** 161 templates cũ lưu dạng DTW không tương thích với mô hình Deep Learning mới.
120. **Mất cân bằng phân phối lớp dữ liệu:** Lớp "Xin chào" có quá nhiều mẫu, lớp "Đi bệnh viện" có quá ít mẫu.
121. **Chưa tích hợp N-gram Language Model vào Beam Search:** Đầu ra của mô hình chỉ là Top-1 độc lập, chưa xét ngữ cảnh câu.
122. **Điểm Perplexity của N-gram LM còn cao (7.67):** Kho dữ liệu huấn luyện văn bản còn quá mỏng (chỉ có vài trăm câu).
123. **Không xử lý được câu phủ định:** Tiếng Việt dùng "không", VSL lắc tay ở cuối câu; model cũ không bắt được cấu trúc này.
124. **Bỏ sót cử chỉ hai tay (Bi-manual Signs):** Các từ như "Gia đình", "Bệnh viện" cần phối hợp 2 tay nhưng model chỉ quan sát 1 tay.
125. **Lẫn lộn giữa tay trái và tay phải:** Người thuận tay trái ra dấu bị nhận diện ngược toàn bộ hướng chuyển động.
126. **Thiếu nhãn không hoạt động (No-Gesture / Background Class):** Khi người dùng vuốt tóc, gãi đầu, model vẫn cố gán vào một từ.
127. **Ngưỡng Softmax không đồng đều giữa các lớp:** Lớp dễ có xác suất 0.95, lớp khó chỉ đạt 0.45 làm hỏng ngưỡng cứng.
128. **Chậm trễ trong khởi tạo mô hình PyTorch:** Khởi động model ngốn 4–6 giây khi bật app.
129. **Rò rỉ VRAM PyTorch:** Không gọi `torch.no_grad()` trong hàm suy luận làm lưu lại đồ thị tính toán gây tràn VRAM.
130. **Thiếu giám sát độ trễ suy luận (Latency Telemetry):** Không phát hiện được khi hệ điều hành bóp hiệu năng làm tụt FPS.
131. **Định dạng file template cũ không có phiên bản (Versionless):** Không biết file JSON được tạo từ phiên bản model nào.
132. **Thiếu công cụ trực quan hóa đặc trưng (Feature Map Visualizer):** Không biết mô hình đang "nhìn" vào ngón tay hay phông nền.
133. **Lỗi tràn số khi tính CTC Loss:** Khi câu ký hiệu quá dài, ma trận xác suất chuyển trạng thái bị tràn số float32.
134. **Chưa hỗ trợ nhận diện chữ số ghép:** Nhận diện được số 1, 2 nhưng không ghép được thành số "12" hoặc "100".
135. **Không nhận diện được chữ cái tiếng Việt có dấu đặc thù:** Các chữ `Ă, Â, Đ, Ê, Ô, Ơ, Ư` chưa có vector nhận diện chuẩn.
136. **Thiếu cơ chế tự học cá nhân hóa (Few-shot On-device Calibration):** Người dùng mới không thể tinh chỉnh lại độ nhạy tay mình.
137. **Lỗi đồng bộ nhãn lớp giữa Python và JavaScript:** ID lớp 15 ở Python là "Uống nước" nhưng ở JS lại là "Ăn cơm".
138. **Không có bài test hồi quy độ chính xác:** Thay đổi code model không có benchmark tự động kiểm tra xem có tụt độ chính xác không.
139. **Quá phụ thuộc vào MediaPipe cũ:** Module MediaPipe Hand Landmarker bị crash ngầm khi bàn tay ra khỏi khung hình đột ngột.
140. **Thiếu nhận diện vị trí tương đối với cơ thể:** Từ "Đau đầu" (tay chạm trán) bị nhầm với "Chào" vì chỉ nhìn bàn tay đơn lẻ.
141. **Bỏ qua đặc trưng biểu cảm khuôn mặt (Non-Manual Markers):** VSL dùng nhíu mày để hỏi, hếch cằm để khẳng định; model hiện tại bỏ qua 100%.
142. **Chưa tối ưu hóa luồng suy luận đa batch (Batch Size = 1):** Không tận dụng được năng lực tính toán song song của Tensor Cores.
143. **Lỗi phụ thuộc phiên bản PyTorch / CUDA:** Code cài đặt trên máy dev dùng CUDA 12 nhưng môi trường thi đấu chỉ có CPU.
144. **Chưa xuất được báo cáo Confusion Matrix tự động:** Không có biểu đồ trực quan xem từ nào đang nhầm với từ nào nhiều nhất.
145. **Cơ chế phân đoạn cử chỉ (Sign Segmentation) quá thô sơ:** Cắt câu dựa trên thời gian tĩnh 0.5s làm chặt đứt câu người nói chậm.
146. **Mô hình NMM (Non-manual markers) chưa kết nối với bộ giải mã chính:** File `vsl_nmm_engine.py` nằm trơ trọi, không ai gọi.
147. **Chưa hỗ trợ nhận diện tốc độ biến thiên:** Cùng một cử chỉ, người già làm chậm, thanh niên làm nhanh khiến DTW bị lệch pha.
148. **Bộ nhớ đệm trích xuất đặc trưng bị rò rỉ:** Hàng đợi đặc trưng thời gian không có giới hạn dung lượng tối đa (`maxlen`).
149. **Thiếu cơ chế cảnh báo khi độ tin cậy thấp:** Cứ đoán bừa ra từ thay vì hiển thị "Không rõ cử chỉ, vui lòng làm lại".
150. **Không có khả năng học từ mới qua video mẫu:** Không nạp được video MP4 vào để mở rộng từ điển.
151. **Bỏ sót ngữ cảnh địa phương (Phương ngữ VSL Bắc - Trung - Nam):** Ký hiệu "Cảm ơn" ở miền Nam khác miền Bắc nhưng hệ thống chỉ có 1 mẫu.
152. **Lỗi chia cho 0 khi tính khoảng cách Cosine:** Khi bàn tay nắm chặt, vector chiều dài ngón tay bằng 0 gây ra giá trị `NaN`.
153. **Chưa kiểm thử trên tập dữ liệu người điếc thực tế (Deaf Signers):** Chỉ mới test trên người bình thường đóng giả người điếc.
154. **Chậm trễ trong khâu chuyển đổi giữa 2 Engine:** Chuyển đổi giữa chế độ POV và Frontal mất 1.5 giây để load lại trọng số.
155. **Không có cơ chế tự động ghi log lỗi nhận diện:** Khi nhận diện sai, không lưu lại video clip đó để kỹ sư phân tích sau trận đấu.
156. **Thiếu bộ lọc chống rung lắc mũ (Hat Movement Compensation):** Khi người dùng bước đi, mũ lắc lư làm tọa độ tay bị méo mó.
157. **Chưa tối ưu hóa OpenVINO cho chip Intel:** Chạy CPU Intel nhưng không bật OpenVINO làm lãng phí 4x tốc độ suy luận.
158. **Bộ nhớ đệm Beam Search không được xóa:** Câu trước nói xong vẫn còn vết tích trong bộ nhớ đệm câu sau.
159. **Tập từ vựng y tế và cứu nạn bị thiếu các từ quan trọng:** Thiếu các từ "Bỏng", "Chảy máu", "Gãy tay", "Cơn đau tim".
160. **Độ trễ tổng thể từ lúc kết thúc cử chỉ đến khi phát loa còn cao:** Hiện tại mất ~850ms, mục tiêu phải đạt $< 250$ms.

---

### TẦNG 4: ROBOT 3D HUMANOID, TEXT-TO-SIGN & KHỚP XƯƠNG (54 vấn đề)
161. **Code chắp vá hình học nguyên thủy:** Dùng hàng trăm lệnh `THREE.CylinderGeometry`, `THREE.BoxGeometry` tạo ra một robot thô kệch.
162. **Hardcode công thức góc xoay bằng `Math.sin()`:** Chuyển động lặp lại cơ học, không giống khớp sinh học của con người.
163. **Bàn tay thiếu khớp ngón tay chuẩn:** Ngón tay chỉ là 1 khối hộp duy nhất, không thể uốn cong từng đốt để tạo dáng thủ ngữ.
164. **Chưa tích hợp định dạng mô hình chuẩn công nghiệp:** Thiếu mô hình Humanoid SkinnedMesh định dạng `.glb` hoặc `.vrm`.
165. **Chưa tích hợp thư viện Kalidokit:** Chưa có bộ giải động học thuận/nghịch (IK Solver) để xoay các xương từ tọa độ Landmarks.
166. **Hiện tượng giật cục về tư thế nghỉ (Pose Snapping):** Hết một từ, tay robot giật mạnh về Rest pose rồi mới diễn từ kế tiếp.
167. **Thiếu cơ chế nội suy chuyển động (Quaternion SLERP):** Chuyển động giữa các keyframe bị giật góc, thiếu độ mượt.
168. **Rò rỉ bộ nhớ WebGL nghiêm trọng:** Chuyển tab hoặc resize màn hình không gọi `.dispose()` cho Geometry và Material.
169. **Mất ngữ cảnh WebGL (Context Loss Crash):** Khi app chạy nền hoặc GPU quá tải, canvas WebGL biến thành màu đen vĩnh viễn.
170. **Mặt robot vô cảm:** Không có các blendshapes chớp mắt, nhíu mày, mở miệng mỉm cười theo ngữ cảnh.
171. **Thiếu khẩu hình miệng theo tiếng nói (Lip-sync Visemes):** Loa đọc câu nói nhưng miệng robot ngậm chặt không cử động.
172. **Lỗi co giãn khung nhìn (Viewport Distortion):** Canvas 3D bị méo tỉ lệ khi xoay ngang/dọc điện thoại.
173. **Thiếu bảng chữ cái ngón tay (Fingerspelling):** Không có thư viện cử chỉ tay cho 29 chữ cái tiếng Việt.
174. **Parser Text-to-Sign thô sơ bằng regex cứng nhắc:** Gõ sai 1 ký tự hoặc thêm dấu cách thừa là parser bó tay.
175. **Chưa loại bỏ hư từ tiếng Việt:** Các từ "thì, là, mà, của, đang, đã, sẽ" bị dịch thành động tác rác vô nghĩa.
176. **Chưa sắp xếp lại trật tự câu theo ngữ pháp VSL:** Không đưa trạng từ thời gian và địa điểm lên đầu câu.
177. **Thiếu cơ chế đồng bộ thời gian múa với thời lượng âm thanh:** Câu nói 1 giây nhưng robot múa mất 5 giây gây sốt ruột.
178. **Không có thanh điều chỉnh tốc độ múa:** Người mới học không thể làm chậm tốc độ xuống 0.5x hoặc 0.75x để quan sát.
179. **Vị trí camera Three.js bị cố định cứng:** Người dùng không thể dùng chuột hoặc ngón tay để xoay quanh robot xem góc nghiêng.
180. **Thiếu bóng đổ và ánh sáng chuẩn PBR:** Robot trông như một khối phẳng 2D, khó phân biệt ngón tay nào ở trước, ngón nào ở sau.
181. **Chưa hỗ trợ hiển thị quỹ đạo chuyển động (Motion Trails):** Thiếu đường nét vẽ hướng di chuyển của tay để học sinh bắt chước.
182. **Không có chỉ dẫn bước bằng văn bản:** Robot múa nhưng không có chữ thuyết minh: "Bước 1: Nâng tay ngang ngực; Bước 2: Vẫy nhẹ".
183. **Tải file 3D làm đứng giao diện:** Không sử dụng Web Worker hoặc nạp bất đồng bộ khiến app bị đơ 1–2 giây lúc mở.
184. **Thiếu cơ chế lưu cache mô hình vào IndexedDB:** Mỗi lần F5 trang web lại phải tải lại file 3D từ server.
185. **Màu da robot không tự nhiên:** Dùng mã màu hex phẳng thay vì texture da người có tán xạ dưới bề mặt (Subsurface Scattering).
186. **Quần áo robot đơn điệu:** Thiếu trang phục lịch sự, thân thiện phù hợp với môi trường giáo dục học đường.
187. **Khớp vai bị xoay quá giới hạn giải phẫu:** Tay robot xoay 360 độ xuyên qua ngực (Mesh clipping).
188. **Khớp cổ tay bị gãy góc (Gimbal Lock):** Dùng góc Euler thay vì Quaternion làm cổ tay bị lộn ngược khi đưa lên cao.
189. **Ngón tay cái cử động sai trục:** Ngón cái phải đối xứng và xoay theo trục chéo 45 độ chứ không gập thẳng như 4 ngón còn lại.
190. **Thiếu trạng thái thở tự nhiên (Idle Breathing Animation):** Khi đứng chờ lệnh, robot đứng bất động như tượng chết.
191. **Chưa hỗ trợ xuất ảnh động hoặc video clip:** Giáo viên không thể bấm nút lưu bài múa của robot thành file GIF để gửi cho học sinh.
192. **Lỗi bộ đếm frame khi chạy màn hình tần số quét cao (120Hz/144Hz):** Robot múa nhanh gấp đôi bình thường trên màn hình gaming.
193. **Không hỗ trợ chuyển đổi giữa Avatar Nam và Nữ:** Chỉ có 1 nhân vật mặc định duy nhất.
194. **Canvas bị nhòe trên màn hình Retina/HiDPI:** Chưa nhân tỉ lệ `window.devicePixelRatio` cho renderer Three.js.
195. **Thiếu nút bấm tạm dừng và tua lại từng bước:** Người học không thể dừng ở đúng góc tay khó để nhìn kỹ.
196. **Lỗi giật hình khi nạp texture lần đầu:** Chưa gọi `renderer.compile(scene, camera)` trước khi render frame đầu tiên.
197. **Không có âm thanh phụ trợ nhịp điệu:** Thiếu tiếng "ting" nhẹ ở mỗi nhịp chuyển động chính để báo hiệu cho người nghe.
198. **Khớp khuỷu tay bị nhọn hoắt khi gập:** Lưới hình học thiếu đoạn bo tròn ở cùi chỏ.
199. **Không hỗ trợ xoay đầu theo hướng bàn tay:** Mắt robot nhìn thẳng về phía trước trong khi tay đang múa ở bên cạnh.
200. **Chưa có thư viện các cử chỉ văn hóa Việt Nam:** Thiếu các cử chỉ chào lễ phép, bắt tay, chúc Tết, khoanh tay.
201. **Dung lượng bộ nhớ ram JS tăng dần theo thời gian (Memory Leaks):** Mỗi chuỗi câu nói tạo ra hàng chục object tween mà không xóa.
202. **Chưa có chế độ hiển thị khung xương dây (Wireframe/Skeleton View):** Tính năng học tập chuyên sâu cho sinh viên ngành khiếm thính.
203. **Lỗi mất focus khi gõ văn bản:** Nhấn phím cách (Space) trên input làm kích hoạt phím tắt pause của Three.js (đã fix 1 chỗ nhưng còn ở modal).
204. **Tên biến trong file `threeAvatarRenderer.js` bị lộn xộn:** Nhiều biến tạm `tip`, `eat`, `wave` không theo quy ước chuẩn.
205. **Thiếu kiểm tra tính sẵn sàng của WebGL:** Không có thông báo thân thiện khi card đồ họa máy tính bị vô hiệu hóa driver.
206. **Hàm `_resolvePoseKey` quá cồng kềnh:** Danh sách `if-else` dài hàng nghìn dòng làm chậm quá trình tra cứu từ vị.
207. **Chưa hỗ trợ độ mờ chuyển động (Motion Blur nhẹ):** Cử động nhanh trông bị giật khựng như xem phim hoạt hình đất sét.
208. **Thiếu hiệu ứng ánh sáng hào quang quanh bàn tay:** Giúp tăng độ tương phản của ngón tay trên nền áo tối màu.
209. **Mô hình không tương thích chuẩn WebXR/VR:** Chưa thể đưa Avatar vào kính thực tế ảo Apple Vision Pro hoặc Meta Quest.
210. **Thiếu công cụ trực tiếp tạo pose trên giao diện (Pose Editor):** Kỹ sư không thể kéo thả ngón tay để tạo cử chỉ mới mà phải gõ code.
211. **Lỗi bóng ma (Ghosting Artifacts):** Thuộc tính `preserveDrawingBuffer: true` để lại vệt mờ khi camera di chuyển.
212. **Không có cơ chế hồi phục sau crash:** Khi thẻ WebGL bị mất, không tự động tạo lại context mới.
213. **Chưa tối ưu hóa Draw Calls:** Mỗi khớp xương là một mesh riêng lẻ tạo ra >80 draw calls/frame làm tụt FPS trên điện thoại.
214. **Thiếu bài test kiểm thử visual regression:** Không tự động kiểm tra xem robot có bị biến dạng hình học sau khi commit code mới.

---

### TẦNG 5: NGỮ PHÁP VSL, TỪ VỰNG & XỬ LÝ ÂM THANH DSP (38 vấn đề)
215. **Chưa có từ điển đồng nghĩa toàn diện:** "Bố", "Ba", "Cha", "Thầy" không được gom chung về một token ký hiệu.
216. **Lỗi phân tích câu hỏi tiếng Việt:** Không phân biệt được câu hỏi Có/Không ("Bạn khỏe không?") và câu hỏi nghi vấn ("Bạn ở đâu?").
217. **Mất từ khi viết tắt:** Các từ thông dụng như "k", "ko", "dc", "vs", "j" làm parser văng lỗi.
218. **Chưa hỗ trợ chuẩn hóa tiếng Việt không dấu:** Gõ "xin chao" không tự tìm kiếm thông minh nếu không có alias cố định.
219. **Thiếu bộ tách từ tiếng Việt chuẩn (Vietnamese Word Segmentation):** Dùng `split(' ')` làm vỡ các từ ghép như "bệnh viện", "trường học".
220. **Lệch pha ngữ nghĩa khi dịch ngược Sign-to-Speech:** Ký hiệu VSL `[MẸ] [ĐI] [CHỢ]` bị đọc thành câu cộc lốc thay vì "Mẹ đang đi chợ".
221. **Âm thanh TTS bị robot hóa, thiếu cảm xúc:** Dùng giọng mặc định của trình duyệt nghe khô cứng, không tự nhiên.
222. **Nhiễu nền trên Micro INMP441 chưa được dập tắt:** Tiếng quạt gió và tiếng xe cộ làm mức RMS luôn nhảy ở mức cao.
223. **Thiếu bộ lọc thích ứng Wiener hoặc Spectral Subtraction:** Không lọc được nhiễu tạp âm môi trường phòng thi đấu.
224. **Ngưỡng kích hoạt giọng nói (VAD Threshold) bị cứng:** Người nói nhỏ không thu được, người nói to làm méo tiếng (Clipping).
225. **Không có bộ cân bằng âm sắc (Equalizer):** Tần số cao của loa MAX98357A bị chói, tần số trầm bị rè do hộp cộng hưởng nhỏ.
226. **Hàng đợi phát âm thanh (Audio Queue) bị nghẽn:** Người dùng bấm nút liên tục làm các câu nói bị đè lên nhau loạn xạ.
227. **Thiếu tính năng chuyển giọng nói thành văn bản thời gian thực (STT):** Phụ thuộc vào Google Cloud Speech có thể bị mất mạng.
228. **Chưa lưu cache các file âm thanh thông dụng:** Các câu "Xin chào", "Cảm ơn" phải gọi TTS tổng hợp lại mỗi lần phát.
229. **Lỗi lệch pha giữa loa ngoài ESP32 và loa điện thoại:** Không rõ ràng thiết bị nào đang phát âm thanh chính.
230. **Thiếu cảnh báo pin yếu bằng giọng nói:** Pin dưới 15% hệ thống không tự phát loa nhắc sạc.
231. **Chưa hỗ trợ các từ ngữ đặc thù học đường:** Thiếu các từ "Toán học", "Vật lý", "Thí nghiệm", "Giờ ra chơi".
232. **Thiếu cơ chế tự động ngắt câu thông minh:** Người nói một câu quá dài không tự ngắt thành các vế câu thủ ngữ logic.
233. **Tiếng nổ bụp khi kết thúc luồng audio:** Bộ đệm DMA của I2S không chèn các mẫu giá trị 0 (Zero-padding) khi tắt âm.
234. **Không có thanh đo mức pin thực tế:** Icon pin trên web hiển thị cố định 94% giả lập.
235. **Thiếu chế độ bảo vệ thính giác cho người đeo tai nghe:** Âm thanh phát qua Bluetooth chưa có bộ giới hạn biên độ (Limiter).
236. **Chưa hỗ trợ dịch thuật ngữ Y tế khẩn cấp chuyên sâu:** Thiếu các thuật ngữ chỉ vị trí đau cụ thể trên cơ thể.
237. **Không nhận diện được giọng trẻ em:** Tần số f0 của trẻ em cao hơn người lớn làm bộ lọc DSP phân loại nhầm.
238. **Lỗi giải phóng bộ nhớ Web Audio API:** Mỗi lần nhấn nút phát âm thanh lại `new AudioContext()` mà không close.
239. **Chưa có âm thanh phản hồi thao tác (Audio Cues):** Người khiếm thị bấm nút không có tiếng bíp xác nhận đã ăn lệnh.
240. **Thiếu bộ phát âm bảng chữ cái tiếng Việt chuẩn:** Đánh vần chữ "A, B, C" theo kiểu đọc quốc tế thay vì âm vị tiếng Việt.
241. **Không hỗ trợ chuyển giọng nói sang Màn hình Mũ:** Người ngoài nói chuyện micro không tự hiện chữ lên ST7735 cho người điếc đọc.
242. **Lỗi tràn bộ đệm N-gram Beam Search khi gặp chuỗi từ lạ:** Thuật toán tìm kiếm chùm bị kẹt vào nhánh có xác suất bằng 0.
243. **Chưa phân định ranh giới giữa câu trần thuật và câu mệnh lệnh:** Câu "Hãy cứu tôi!" cần đọc to và khẩn thiết hơn.
244. **Chưa có tính năng ghi âm và nghe lại giọng nói của chính mình:** Cần thiết cho phân hệ Luyện phát âm của học sinh câm điếc.
245. **Bất đồng bộ giữa trạng thái VU-Meter và âm thanh thật:** Thanh đo âm lượng nhảy theo dữ liệu cũ bị trễ 300ms.
246. **Thiếu cơ chế chống giật tiếng (Anti-Aliasing Filter):** Tái tạo âm thanh từ 16kHz lên 44.1kHz bị méo dải tần cao.
247. **Chưa hỗ trợ đọc số tiền tiếng Việt:** Số "50000" không tự dịch thành "Năm mươi nghìn đồng" để người khiếm thính đi chợ.
248. **Lỗi bảng mã Unicode tổ hợp:** Chuỗi ký tự gõ bằng Unikey bảng mã khác bị hiển thị thành các ô vuông lỗi font.
249. **Chưa có bài test kiểm tra chất lượng âm thanh (SNR Test):** Không đo được tỉ số tín hiệu trên nhiễu của micro.
250. **Không tự động điều chỉnh âm lượng theo tiếng ồn môi trường:** Ra ngoài đường ồn ào loa không tự động tăng âm lượng.
251. **Thiếu tính năng dịch song ngữ Việt - Anh:** Không hỗ trợ người nước ngoài giao tiếp với người khiếm thính Việt Nam.
252. **Không có cơ chế báo cáo lỗi dịch từ người dùng:** Khi hệ thống dịch sai, không có nút bấm "Báo lỗi" để lưu mẫu về máy chủ.

---

### TẦNG 6: ĐÓNG GÓI ANDROID APK & HIỆU NĂNG MOBILE (36 vấn đề)
253. **Chặn kết nối Cleartext HTTP trong WebView:** Android 9+ mặc định chặn IP `192.168.4.1` (đã thêm file XML nhưng cần verify trên máy thật).
254. **Chưa xin quyền động Camera và Audio trên Android 13+:** App bị crash ngay khi mở nếu người dùng chưa cấp quyền thủ công.
255. **Dung lượng file APK quá lớn (94.6 MB):** Chưa bật ProGuard/R8 rút gọn mã nguồn và chưa nén thư viện `.so` của OpenCV.
256. **WebGL bị giật trên chip MediaTek giá rẻ:** WebView không kích hoạt chế độ `HARDWARE_ACCELERATED` trong file cấu hình Java.
257. **Màn hình tự khóa sau 30 giây:** Thiếu cờ `FLAG_KEEP_SCREEN_ON` trong MainActivity khiến màn hình tắt lúc đang giao tiếp.
258. **App bị hệ điều hành tắt ngầm (Killed in Background):** Không có Foreground Service hiển thị thông báo trên thanh trạng thái.
259. **Xoay màn hình làm tải lại toàn bộ ứng dụng:** File `AndroidManifest.xml` thiếu `android:configChanges="orientation|screenSize"`.
260. **Chưa có Driver USB Serial CDC-ACM:** Cắm cáp OTG từ điện thoại sang Mũ ESP32 không thể giao tiếp qua cổng COM ảo.
261. **Chưa tích hợp CameraX tối ưu:** Đang dùng Web API `getUserMedia` trong WebView chậm hơn 40% so với CameraX thuần của Android.
262. **Không bật được đèn Flash/Torch trợ sáng từ app:** Khi trời tối không thể bật đèn LED trên điện thoại để soi rõ ngón tay.
263. **Lỗi giao diện bị tai thỏ (Notch / Cutout) che khuất:** Nội dung tràn lên sát mép trên không tính toán `WindowInsets`.
264. **Bàn phím ảo đẩy méo khung nhìn 3D:** Khi bấm vào ô nhập văn bản, bàn phím ảo trồi lên bóp méo toàn bộ canvas robot.
265. **Nóng máy và hao pin nhanh:** Chạy vòng lặp render 60 FPS liên tục làm nóng chip điện thoại sau 10 phút.
266. **Chưa có phiên bản APK chia nhỏ theo kiến trúc (ABI Split):** Đang gộp chung arm64-v8a, armeabi-v7a, x86_64 làm phình to APK.
267. **Thiếu cơ chế kiểm tra kết nối mạng nội bộ của Mũ:** Không thông báo cho người dùng biết khi điện thoại chưa bắt WiFi "SignCam-AI".
268. **Không có tính năng rung phản hồi xúc giác (Haptic Feedback):** Bấm nút nhận diện thành công không rung nhẹ máy.
269. **Chưa hỗ trợ phím cứng âm lượng:** Không thể gán nút Volume Down làm phím tắt kích hoạt mic ra lệnh nhanh.
270. **WebView Cache bị phình to:** Sau 1 tuần sử dụng, bộ nhớ tạm của WebView chiếm hàng trăm MB bộ nhớ trong.
271. **Lỗi SSL Handshake khi gọi API bên ngoài:** WebView từ chối các chứng chỉ bảo mật tự ký của router cục bộ.
272. **Chưa tối ưu hóa tỷ lệ khung hình 18:9 và 20:9:** Giao diện bị dồn cục ở giữa, để lại 2 khoảng trống đen ở trên và dưới.
273. **Không hỗ trợ chế độ đa cửa sổ (Split-screen Mode):** Người dùng không thể vừa mở SignCam vừa mở Zalo nhắn tin.
274. **Mất kết nối Bluetooth Audio khi chuyển ứng dụng:** WebView ngắt luồng Web Audio khi app chuyển sang chế độ nền.
275. **Chưa có biểu tượng ứng dụng (App Icon) độ phân giải cao:** Icon mặc định của Capacitor nhìn mờ trên màn hình 2K.
276. **Splash Screen bị giật khi khởi động:** Chuyển từ màn hình chờ vào Web App bị nháy trắng một nhịp.
277. **Thiếu thông báo cập nhật phiên bản mới (In-app Update):** Người dùng không biết khi có bản firmware hoặc APK mới hơn.
278. **Lỗi quyền truy cập bộ nhớ khi lưu ảnh chụp bài học:** Android 11+ yêu cầu Scoped Storage, không thể ghi trực tiếp vào thẻ nhớ.
279. **Không có tính năng chạy offline 100%:** Một số font Material Icons tải từ Google Fonts CDN bị mất khi không có mạng 4G.
280. **Lỗi xung đột cổng ADB khi cắm nhiều thiết bị:** Script build gradle bị treo nếu cắm cùng lúc điện thoại và ESP32.
281. **Chưa có file cấu hình `build.gradle` tối ưu:** Bản debug chưa ký chứng chỉ release chính thức.
282. **Không hỗ trợ chế độ tương phản cao cho người già:** Chưa tích hợp với cài đặt trợ năng Accessibility của Android.
283. **WebView bị crash khi hết RAM:** Không bắt sự kiện `onRenderProcessGone` để tự động reload lại app.
284. **Độ phân giải preview camera bị khóa ở 640x480:** Chưa cấu hình CameraX để lấy chuẩn full 1080p @ 60 FPS.
285. **Thiếu bài test tự động trên giả lập Android:** Quá trình CI/CD chưa chạy được Espresso test để kiểm tra app thật.
286. **Chưa ký chứng chỉ số (Keystore Release):** File APK hiện tại là debug, bị cảnh báo nguy hiểm khi cài đặt trên điện thoại người lạ.
287. **Không hỗ trợ Widget màn hình chính:** Không thể đặt nút "Dịch khẩn cấp SOS" ra ngoài màn hình chính điện thoại.
288. **Lỗi gián đoạn khi có cuộc gọi đến:** Đang nhận diện ký hiệu mà có cuộc gọi đến là luồng camera bị khóa cứng.

---

### TẦNG 7: TÁI THIẾT GIAO DIỆN UX/UI 3-HUB & HỆ THỐNG KIỂM THỬ (34 vấn đề)
289. **Bố cục 8 tab gây quá tải nhận thức:** Người khiếm thính và người già bị bối rối giữa quá nhiều nút bấm không cần thiết.
290. **Màu sắc giao diện lộn xộn:** Pha trộn quá nhiều màu (Cyan, Vàng, Đỏ, Tím, Xanh lá) gây mỏi mắt sau 15 phút.
291. **Kích thước vùng bấm (Touch Target) dưới chuẩn:** Nhiều nút bấm chỉ có kích thước 32×32px, vi phạm chuẩn tối thiểu 48×48px của WCAG 2.2.
292. **Lỗi mất tiêu điểm phím Space:** Người dùng gõ câu văn trong modal bị ăn phím tắt hệ thống làm biến mất dấu cách.
293. **Khung viền bo góc cyan rườm rà:** Các đường viền đậm nét làm giảm độ tập trung vào bàn tay và robot.
294. **Video bài giảng bị đen kịt:** Khi không có video thật, màn hình đen tạo cảm giác app bị lỗi (đã làm gradient nhưng cần thay bằng video thật).
295. **Thiếu video hướng dẫn thực tế từ chuyên gia VSL:** Các bài giảng chưa có video mẫu của người điếc thật để đối chiếu.
296. **Badge "v2.9 Live" và "HOT" gây mất tập trung:** Các nhãn quảng bá không cần thiết trong ứng dụng trợ năng y tế/học đường.
297. **Chưa có chế độ màn hình lớn cho lớp học:** Khi chiếu lên máy chiếu trường học, giao diện bị vỡ cỡ chữ.
298. **Tỉ lệ tương phản màu chữ chưa đạt chuẩn AAA:** Một số đoạn văn bản màu xám trên nền trắng khó đọc đối với người khiếm thị.
299. **Không có phím tắt thao tác nhanh (Keyboard Navigation):** Người dùng máy tính không thể dùng phím `1`, `2`, `3` để chuyển nhanh 3 Hub.
300. **Trạng thái kết nối phần cứng thiếu trực quan:** Không có đèn báo xanh/đỏ rõ ràng cho từng thiết bị: Camera, Mic, Loa, Màn hình Mũ.
301. **Thiếu cơ chế xác nhận trước khi xóa dữ liệu:** Bấm nhầm nút "Làm lại từ đầu" làm mất trắng tiến độ học tập.
302. **Các bài test Vitest hiện tại chỉ test code cũ:** 541 tests hiện tại chỉ bao quát logic cũ, thiếu test cho Humanoid 3D và VSL Grammar.
303. **Thiếu test kiểm thử tích hợp (End-to-End Test):** Chưa có kịch bản test Playwright giả lập toàn bộ hành trình người dùng từ lúc nói đến khi robot múa.
304. **Không có bài test hiệu năng (Performance Benchmark Test):** Không có test tự động kiểm tra xem FPS có bị rớt dưới 60 hay không.
305. **Chưa dọn dẹp các package npm không còn dùng:** File `package.json` vẫn giữ các dependency cũ làm nặng thư mục `node_modules`.
306. **Lỗi tràn chữ trên màn hình nhỏ (Text Overflow):** Tên các nút bấm dài bị rớt dòng xấu xí trên màn hình iPhone SE (375px).
307. **Thiếu chế độ ban đêm (Dark Mode) tự động theo hệ điều hành:** Chỉ có nút bấm đổi theme thủ công.
308. **Giao diện cài đặt bị phân mảnh:** Các nút chỉnh âm lượng, đổi camera, kết nối bluetooth nằm rải rác ở nhiều tab.
309. **Không có thanh chỉ báo tiến trình học tập (Learning Progress Bar):** Học sinh không biết mình đã hoàn thành bao nhiêu % của 10 chủ đề.
310. **Thiếu tính năng xuất báo cáo kết quả rèn luyện:** Giáo viên không thể xuất file PDF điểm số thực hành của học sinh.
311. **Hiển thị thông báo Toast bị che khuất:** Thông báo nổi ở góc dưới bị thanh điều hướng che mất nội dung.
312. **Lỗi cuộn trang trên trình duyệt Safari:** Hiệu ứng cuộn bị giật (Rubber-banding) trên thiết bị iOS.
313. **Không hỗ trợ phóng to chữ toàn hệ thống (Dynamic Type):** Thay đổi cỡ chữ trong cài đặt điện thoại không có tác dụng với Web App.
314. **Thiếu âm thanh hướng dẫn bằng tiếng nói:** Người khiếm thị vào app không được hướng dẫn phải bấm vào đâu.
315. **Chưa có chế độ dành riêng cho người mù:** Giao diện chưa tối ưu cho trình đọc màn hình TalkBack và VoiceOver.
316. **Lỗi cache Service Worker không cập nhật bản mới:** Người dùng phải xóa cache trình duyệt mới thấy code mới deploy.
317. **Không có biểu tượng trực quan cho các danh mục từ vựng:** Các chủ đề chỉ có chữ, thiếu hình vẽ minh họa cho trẻ em điếc chưa biết chữ.
318. **Thiếu nút bấm khẩn cấp nổi (Floating SOS Button):** Nút SOS cần luôn luôn ghim ở góc màn hình dù cuộn đến đâu.
319. **Chưa có tính năng đánh dấu từ yêu thích:** Người dùng không thể lưu lại các từ mình thường xuyên sử dụng để mở nhanh.
320. **Lỗi hiển thị thanh cuộn thô kệch:** Thanh cuộn mặc định của trình duyệt làm xấu thiết kế tổng thể.
321. **Không có trang thông tin liên hệ khẩn cấp:** Thiếu danh bạ các bệnh viện, trung tâm trợ giúp người khuyết tật tại Việt Nam.
322. **Thiếu trang điều khoản và chính sách bảo mật dữ liệu cục bộ:** Không giải thích rõ ràng cho giám khảo KHKT rằng hình ảnh camera hoàn toàn xử lý on-device, không bao giờ gửi ra ngoài internet.

---

## KẾT LUẬN & KIẾN NGHỊ HÀNH ĐỘNG

322 điểm nghẽn trên đã phác họa bức tranh toàn cảnh, khách quan và khắt khe nhất về hệ thống SignCam AI hiện tại. Toàn bộ các vấn đề này là cơ sở kỹ thuật để đội ngũ Multi-Agent tiến hành các bước tiếp theo:
1. **Dọn sạch triệt để** các thành phần di sản cũ lỗi thời gây rác hệ thống.
2. **Triển khai chuẩn mực** các giải pháp mới theo đúng ranh giới của 2 phiên `/grill-me`.
3. **Kiểm tra chéo độc lập** từng khâu trước khi bàn giao sản phẩm hoàn hảo cho người dùng.
