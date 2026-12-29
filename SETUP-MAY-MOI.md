# SETUP MÁY MỚI — HƯỚNG DẪN CHUYỂN DỰ ÁN & HỆ THỐNG LÀM VIỆC ANTIGRAVITY (KHKT SignCam)

> **Cập nhật:** 2026-12-29 · **Nhánh chuẩn:** `main` · **Repo:** `https://github.com/phanhoangdangkhoa20042009-ctrl/KHKT-SignCam.git`
> **Môi trường đích:** **Google Antigravity** (Windows 10/11 PowerShell 5.1+ hoặc Linux/macOS tương đương).
> **Baseline đã kiểm chứng:** `Vitest 1.166/1.166 PASS (140 files)` · `Pytest 228 passed, 3 skipped` · `TypeScript 0 errors` · `Vite Build 285 modules PASS`.

---

## 1. TỔNG QUAN TRẠNG THÁI DỰ ÁN HIỆN TẠI (HANDOFF SNAPSHOT)

- **Chủ nhiệm đề tài:** Khoa Phan (`Develop by KhoaPhan`) — Dự án **SignCam v2.9+** (Hệ sinh thái Trợ lý AI Đa Giác Quan KHKT 2026 cho người khiếm thính & khiếm thị).
- **Nền tảng phần cứng chuẩn (đọc bắt buộc `docs/HARDWARE_SIGNCAM.md`):**
  - **Bo mạch trung tâm:** Raspberry Pi 4 Model B (4GB RAM, Raspberry Pi OS Bookworm 64-bit).
  - **Camera POV:** OV5647 (5MP, 3.6mm, MIPI CSI-2, khóa mode Full FoV 4:3 `640×480 @ 58.9 FPS` hoặc `1296×972 @ 46 FPS`, cấm `1080p` crop).
  - **Ngoại vi:** Màn hình TFT ST7735 1.44" (SPI0: `GPIO 11/10/8/25/27`), Micro INMP441 (`3.3V`, `GPIO 20`) + Loa MAX98357A (`5V`, `GPIO 21`) chung I2S (`BCLK=18`, `WS=19`).
  - *(Bản lưu trữ MCU ESP32-S3 cũ nằm ở `firmware/` và `archive/esp32s3-baseline-2026-12/`.)*
- **Kiến trúc Full-Stack Local-Only mới nhất:**
  - **Backend + SQLite WAL (`scripts/rpi4_edge/`):** `database.py`, `server.py` (HTTP `:80` & WS `:81` PULL `'f'`, `/signcam_id`, `/api/signs/sync`, `/api/lessons`, `/api/device/config`, `/api/telemetry`, `/api/sessions`).
  - **Frontend + IndexedDB Sync (`src/`):** `src/data/edgeDatabaseClient.js` (`SignCamLocalDB` + `EdgeDatabaseClient`), `src/data/datasetStore.js`, `src/hardware/rpi4Controller.js`, `src/ui/mobileControllerUI.js`.
  - **Mô hình AI & Bộ bài giảng Web (`public/models/`):** `signnet_vsl_int8.onnx` / `signnet_vsl_fp32.onnx`, `vsl_clean_templates.json` (`122` mẫu sạch Observer + POV45, `3,48 MB`, 0 rò rỉ), `lesson_templates.json` (`384` mẫu 3D, phủ **24/24 bài giảng cốt lõi trên Web**), `vsl_robot_motion_library.json` (`379` ký hiệu 3D), `data/processed/web_curriculum_db_seed.json`.
- **Hệ thống làm việc Antigravity đi kèm trong Repo:**
  - Cấp dự án (tự có ngay khi clone): `GEMINI.md`, `AGENTS.md`, `ANCHOR.md`, `BACKLOG.md`, `.agents/` (`PROJECT_MEMORY.md`, `rules/`, `skills/`, `workflows/`), `.cline/skills/`, `.claude/`.
  - Cấp toàn cục (snapshot sạch không secret tại `ai-setup/gemini-global/`): `GEMINI.md` toàn cục, **11 rules** (`config/rules/`), **281 skills** (`config/skills/`), và bản mẫu `config/mcp_config.template.json`.

