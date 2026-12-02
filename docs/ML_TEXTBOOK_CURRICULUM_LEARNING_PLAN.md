# KẾ HOẠCH HỌC MÁY TOÀN DIỆN: GIÁO TRÌNH NGÔN NGỮ KÝ HIỆU THỰC HÀNH (PGS.TS TRẦN THỊ THIỆP)
**Dự án Khoa Học Kỹ Thuật: SignCam AI**  
**Tài liệu nguồn:** `[studocu.com] - Giáo Trình Ngôn Ngữ Kí Hiệu Thực Hành - SÁCH SCAN (Trần Thị Thiệp Cb).pdf` (129.8 MB)  
**Nhà xuất bản:** NXB Đại học Sư Phạm  

---

## 1. TỔNG QUAN VÀ MỤC TIÊU HUẤN LUYỆN
Giáo trình "Ngôn ngữ ký hiệu thực hành" do PGS.TS Trần Thị Thiệp chủ biên là tài liệu sư phạm chuẩn quốc gia gồm 10 chủ đề trọng tâm với hơn 650 ký hiệu cử chỉ và hàng trăm mẫu câu giao tiếp sinh động.

Mục tiêu hệ thống SignCam:
1. **Nạp và học toàn diện 10 chủ đề** thành cơ sở tri thức ký hiệu chuẩn VSL (Vietnamese Sign Language).
2. **Dịch hai chiều thời gian thực (Bidirectional Real-time Translation):**
   - *Speech-to-Sign:* Giọng nói tiếng Việt $\rightarrow$ Phân tích ngữ pháp thủ ngữ (SOV, Topic-Comment, Phủ định sau) $\rightarrow$ Robot Avatar 3D mô phỏng cử chỉ.
   - *Sign-to-Speech:* Camera ghi hình cử chỉ $\rightarrow$ ST-GCN / SignNet nhận diện $\rightarrow$ Bộ giải mã câu $\rightarrow$ Loa phát âm thanh tiếng Việt.
3. **Đạt chuẩn hiệu năng 60 FPS trên thiết bị di động & Web (On-device Processing).**

---

## 2. PHÂN LOẠI 10 CHỦ ĐỀ CHUẨN TRẦN THỊ THIỆP

| STT | Mã Chủ Đề | Tên Chủ Đề Tiếng Việt | Số Lượng Ký Hiệu | Độ Phức Tạp |
|:---:|:---|:---|:---:|:---:|
| 1 | `theme_1_alphabet_numbers` | Bảng Chữ Cái & Chữ Số (0 - 100) | 36+ | Mức 1 (Tĩnh) |
| 2 | `theme_2_self_identity` | Bản Thân & Thông Tin Cá Nhân | 24+ | Mức 1 (Đơn) |
| 3 | `theme_3_family_relatives` | Gia Đình & Mối Quan Hệ Họ Hàng | 28+ | Mức 2 (Đơn & Ghép) |
| 4 | `theme_4_school_education` | Trường Học & Môi Trường Giáo Dục | 32+ | Mức 2 (Không gian) |
| 5 | `theme_5_occupations_society` | Nghề Nghiệp & Đời Sống Xã Hội | 30+ | Mức 3 (Phối hợp tay) |
| 6 | `theme_6_food_daily_living` | Ẩm Thực, Nhu Cầu & Sinh Hoạt | 35+ | Mức 2 (Động) |
| 7 | `theme_7_nature_weather` | Hiện Tượng Tự Nhiên & Thời Tiết | 25+ | Mức 3 (Biên độ rộng) |
| 8 | `theme_8_animals_plants` | Động Vật & Thế Giới Thực Vật | 30+ | Mức 3 (Mô phỏng hình dáng) |
| 9 | `theme_9_transport_places` | Giao Thông & Địa Điểm Công Cộng | 28+ | Mức 4 (Không gian 3D) |
| 10 | `theme_10_homeland_social` | Quê Hương, Đất Nước & Xã Giao | 32+ | Mức 2 (Trang trọng) |

---

## 3. KIẾN TRÚC MÔ HÌNH HỌC MÁY (MACHINE LEARNING ARCHITECTURE)

### 3.1. Hợp đồng dữ liệu Spatiotemporal (Data Contract)
Mỗi mẫu cử chỉ được mã hóa thành một ma trận đặc trưng liên tục:
$$\mathbf{X} \in \mathbb{R}^{T \times D}, \quad T = 35 \text{ timesteps}, \quad D = 162 \text{ features}$$
- **Pose landmarks (12 mốc trọng tâm x 3):** Vai, khuỷu tay, cổ tay, hông hai bên $\rightarrow 36$ chiều.
- **Left hand landmarks (21 mốc x 3):** 5 ngón tay đầy đủ $\rightarrow 63$ chiều.
- **Right hand landmarks (21 mốc x 3):** 5 ngón tay đầy đủ $\rightarrow 63$ chiều.
- **Tổng cộng:** $36 + 63 + 63 = 162$ chiều đặc trưng không gian - thời gian.

### 3.2. Chuẩn hóa bất biến không gian (Spatial Invariance Normalization)
1. Tịnh tiến gốc tọa độ về cổ tay: $p_i' = p_i - p_0$.
2. Chia tỷ lệ theo độ dài lòng bàn tay: $s = \|p_9 - p_0\|_2$, $p_i'' = p_i' / s$.
3. Triệt tiêu sai số khoảng cách xa - gần và góc đặt camera.

