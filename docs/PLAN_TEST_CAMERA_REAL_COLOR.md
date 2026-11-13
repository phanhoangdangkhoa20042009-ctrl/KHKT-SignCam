# KẾ HOẠCH HÀNH ĐỘNG TEST CAMERA OV2640: CHỤP ẢNH MÀU THỰC TẾ (ZERO LOOP - NO REPEAT)
**Mã tài liệu:** `PLAN-CAM-COLOR-V2-NON-LOOP`  
**Mục tiêu duy nhất:** Chụp được 1 bức ảnh thực tế CÓ MÀU SẮC RÕ RÀNG (không đen, không đơn sắc) từ cảm biến OV2640 trên ESP32-S3 gửi về máy tính qua USB.

---

## 1. QUY TẮC CỐT LÕI: CHỐNG VÒNG LẶP & CẤM LẶP LẠI LỖI CŨ (ZERO-LOOP RULE)

1. **Khóa quá khứ:** Cấm thử lại, cấm bàn lại các lỗi đã kết luận trong Sổ thử nghiệm (Trial 01 đến Trial 10):
   - Không lặp lại lỗi tràn RAM FB-OVF (đã giải quyết bằng 32KB buffer).
   - Không lặp lại tranh cãi chân 46 vs 18 (chân 18 đã chốt nhận được tín hiệu sensor).
   - Không lặp lại việc sửa chắp vá byte 3 của JPEG.
2. **Quy tắc 2 lần thử (Max 2 Attempts per Hypothesis):** Mỗi giả thuyết chỉ được thử tối đa 2 lần. Nếu lần 2 vẫn cho ra ảnh đen -> **LẬP TỨC BỎ GIẢ THUYẾT ĐÓ**, ghi sổ và chuyển hướng 100% sang giả thuyết mới ở tầng kỹ thuật khác.
3. **Luôn nghiên cứu ra vấn đề mới:** Không đứng yên một chỗ suy đoán; phải tiếp cận từ các góc kỹ thuật hoàn toàn mới: Định dạng pixel thô (RGB565/YUV422), Pha xung PCLK, Thanh ghi phơi sáng cảm biến, và Công tắc phần cứng J4.

---

## 2. LỘ TRÌNH 4 HƯỚNG TIẾP CẬN MỚI TOÀN DIỆN

### HƯỚNG 1: Bypass nén JPEG bằng Định Dạng Thô (Raw RGB565 / YUV422)
- **Bản chất kỹ thuật:** Trong nén JPEG, thuật toán Huffman phụ thuộc vào từng bit liên tục; chỉ cần lệch 1 bit là toàn bộ ảnh sụp đổ thành đen (0,0,0).
- **Giải pháp mới:** Đổi `config.pixel_format = PIXFORMAT_RGB565` (160×120):
  - Dữ liệu đi thẳng từ photodiode cảm biến vào DRAM của ESP32 (160 × 120 × 2 = 38,400 bytes).
  - Không qua nén, không phụ thuộc header DCT/Huffman. Dù dây tín hiệu có nhiễu, **hình ảnh vật thể và màu sắc vẫn hiển thị nguyên vẹn 100%**.
  - Script Python nhận mảng byte và dựng ảnh màu qua Pillow: `Image.frombytes('RGB', (160, 120), data, 'raw', 'BGR;16')`.

### HƯỚNG 2: Khử Lệch Pha Xung Nhịp (PCLK Sampling Edge & Clock Slew)
- **Bản chất kỹ thuật:** Dây nối trên breadboard/FPC dài làm trễ tín hiệu data so với xung clock PCLK (setup/hold violation).
- **Giải pháp mới:**
  - Hạ tần số xung chủ `xclk_freq_hz = 10000000` (10 MHz) hoặc `8000000` (8 MHz) để mở rộng thời gian giữ dữ liệu gấp đôi.
  - Cấu hình lại sườn bắt mẫu dữ liệu PCLK (Rising edge vs Falling edge) trong thanh ghi ESP32 LCD-CAM controller.

