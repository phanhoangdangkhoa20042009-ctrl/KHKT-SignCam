# Sơ Đồ Cấu Trúc Phần Cứng & Danh Mục Linh Kiện (Hardware Schematic & BOM)
## Hệ Sinh Thái Mũ Thông Minh AI SignCam Hat — Raspberry Pi 4 Model B (4GB RAM) + Camera OV5647

---

## 1. Kiến Trúc Đeo Tách Khối Công Thái Học (Split-Wearable)

Khác với thiết kế gắn cả bo mạch và pin lên mũ dễ gây mỏi cổ và nóng đầu, SignCam phiên bản Raspberry Pi 4 Model B áp dụng kiến trúc **Split-Wearable**:
- **Khối vành mũ siêu nhẹ (< 35g):** Chỉ bố trí Mô-đun Camera OV5647 góc rộng (mép lưỡi trai chúc xuống 40°–45°), Màn hình mini TFT ST7735 1.44" (mặt trước) và Micro INMP441 + Củ loa mini (vành hông).
- **Khối xử lý & nguồn đeo thắt lưng/túi áo:** Chứa **Raspberry Pi 4 Model B (4GB RAM)** gắn tản nhiệt nhôm thụ động và **Powerbank USB-C 5V / 3A (15W)**, nối lên mũ bằng bó cáp mềm nhẹ luồn dọc cổ áo.

---

## 2. Sơ Đồ Khối Phần Cứng (Hardware Block Diagram)

```mermaid
graph TD
    subgraph BELT_UNIT ["1. Hộp Đeo Thắt Lưng / Túi Áo (Split-Wearable Hub)"]
        PWR["Powerbank USB-C PD 5V / 3A (15W)"] -->|5V / 3A USB-C| RPI["Raspberry Pi 4 Model B (4GB RAM)<br/>BCM2711 Quad-Core Cortex-A72 1.5GHz<br/>4GB LPDDR4 · Wi-Fi 5GHz/2.4GHz · BLE 5.0<br/>Raspberry Pi OS Bookworm 64-bit"]
        HS["Tản nhiệt nhôm thụ động"] -.-> RPI
    end

    subgraph HAT_CAM ["2. Khối Thị Giác POV (Mép Lưỡi Trai — 0 chân GPIO)"]
        CAM["Mô-đun Camera OV5647 (5MP, 3.6mm)<br/>Sensor Binning 4:3: 640×480 @ 58.9fps Full FoV"] ===|Cáp FFC MIPI CSI-2 15-pin (Cổng CAMERA)| RPI
    end

    subgraph HAT_DISP ["3. Khối Phụ Đề Mặt Trước (Hardware SPI0)"]
        TFT["TFT ST7735 1.44 inch (128×128)<br/>Hiển thị Tiếng Việt Unicode có dấu"] <--|SPI0: SCLK=GPIO11, MOSI=GPIO10<br/>CE0=GPIO8, DC=GPIO25, RST=GPIO27| RPI
    end

    subgraph HAT_AUDIO ["4. Khối Âm Thanh I2S Full-Duplex (40-pin BCM)"]
        MIC["Micro MEMS INMP441 (3.3V sạch)<br/>CẤM cắm 5V"] -->|I2S: BCLK=GPIO18, LRCLK=GPIO19, DIN=GPIO20| RPI
        RPI -->|I2S: BCLK=GPIO18, LRCLK=GPIO19, DOUT=GPIO21| MAX["DAC Class-D MAX98357A (5V)<br/>+ Tụ lọc 1000µF/6.3V"]
        MAX --> SPK["Củ Loa Mini 4Ω 3W (giới hạn 30%)"]
    end

    RPI -->|3.3V Pin 1/17| TFT
    RPI -->|3.3V Pin 17| MIC
    RPI -->|5V Pin 2/4| MAX
```

---

## 3. Bảng Danh Mục Linh Kiện Chi Tiết (Bill of Materials — BOM)

| STT | Tên Thiết Bị / Linh Kiện | Mã Hiệu Kỹ Thuật | Thông Số Chính | Vị Trí Lắp Đặt | Giá Tham Khảo (VNĐ) |
|:---:|---|---|---|---|---:|
| **1** | **Máy tính nhúng trung tâm** | **Raspberry Pi 4 Model B (4GB RAM)** | BCM2711 Quad-core Cortex-A72 64-bit @ 1.5 GHz, 4GB LPDDR4-3200, GPU VideoCore VI, Wi-Fi 2.4/5GHz 802.11ac, BLE 5.0 | Hộp đeo thắt lưng/túi áo (kèm tản nhiệt nhôm) | **3.456.000** |
| **2** | **Mô-đun Camera góc rộng POV** | **OV5647 5MP (ống kính 3.6mm)** | 5MP (`2592×1944`), FoV 130°–160°, **MIPI CSI-2 15-pin** (0 chân GPIO), khóa mode `640×480@58.9fps` Full FoV 4:3 | Chính giữa mép lưỡi trai, chúc xuống 40°–45° | **145.130** |
| **3** | **Thẻ nhớ hệ điều hành** | **MicroSD 32GB/64GB Class 10 A2** | Chứa Raspberry Pi OS Bookworm 64-bit, `scripts/rpi4_edge/`, PWA & mô hình ONNX ARM64 | Khe MicroSD trên Pi 4B | 150.000 – 220.000 |
| **4** | **Màn hình phụ đề mini** | **TFT ST7735 1.44" 128×128 SPI** | 65K màu, Hardware SPI0 (`spidev` + `Pillow`), nguồn 3.3V | Mặt trước vành mũ hướng người đối diện | 45.000 – 75.000 |
| **5** | **Micro kỹ thuật số I2S** | **MEMS INMP441** | 24-bit PCM, SNR 61 dBA, nguồn **3.3V** (tối đa 3.6V, cấm 5V) | Mép trước vành mũ hướng người nói | 45.000 – 70.000 |
| **6** | **Mạch khuếch đại & Loa mini** | **MAX98357A Class-D + Loa 4Ω 3W** | DAC I2S hiệu suất > 90%, nguồn 5V, âm lượng phần mềm mặc định 30% | Vành hông mũ (hỗ trợ dự phòng Jack 3.5mm Pi 4B) | 50.000 – 100.000 |
| **7** | **Tản nhiệt & Hộp cơ khí** | **Tản nhiệt nhôm thụ động + Hộp thoáng khí** | Tản nhiệt SoC BCM2711, kẹp đeo thắt lưng | Hộp đeo hông | 80.000 – 140.000 |
| **8** | **Mũ vải, cáp mềm & tụ lọc** | **Mũ lưỡi trai + Cáp silicon + Tụ 1000µF/6.3V** | Bó dây mềm nối mũ – hộp hông, tụ Low-ESR chống sụt áp loa | Vành mũ & mạch nguồn loa | 80.000 – 130.000 |
| **9** | **Nguồn di động USB-C PD** | **Powerbank 5V / 3A (15W)** | Cấp đủ dòng 3A cho Pi 4B + ngoại vi, tránh cảnh báo under-voltage | Trong túi áo / hộp đeo hông | 280.000 – 450.000 |

