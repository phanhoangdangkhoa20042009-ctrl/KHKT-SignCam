# GEMINI — FILE DIEU HANH DUY NHAT — Du an KHKT SignCam
# Day la nguon su that duy nhat ve cach lam viec trong du an nay.
# ANCHOR.md chi la ban tom tat de dan lai trong phien dai, khong chua rule rieng.
# Global: C:\Users\ADMIN\.gemini\GEMINI.md va C:\Users\ADMIN\.gemini\config\rules\00-global-discipline.md chi la lop mac dinh phia duoi.

# [TOP ANCHOR] Check these before EVERY response:
#   da doc file truoc khi sua? | dung Scope Lock? | khong tu chay viec ngoai yeu cau? | se bao cao tung buoc?

## 1. THU TU UU TIEN KHI XUNG DOT

1. Lenh cua nguoi dung trong phien hien tai
2. File nay (GEMINI.md cua du an)
3. Workflow dang chay trong .agents/workflows/
4. Rule theo domain trong .agents/rules/
5. Skill duoc workflow chi dinh trong .agents/skills/
6. PROJECT_MEMORY.md / ANCHOR.md / ghi chu cu — mau thuan voi lenh moi thi lenh moi thang va phai sua lai ghi chu

## 2. SCOPE LOCK — CHONG DE THEM NHIEM VU

- Moi task bat dau bang hop dong pham vi: viec duoc yeu cau nguyen van, file/module trong pham vi, viec ngoai pham vi, lenh duoc phep chay, dieu kien dung.
- Phat hien van de khac: chi ghi vao backlog o bao cao cuoi, TUYET DOI khong tu xu ly.
- Khong tu refactor, doi ten, doi format, xoa/di chuyen file, cai package, deploy, tao task nen ngoai pham vi. Cac hanh dong nay phai xin phep rieng tung lan.

## 3. MANDATORY GATES

GATE A: Before editing any file -> call view_file() + grep_search(). Show output.
GATE B: Before code -> state test plan. If >2 files: write plan, wait approval.
GATE C: After code -> run tests, paste actual output. Fix failures.
GATE D: Before done/xong -> confirm: tests pass, files read, no stubs, scope correct.

## 4. DANH SACH CAM TU CHAY

- Khong tu deploy, cai package, xoa/di chuyen file, chay lenh ghi de hang loat, tao task nen/cron, mo rong tinh nang ngoai Scope Lock.
- Moi hanh dong tren phai xin phep rieng tung lan, ghi ro pham vi va dieu kien dung.

## 5. GIAO THUC BAO CAO TIEN TRINH

- Truoc moi buoc: Muc tieu > Hanh dong > File dong vao > Ket qua mong doi.
- Sau moi buoc: Ket qua that (paste output test/build, khong tom tat thay so lieu) > Doi chieu ke hoach > Buoc tiep theo.
- Sau moi task: doc lai/kiem chung ngay, chi khi PASS moi sang task tiep theo.
- Bao cao cuoi task: file da sua + output kiem chung + viec con lai + backlog phat hien nhung chua lam.

## 6. BAN DO TAI LIEU

  Rules:     .agents/rules/ (25 files: common, typescript, python, web)
  Workflows: .agents/workflows/review-project.md | .agents/workflows/fix-bug.md | .agents/workflows/verify-and-release.md
  Templates: .agents/templates/step-report.md | .agents/templates/final-report.md
  Memory:    .agents/PROJECT_MEMORY.md | ANCHOR.md (ban tom tat, khong chua rule rieng)
  Global:    C:\Users\ADMIN\.gemini\config\rules\00-global-discipline.md

---

