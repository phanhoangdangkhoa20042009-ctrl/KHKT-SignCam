---
name: prompt-upgrader
description: Nâng cấp, viết mới prompt chuẩn kỹ thuật và tự tạo-thực thi prompt kiểm tra chéo dựa trên tài liệu dair-ai/Prompt-Engineering-Guide đã clone cục bộ. Kích hoạt khi người dùng yêu cầu "viết prompt", "nâng cấp prompt", "tối ưu prompt", "review prompt", hoặc nhắn "kiểm tra", "kiểm tra lại", "check lại".
---

# Prompt Upgrader Skill (Dựa trên DAIR.AI Prompt Engineering Guide)

## Nguồn tham chiếu cục bộ
Thư mục tài liệu gốc: `C:\Users\ADMIN\.gemini\references\Prompt-Engineering-Guide\guides\`

Các file hướng dẫn chính (chỉ đọc file liên quan để tiết kiệm ngữ cảnh):
- `prompts-intro.md` — Nguyên tắc nền tảng, thành phần của prompt (Instruction, Context, Input Data, Output Indicator).
- `prompts-basic-usage.md` — Zero-shot, Few-shot, hướng dẫn rõ ràng, định dạng đầu ra.
- `prompts-advanced-usage.md` — Chain-of-Thought (CoT), Self-Consistency, Generated Knowledge, ReAct, Reflexion, Prompt Chaining.
- `prompts-reliability.md` — Giảm ảo giác (hallucination), kiểm chứng, cấu trúc phòng vệ.
- `prompts-applications.md` — Prompt cho lập trình (code generation, debugging, refactoring), phân tích dữ liệu, agent workflow.
- `prompts-adversarial.md` — Chống prompt injection, tách biệt dữ liệu không tin cậy khỏi chỉ thị.

## Quy trình thực hiện khi người dùng yêu cầu viết / nâng cấp prompt

1. **Xác định loại tác vụ của prompt**:
   - Lập trình / sửa lỗi / kiến trúc phần mềm → đọc `prompts-advanced-usage.md` + `prompts-applications.md`.
   - Suy luận phức tạp / phân tích / ra quyết định → đọc `prompts-advanced-usage.md` + `prompts-reliability.md`.
   - Prompt tổng quát / phân loại / trích xuất dữ liệu → đọc `prompts-intro.md` + `prompts-basic-usage.md`.
   - Nếu cần kiểm tra an toàn / dữ liệu đầu vào người dùng → đọc thêm `prompts-adversarial.md`.

2. **Chẩn đoán điểm yếu của prompt nháp** (ngắn gọn 2–4 gạch đầu dòng):
   - Thiếu mục tiêu/điều kiện dừng rõ ràng?
   - Thiếu ràng buộc chống làm tắt / code rác / bịa kết quả?
   - Thiếu Few-Shot examples hoặc tách Phase (CoT / ReAct)?
   - Thiếu tiêu chí nghiệm thu / định dạng đầu ra?

3. **Viết bản Prompt đã nâng cấp (sẵn sàng copy-paste)**:
   Áp dụng cấu trúc chuẩn:
   - **Vai trò & Mục tiêu (Role & Objective)**: Ngắn gọn, cụ thể.
   - **Ràng buộc cứng (Hard Constraints)**: Những điều cấm (không stub, không mock thay kiểm chứng thật, không làm ngoài phạm vi).
   - **Ngữ cảnh / Ví dụ mẫu (Context / Few-Shot)**: Nếu cần định hình format hoặc độ chính xác cao.
   - **Quy trình từng bước (Phased / ReAct / CoT)**: Chia Phase rõ ràng, có checkpoint kiểm chứng.
   - **Tiêu chí nghiệm thu & Định dạng đầu ra (Definition of Done & Output Format)**.

4. **Tóm tắt ngắn kỹ thuật đã áp dụng**:
   - Nêu 2–3 kỹ thuật từ `Prompt-Engineering-Guide` đã dùng để nâng cấp và lý do.

---

## Chế độ 2: Tự Viết & Thực Thi Prompt Kiểm Tra (Self-Verification Mode)
Kích hoạt ngay khi người dùng nhắn ngắn gọn: `"kiểm tra"`, `"kiểm tra lại"`, `"check lại"`, `"soi lại"` sau một bước/task làm việc.

### Quy trình bắt buộc 4 bước (theo `prompts-reliability.md` + `prompts-applications.md`)
1. **Đọc lại Plan & Hiện trường (Context & Evidence Gathering):**
   - Đọc `task_plan.md`, `progress.md`, `ANCHOR.md` (hoặc Scope Lock / kế hoạch đã chốt trong phiên).
   - Kiểm tra `git diff` / `git status` và đọc lại các đoạn file vừa chỉnh sửa hoặc hành động vừa thực thi.
2. **Tự viết Prompt Kiểm Tra chuẩn kỹ thuật:**
   Tự sinh ra 1 Prompt Kiểm Tra khép kín (hiển thị ngắn gọn trong báo cáo) gồm đủ:
   - **Vai trò:** Reviewer độc lập / Adversarial Verifier (mặc định nghi ngờ cho tới khi có bằng chứng).
   - **Ràng buộc cứng:** Không tin vào trí nhớ hay tóm tắt cũ; chỉ xác nhận PASS khi có output lệnh/file thật; kiểm tra Scope Lock (không sửa lan ngoài phạm vi).
   - **Checklist kiểm tra cụ thể:** (a) Đối chiếu từng mục trong Plan vs Thực tế; (b) Kiểm tra cú pháp, logic, edge case, bảo mật/quy tắc dự án; (c) Chạy test/build/typecheck hoặc lệnh xác minh tương ứng.
3. **Thực thi chính Prompt vừa viết:**
   - Tự chạy lần lượt từng mục trong checklist của Prompt Kiểm Tra (dùng tool đọc file, kiểm tra diff, chạy lệnh test/verify thực tế).
   - Nếu phát hiện lỗi hoặc thiếu sót → báo rõ vị trí `file:dòng` và đề xuất/xử lý theo đúng Scope Lock.
4. **Định dạng Báo cáo Kiểm Tra:**
   - Mục 1: **Prompt Kiểm Tra đã tự sinh** (tóm tắt ngắn gọn Role + Checklist).
   - Mục 2: **Bảng kết quả thực thi thật** (`Hạng mục` | `Bằng chứng thực tế` | `PASS/FAIL`).
   - Mục 3: **Kết luận & Lỗ hổng còn sót** (nếu có).