---

## 2. YÊU CẦU CÔNG CỤ TRÊN MÁY MỚI

| Công cụ | Phiên bản khuyến nghị | Ghi chú |
|---|---|---|
| **Google Antigravity** | Bản mới nhất | Đăng nhập tài khoản Google/Antigravity của bạn |
| **Git** | `>= 2.45` (đã test `2.56.0`) | Đã đăng nhập GitHub có quyền truy cập repo private `KHKT-SignCam` |
| **Node.js & npm** | Node `20+` / `24.x` (đã test `v24.22.1`, npm `11.19.1`) | Dùng cho Vite, Vitest, TypeScript, Playwright, Capacitor |
| **Python** | `3.12.x` (đã test `3.12.10`) | Tạo môi trường ảo `.venv` từ `requirements.txt` |
| **PlatformIO / Android SDK** | Tùy chọn | Chỉ cần nếu build lại firmware ESP32-S3 cũ hoặc đóng gói `.apk` |

---

## 3. QUY TRÌNH KHÔI PHỤC TỪNG BƯỚC (WINDOWS POWERSHELL)

### Bước 1 — Clone dự án từ GitHub
```powershell
git clone https://github.com/phanhoangdangkhoa20042009-ctrl/KHKT-SignCam.git
cd KHKT-SignCam
git checkout main
```
Sau đó mở thư mục `KHKT-SignCam` bằng **Google Antigravity**.

### Bước 2 — Khôi phục hệ thống làm việc toàn cục Antigravity (Rules + 281 Skills + GEMINI.md)
> **Lưu ý:** KHÔNG chạy `scripts/install-agent-ecosystem.mjs` (script cũ sẽ ghi đè `GEMINI.md` toàn cục).

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.gemini\config" | Out-Null
Copy-Item "ai-setup\gemini-global\GEMINI.md" "$env:USERPROFILE\.gemini\GEMINI.md" -Force
Copy-Item "ai-setup\gemini-global\config\rules" "$env:USERPROFILE\.gemini\config\" -Recurse -Force
Copy-Item "ai-setup\gemini-global\config\skills" "$env:USERPROFILE\.gemini\config\" -Recurse -Force

if (-not (Test-Path "$env:USERPROFILE\.gemini\config\mcp_config.json")) {
  Copy-Item "ai-setup\gemini-global\config\mcp_config.template.json" "$env:USERPROFILE\.gemini\config\mcp_config.json"
}
```
*(Nếu dùng `StitchMCP` hoặc `google-developer-knowledge`, mở `%USERPROFILE%\.gemini\config\mcp_config.json` và tự điền API key của bạn vào placeholder `<YOUR_GOOGLE_API_KEY>`, `<YOUR_STITCH_TOKEN>`.)*

### Bước 3 — Cài đặt Dependencies Frontend (Node + tự động copy WASM)
```powershell
npm install
```
Lệnh này tự chạy `postinstall` (`node scripts/build/copy-wasm.mjs`) để tái tạo `public/wasm/` và `public/ort-wasm/`.

### Bước 4 — Cài đặt môi trường Python (`.venv`) cho Backend RPi4B & Pipeline ML
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
# (Khuyến nghị trên máy không có GPU NVIDIA — cài bản PyTorch CPU gọn nhẹ trước)
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### Bước 5 — Chạy bộ kiểm chứng toàn vẹn bắt buộc (Gate C/D)
```powershell
powershell -ExecutionPolicy Bypass -File scripts/ops/verify-setup.ps1
```
Kỳ vọng kết quả **100% PASS**:
1. `node scripts/build/sync-spa-html.mjs --check` → `OK: app.html and spa.html are byte-identical`
2. `npm run typecheck` → `0 errors`
3. `npx vitest run` → `140/140 files PASS (1,166/1,166 tests)`
4. `.\.venv\Scripts\python.exe -m pytest src/khkt_signcam/ tests/test_rpi4_edge_daemon.py tests/test_esp32_bridge_token_proxy.py -q` → `228 passed, 3 skipped`
5. `npm run build` → `✓ built` (0 lỗi, tạo `dist/{index,app,spa}.html`)

### Bước 6 — Chạy ứng dụng phát triển cục bộ
```powershell
# Frontend WebApp (http://localhost:5173)
npm run dev

