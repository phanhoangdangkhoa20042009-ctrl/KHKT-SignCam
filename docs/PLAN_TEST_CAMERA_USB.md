# KẾ HOẠCH V2: TEST CAMERA ESP32-S3 QUA USB - ZERO WIFI
### Bản chống vòng lặp

Mục tiêu không đổi: thấy hình live trên máy tính qua USB, không dùng WiFi. Nhưng cách làm đổi hoàn toàn: **mỗi lần lỗi là phải trả lời được nguyên nhân trước khi sửa, và không được sửa lại cái đã thử mà không có bằng chứng mới.**

---

### 1. Cấu hình khóa duy nhất cho lần test đầu

Chỉ test 1 cấu hình này trước, lấy được hình rồi mới nâng cấp:

* Board: `lolin_s3`, COM11
* `fb_location = CAMERA_FB_IN_DRAM`, tắt PSRAM hoàn toàn trong `platformio.ini` - bỏ `-DBOARD_HAS_PSRAM`, không dùng `qio_opi`
* Frame: `QQVGA 160x120`, `jpeg_quality = 25`, `fb_count = 2`, `GRAB_LATEST`, `XCLK = 20MHz`
* Pinout A: `XCLK=15, SIOD=4, SIOC=5, D0-D7=(11,9,8,10,12,46,17,16), VSYNC=6, HREF=7, PCLK=13`
* Baud: `921600` đồng bộ cả 3 chỗ: firmware, `platformio.ini`, script Python. Không dùng 115200 để xem live vì 1 frame QVGA 20KB mất ~1.7s.* Điều kiện test sạch: loa đã rút, không cắm gì vào GPIO 7/8/9, nguồn 5V/2A, cáp FPC cắm lại thẳng, đúng chiều, khóa nẹp.Không đổi 2 biến cùng lúc. Không tăng lên QVGA khi QQVGA còn chưa được.### 2. Các bước thực hiện

**Bước 0 - Kiểm tra vật lý trước code:**
Cắm lại cáp FPC, kiểm tra nguồn, kiểm tra COM11 còn không, chờ 10-15s cho USB re-enumerate sau reset.**Bước 1 - Khóa COM và chip:**
Quét COM, xác nhận COM11 là USB VID_303A, MAC `e0:72:a1:da:19:38`.**Bước 2 - Nạp firmware cấu hình khóa ở mục 1.**

**Bước 3 - Kiểm tra 2 tầng tách riêng, không gộp:**
* **Tầng 1 - SCCB:** `SENSOR PID` có = `0x26` không? Dùng lệnh `PING` / `STATUS` để đọc `cam_ok`, `last_err`. Không trông chờ log boot vì mở Serial muộn là mất log.* **Tầng 2 - Frame:** `TEST_FRAME_OK` + `JPEG_HEADER_CHECK: PASS` + `test_camera_direct.py` lưu được file JPG thật?Chỉ khi Tầng 1 PASS mới được sang Tầng 2. Tầng 1 FAIL thì lỗi không nằm ở frame.**Bước 4 - Mở GUI USB Viewer:**
`cam_usb_viewer.py` gửi `SNAP`, nhận `>>>IMAGE_START`, giải mã JPEG, hiển thị live. Tắt log spam `FB-OVF` khi chạy GUI để không lệch khung hình.**Bước 5 - Điều kiện dừng:**
Chỉ PASS khi thấy hình cảnh thật rõ ràng trên GUI và lưu được 1 file JPG mới. Build PASS, nạp SUCCESS, `INIT_SUCCESS` đều chưa tính là xong.### 3. Giao thức tự vấn Gemini - Bắt buộc sau mỗi lần lỗi

Không được sửa code khi chưa trả lời đủ 7 câu này bằng bằng chứng, không bằng suy đoán:

1. Hiện tượng chính xác là gì? Log nào, số nào, ở bước nào?2. Lần cuối nó chạy được là khi nào? Từ đó đã thay đổi cái gì?3. Lỗi thuộc tầng nào? Nguồn -> SCCB -> Clock -> DVP Data/Sync -> DMA/Frame Buffer -> USB/PC?4. Bằng chứng nào ủng hộ giả thuyết hiện tại? Bằng chứng nào bác bỏ nó?5. Nếu sửa X thì tín hiệu Y nào phải thay đổi? Nếu Y không đổi thì giả thuyết sai, phải bỏ.6. Có cách test nào rẻ nhất để phân biệt 2 giả thuyết mà không cần đổi code không? Ví dụ: đổi cáp, đổi nguồn, đo chân, test lệnh PING.7. Cách sửa này đã thử chưa? Nếu đã thử, lần này khác ở điểm nào? Nếu không khác thì cấm thử lại.**Quy tắc 5 Whys:** Hỏi "tại sao" 5 lần liên tiếp cho tới khi chạm tới tầng phần cứng / cấu hình gốc, không dừng ở triệu chứng. Ví dụ: `fb NULL` -> tại sao? DMA không chốt frame -> tại sao? VSYNC/HREF không đồng bộ -> tại sao? Pinout sai hay FPC lỏng -> kiểm chứng bằng PID và bằng test chéo.### 4. Quy tắc chống vòng lặp - Hard Rule

