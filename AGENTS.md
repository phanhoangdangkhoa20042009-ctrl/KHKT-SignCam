# AGENTS — KHKT SignCam
# Single Source of Truth for ALL AI Agents (Cline, Gemini, Claude Code, Codex)
# < 200 lines — NO skill-specific rules, NO workflow steps

## 1. BUILD / TEST COMMANDS
```bash
npm run dev          # Vite dev server (port 5173)
npm run build        # Production build (Vite + copy WASM)
npm run typecheck    # TypeScript strict check (tsc -p tsconfig.typecheck.json)
npm run test         # Vitest unit/integration (618 tests)
npx playwright test  # E2E tests (headed)
npx playwright test --config=playwright.prod.config.ts  # Production verify
```

## 2. PROJECT STRUCTURE & ARCHITECTURE BOUNDARIES
```
src/
  audio/           # TTS, DSP, pitch, STT — NO external API calls
  vision/          # MediaPipe Hand/Pose/Face, filters, smoothing
  recognition/     # POV/Observer pipelines, DTW, SignNet ONNX
  conversation/    # SentenceBuilder, Predictor, Vietnamese parser
  blind/           # Mobility, object finder, haptic, audio description
  ui/              # Renderers (Three.js, Canvas), controllers, effects, styles/ (merged src/styles/), themes/
  camera/          # CameraManager (Webcam, RPi4 OV5647, WebSocket)
  hardware/        # DeviceHub, IoTTester, Rpi4EdgeController (merged src/iot/) — local only
  domains/         # ONNX inference engines (sign, audio, vision, speech)
  config/          # modes.js — 8 modes config
  data/            # Vocabulary, curriculum, visemes, dataset store
```
**Boundaries:**
- Camera/mic/landmark data: LOCAL ONLY — never send to external server
- MediaPipe/TF.js models: load locally from public/models/ — no CDN weights
- User movement data: not logged, not stored beyond session
- Audio output: validate text before TTS to prevent injection

## 3. MANDATORY GATES
| Gate | When | Action |
|------|------|--------|
| **A** | Before editing ANY file | `view_file()` + `grep_search()` — show output |
| **B** | Before writing code (>2 files) | Write plan, wait human approval (ecc-plan-canvas) |
| **C** | After code changes | Run tests, paste ACTUAL output (not summary) |
| **D** | Before reporting done | Confirm: tests pass, files read, no stubs, scope correct |

## 4. SCOPE LOCK — CHỐNG THÊM NHIỆM VỤ
- Mỗi task bắt đầu bằng hợp đồng phạm vi: việc được yêu cầu, file/module trong phạm vi, việc NGOÀI phạm vi, lệnh được phép chạy, điều kiện dừng
- Phát hiện vấn đề khác: CHỈ ghi vào backlog ở báo cáo cuối, TUYỆT ĐỐI không tự xử lý
- Không tự refactor, đổi tên, đổi format, xóa/di chuyển file, cài package, deploy, tạo task nén ngoài Scope Lock

## 5. HARDWARE REFERENCE
**BẮT BUỘC đọc `docs/HARDWARE_SIGNCAM.md` TRƯỚC KHI làm phần cứng:**
- Pinout chính xác, thông số Raspberry Pi 4B (4GB), OV5647, TFT ST7735, INMP441, MAX98357A
- Sơ đồ đấu nối, lịch sử xác nhận dây nối, cảnh báo nguồn điện
- Trigger keywords: GPIO/pin/chân/dây/nối, màn hình/TFT/ST7735, mic/INMP441, loa/speaker/MAX98357A, nguồn/3.3V/5V, SPI/I2S/SCL/SDA/SCK, sơ đồ/wiring/diagram, RPi4/OV5647/signcam.local

## 6. ROLE TABLE — ACTIVATE WHEN
| Situation | Activate |
|-----------|----------|
| New feature / refactor | `ecc-agent-planner` + `ecc-agent-architect` |
| New code / bug fix | `ecc-tdd-workflow` |
| Before reporting done | `ecc-verification-loop` |
| After any code change | `ecc-agent-code-reviewer` |
| JS/TS change | `ecc-agent-typescript-reviewer` |
| Python change | `ecc-agent-python-reviewer` |
| Build/type error | `ecc-agent-build-error-resolver` |
| Performance (60fps target) | `ecc-agent-performance-optimizer` |
| Accessibility feature | `ecc-agent-a11y-architect` |
| ML model pipeline | `ecc-mle-workflow` + `ecc-agent-mle-reviewer` |
| Silent errors | `ecc-agent-silent-failure-hunter` |
| Long session | `ecc-strategic-compact` |

## 7. WORKFLOWS (in .agents/workflows/)
- `signcam-development.md` — Main SDD + Harness (DISCUSS→PLAN→SPEC→TICKETS→TDD→EXECUTE→REVIEW→VERIFY→SHIP)
- `signcam-ml-pipeline.md` — ML pipeline (Data→Train→Eval→Export→Deploy→Monitor→Retrain)
- `signcam-3d-robot.md` — 3D pipeline (URDF→Blender→GLB→Three.js/SceneView/Unity)
- `fix-bug.md` — Scope-locked single bug fix
- `review-project.md` — Read-only evidence-backed review
- `verify-and-release.md` — Pre-release build/test/deploy verification