---

## 4. Bảng Ma Trận Kết Nối Header 40-Pin BCM (Pinout Matrix)

| Ngoại Vi | Ký Hiệu Chân | Chân BCM | Chân Vật Lý (40-pin) | Chức Năng |
|---|---|:---:|:---:|---|
| **Camera OV5647** | FFC 15-pin | *Cổng CAMERA* | *MIPI CSI-2* | Bus ảnh tốc độ cao DMA zero-copy (**0 chân GPIO**) |
| **TFT ST7735** | SCLK / MOSI / CE0 | **GPIO 11 / 10 / 8** | **Pin 23 / 19 / 24** | Hardware SPI0 truyền hình ảnh & chữ Tiếng Việt |
| **TFT ST7735** | DC / RST | **GPIO 25 / 27** | **Pin 22 / 13** | Chọn lệnh-dữ liệu và reset màn hình |
| **TFT ST7735** | VCC / BLK / GND | **3.3V / 3.3V / GND** | **Pin 1 / Pin 1 / Pin 6** | Nguồn 3.3V sạch |
| **I2S Chung (Mic+Loa)** | BCLK / LRCLK(WS) | **GPIO 18 / 19** | **Pin 12 / 35** | Xung nhịp bit & chọn kênh trái/phải I2S Full-Duplex |
| **Micro INMP441** | SD (Data In) | **GPIO 20** | **Pin 38** | PCM_DIN thu âm kỹ thuật số vào Pi 4B |
| **Micro INMP441** | VDD / L-R / GND | **3.3V / GND / GND** | **Pin 17 / 34 / 39** | Kênh Mono Left — **CẤM nối 5V** |
| **Loa MAX98357A** | DIN (Data Out) | **GPIO 21** | **Pin 40** | PCM_DOUT phát giọng nói tiếng Việt ra loa |
| **Loa MAX98357A** | VIN / GND | **5V / GND** | **Pin 2 (hoặc 4) / 14** | Nguồn 5V công suất loa (qua tụ lọc 1000µF/6.3V) |

---

## 5. Sơ Đồ Nguyên Lý Kết Nối (ASCII Circuit Schema)

```text
  [ Powerbank USB-C PD 5V / 3A (15W) ] ===(USB-C)===> [ Raspberry Pi 4 Model B (4GB RAM) ]
                                                        |
        +---(Cổng CAMERA: Cáp FFC MIPI CSI-2 15-pin)----+---> [ Camera OV5647 5MP 3.6mm (0 GPIO) ]
        |                                               |
        +---(SPI0: GPIO11/10/8, DC=25, RST=27, 3.3V)----+---> [ Màn hình TFT ST7735 1.44" 128×128 ]
        |                                               |
        +---(I2S: BCLK=18, WS=19, DIN=20, 3.3V sạch)----+---> [ Micro MEMS INMP441 (L/R=GND) ]
        |                                               |
        +---(I2S: BCLK=18, WS=19, DOUT=21, 5V Pin 2/4)--+---> [ DAC MAX98357A + Tụ 1000µF ] -> [ Loa 4Ω 3W ]
```

---

## 6. Quy Chuẩn Công Thái Học & An Toàn Điện – Nhiệt
1. **Không đặt tải nặng và nguồn nhiệt lên đầu:** Cụm trên mũ nặng dưới `35g` (chỉ gồm OV5647 + ST7735 + INMP441/loa mini); toàn bộ Pi 4B và Powerbank 5V/3A đeo tại hông/túi áo.
2. **Bảo vệ điện áp 3.3V:** Kiểm tra đồng hồ đo điện trước khi cấp nguồn để bảo đảm Micro INMP441 và TFT ST7735 nhận đúng `3.3V`, tuyệt đối không chạm đường `5V` của loa.
3. **Chống sụt áp đột ngột:** Sử dụng dây cáp USB-C lõi dày đạt chuẩn `3A` và gắn tụ hóa `1000µF / 6.3V` Low-ESR song song cực nguồn `VIN–GND` của MAX98357A.
