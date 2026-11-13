# BÁO CÁO NGHIỆM THU PHẦN CỨNG & FIRMWARE ÂM THANH — PHASE 8
**Dự án:** SignCam KHKT — Hệ thống Giao tiếp và Hỗ trợ Khiếm thị / Khiếm thính  
**Thời gian lập báo cáo:** 2026-11-12 18:58:00  
**Thiết bị đích:** ESP32-S3 Wemos Lolin S3 N16R8 (Dual Type-C)  
**Firmware source:** [`firmware/src/main.cpp`](file:///d:/Dowload/KHKT/firmware/src/main.cpp)  

---

## 1. PHÂN BỔ PHẦN CỨNG CHI TIẾT (Theo HARDWARE_SIGNCAM.md)

| Linh kiện | Giao tiếp | Chân ESP32-S3 | Thông số kỹ thuật | Trạng thái nghiệm thu |
|---|---|---|---|---|
| **Loa MAX98357A** | I2S Standard (Master) | **BCLK=7, LRC=8, DIN=9** | 5V trực tiếp từ ESP32, GND, GAIN=NC (9dB), SD=VIN | ✅ PINSET B đã test kêu, firmware nạp xung 1000Hz biên độ 30000 |
| **Micro INMP441** | I2S Standard (32-bit Philips) | **SCK=4, WS=41, SD=42** | VDD=3.3V (ray chung), GND, L/R=GND (Mono Left) | ✅ Cấu hình chuẩn I2S NUM 1, đọc MSB shift 14, tính RMS & Peak |
| **Đèn LED báo hiệu** | WS2812 RGB / GPIO | **GPIO 48 (RGB) + GPIO 21** | Đồng bộ trực quan: Sáng 0.4s đúng lúc phát tiếng BÍP | ✅ Hàm `setLed()` hỗ trợ đồng thời cả LED RGB và LED đơn |
| **Giao tiếp nạp / Serial** | Dual Output | **COM11 (Native USB) + COM9 (UART0 CH343)** | Baud 115200 / 921600 | ✅ Macro `DBG_PRINT` xuất song song cả 2 cổng |

---

## 2. KẾT QUẢ BIÊN DỊCH FIRMWARE (PlatformIO)

```text
Processing esp32s3_cam (platform: espressif32; board: lolin_s3; framework: arduino)
PLATFORM: Espressif 32 (8.0.0) > WEMOS LOLIN S3
HARDWARE: ESP32S3 240MHz, 320KB RAM, 16MB Flash
RAM:   [=         ]   6.8% (used 22368 bytes from 327680 bytes)
Flash: [=         ]   5.1% (used 332026 bytes from 6553600 bytes)
========================= [SUCCESS] Took 2.02 seconds =========================
```
- **Tối ưu hóa:** `-O3`, RAM sử dụng chỉ 6.8%, Flash 5.1%.
- **0 Lỗi, 0 Cảnh báo.**

---

## 3. KẾT QUẢ KIỂM THỬ HỒI QUY TOÀN HỆ THỐNG (REGRESSION GATES)

### 3.1. Vitest Unit & Integration Test Suite (Frontend / Web / DSP / Avatar / Speech Tutor)
```text
 Test Files  73 passed (73)
      Tests  527 passed (527)
   Start at  17:06:03
   Duration  37.57s
```
- **Kết quả:** **527/527 tests PASS 100%**, không có bất kỳ test nào fail trên 73 test files.
- Bao gồm: DTW recognition, Acoustic Guardian, Binaural HRTF Sonar, Crosswalk Navigator, Speech Tutor Vowel Benchmarks, Real VSL Templates (161 cử chỉ).

### 3.2. Pytest Machine Learning Pipeline (Python Backend)
```text
====================== 45 passed, 14 warnings in 28.83s =======================
```
- **Kết quả:** **45/45 tests PASS 100%**.
- Bao gồm: ASL Fingerspelling, Bigram/Trigram Language Models, Continuous Learner, Vietnamese Tone Classifier, VSL Lightning Module, SignNet ONNX Export & Benchmark.

---

## 4. CƠ CHẾ TỰ HÀNH & GIÁM SÁT GOAL RUNNER DAEMON
- **Tiến trình tự hành:** [`scratch/goal_runner.py`](file:///d:/Dowload/KHKT/scratch/goal_runner.py) (PID daemon background).
- **Cơ chế:** Quét liên tục 0.5s/lần trên bus USB Windows (`lp.comports()`).
- **Tự động bắt tay:** Khi người dùng cắm ESP32-S3 (COM11 hoặc COM9), tiến trình tự động nạp firmware, mở Serial Monitor 115200 trong 20s và xác nhận nhịp âm thanh thực tế.