### Quick Keyword Routing (Newbie Prompts → Skill/Workflow/MCP)
- UI/màn hình mới (`xấu quá`, `mockup`, `CSS`) → `ecc-frontend-patterns` + `frontend-design` + `StitchMCP`
- Robot 3D (`avatar 3D`, `lệch tay`, `Three.js`) → `threeui-design` + `signcam-3d-robot.md`
- Lag/chậm (`giật`, `tụt FPS`, `memory`) → `ecc-agent-performance-optimizer` + `chrome-devtools-mcp`
- VSL ML (`nhận sai`, `train lại`, `ONNX`) → `ecc-mle-workflow` + `signcam-ml-pipeline.md`
- Phần cứng (`trắng màn`, `loa rè`, `cam ngược`, `RPi4`, `OV5647`) → `docs/HARDWARE_SIGNCAM.md` + `rpi4-signcam-edge` + `fix-bug.md`
- Bấm thử web (`kiểm tra web`, `E2E`) → `ecc-e2e-testing` + `webapp-testing` + `chrome-devtools-mcp`
- Deploy (`đưa lên mạng`, `release`, `APK`) → `ecc-verification-loop` + `verify-and-release.md` + `firebase-mcp-server`
- Office/Tài liệu (`slide`, `Word`, `PDF`, `Excel`) → `pptx` / `docx` / `pdf` / `xlsx`
- Tự kiểm tra lại (`kiểm tra`, `kiểm tra lại`, `check lại`) → `prompt-upgrader` (Self-Verification) + `ecc-verification-loop`
- Token/Prompt (`dài quá`, `nâng cấp prompt`) → `token-saver` + `ecc-strategic-compact` + `prompt-upgrader`

## 8. SKILLS — Progressive Disclosure
- **Global Core** (5): superpowers, serena, context7, context-mode, claude-mem
- **Domain Packs** (11 in .agents/skills/): ML, UX/UI, Frontend, Backend, 3D Web, 3D Android, Robotics, Blender, Testing, Security, Docs
- **Cline Project** (33 in .cline/skills/): mp-*, anthropics, open-code-review
- Rule: Read SKILL.md fully before using skill — never just mention name

## 9. SECURITY PROTOCOL
- Pre-install scan: `skillspector scan <repo-url> --no-llm` (NVIDIA/SkillSpector)
- Manual review: SKILL.md + all scripts/ — watch for binaries, DLLs, remote loads
- Pin version: commit/tag in scripts/install-skills.mjs — NO auto-update
- Supply chain: 26.1% skills have vulns, 5.2% malware (TrojanPony 7-11/2026)

## 10. TOKEN OPTIMIZATION STACK
- Code reading: serena (LSP) — -66.1% tokens
- Large output: context-mode (SQLite FTS5) — -99.4% response size
- Versioned docs: context7 (MCP remote) — eliminates hallucination
- Cross-session: claude-mem (SQLite+Chroma) — 4000→200 token summary
- Response compression: caveman — -65% output prose
- **DO NOT USE**: rtk-ai/rtk (may increase cost on reasoning models)

## 11. CURRENT STATUS (Baseline 2026-11-12)
- Vitest: 541/541 PASS (74 files) + pytest 45/45 PASS
- Firmware: ALL 4 DEVICES WORKING (tag: firmware-working-20261119)
- Deploy: https://suachuadanhda-bnh.web.app (4 links: ROOT, /spa, /app/robot-avatar, /app)
- Phase order: 0→2→1→3→4→5→6→7→8→9→9A (single pass, no early complete)

## 12. LOOP PREVENTION — PHÁT HIỂN & DỪNG VÒNG LẶP
- **Quy tắc cứng:** Nếu phát hiện lặp lại cùng một hành động / lỗi / reasoning step ≥ **3 lần** → **DỪNG NGAY LẬP TỨC** (không đợi đến 5 lần).
- **Dấu hiệu vòng lặp:**
  - Cùng một tool call / edit / command thất bại lặp lại
  - Cùng một câu hỏi / clarification được hỏi lại
  - Cùng một file được read/write lặp lại không tiến triển
  - Output pattern: "I'll try again", "Let me retry", "Attempting again"
- **Hành động bắt buộc khi hit 3 lần:**
  1. **STOP** — không gọi tool nữa
  2. Ghi nhận: "LOOP DETECTED at iteration 3 — stopping per AGENTS.md §12"
  3. Đưa ra **root cause hypothesis** (1 dòng)
  4. Yêu cầu human intervene / đổi hướng giải quyết
- **Không được:** tự increase retry count, thêm sleep, bọc try-catch lặp, đổi tên biến rồi làm lại y chang.