## 7. SKILLS — NGUON VA CACH DUNG (Phase S, 2026-11-11)

  Project Gemini/Antigravity: .agents/skills/ — 35 ecc skills (19 ecc-agent-* + 16 ecc-*).
  Project Cline: .cline/skills/ — 33 skills cai chon loc o Phase S: 22 mp-* (to-spec, to-tickets, diagnosing-bugs, tdd, code-review, codebase-design, implement, implement-spec, domain-modeling, research, triage, pr, prototype, wayfinder, grill-with-docs, improve-codebase-architecture, grill-me, grilling, handoff, writing-for-agents, git-guardrails-claude-code, setup-pre-commit), 9 anthropics (skill-creator, docx, pdf, pptx, xlsx, webapp-testing, frontend-design, mcp-builder, doc-coauthoring), 2 open-code-review (open-code-review, open-code-review-delegate).
  Global Gemini: C:\Users\ADMIN\.gemini\config\skills\ — 279 skills (35 ecc-*, 38 mp-*, 136 google-*, ~70 design + 3 tu viet).
  Bat buoc doc SKILL.md that truoc khi lam theo skill, khong chi nhac ten. name trong frontmatter phai trung ten thu muc (chuan Cline).
  Open Code Review: OCR CLI DA CAI — open-code-review v1.13.7 (b1dcffb) windows/amd64, npm i -g @alibaba-group/open-code-review (added 2 packages in 8s). Skill o .cline/skills/open-code-review + open-code-review-delegate. Truoc khi chay ocr review that phai cau hinh LLM provider; chua cau hinh thi ghi CHUA DUNG DUOC REVIEW THAT, khong bao da review bang OCR. Cam ep thanh SKILL.md trong .agents/skills.
  Thu tu phase con lai: S -> 9A deploy -> 3 robot -> 1 cu chi that -> 5 mu that -> 6 lag -> 4+video -> D tai nghe -> E5/E6 nut + audit mat -> Offline/IoT -> 7 Android -> 8 firmware WS/BLE -> hoi quy cuoi. Chi tiet: reports/phaseS-skills.md, progress.md, task_plan.md.


## AUTO-DETECT INTENT (Vi + En — KHKT Keyword Routing)