# (Tùy chọn) Chạy giả lập / thực tế RPi4B Edge Daemon + SQLite trên máy local:
$env:SIGNCAM_RPI4_HTTP_PORT="8080"; $env:SIGNCAM_RPI4_WS_PORT="8081"
.\.venv\Scripts\python.exe -m scripts.rpi4_edge.server
```

---

## 4. NHỮNG THÀNH PHẦN KHÔNG ĐẨY LÊN GITHUB & CÁCH TÁI TẠO

Vì lý do bảo mật và giới hạn dung lượng tệp của GitHub (< 100 MB), các thành phần sau được loại trừ qua `.gitignore`:

| Thành phần | Lý do không có trong Git | Cách tái tạo trên máy mới |
|---|---|---|
| `node_modules/`, `dist/`, `public/wasm/`, `public/ort-wasm/` | Tái tạo tự động | Chạy `npm install` và `npm run build` |
| `.venv/` | Môi trường Python phụ thuộc máy | Chạy Bước 4 (`pip install -r requirements.txt`) |
| `data/raw/**/*.mp4`, `data/raw/youtube_vsl_v4/` | Video thô dung lượng lớn | Chạy `.\.venv\Scripts\python.exe scripts/extract_landmarks_from_videos.py` *(các file `.npz` landmark đã trích xuất & templates đã có sẵn trong repo!)* |
| `*.sqlite3*` | Dữ liệu phiên runtime cục bộ | Tự khởi tạo & auto-seed 24 bài giảng khi chạy `scripts.rpi4_edge.server` |
| `apk/*.apk` | File nhị phân > 100 MB | Tải từ GitHub Release tag `apk-v2.9.0` hoặc build bằng `scripts/build/build-apk.bat` |
| Secret / OAuth / `.env` / Firebase login | Tuyệt đối không lưu credential trong Git | Đăng nhập lại `gh auth login`, `firebase login` (`suachuadanhda-khkt-3e888`), và đặt `VITE_GEMINI_API_KEY` / proxy nếu dùng chế độ Gemini Live |

---

## 5. PROMPT HANDOFF CHO AI TRÊN MÁY MỚI (MÔI TRƯỜNG ANTIGRAVITY)

Copy nguyên văn đoạn prompt dưới đây dán vào cửa sổ chat đầu tiên của **Google Antigravity** trên máy mới (ngay cả khi bạn chưa clone repo):

```text
Bạn là Kỹ sư AI trên môi trường Google Antigravity, tiếp nhận trọn vẹn dự án **KHKT SignCam** (Trợ lý AI Đa Giác Quan cho người khiếm thính & khiếm thị — chủ nhiệm: Khoa Phan) trên máy làm việc mới để thiết lập môi trường và tiếp tục phát triển liền mạch.

## NGỮ CẢNH HỆ THỐNG
- GitHub Repo (nhánh chuẩn `main`): `https://github.com/phanhoangdangkhoa20042009-ctrl/KHKT-SignCam.git`
- Phần cứng chuẩn hiện tại (`docs/HARDWARE_SIGNCAM.md`): Raspberry Pi 4 Model B (4GB RAM) + Camera OV5647 (5MP MIPI CSI-2 Full FoV 4:3 `640x480@58.9fps`) + TFT ST7735 SPI0 + Micro INMP441 / Loa MAX98357A I2S.
- Kiến trúc mới nhất: Edge Backend Python + SQLite WAL (`scripts/rpi4_edge/`) đồng bộ 2 chiều với Frontend IndexedDB (`src/data/edgeDatabaseClient.js`, `DatasetStore`, `Rpi4EdgeController`); 24/24 bài giảng cốt lõi Web đã trích xuất MediaPipe 3D (`public/models/lesson_templates.json`, `vsl_clean_templates.json`, `signnet_vsl_int8.onnx`).
- Snapshot cấu hình làm việc toàn cục Antigravity (GEMINI.md + 11 rules + 281 skills + mcp_config.template.json, không chứa secret) nằm sẵn trong `ai-setup/gemini-global/`.

## RÀNG BUỘC CỨNG (BẮT BUỘC TUÂN THỦ)
1. **Không làm tắt, không bịa số liệu:** Mọi bước PASS phải có bằng chứng từ output lệnh thật.
2. **Đọc Hệ Thống Trước (Bước 0 trong `GEMINI.md`):** Sau khi clone xong, bắt buộc đọc `GEMINI.md`, `AGENTS.md`, `ANCHOR.md`, `.agents/PROJECT_MEMORY.md`, `BACKLOG.md` và `SETUP-MAY-MOI.md` trước khi thực hiện bất kỳ thay đổi code nào.
3. **Không chạy `scripts/install-agent-ecosystem.mjs`** (tránh ghi đè cấu hình toàn cục chuẩn).
4. **Bảo mật tuyệt đối (KHKT Local-Only):** Không hardcode/commit API key, token hay video `.mp4`; không gửi dữ liệu camera/mic/landmark ra server ngoài.
5. **Scope Lock:** Chỉ thực hiện việc clone, khôi phục môi trường Antigravity, cài dependencies và kiểm chứng toàn vẹn; KHÔNG tự refactor code, KHÔNG tự deploy Firebase khi chưa được yêu cầu.

## QUY TRÌNH THỰC HIỆN THEO TỪNG PHA
- **Pha 1 — Kiểm tra công cụ & Clone Repo:**
  - Kiểm tra `git`, `node`, `npm`, `python` trên máy. Nếu thư mục `KHKT-SignCam` chưa có, clone từ `https://github.com/phanhoangdangkhoa20042009-ctrl/KHKT-SignCam.git` (nhánh `main`). Nếu đã mở sẵn trong workspace, kiểm tra `git pull origin main` và `git status -sb`.
- **Pha 2 — Khôi phục Hệ Thống Làm Việc Antigravity Toàn Cục:**
  - Đồng bộ `ai-setup/gemini-global/GEMINI.md`, `config/rules/`, `config/skills/` vào `%USERPROFILE%\.gemini\` (hoặc `~/.gemini/` nếu Linux/macOS).
  - Nếu chưa có `mcp_config.json`, sao chép từ `ai-setup/gemini-global/config/mcp_config.template.json` (giữ nguyên placeholder, báo tôi tự điền key nếu cần).
- **Pha 3 — Cài đặt Dependencies Frontend & Python `.venv`:**
  - Chạy `npm install` (xác nhận `public/wasm/` và `public/ort-wasm/` được tạo đầy đủ).
  - Tạo `.venv` Python và cài `torch` (CPU nếu không có GPU NVIDIA) + `pip install -r requirements.txt`.
- **Pha 4 — Nạp Trí Nhớ Dự Án & Kiểm Chứng Toàn Vẹn (Gate C/D):**
  - Đọc `GEMINI.md`, `ANCHOR.md`, `.agents/PROJECT_MEMORY.md`, `BACKLOG.md`, `docs/HARDWARE_SIGNCAM.md`.
  - Chạy kiểm chứng: `powershell -ExecutionPolicy Bypass -File scripts/ops/verify-setup.ps1` (phải PASS đồng thời: `sync-spa-html --check`, `npm run typecheck`, `npx vitest run` kỳ vọng `1,166/1,166 PASS`, `pytest` kỳ vọng `228 passed`, và `npm run build`). Nếu có lỗi môi trường, chẩn đoán nguyên nhân gốc và xử lý dứt điểm (không bỏ qua/skip test).
- **Pha 5 — Bàn Giao Sẵn Sàng Làm Việc:**
  - Trả về bảng kết quả kiểm chứng thực tế (`Hạng mục | Lệnh đã chạy | Kết quả thật | PASS/FAIL`).
  - Liệt kê ngắn gọn các bước tôi cần đăng nhập thủ công (GitHub / Firebase / MCP key nếu dùng).
  - Tóm tắt 3 việc ưu tiên đang chờ trong `BACKLOG.md` và hỏi tôi muốn bắt đầu làm hạng mục nào tiếp theo.
```