### HƯỚNG 3: Bơm Cực Đại Độ Phơi Sáng & Độ Nhạy Sáng (AEC / AGC 16X)
- **Bản chất kỹ thuật:** Ống kính OV2640 NoIR (hồng ngoại) trong phòng tối sẽ thu toàn màu đen nếu cảm biến ở chế độ Manual Exposure = 0.
- **Giải pháp mới:**
  - Bật Auto Exposure trung bình toàn khung hình: `s->set_exposure_ctrl(s, 1)` + `s->set_aec2(s, 1)`.
  - Đẩy Auto Gain khuyếch đại tín hiệu tối đa: `s->set_gain_ctrl(s, 1)` + `s->set_agc_gain(s, 30)` + `s->set_gainceiling(s, GAINCEILING_16X)`.
  - Tăng Brightness và Contrast: `s->set_brightness(s, 2)` + `s->set_contrast(s, 2)`.

### HƯỚNG 4: Cô Lập Phần Cứng Bo Mạch (Switch J4 & Pull-Up)
- **Bản chất kỹ thuật:** Sơ đồ mạch `dev_kit_ESP32_ver2.pdf` chỉ ra GPIO 18 đi qua công tắc gạt 2 vị trí **J4 (SW_PIN2)** rẽ nhánh sang mạch MPU6050/LoRa.
- **Giải pháp mới:**
  - Bật nội trở Pull-up trên ESP32: `gpio_set_pull_mode((gpio_num_t)18, GPIO_PULLUP_ONLY)`.
  - Hướng dẫn người dùng gạt công tắc J4 sang vị trí đối diện nếu tín hiệu bị giữ mức thấp (Low-stuck).

---

## 3. CÔNG THỨC NGHIỆM THU TOÁN HỌC: "ẢNH CÓ MÀU THẬT"

Một file ảnh tại `circuit_diagrams/camera_direct_test.jpg` **CHỈ ĐƯỢC COI LÀ ĐẠT KẾT QUẢ** khi vượt qua hàm kiểm tra toán học sau (không chấp nhận bằng mắt thường):

```python
from PIL import Image
import numpy as np

im = Image.open('circuit_diagrams/camera_direct_test.jpg').convert('RGB')
arr = np.array(im)

max_val = np.max(arr)
std_dev = np.std(arr)
r_mean, g_mean, b_mean = np.mean(arr[:, :, 0]), np.mean(arr[:, :, 1]), np.mean(arr[:, :, 2])
color_spread = abs(r_mean - g_mean) + abs(g_mean - b_mean) + abs(b_mean - r_mean)

# TIÊU CHUẨN NGHIỆM THU:
assert max_val >= 60, f"FAIL: Ảnh quá tối/đen (max={max_val})"
assert std_dev >= 15.0, f"FAIL: Ảnh phẳng/không có chi tiết thực (std_dev={std_dev:.2f})"
assert color_spread >= 6.0, f"FAIL: Ảnh đơn sắc/không có màu thực (color_spread={color_spread:.2f})"
print(">>> XÁC NHẬN: ẢNH CÓ MÀU THỰC TẾ ĐẠT 100%! <<<")
```

---

## 4. QUY TRÌNH THỰC THI KHÔNG DỪNG
1. **Lần thử A:** Nạp firmware RGB565 (160x120), XCLK=10MHz, AEC/AGC Max. Chạy script nhận 38,400 bytes, dựng ảnh PNG/JPG, chạy hàm nghiệm thu. Nếu PASS -> Dừng, bàn giao.
2. **Lần thử B (nếu A chưa đủ màu):** Nạp firmware YUV422 hoặc đảo sườn PCLK. Chạy kiểm tra. Nếu PASS -> Dừng.
3. **Lần thử C (nếu B chưa đạt):** Bật pullup GPIO 18, kiểm tra công tắc J4 và rọi đèn flash điện thoại kiểm tra phản hồi cảm quang.