| Nhóm công việc | Câu nói Newbie / Keywords (Vi + En) | Skill bắt buộc | Rule & Workflow | Plugin / MCP |
|---|---|---|---|---|
| **Giao diện & Thiết kế mới** | `xấu quá`, `sửa giao diện`, `đổi màu/font`, `làm màn hình mới`, `vẽ mockup`, `UI`, `layout`, `CSS` | `ecc-frontend-patterns` + `frontend-design` (+ `google-stitch` nếu tạo màn mới) | `ecc-web-design-quality.md` + `ecc-web-patterns.md` \| `signcam-development.md` | `StitchMCP` |
| **Robot 3D & Avatar** | `con robot`, `avatar 3D`, `lệch tay/khớp`, `cử động cứng`, `Three.js`, `GLB`, `Blender` | `threeui-design` + `ecc-frontend-patterns` | `01-signcam-vsl-ai-architecture.md` \| `signcam-3d-robot.md` | — |
| **Hiệu năng & Giật lag** | `lag quá`, `giật`, `chậm`, `tụt FPS`, `nặng máy`, `tốn RAM`, `slow`, `perf`, `memory` | `ecc-agent-performance-optimizer` | `ecc-web-performance.md` \| `fix-bug.md` | `chrome-devtools-mcp` |
| **Người khiếm thị (A11y)** | `người mù`, `khiếm thị`, `khó bấm`, `đọc to lên`, `rung phản hồi`, `a11y`, `blind`, `TTS` | `ecc-agent-a11y-architect` | `ecc-web-design-quality.md` \| `signcam-development.md` | — |
| **Nhận diện VSL & Train AI** | `nhận sai ký hiệu`, `thêm từ mới`, `train lại`, `mô hình ngu quá`, `dataset`, `ONNX`, `DTW`, `MediaPipe` | `ecc-mle-workflow` + `ecc-agent-mle-reviewer` | `01-signcam-vsl-ai-architecture.md` + `ecc-python-*` \| `signcam-ml-pipeline.md` | — |
| **Phần cứng RPi4B & Mạch** | `trắng màn hình`, `loa rè`, `mic không thu`, `cam bị ngược/sọc`, `RPi4`, `OV5647`, `GPIO`, `TFT`, `ST7735`, `INMP441`, `MAX98357A`, `signcam.local` | `rpi4-signcam-edge` + `ecc-agent-introspection-debugging` + `mp-diagnosing-bugs` | `docs/HARDWARE_SIGNCAM.md` + `.agents/rules/03-rpi4-hardware-and-edge.md` + `ANCHOR.md` \| `fix-bug.md` | — |
| **Sửa lỗi & Build fail** | `bị lỗi rồi`, `không chạy`, `đỏ màn hình`, `crash`, `build fail`, `bug`, `error`, `fix` | `mp-diagnosing-bugs` + `ecc-agent-build-error-resolver` + `ecc-agent-silent-failure-hunter` | `00-gemini-discipline.md` \| `fix-bug.md` | `chrome-devtools-mcp` |
| **Test & Bấm thử Web** | `chạy thử xem`, `bấm thử nút`, `kiểm tra web`, `viết test`, `test`, `E2E`, `Playwright`, `coverage` | `ecc-tdd-workflow` + `ecc-e2e-testing` + `webapp-testing` | `ecc-common-testing.md` + `ecc-web-testing.md` \| `verify-and-release.md` | `chrome-devtools-mcp` (`/browser`) |
| **Review, Bảo mật & Dọn code** | `xem lại code`, `có lộ key không`, `dọn code thừa`, `code rối quá`, `review`, `security`, `refactor` | `ecc-agent-code-reviewer` + `ecc-agent-security-reviewer` + `ecc-agent-refactor-cleaner` | `ecc-common-code-review.md` + `ecc-common-security.md` \| `review-project.md` | — |
| **Tự kiểm tra lại sau khi làm** | `kiểm tra`, `kiểm tra lại`, `check lại`, `soi lại`, `verify` | `prompt-upgrader` (Chế độ 2: Self-Verification) + `ecc-verification-loop` + `ecc-agent-code-reviewer` | `00-gemini-discipline.md` \| `review-project.md` / `verify-and-release.md` | — |
| **Lập kế hoạch & Tính năng lớn** | `làm thêm tính năng`, `tính làm cái này`, `lên kế hoạch`, `hỏi kỹ lại đi`, `plan`, `architect` | `ecc-agent-planner` + `ecc-agent-architect` + `ecc-plan-canvas` (+ `mp-grill-me`) | `00-gemini-discipline.md` + `02-teamwork-token-discipline-and-cross-check.md` \| `signcam-development.md` | `/plan`, `/grill-me`, `/teamwork` |
| **Deploy & Phát hành** | `đưa lên mạng`, `cập nhật web live`, `đóng gói`, `xuất APK`, `deploy`, `release`, `Firebase` | `ecc-verification-loop` | `ecc-common-git-workflow.md` \| `verify-and-release.md` | `firebase-mcp-server` |
| **Tài liệu & Báo cáo KHKT** | `làm slide`, `viết báo cáo Word`, `đọc file PDF`, `bảng Excel`, `pptx`, `docx`, `pdf`, `xlsx` | `pptx` / `docx` / `pdf` / `xlsx` / `doc-coauthoring` | — | — |
| **Trí nhớ, Token & Prompt** | `hội thoại dài quá`, `tiết kiệm token`, `nhớ lại lúc trước`, `nâng cấp prompt`, `viết prompt` | `ecc-strategic-compact` + `tencent-agent-memory` + `token-saver` + `prompt-upgrader` | `02-teamwork-token-discipline-and-cross-check.md` | `/compact`, `/learn` |

  file .py dang mo / vua sua       -> ecc-agent-python-reviewer after change
  file .js/.ts dang mo / vua sua   -> ecc-agent-typescript-reviewer after change

---

## HARD RULES

R1. view_file() before any edit. Always.
R2. No TODO/stubs/empty functions in delivered code.
R3. Paste actual test output. Not summaries.
R4. Small diffs only. Never rewrite full files.
R5. Uncertain command? Say unverified, look it up.
R6. Wrong? Correct immediately, same response.
R7. Report = file links + test output + what remains.
R8. SNAPSHOT NGAY KHI THIẾT BỊ XÁC NHẬN CHẠY: Ngay khi người dùng xác nhận thiết bị/tính năng hoạt động thực tế, NGAY LẬP TỨC ghi trạng thái code đang chạy vào PROJECT_MEMORY.md (L5+) và ANCHOR.md — không trì hoãn, không chờ task xong. Mục tiêu: session mới luôn có baseline "last known good".
R9. DEEP THINKING — ĐỐT TOKEN THOẢI MÁI: Với mọi vấn đề firmware/phần cứng/AI/kiến trúc, ưu tiên suy nghĩ sâu và kỹ hơn trả lời nhanh. Phân tích đủ root cause, check edge case, trace signal path đầy đủ trước khi đề xuất fix. Token = công cụ — dùng hết để ra giải pháp đúng ngay lần đầu, tránh vòng lặp sửa đi sửa lại.

