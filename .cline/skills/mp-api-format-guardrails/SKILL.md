---
name: mp-api-format-guardrails
description: Guardrails and strict formatting standards to prevent LLM API formatting errors, large tool payloads, unfinished background tasks, and ungrounded project conclusions.
---

# API Format Guardrails & Operational Discipline

Bộ quy chuẩn kỹ thuật bắt buộc nhằm triệt tiêu các lỗi định dạng payload API, tràn bộ nhớ context, tiến trình nền treo dở dang và sai lệch dữ liệu kiểm định.

## 1. Cấu trúc Gọi Công cụ (Tool Calls Invariant)
- Cấu trúc đối tượng `tool_calls` gửi lên LLM API **chỉ được phép chứa 2 trường**:
  - `name` (chuỗi định danh công cụ)
  - `arguments` (JSON object chứa các tham số hợp lệ theo schema)
- **Tuyệt đối không chèn thêm trường `id`**, trường phụ trợ hoặc metadata tự chế vào payload yêu cầu tool call để tránh lỗi validation `Unexpected field` hoặc `Schema mismatch` từ server.

## 2. Kiểm soát Kích thước Khối Ghi (Editor Size Budget)
- Mọi thao tác chỉnh sửa hoặc ghi file (`edit_file`, `write_file`) phải giới hạn dung lượng **dưới 6.000 ký tự** cho mỗi lần gọi.
- Đối với các file mã nguồn lớn hoặc diff dài:
  - Bắt buộc chia nhỏ thành nhiều block logic kế tiếp.
  - Sử dụng các điểm neo định vị (`Target` / marker `PART 1`, `PART 2`) chính xác đến từng khoảng trắng.
  - Không bao giờ ghi đè toàn bộ file lớn chỉ để sửa một vài dòng code.

## 3. Bất biến Hành động (Action Invariant — No Empty Promises)
- Khi một nhiệm vụ chưa hoàn thành 100% (chưa qua GATE D):
  - **Mỗi lượt phản hồi của Agent BẮT BUỘC phải chứa ít nhất một tool call thực tế** (đọc file, chạy test, sửa code, đo đạc).
  - Nghiêm cấm việc kết thúc lượt phản hồi chỉ bằng một đoạn văn bản hứa hẹn sẽ làm gì ở lượt tiếp theo mà không kèm theo bằng chứng tool call đã thực thi.

## 4. Kỷ luật Tiến trình Terminal (Foreground Command Discipline)
- **Tuyệt đối không mở lệnh foreground thứ hai** khi một tiến trình foreground trước đó đang chạy hoặc chưa trả về exit code.
- Trong trường hợp terminal bị mất output, timeout hoặc rớt kết nối stream:
  - Không được chạy lại lệnh một cách mù quáng đè lên tiến trình cũ.
  - Phải dùng công cụ đọc file log kết quả trên đĩa để xác minh trạng thái thực tế của tiến trình.

## 5. Nguyên tắc Bằng chứng Mã nguồn (Codebase Evidence Invariant)
- Tuyệt đối không dùng kết quả tìm kiếm ngữ cảnh của workspace chat (vector embeddings, search_codebase tạm thời) để đưa ra kết luận khẳng định về cấu trúc hoặc logic của project.
- Mọi tuyên bố kỹ thuật, số lượng test, đường dẫn file và cấu trúc code **phải được kiểm chứng bằng việc đọc trực tiếp file nguồn (`read_file` / `view_file`) hoặc log test thực tế**.