1. **1 lần chỉ đổi 1 biến.** Đổi 2 biến cùng lúc là không có kết luận.2. **Mỗi giả thuyết chỉ được thử tối đa 2 lần.** Lần 2 phải có bằng chứng mới, không phải thử lại hy vọng khác.3. **Cùng 1 triệu chứng xuất hiện sau 2 cách sửa khác nhau trong cùng 1 tầng -> lỗi không nằm ở tầng đó.** Phải chuyển tầng, không sửa tiếp tầng đó.4. **Trước khi đề xuất cách sửa mới, phải tra sổ thử nghiệm.** Cách nào đã có trong sổ thì cấm đề xuất lại.5. **Nếu PID FAIL thì cấm động vào frame, grab_mode, fb_count, jpeg_quality.** Chỉ xử SCCB / XCLK / FPC / nguồn / pinout.6. **Nếu PID PASS nhưng frame FAIL thì cấm đổi pinout SCCB.** Chỉ xử DVP, PCLK, VSYNC/HREF, DMA, kích thước frame, nguồn.Mỗi lần thử phải ghi 1 dòng log theo mẫu này, không ghi dài dòng:
`[ID] Giả thuyết | Biến đổi | Kết quả mong đợi | Kết quả thật | Kết luận: Đúng/Sai | Giả thuyết tiếp theo`

### 5. Khi bí - Giao thức tìm trên mạng

Nếu trả lời không được câu 6 và 7 ở mục 3 thì bắt buộc phải tìm trước khi sửa tiếp:

**Tìm bằng tiếng Anh, không chỉ tiếng Việt, với từ khóa theo triệu chứng thật:**
`ESP32-S3 OV2640 FB-OVF`, `esp_camera_fb_get returns NULL`, `ESP32-S3 PSRAM size 0 lolin_s3`, `OV2640 sensor PID 0x26 fail SCCB`

**Tìm hết các nguồn theo thứ tự ưu tiên:**
1. Docs chính thức Espressif: `docs.espressif.com`, `esp32-camera` driver
2. GitHub Issues của `espressif/esp32-camera`, `espressif/arduino-esp32` có log giống hệt
3. PlatformIO, Stack Overflow, Reddit r/esp32
4. Forum / blog chỉ dùng khi có log và cách tái hiện rõ ràng

**Tiêu chuẩn chấp nhận giải pháp từ mạng:**
* Phải có ít nhất 2 nguồn độc lập nói cùng 1 nguyên nhân, hoặc 1 nguồn chính thức.* Phải là giải pháp chưa có trong sổ thử nghiệm.* Phải nói rõ nó sẽ làm thay đổi tín hiệu nào để kiểm chứng, không làm theo kiểu "thử xem sao".Nếu tìm không ra giải pháp mới thì chuyển sang test chéo phần cứng, không quay lại sửa phần mềm.### 6. Bảng quyết định - Gặp lỗi thì đi nhánh nào

**Không thấy COM11:** Chờ re-enumerate 15s -> rút cắm lại USB -> kiểm tra Device Manager. Không nạp lại ngay.**PID không ra 0x26:** Kiểm tra FPC -> nguồn -> XCLK/SCCB -> thử pinout B. Không động vào frame.**PID = 0x26 nhưng FB-OVF / fb NULL:** Giảm xuống QQVGA -> đổi `fb_count` -> đổi `grab_mode` -> đổi XCLK -> đổi nguồn 5V/2A. Mỗi bước 1 biến, ghi log.**Đã đổi hết phần mềm mà vẫn FAIL:** Test chéo theo thứ tự: 1. Thay cáp FPC khác, 2. Thay module OV2640 khác vào cùng ESP32, 3. Lắp camera này sang ESP32-S3 khác. Kết quả test chéo mới được kết luận món nào hỏng.**Loa / camera dùng chung chân:** Test riêng từng khối. Không kết luận camera hỏng khi còn cắm loa vào GPIO 7/8/9.---

**Nguyên tắc cuối cùng của plan này:** Không có lần sửa nào là "thử lại xem sao". Mỗi lần sửa phải có 1 giả thuyết mới, 1 tín hiệu để kiểm chứng, và 1 dòng log để lần sau không lặp lại.