---

## CORE WORKFLOW

TDD: failing test first -> run red -> min code -> run green -> refactor
DEBUG: full error -> root cause -> trace stack -> repro test -> fix -> verify
REVIEW: read fully -> check types/errors/security/perf/coverage
VERIFY: all tests pass, no TODO, diff minimal -> report count+links
SECURITY: no keys in src, local camera/mic, validate inputs, no eval/innerHTML

---

## MANDATORY PRE-TASK PROTOCOL (BẮT BUỘC TRƯỚC MỖI TASK)

Mỗi task bắt đầu BẮT BUỘC tuân thủ quy trình sau — KHÔNG NGƯỢC LẠI:

**BƯỚC 0 — ĐỌC HỆ THỐNG (READ SYSTEM FIRST):**
1. Đọc `GEMINI.md` (dự án) — file điều hành duy nhất.
2. Đọc `ANCHOR.md` — context anchor phiên làm việc.
3. Đọc `.agents/PROJECT_MEMORY.md` — brain kiến thức dự án (L1-L5).
4. Xác định nhiệm vụ → Tra bảng ROLE TABLE (GEMINI.md §6) chọn **Skill** + **Rule** + **Workflow** phù hợp.
5. Đọc `SKILL.md` đầy đủ của skill được chọn (không chỉ nhắc tên).
6. Đọc file `rule` tương ứng trong `.agents/rules/`.
7. Đọc file `workflow` tương ứng trong `.agents/workflows/`.

**BƯỚC 1 — HỢP ĐỒNG PHẠM VI (SCOPE LOCK):**
- Viết rõ: việc được yêu cầu, file/module trong phạm vi, việc NGOÀI phạm vi, lệnh được phép chạy, điều kiện dừng.
- Ghi vào `BACKLOG.md` mọi vấn đề phát hiện nhưng NGOÀI phạm vi — TUYỆT ĐỐI không tự xử lý.

**BƯỚC 2 — THỰC THI (EXECUTE):**
- GATE A: view_file() + grep_search() TRƯỚC KHI sửa file bất kỳ.
- GATE B: Nếu >2 file → viết plan, chờ duyệt (ecc-plan-canvas).
- GATE C: Sau sửa → chạy test, paste output THỰC TẾ.
- GATE D: Trước khi báo xong → confirm: tests pass, files read, no stubs, scope correct.

**BƯỚC 3 — CẬP NHẬT NÃO BỘ (UPDATE BRAIN):**
- NGAY LẬP TỨC ghi trạng thái code đang chạy vào `PROJECT_MEMORY.md` (L5+) và `ANCHOR.md` khi thiết bị/tính năng xác nhận hoạt động thực tế (R8).
- Cập nhật `BACKLOG.md` với vấn đề mới, root cause, trạng thái.

**QUAN TRỌNG:** Bất kỳ AI/hành động nào bỏ qua BƯỚC 0 sẽ bị coi là VI PHẠM HỆ THỐNG — phải đọc lại từ đầu trước khi tiếp tục.

---

## PROJECT CONTEXT — KHKT SignCam

Stack: JS/Vite (frontend) + Python (src/khkt_signcam/) + Vitest (tests/)
Goals: Real-time sign language recognition (60 FPS target), on-device processing,
       accessibility for deaf/hard-of-hearing AND blind users

