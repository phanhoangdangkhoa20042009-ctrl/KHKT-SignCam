# TEAMWORK TOKEN DISCIPLINE & ADVERSARIAL CROSS-CHECKING

> **Căn cứ:** Quyết định phê duyệt từ phiên phỏng vấn chuyên sâu `/grill-me` và `/learn` ngày 2026-11-29.  
> **Hiệu lực:** Bắt buộc tuân thủ 100% đối với mọi tác tử (agents/subagents) trong các phiên phối hợp `/teamwork`.

---

## 1. NGUYÊN TẮC TIẾT KIỆM QUOTA TOKEN (TOKEN EFFICIENCY)
- **Sharding theo ranh giới module (Domain Sharding):** Mỗi subagent chỉ được cấp quyền đọc và xử lý đúng thư mục/phân hệ được phân công. Tuyệt đối cấm đọc lan man cả repo.
- **Dữ liệu bàn giao cô đọng (Dense Structured Handoff):** Các agent chỉ trao đổi bằng định dạng JSON hoặc danh sách Markdown gạch đầu dòng ngắn gọn. Cấm hoàn toàn việc copy nguyên văn toàn bộ file mã nguồn hoặc nói chuyện xã giao rào đón.
- **Chống quét trùng lặp (Zero Re-exploration):** Kết quả đọc file và phân tích được ghi vào Shared Artifacts để các agent dùng chung, không chạy các lệnh tìm kiếm lặp lại.
- **Phân bổ Model thông minh:**
  * Quét/lọc/kiểm tra cú pháp: Dùng model tốc độ cao (`flash`/`fast`).
  * Phân tích kiến trúc, phản biện logic và giải quyết bug sâu: Dùng model suy luận lớn (`pro`/`inherit`).

---

## 2. GIAO THỨC PHẢN BIỆN & KIỂM TRA CHÉO (ADVERSARIAL CROSS-CHECK)
- **Cặp Đối Ngẫu Bắt Buộc (Builder vs Adversarial Auditor):**
  * Subagent Tác giả (Builder) tạo mã nguồn hoặc sửa lỗi.
  * Subagent Phản biện (Adversarial Auditor) độc lập kiểm tra, tìm kiếm các trường hợp biên (edge cases), kiểm tra rò rỉ bộ nhớ (dispose), kiểm tra type-safety và chạy test kiểm chứng.
- **Tiêu Chí Phê Duyệt (Sign-Off Gate):**
  * Bắt buộc phải có kết quả chạy terminal thực tế (actual test/build output).
  * Nghiêm cấm báo cáo hoàn thành chỉ dựa trên suy đoán hoặc tự nhận xét bằng lời.
  * Nếu Auditor phát hiện ra 1 lỗi phản biện, Builder bắt buộc phải sửa và vượt qua kiểm tra lại trước khi được coi là xong.

---

## 3. TIÊU CHUẨN MÃ NGUỒN SIGNCAM
- **Zero Stub Policy:** Tuyệt đối không để lại các hàm rỗng, placeholder TODO, hoặc logic giả lập chưa hoàn thiện.
- **Small Diff Invariant:** Chỉ sửa đổi các khối code cần thiết, không viết lại toàn bộ file nếu không có yêu cầu dọn dẹp sạch.
- **Hardware Protection:** Tuân thủ 100% pinout và cảnh báo an toàn điện trong `docs/HARDWARE_SIGNCAM.md`.
