# SIGNCAM VSL AI & 3D AVATAR ARCHITECTURAL GUARDRAILS

> **Căn cứ:** Quyết định phê duyệt từ phiên phỏng vấn chuyên sâu `/grill-me` và `/learn` ngày 2026-11-29.  
> **Hiệu lực:** Bắt buộc tuân thủ 100% đối với mọi tác tử (agents/subagents) phát triển dự án SignCam AI.

---

## 1. DUAL-ENGINE AI RECOGNITION (HỆ THỐNG NHẬN DIỆN KÉP)
- **Engine 1 (POV Fast-Reflex):** Sử dụng `fabiopk/RT_GestureRecognition` (ResNet-10 3D-CNN huấn luyện trên EgoGesture/Jester) cho góc nhìn thứ nhất (Mũ nhìn xuống tay người đeo). Độ trễ phản xạ bắt buộc $< 12$ ms/frame. Xử lý các cử chỉ tức thì: Chào hỏi, Dừng, Đồng ý, Không đồng ý, Số đếm 1–5, Khẩn cấp SOS.
- **Engine 2 (Continuous VSL Sentence):** Sử dụng `FangyunWei/SLRT` (TwoStream-SLR huấn luyện trên CSL-Daily) cho câu hội thoại dài liên tục (~2.000 từ vựng phong phú về sinh hoạt, gia đình, mua sắm, y tế, du lịch). Sử dụng luồng Skeleton Stream để đạt tốc độ suy luận nhanh nhẹ.
- **Pipeline Video:** Bắt buộc đạt chuẩn **1080p+ Full HD @ 60+ FPS**. Áp dụng luồng thu nhận đa luồng không khóa (Lock-free multi-threaded frame queue), cửa sổ trượt (Sliding Window), cơ chế chốt kết quả và khóa đệm 1.5s (Debounce) khi độ tin cậy $> 80\%$ để chống rung nháy và lặp từ.
- **Ánh xạ Tiếng Việt:** 100% nhãn cử chỉ quốc tế và từ vị ký hiệu (Glosses) phải được ánh xạ sang Tiếng Việt có dấu chuẩn qua Bảng Ánh Xạ Ngữ Nghĩa (Label Translation Map), kết hợp N-gram Language Model làm mượt ngữ nghĩa trước khi xuất ngoại vi.

---

## 2. 3D HUMANOID AVATAR & TEXT-TO-SIGN (AVATAR 3D & DIỄN HOẠT)
- **Mô hình Nhân vật:** Bắt buộc sử dụng chuẩn **Humanoid SkinnedMesh (định dạng GLTF/VRM)**. Phải có da thịt mềm mại, thân hình cân đối, khuôn mặt biểu cảm (mắt chớp, mỉm cười) và khẩu hình mấp máy theo lời nói.
- **Khớp xương bàn tay:** Bắt buộc có đầy đủ **15 khớp đốt ngón tay** (3 đốt cho mỗi ngón) uốn cong tự nhiên chuẩn giải phẫu, hiển thị rõ ràng từng cử chỉ phức tạp của thủ ngữ.
- **Cấm Tuyệt Đối:** Không được sử dụng các khối hình học Three.js chắp vá (Box, Cylinder) và không được hardcode công thức góc xoay `Math.sin()` trong mã nguồn JS.
- **Kinematics:** Tích hợp thư viện **Kalidokit** để tính toán góc xoay khớp ngón tay và cánh tay từ bộ thông số chuyển động.
- **Co-articulation (Nối chuyển động mượt mà):** Nối các từ ký hiệu liên tiếp bằng phép nội suy Quaternion SLERP uyển chuyển như người thật; TUYỆT ĐỐI CẤM giật về tư thế nghỉ (Rest pose) giữa các từ trong cùng một câu.
- **Fingerspelling:** Tự động nhận diện từ mới, từ lạ hoặc danh từ riêng để chuyển sang chế độ đánh vần ngón tay từng chữ cái tiếng Việt.

---

## 3. NGOẠI VI & MÀN HÌNH MŨ TFT ST7735
- **Hiển thị Tuần Tự (Sequential Word-by-Word Ticker):** Mỗi lần chỉ hiển thị **1 từ duy nhất** cỡ chữ lớn (Size 3 = 24×36px), căn giữa màn hình 128×128px, chữ và dấu tiếng Việt sắc nét từ khoảng cách xa. Tự động chuyển Size 2 nếu từ dài > 5 ký tự.
- **Chống nháy (Zero-Flicker):** Tuyệt đối không xóa toàn bộ màn hình khi chuyển từ; chỉ xóa vùng đệm trung tâm ($y=18..105$). Bỏ toàn bộ viền bo góc cyan rườm rà.
- **Loa MAX98357A & Mic INMP441:** Tuân thủ nghiêm ngặt cấp nguồn (Mic max 3.3V, Loa 5V) và chân I2S theo `docs/HARDWARE_SIGNCAM.md`.

---

## 4. TÁI CẤU TRÚC UX/UI TRỌNG TÂM 3 PHÂN HỆ
- Không chia cắt 8 tab lộn xộn cũ. Toàn bộ giao diện quy tụ vào **3 phân hệ trực quan duy nhất**:
  1. **Trợ Lý Dịch Ký Hiệu Hai Chiều:** Chiều 1 (Camera $\rightarrow$ Giọng nói & Màn hình Mũ TFT); Chiều 2 (Giọng nói/Văn bản $\rightarrow$ Robot 3D Humanoid).
  2. **Phòng Luyện Tập Ký Hiệu AI:** Robot làm mẫu cử chỉ theo giáo trình VSL + Camera AI chấm điểm thực hành trực tiếp.
  3. **Quản Lý Thiết Bị Ngoại Vi:** Theo dõi kết nối Mũ Raspberry Pi 4B (OV5647, ST7735, Loa MAX98357A, Mic INMP441) và kết nối Bluetooth tai nghe trợ thính.