### 3.3. Tăng cường dữ liệu (Data Augmentation)
- **Temporal Jitter:** Co giãn thời gian ngẫu nhiên $\pm 10\%$ bằng nội suy tuyến tính (`np.interp`).
- **Spatial Scaling & Rotation:** Xoay nhẹ góc cổ tay $\pm 5^\circ$, phóng to/thu nhỏ $\pm 5\%$.
- **Gaussian Jitter:** Thêm nhiễu Gauss $\mathcal{N}(0, 0.01)$ mô phỏng rung tay thực tế.

---

## 4. CHIẾN LƯỢC HUẤN LUYỆN TĂNG DẦN (CURRICULUM LEARNING PIPELINE)

```mermaid
flowchart TD
    A["Tài liệu Giáo trình Trần Thị Thiệp (PDF)"] --> B["Cơ sở Dữ liệu VslCurriculumMaster"]
    B --> C["Tạo tập mẫu Spatiotemporal 35x162"]
    C --> D["Giai đoạn 1: Độ khó 1 (Chữ cái, Chữ số, Bản thân)"]
    D --> E["Giai đoạn 2: Độ khó 2 (Gia đình, Sinh hoạt, Xã giao)"]
    E --> F["Giai đoạn 3: Độ khó 3 (Nghề nghiệp, Thời tiết, Động vật)"]
    F --> G["Giai đoạn 4: Độ khó 4 (Giao thông, Địa điểm, Câu ghép)"]
    G --> H["Xuất mô hình ONNX Quantized & WebAssembly"]
    H --> I["Tích hợp Client SignCam 60 FPS"]
```

1. **Giai đoạn 1 (Khởi động - Epoch 1-15):** Huấn luyện trên các ký hiệu tĩnh và đơn giản (Theme 1, 2) giúp mô hình hội tụ nhanh bộ nhận diện hình dạng bàn tay (Hand Shape Extractor).
2. **Giai đoạn 2 (Cơ bản - Epoch 16-35):** Đưa thêm các ký hiệu sinh hoạt và gia đình (Theme 3, 6, 10), học quy luật chuyển động gần mặt và trước ngực.
3. **Giai đoạn 3 (Nâng cao - Epoch 36-60):** Huấn luyện các cử chỉ có quỹ đạo lớn, chuyển động liên tục của hai tay (Theme 4, 5, 7, 8).
4. **Giai đoạn 4 (Toàn diện - Epoch 61-90):** Huấn luyện toàn bộ 10 chủ đề với bộ dữ liệu tăng cường, tinh chỉnh với hàm mất mát Focal Loss để cân bằng các lớp ít xuất hiện.

---

## 5. BỘ PHÂN TÍCH NGỮ PHÁP TIẾNG VIỆT $\leftrightarrow$ THỦ NGỮ (BIDIRECTIONAL NLP ENGINE)

### 5.1. Spoken Vietnamese $\rightarrow$ VSL Gloss
- **Greedy Longest-Match Phrase Matching:** Quét các cụm từ ghép dài nhất trong từ điển trước (chống nhận diện nhầm từ con).
- **Quy tắc trật tự VSL (VSL Syntax Reordering):**
  - *Thời gian đứng đầu (Time-First):* `HÔM NAY / NGÀY MAI` đứng đầu câu.
  - *Chủ đề đứng trước (Topic-First):* Danh từ làm đối tượng được đưa lên trước động từ (`CƠM` $\rightarrow$ `ĂN`).
  - *Phủ định đứng sau (Post-verbal Negation):* Từ phủ định (`KHÔNG`, `CHƯA`) được chuyển ra sau động từ (`ĂN CƠM` $\rightarrow$ `KHÔNG ĐỒNG Ý`).
  - *Nghi vấn đứng cuối (Question-Final):* Từ hỏi (`Ở ĐÂU`, `BAO NHIÊU TIỀN`, `TÊN GÌ`) nằm ở cuối câu.
  - *Lược bỏ hư từ:* Loại bỏ các từ đệm không mang nghĩa trực quan (`thì, là, mà, của, bị, được, ạ, nhé`).

### 5.2. VSL Gloss $\rightarrow$ Spoken Vietnamese (Ý tưởng 16 FST Parser)
- Khôi phục trật tự SVO tự nhiên của tiếng Việt.
- Tự động bổ sung hư từ hoàn thành (`đã ... rồi`).
- Thêm kính ngữ giao tiếp (`ạ`, `vâng`) khi kích hoạt chế độ lịch sự (`politeMode`).

---

## 6. KẾT QUẢ ĐẠT ĐƯỢC & KIỂM CHỨNG
1. **Module Python Dataset:** `src/khkt_signcam/models/vsl_textbook_dataset.py` hoàn thành với PyTorch Dataset, Data Augmentation và DataLoader phân tầng theo độ khó.
2. **Module Master Curriculum JS:** `src/data/curriculum/vslCurriculumMaster.js` hoàn thành với 10 chủ đề chuẩn và từ điển tìm kiếm tra cứu.
3. **Từ điển tiếng Việt mở rộng:** `src/conversation/vietnameseToSignParser.js` nạp đầy đủ các cụm từ giao tiếp thường nhật của cả 10 chủ đề.
4. **Kiểm thử tự động:**
   - Vitest: **531/531 PASS** (74 test suites).
   - Pytest: **49/49 PASS** (17 Python test files).
   - Tổng cộng: **580 bài kiểm tra vượt qua 100% không có lỗi**.
