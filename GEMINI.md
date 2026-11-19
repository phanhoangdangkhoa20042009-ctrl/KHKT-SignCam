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


## AUTO-DETECT INTENT (Vi + En — KHKT context)

  them tinh nang/add feature/build -> GATE B -> TDD
  sua loi/fix/bug/error            -> read full error log first
  review/check/xem lai             -> read ALL related files first
  viet test/test/coverage          -> failing test FIRST
  cham/lag/memory/perf             -> measure first
  bao mat/security/key             -> security checklist
  UI/giao dien/thiet ke/layout     -> ecc-frontend-patterns SKILL.md
  a11y/khiem thi/accessible        -> ecc-agent-a11y-architect SKILL.md
  ML/model/train/nhan dien         -> ecc-mle-workflow SKILL.md
  plan/architect/ke hoach          -> write plan, wait approval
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
  src/ui/             - Render layer, UI components
  src/khkt_signcam/   - Python pipeline (config, features, models)
  models/             - model_registry.json + weights
  tests/              - All vitest test files
  data/               - raw/ and processed/ datasets

Test command:   npx vitest run
Python tests:   pytest src/khkt_signcam/
Current status: Vitest 541/541 PASS (74 files) + pytest 45/45 PASS — Baseline 2026-11-12.
Firmware: ALL 4 DEVICES WORKING (TFT+Loa+Mic+Cam) — Confirmed 2026-11-19, tag: firmware-working-20261119.
Backup: firmware/backups/main_working_20261119_all4devices.cpp | FW_VERSION="2026-11-19-STABLE-ALL4"

---

## KHKT-SPECIFIC SECURITY RULES

  [!] Camera/mic/landmark data: LOCAL ONLY. Never send to external server.
  [!] MediaPipe/TF.js models: load locally, no CDN calls for model weights.
  [!] User movement data: not logged, not stored beyond session.
  [!] Audio output: validate text before TTS to prevent injection.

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

  File chua: pinout chinh xac, thong so ESP32-S3, TFT ST7735, INMP441, MAX98357A,
             so do dau noi, lich su xac nhan day noi, canh bao nguon dien.

  Hardware trigger keywords:
    GPIO/pin/chan/day/noi     -> doc HARDWARE_SIGNCAM.md truoc
    man hinh/TFT/ST7735       -> doc HARDWARE_SIGNCAM.md truoc
    mic/INMP441               -> doc HARDWARE_SIGNCAM.md truoc
    loa/speaker/MAX98357A     -> doc HARDWARE_SIGNCAM.md truoc
    nguon/3.3V/5V/VCC/GND    -> doc HARDWARE_SIGNCAM.md truoc
    SPI/I2S/SCL/SDA/SCK      -> doc HARDWARE_SIGNCAM.md truoc
    so do/wiring/diagram      -> doc HARDWARE_SIGNCAM.md truoc
    upload/COM11/firmware     -> doc HARDWARE_SIGNCAM.md truoc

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