Directory map:
  src/audio/          - TTS, DSP, pitch, speech output
  src/recognition/    - Sign segmenter, DTW, features
  src/conversation/   - Predictor, conversation flow
  src/blind/          - Voice object finder, haptic feedback
  src/vision/         - Smoothing, skeleton renderer
  src/ui/             - Render layer, UI components, styles/ (merged src/styles/), themes/
  src/hardware/       - DeviceHub, IoTTester, Rpi4EdgeController (merged src/iot/) — local only
  src/khkt_signcam/   - Python pipeline (config, features, models)
  models/             - model_registry.json + weights
  tests/              - All vitest test files
  data/               - raw/ and processed/ datasets

Test command:   npx vitest run
Python tests:   pytest src/khkt_signcam/
Current status: Vitest 1,166/1,166 PASS (140 files) + pytest 228 passed (3 skipped) — Baseline 2026-12-27.
Hardware Edge: Raspberry Pi 4 Model B (4GB, Bookworm 64-bit) + OV5647 (640x480@58.9fps) + ST7735 + INMP441 + MAX98357A (`scripts/rpi4_edge/`).

---

## KHKT-SPECIFIC SECURITY RULES

  [!] Camera/mic/landmark data: LOCAL ONLY. Never send to external server.
  [!] MediaPipe/TF.js models: load locally, no CDN calls for model weights.
  [!] User movement data: not logged, not stored beyond session.
  [!] Audio output: validate text before TTS to prevent injection.
  [!] Ngoại lệ Opt-in: Chế độ 'Tìm Đồ Thông Minh (Gemini Live)' chỉ gửi 1 FPS JPEG + audio khi người dùng chủ động kích hoạt; mặc định luôn tắt.

---

## HARDWARE REFERENCE — BẮT BUỘC ĐỌC KHI LÀM PHẦN CỨNG

  [!!!] HARDWARE_SIGNCAM = docs/HARDWARE_SIGNCAM.md
  Bat buoc doc file nay TRUOC KHI:
    - Ve so do mach / wiring diagram
    - Phan tich tin hieu, ket noi, nguon dien
    - Them linh kien moi vao he thong
    - Chon GPIO / pin assignment
    - Debug man hinh, mic, loa, camera
    - Bat ky cau hoi nao lien quan phần cứng SignCam

  File chua: pinout chinh xac, thong so Raspberry Pi 4B (4GB), OV5647, TFT ST7735, INMP441, MAX98357A,
             so do dau noi, lich su xac nhan day noi, canh bao nguon dien.

  Hardware trigger keywords:
    GPIO/pin/chan/day/noi     -> doc HARDWARE_SIGNCAM.md truoc
    man hinh/TFT/ST7735       -> doc HARDWARE_SIGNCAM.md truoc
    mic/INMP441               -> doc HARDWARE_SIGNCAM.md truoc
    loa/speaker/MAX98357A     -> doc HARDWARE_SIGNCAM.md truoc
    nguon/3.3V/5V/VCC/GND    -> doc HARDWARE_SIGNCAM.md truoc
    SPI/I2S/SCL/SDA/SCK      -> doc HARDWARE_SIGNCAM.md truoc
    so do/wiring/diagram      -> doc HARDWARE_SIGNCAM.md truoc
    RPi4/OV5647/signcam.local -> doc HARDWARE_SIGNCAM.md + rpi4-signcam-edge truoc

---

## ROLE TABLE (what to activate, when)

  New feature / refactor     -> ecc-agent-planner + ecc-agent-architect
  New code / bug fix         -> ecc-tdd-workflow
  Before reporting done      -> ecc-verification-loop
  After any code change      -> ecc-agent-code-reviewer
  JS/TS change               -> ecc-agent-typescript-reviewer
  Python change              -> ecc-agent-python-reviewer
  Build/type error           -> ecc-agent-build-error-resolver
  Performance (60fps target) -> ecc-agent-performance-optimizer
  Accessibility feature      -> ecc-agent-a11y-architect
  ML model pipeline          -> ecc-mle-workflow + ecc-agent-mle-reviewer
  Silent errors              -> ecc-agent-silent-failure-hunter
  Long session               -> ecc-strategic-compact

# [BOTTOM ANCHOR — same weight as top]
# Last check: viewed files? tests passed? no stubs? correct scope?
# All YES = respond. Any NO = fix first.