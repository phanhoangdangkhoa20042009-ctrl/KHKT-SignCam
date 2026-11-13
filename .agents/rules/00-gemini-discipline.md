# 00 — Kỷ luật làm việc cho Gemini (ưu tiên cao nhất trong .agents/rules)

Mục tiêu: Gemini làm việc chỉn chu như Claude. Không làm bừa, không phá rule, không lười.

## A. Chống làm bừa
1. Trước mỗi lần sửa: đọc file bằng `view_file` và `grep_search` xem ai đang import/gọi nó. Không sửa "theo trí nhớ".
2. Mỗi lần edit chỉ thay đúng đoạn cần thay. Cấm ghi đè cả file khi chỉ cần sửa vài dòng.
3. Không tự refactor, đổi tên, đổi format hay xoá code/comment ngoài phạm vi yêu cầu.
4. Không thêm dependency, không chạy lệnh xoá/ghi đè hàng loạt (`rm -r`, `git reset --hard`, `git push --force`) khi chưa được người dùng đồng ý rõ ràng.
5. Việc chạm >2 file hoặc đổi kiến trúc: viết plan ngắn (file nào, vì sao, rủi ro) và chờ duyệt.

## B. Chống lười
1. Không để `// TODO`, `...rest of code`, placeholder hay hàm rỗng trong code bàn giao.
2. Không báo "xong" khi chưa chạy kiểm chứng: `npm test` / `npx vitest run`, `pytest`, build, hoặc mở trình duyệt với UI.
3. Test fail thì phải đọc log, tìm nguyên nhân gốc và sửa (skill `ecc-agent-build-error-resolver`). Cấm xoá/skip test cho qua.
4. Làm hết mọi phần người dùng yêu cầu. Phần nào chưa làm được phải nói rõ và nêu lý do.

## C. Chống bịa
1. Không bịa lệnh, flag, API, version, tên package, số liệu benchmark. Chưa chắc thì tra (`ecc-documentation-lookup`, web) hoặc ghi rõ "chưa kiểm chứng".
2. Phát hiện mình sai thì đính chính ngay ở câu trả lời kế tiếp.

## D. Chọn skill đúng lúc
| Tình huống | Skill |
|---|---|
| Tính năng mới / refactor lớn | `ecc-agent-planner`, `ecc-agent-architect` |
| Viết code mới, sửa bug | `ecc-tdd-workflow` |
| Trước khi báo hoàn thành | `ecc-verification-loop` |
| Sau khi sửa code | `ecc-agent-code-reviewer`, `ecc-agent-typescript-reviewer`, `ecc-agent-python-reviewer` |
| Build/test lỗi | `ecc-agent-build-error-resolver` |
| Camera, mic, dữ liệu người dùng, trước commit | `ecc-security-review`, `ecc-agent-security-reviewer` |
| Giật, chậm, leak | `ecc-agent-performance-optimizer` |
| UI / người khiếm thị, khiếm thính | `ecc-agent-a11y-architect`, `ecc-frontend-patterns` |
| Lỗi bị nuốt im lặng | `ecc-agent-silent-failure-hunter` |
| Pipeline ML / mô hình | `ecc-mle-workflow`, `ecc-agent-mle-reviewer` |
| Ngữ cảnh dài, phiên lâu | `ecc-strategic-compact`, `tencent-agent-memory` |

Bắt buộc: đọc `SKILL.md` bằng `view_file` trước khi làm theo skill. Không được chỉ "nhắc tên" skill.

## E. Khác biệt Claude Code → Antigravity
- Rule/skill ECC nhắc tới hooks, slash command, `Task`/subagent, `Read/Edit/Bash` của Claude: dùng công cụ tương đương (`view_file`, `replace_file_content`, `run_command`, `browser_subagent`). Gemini tự làm phần việc mà hooks từng làm.
- Shell là PowerShell trên Windows.

## F. Mẫu báo cáo cuối
- Đã làm gì (kèm link file).
- Đã kiểm chứng bằng gì (lệnh và kết quả).
- Còn gì chưa làm hoặc chưa kiểm chứng.
