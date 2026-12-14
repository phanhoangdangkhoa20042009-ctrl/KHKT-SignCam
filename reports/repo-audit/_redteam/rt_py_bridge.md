# Red-Team & Cross-Check Report — Python / ESP32 Bridge / Cloudflare Proxy / CI

- **Reviewer:** `rt-py-bridge` (Read-Only Adversarial Red-Team)
- **Date:** 2026-12-14
- **Audited Sources:** `reports/repo-audit/_draft_audit_code.md` + `reports/repo-audit/AUDIT_REPORT.md`
- **Scope Verified:** `C-01`, `C-02`, `H-01`, `H-04`, `H-05`, `H-12`, `M-07`, `M-08`, `M-09`, `M-10`, `L-03`, `L-04` across `scripts/esp32_bridge/`, `scripts/decode_mp3_to_pcm.cjs`, `scripts/install-skills.mjs`, `src/khkt_signcam/`, `proxy/cloudflare-worker/`, `.github/workflows/ci.yml`, plus adjacent scripts (`scripts/open_firebase_auth.mjs`, `scripts/do_login.mjs`, `playwright*.config.ts`, `.cline/hooks/`, `.claude/hooks/`).
- **Mutation Guarantee:** Zero source, config, workflow, or test files modified.

---

## Executive Verdict Summary

| Category | Count | Details |
|---|---:|---|
| **Cited Findings Verified** | **12 / 12 CONFIRMED** | `0 PARTIAL`, `0 FALSE_POSITIVE` — every cited file, line number, and root cause matches code on disk. |
| **Phase 1 Fix Proposals Challenged / Disputed** | **4** | `C-02` (3 breaking traps + CSRF gap), `M-08` (200ms lock starvation), `M-09` (breaks 4 existing `pytest` tests + `serial_transport.py:42`), `H-12` (guard test scope misses 19 corrupted files). |
| **NEW / Missed Findings Discovered** | **9** (**5 HIGH**, **4 MEDIUM**) | Including **19 additional files** corrupted by stray `++ b/` diff headers (4 broken JSON configs + 6 broken hook scripts + 9 docs), localhost CSRF bypass on state-changing GET/POST bridge routes, `install-skills.mjs` supply-chain/OS crash, 4 missed CI defects, and 14 unnecessary `np.load(..., allow_pickle=True)` calls. |
| **Negative Security Checks (Verified SAFE)** | **4** | `torch.load` (`weights_only=True` everywhere), `subprocess` (`shell=False` in Python), classic host/path SSRF in `/tts_proxy` (URL host fixed + `quote()`), and git-tracked secrets (`0` real keys committed). |

---

## 1. Line-by-Line Verification Matrix (12 Assigned Findings)

| ID | Cited Location | Verdict | Evidence & Verification Notes |
|---|---|---|---|
| **C-01** | `.github/workflows/ci.yml:1` | **CONFIRMED** | Line 1 is literally `++ b/.github/workflows/ci.yml` above `name: CI/CD Pipeline`. Invalid YAML breaks all GitHub Actions runs. **Scope Underestimated:** part of a 21-file repo-wide `++ b/` corruption wave (see `NEW-H-01`). |
| **C-02** | `scripts/esp32_bridge/cli.py:17,22`; `http_handlers.py:87-90,420-459,461-490,492-511` | **CONFIRMED** *(Fix Challenged)* | `cli.py:17,22` default `host="0.0.0.0"`. `http_handlers.py:87-90` emits `Access-Control-Allow-Origin: *` and `Access-Control-Allow-Headers: *`. `_handle_get_stream` (420–442), `_handle_get_snapshot` (444–459), `_handle_get_tts_proxy` (461–490), `_handle_get_speak` (492–511), plus all control routes lack loopback/Origin/auth checks. **Phase 1 fix proposal has 3 critical traps — see §3.1.** |
| **H-01** | `.github/workflows/ci.yml:42-45,59-67,79` | **CONFIRMED** *(Incomplete)* | Lines 42–45 start `npm run dev &` in a separate step (also redundant with `playwright.config.ts:14-19` `webServer`) and run `--headed` without `xvfb-run` or `--with-deps` (line 41). Lines 59–67 omit `setup-node`, call non-npm `npx trailofbits/slither` AND non-npm `npx skillspector` with `|| true`. Line 79 uses unpinned `@v0` and workflow lacks top-level `permissions:`. **4 additional CI bugs missed — see `NEW-H-04`.** |
| **H-04** | `scripts/esp32_bridge/serial_transport.py:137-141,158-160`; `http_handlers.py:198-212,358-366,393-403` | **CONFIRMED** *(Incomplete)* | `send_display()` writes `f"DISP:{text}\n"` without stripping `\r`/`\n`/control chars; `send_cam_flip()` writes `f"CAM_FLIP:{vflip},{hmirror}\n".encode("ascii")` without validating `{0,1}` (UART command injection + `UnicodeEncodeError`). **2 additional unsanitized `send_display` callers + unbounded `ROT` missed — see `NEW-M-01`.** |
| **H-05** | `scripts/esp32_bridge/audio_streamer.py:68-90`; `scripts/decode_mp3_to_pcm.cjs:17-52` | **CONFIRMED** *(Incomplete)* | `audio_streamer.py:77` hardcodes shared `scripts/temp_speech.pcm` across concurrent `ThreadingHTTPServer` threads. `decode_mp3_to_pcm.cjs:17-47` launches headless Chromium without `try...finally { await browser.close(); }` (leaks browser on decode failure or 0-frame MP3). **3 additional bugs missed (`fetch` timeout zombie Chromium, `play_pcm_buffer` flag race, CWD-relative paths) — see `NEW-M-03`.** |
| **H-12** | `scripts/install-skills.mjs:1` | **CONFIRMED** *(Incomplete)* | Line 1 is `++ b/scripts/install-skills.mjs` above `#!/usr/bin/env node` → immediate JS `SyntaxError`. **Even after deleting line 1, the script violates `AGENTS.md §9` and crashes on every OS — see `NEW-H-03` & §3.4.** |
| **M-07** | `scripts/esp32_bridge/http_handlers.py:113-120,176-188` | **CONFIRMED** | `_read_body_bytes()` reads arbitrary `Content-Length` into RAM with zero cap. `do_POST()` lacks an `else:` branch → drops connection without HTTP 404. **Nuance:** `do_POST()` computes `clean_path` on line 177 for `TOKEN_ROUTE_PATH`, then switches to raw `self.path == ...` (lines 180–187), so `POST /display/` or `POST /display?x=1` also silently drop. |
| **M-08** | `scripts/esp32_bridge/serial_transport.py:185-203,264-272` | **CONFIRMED** *(Fix Challenged)* | Lines 190–192 feed `nparr[:256]` of raw compressed JPEG headers (not pixels) into `dual_engine.process_pov_frame()`, swallowing exceptions on lines 201–202. Line 267 calls `state.ser.readline()` in the idle branch without `state.lock`, racing with HTTP handler threads. **Phase 1 fix proposal risks 200ms lock starvation — see §3.2.** |
| **M-09** | `src/khkt_signcam/models/dual_engine/dual_engine_orchestrator.py:51-60,147-179`; `dual_engine_pipeline.py:102` | **CONFIRMED** *(Fix Challenged)* | `set_mode()` line 59 unconditionally sets `self.active_mode = mode` outside the `if` validation block. `_infer_pov_resnet10()` (147–166) is a 5-threshold norm stub; `_infer_slrt_continuous()` (168–179) branches solely on `len(buffer)`. `DualEnginePipeline` line 102 instantiates `FastReflexPovEngine()` with random untrained weights. **Phase 1 fix proposal breaks 4 existing pytest tests + `serial_transport.py:42` — see §3.3.** |
| **M-10** | `proxy/cloudflare-worker/worker.js:155,320-327` | **CONFIRMED** | Line 155 falls back `cf-connecting-ip` to shared `'unknown'` bucket (affects local `wrangler dev`/tests; Cloudflare edge always supplies `cf-connecting-ip` in prod). Lines 320–327 call `fetch(mintUrl, ...)` with no `AbortSignal.timeout(10000)` (supported by `compatibility_date = "2025-12-01"` in `wrangler.toml:7`). |
| **L-03** | `scripts/esp32_bridge/http_handlers.py:517-531`; `serial_transport.py:152`; `dashboard.html:97,105` | **CONFIRMED** *(Severity Note)* | `_handle_get_status()` hardcodes all 4 `*_ok: True` even when `state.ser is None`. `serial_transport.py:152` (`raw_volume / 100.0 if raw_volume > 1.0 else raw_volume`) treats `1` (1% from `dashboard.html:113` slider `0..100`) as **`1.0` (100% max volume)** — suggest upgrading this sub-bug to **MEDIUM** (hearing-safety UX bug). `dashboard.html:97,105` lists wrong GPIOs (`21,47,14` for speaker vs real `1,2,39`; `12,11,10,9,14` for TFT vs real `21,47,GND,38,14` per `docs/HARDWARE_SIGNCAM.md:53-63`), and line 162 prints hardcoded SoftAP password `12345678`. |
| **L-04** | `proxy/cloudflare-worker/worker.js:64-70,82-106` | **CONFIRMED** *(Parity Gap)* | `baseSecurityHeaders()` omits `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`. `cleanTarget` (line 98) is interpolated directly into the system instruction. **Missed Parity:** exact same two omissions exist in `scripts/esp32_bridge/gemini_token_proxy.py:315-319` and `174-200`. |

---

## 2. NEW / MISSED Findings Discovered by Red-Team

### [NEW-H-01] HIGH — Repo-Wide Stray Git Diff Header (`++ b/`) Corruption Across 19 Additional Files (Breaks 4 Agent JSON Configs & 6 Hook Scripts)
- **Locations (19 missed files beyond `C-01` & `H-12` — 21 total in repo):**
  - **4 Broken JSON Configs (syntax error at byte 0):**
    - `.claude/settings.json:1` (`++ b/.claude/settings.json`)
    - `.cline/settings.json:1` (`++ b/.cline/settings.json`)
    - `.cline/mcp.json:1` (`++ b/.cline/mcp.json`)
    - `.gemini/settings.json:1` (`++ b/.gemini/settings.json`)
  - **6 Broken Shell Hook Scripts (corrupts shebang `#!/bin/bash` on line 2):**
    - `.claude/hooks/pre_tool_use.sh:1`, `post_tool_use.sh:1`, `stop.sh:1`
    - `.cline/hooks/pre_tool_use.sh:1`, `post_tool_use.sh:1`, `stop.sh:1`
    - *(Additionally, `pre_tool_use.sh:14` and `stop.sh:20` in both `.cline/hooks/` and `.claude/hooks/` invoke bogus `npx trailofbits/slither`.)*
  - **3 Corrupted Workflows & 6 Corrupted Docs:**
    - `.agents/workflows/signcam-3d-robot.md:1`, `signcam-development.md:1`, `signcam-ml-pipeline.md:1`
    - `docs/LEARN_GUIDE.md:1`, `SECURITY.md:1`, `SKILLS.md:1`, `TROUBLESHOOTING.md:1`, `USER_GUIDE.md:1`, `WORKFLOW.md:1`
- **Impact:** All project-level Claude Code, Cline, and Gemini CLI JSON configurations fail to parse; all 6 hook scripts fail on invocation.
- **Concrete Fix:** Strip line 1 (`++ b/...`) across all 21 files, replace `npx trailofbits/slither` in hooks, and widen Phase 1's diff-marker regression test to scan the entire repository (`git ls-files`) plus parse all `*.json` and `.github/workflows/*.yml`.

### [NEW-H-02] HIGH — Localhost CSRF Bypass on State-Changing Bridge Endpoints (GET Mutations & Simple POST) + Unbounded `/stream` Thread Exhaustion
- **Location:** `scripts/esp32_bridge/http_handlers.py:180-187,273-292,309-336,420-442`
- **Root Cause:**
  1. Even after fixing **C-02** (binding `127.0.0.1` + removing `Access-Control-Allow-Origin: *`), `/display`, `/rotate`, `/volume`, `/cam_flip`, `/speak`, `/beep`, and `/recognition/simulate` are **state-changing GET routes**. Any external website visited in the user's browser can trigger them silently via `<img src="http://127.0.0.1:5000/speak?text=...">` or `fetch(..., { mode: 'no-cors' })` without a CORS preflight! Similarly, `POST /display`, `POST /rotate`, `POST /volume`, and `POST /play_pcm` do not require `Content-Type: application/json` or a custom header, so cross-site `fetch(..., { method: 'POST', mode: 'no-cors', body: '...' })` also bypasses preflight.
  2. `ThreadingHTTPServer` spawns an unbounded OS thread per incoming connection with no socket timeout and no concurrent client cap on `_handle_get_stream()` (which loops at 200Hz `time.sleep(0.005)` until write fails), allowing trivial local/LAN thread exhaustion.
- **Concrete Fix:**
  1. Reject requests where `Sec-Fetch-Site` is `cross-site` (unless `Origin` is in `allowed_origins`) AND reject any present `Origin` header not in `allowed_origins` BEFORE executing handlers.
  2. Migrate state-changing actions to `POST` with required `Content-Type: application/json` (or `X-SignCam-Client: 1` / bearer token) where practical, keeping a documented compatibility shim only when `Sec-Fetch-Site` is `same-origin` or absent (non-browser) on loopback.
  3. Cap concurrent `/stream` connections (e.g., `MAX_STREAM_CLIENTS = 4`, return `503` when exceeded) and set `request.settimeout(10.0)` for non-streaming handlers.

### [NEW-H-03] HIGH — `scripts/install-skills.mjs` Violates Supply-Chain Pinning/Scan Policy (`AGENTS.md §9`) & Crashes Cross-Platform
- **Location:** `scripts/install-skills.mjs:17-21,25-69,74,88,106,126,217,262,273,284,308`
- **Evidence:**
  - Lines 17–21 use `tag: 'latest'`; lines 25–69 list 22 unpinned `DOMAIN_PACKS` (comment claims 11) with zero commit SHA/tag pinning and zero pre-install `skillspector scan` before running `npx skills add ...` via shell `execSync` (line 74). This directly violates `AGENTS.md §9` ("Pre-install scan... Pin version: commit/tag in scripts/install-skills.mjs — NO auto-update").
  - Line 126 runs Windows-only `cmd /c mklink /J`, line 284 runs `cmd /c mklink`, and line 273 unconditionally runs Unix-only `chmod +x` — guaranteed to fail on Windows (`chmod` missing in `cmd.exe`) AND on Linux/macOS (`cmd` missing).
  - Lines 217 & 262 regenerate broken hook scripts calling `npx trailofbits/slither`, and lines 151–156 write unpinned `npx -y` MCP configs referencing non-existent npm package names (`upstash/context7`, `serena`, `mcp-for-blender`, `sceneview-mcp`, `ros-mcp-server`).
- **Concrete Fix:** Pin every skill repo to a verified commit SHA/tag, run `skillspector scan` *before* install (fail closed), use `fs.symlinkSync` / `fs.chmodSync` (guarded by `process.platform`), and fix generated hook/MCP templates (or quarantine the script if superseded).

### [NEW-H-04] HIGH — 4 Missed CI/CD Defects in `.github/workflows/ci.yml` & `playwright.prod.config.ts`
- **Locations:** `.github/workflows/ci.yml:41,47-58,68-83` and `playwright.prod.config.ts:16,19`
- **Evidence:**
  1. **`e2e-prod` never installs Chromium (lines 47–58):** runs `npx playwright test --config=playwright.prod.config.ts` on a fresh `ubuntu-latest` runner without `npx playwright install --with-deps chromium` → guaranteed failure.
  2. **`e2e-prod` tests the OLD live site before `deploy`:** builds `dist/` (line 56), ignores it, and runs `playwright.prod.config.ts` against `baseURL: 'https://suachuadanhda-bnh.web.app'` (line 16) *before* `deploy` (`needs: [e2e-prod, security]`, line 69). Also `playwright.prod.config.ts:19` sets `ignoreHTTPSErrors: true`, disabling TLS verification in production tests.
  3. **`deploy` omits `channelId: live` (lines 79–83):** `FirebaseExtended/action-hosting-deploy@v0` on `push` events without `channelId: live` fails (cannot infer PR preview channel). Also `if: github.ref == 'refs/heads/main'` should include `github.event_name == 'push'`.
  4. **Zero Python CI coverage:** `ci.yml` never runs `pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py` despite 45+ Python tests.
  5. *(Minor add to H-01)* Line 41 (`npx playwright install chromium`) lacks `--with-deps` on `ubuntu-latest`.
- **Concrete Fix:** Serve the freshly built `dist/` via `vite preview` for pre-deploy E2E (or run `playwright.prod.config.ts` as a post-deploy smoke job with `ignoreHTTPSErrors: false`), add `npx playwright install --with-deps chromium`, add `channelId: live` + `github.event_name == 'push'`, and add a Python `pytest` job.

### [NEW-H-05] HIGH — 14 Unnecessary `np.load(..., allow_pickle=True)` Unsafe Deserialization Calls in VSL v4 Pipeline
- **Locations:**
  - `src/khkt_signcam/data/build_clean_templates.py:40,41,42,92` (4 calls)
  - `src/khkt_signcam/ml/train_signnet_v4.py:254,255,256,532,533,534` (6 calls)
  - `src/khkt_signcam/tests/test_vsl_v4_phase3.py:115,247,248,320` (4 calls)
- **Evidence (Verified Runtime Check):** Running `.venv/Scripts/python.exe` with `np.load(..., allow_pickle=False)` on all 3 datasets succeeded with zero errors:
  - `data/processed/online_vsl_{train,val,test}.npz` contain ONLY native NumPy dtypes (`sequences: float32`, `nmm_sequences: float32`, `labels: int64`, `label_names: <U17`, `video_ids: <U51`, `signer_ids: <U15`) — **zero `object` arrays**.
- **Impact:** Enabling `allow_pickle=True` exposes the training/template-building pipeline to arbitrary code execution via pickle deserialization if any untrusted/external `.npz` dataset is supplied. *(Positive check: all 3 `torch.load` calls in `finetune_online_vsl.py:468,628` and `train_signnet.py:393` already use `weights_only=True`.)*
- **Concrete Fix:** Remove `allow_pickle=True` (or explicitly pass `allow_pickle=False`) across all 14 call sites.

### [NEW-M-01] MEDIUM — 2 Missed UART Injection Callers (`/speak`, `/recognition/simulate`) & Unbounded `ROT` Integer
- **Locations:** `scripts/esp32_bridge/http_handlers.py:214-230,309-331,345-356,492-503` and `scripts/esp32_bridge/serial_transport.py:144-147`
- **Evidence:**
  - `_handle_get_recognition_simulate()` (lines 311–329): unknown `gesture`/`g` query value falls back to `gesture.upper()` and passes directly into `send_display(tft_word, self.state)` → UART command injection if only `_handle_get_display`/`_handle_post_display` were sanitized.
  - `_handle_get_speak()` (lines 494–500): query param `text` passes directly into `send_display(text, self.state)`.
  - `send_rotation()` (`serial_transport.py:144-147`) accepts any integer (e.g., `rot=-999` or `rot=99999`) without validating `0 <= rotation <= 3`.
- **Concrete Fix:** Enforce sanitization inside `send_display()` itself (protecting all 4 callers centrally), restrict `/recognition/simulate` to known keys in `POV_GESTURE_MAP`, and validate `rotation in (0, 1, 2, 3)` in `send_rotation()` (returning HTTP 400 on invalid input).

### [NEW-M-02] MEDIUM — `scripts/open_firebase_auth.mjs` & `scripts/do_login.mjs`: Shell `exec` PowerShell Interpolation, OAuth Callback Without `state`, Unescaped HTML Reflection & Hardcoded Personal PII/Paths
- **Locations:** `scripts/open_firebase_auth.mjs:7-9,28,42,48-55,94`, `scripts/do_login.mjs:4,9`, `scripts/stitch_helper.js:10`
- **Evidence:**
  - `open_firebase_auth.mjs:42`: `exec(\`powershell -Command "Start-Process '${authUrl}'"\`)` executes a shell command with interpolated URL (use `execFile` or `firebase login` CLI).
  - `open_firebase_auth.mjs:30-36,48-55`: Local HTTP OAuth callback server (`port 9005`) omits OAuth `state` CSRF validation and interpolates `${decodedUser.email}` unescaped into HTML (line 94).
  - Hardcoded personal email `nguoitruongthanh1106@gmail.com` (`open_firebase_auth.mjs:28`, `do_login.mjs:9`) and machine-specific path `C:/Users/ADMIN/...` (`open_firebase_auth.mjs:7-9`, `do_login.mjs:4`, `stitch_helper.js:10`).
- **Concrete Fix:** Quarantine/remove these ad-hoc local login helper scripts (`open_firebase_auth.mjs`, `do_login.mjs`) in favor of standard `npx firebase login`, scrub personal email from repo scripts, and replace `C:\Users\ADMIN` with `os.homedir()` in `stitch_helper.js`.

### [NEW-M-03] MEDIUM — `play_pcm_buffer()` Flag Race, Orphaned Chromium on Subprocess Timeout & CWD-Relative Paths in ESP32 Bridge
- **Locations:** `scripts/esp32_bridge/audio_streamer.py:42-65,77-85`, `scripts/decode_mp3_to_pcm.cjs:10`, `scripts/esp32_bridge/http_handlers.py:75-78`
- **Evidence:**
  1. `play_pcm_buffer()` sets `state.is_playing_audio = True` *outside* `with state.lock:` and clears it in `finally`. Under concurrent `/play_pcm` or `/speak` calls, Thread 1's `finally` resets `state.is_playing_audio = False` just as Thread 2 acquires `state.lock`, allowing `serial_worker` to race on UART.
  2. `decode_mp3_to_pcm.cjs:10` calls `fetch(url)` with no timeout; if `subprocess.run(..., timeout=10.0)` kills Node, Playwright's child Chromium process is left orphaned.
  3. `audio_streamer.py:77-78` (`Path("scripts/decode_mp3_to_pcm.cjs")`) and `http_handlers.py:75-78` (`Path("apk/SignCamAI-debug.apk")`) resolve relative to CWD instead of `Path(__file__).resolve().parents[2]`, breaking `/speak` and `/apk` whenever launched from any directory other than repo root.
- **Concrete Fix:** Use an audio semaphore/counter inside `state.lock` (or `audio_active_count` protected by a lock), add `AbortSignal.timeout(6000)` to `fetch(url)` in `decode_mp3_to_pcm.cjs` alongside `try...finally { await browser?.close(); }`, and anchor all bridge paths to `REPO_ROOT = Path(__file__).resolve().parents[2]`.

### [NEW-M-04] MEDIUM — `/tts_proxy` Redirect/Size/Content-Type Hardening + `gemini_token_proxy.py` Parity with `L-04`
- **Locations:** `scripts/esp32_bridge/http_handlers.py:461-490` and `scripts/esp32_bridge/gemini_token_proxy.py:174-200,315-319`
- **Evidence (SSRF Assessment):**
  - Classic host/path SSRF in `/tts_proxy` is **NOT exploitable** because the upstream scheme/host/path (`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=`) is hardcoded and `urllib.parse.quote(text)` encodes `?`, `&`, `#`, `%`, `@`.
  - **However**, `/tts_proxy` still has 4 real hardening gaps: (a) `requests.get()` follows HTTP redirects by default (`allow_redirects=True`), (b) reads unbounded `resp.content` into RAM without streaming size cap, (c) lacks a `text` length limit (`<= 200` chars) and rate limit, and (d) does not verify `resp.headers.get("Content-Type", "").startswith("audio/")`.
  - Separately, `scripts/esp32_bridge/gemini_token_proxy.py:315-319` (`_base_security_headers`) and `174-200` (`build_blind_finder_system_instruction`) share the exact same two `L-04` omissions as `proxy/cloudflare-worker/worker.js` (missing `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and untrusted-data framing around `clean_target`).
- **Concrete Fix:** Pass `allow_redirects=False, stream=True`, cap response at `<= 512 KB`, validate `len(text) <= 200` and `Content-Type: audio/*`, and apply `L-04` headers/framing consistently to both `worker.js` and `gemini_token_proxy.py`.

---

## 3. Challenge to Phase 1 Fix Proposals (Adversarial Stress-Test)

### 3.1 Challenge to **C-02** Fix Proposal (`scripts/esp32_bridge/`) — 3 Breaking Traps

Phase 0 proposes: *(1) Bind default `host="127.0.0.1"` (`0.0.0.0` only via `--lan-bind` + bearer token), (2) Replace `ACA-Origin: *` with `get_allowed_origins()` + `is_loopback_ip()` from `gemini_token_proxy.py`, (3) Restrict `/tts_proxy` to loopback + allowed origins + `<= 200` chars.*

| Trap | What Breaks if Implemented as Written | Concrete Evidence in Repo | Required Spec Amendment for Phase 1 |
|---|---|---|---|
| **Trap 1: Missing `Origin` header breaks `dashboard.html` & existing `pytest`** | `gemini_token_proxy.py:160-161,342-354` returns **403 `ORIGIN_NOT_ALLOWED`** whenever `Origin` is missing/empty. Browsers omit `Origin` on top-level navigations (`GET /`), `<img src="/stream.mjpg">`, `<a href="/snapshot">`, `<a href="/apk">`, and same-origin `GET` fetches. | `tests/test_esp32_bridge_token_proxy.py:468` sends `GET /ping` **with no `Origin`** and asserts `200`. `dashboard.html:75,79,156,220` loads `/stream.mjpg`, `/snapshot`, `/apk`, `/status` same-origin without `Origin`. | **Keep strict Origin-required on `/api/gemini-live/token` only.** On general bridge routes: (a) if `Origin` IS present, require `Origin in allowed_origins` (else `403` without CORS headers) and echo exact `Origin` + `Vary: Origin` + `Access-Control-Allow-Private-Network: true`; (b) if `Origin` is ABSENT, check `Sec-Fetch-Site`: reject `cross-site` with `403`, allow `same-origin`/`none`/absent (CLI/tests) on loopback without emitting `ACA-Origin`. |
| **Trap 2: Binding `127.0.0.1` + Bearer Token breaks LAN/Android PC-Bridge users & `<img>`/`<a>`** | `src/audio/tts.js:437-447` (`_resolveHardwareBridgeHost()`) explicitly supports LAN IPs (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x` and `localStorage['signcam_hardware_host']`). Binding `127.0.0.1` by default is **RIGHT** for default security, **BUT** if `--lan-bind` requires `Authorization: Bearer <token>` on every route AND `is_loopback_ip()` stays hardcoded, then: (i) LAN clients still get `403 LOOPBACK_ONLY`, (ii) `<img>` (`/stream.mjpg`) and `<a>` (`/apk`) cannot send `Authorization` headers, (iii) none of `tts.js`, `cameraManager.js`, `globalEventBinder.js`, or `dashboard.html` currently send a bearer token, and (iv) `DEFAULT_ALLOWED_ORIGINS` (`gemini_token_proxy.py:31-38`) omits `http://localhost:5000`, `https://localhost`, and `capacitor://localhost`! | `src/audio/tts.js:437-447,457,980,999,1034`; `src/app/ui/globalEventBinder.js:364`; `src/camera/cameraManager.js:353,535`; `src/ui/controllers/SettingsController.js:658`; `scripts/esp32_bridge/dashboard.html:75,156`. | Specify `--lan-bind` completely: (1) Default CLI: `host="127.0.0.1"`, loopback-only (`is_loopback_ip`), add `http://localhost:5000`, `https://localhost`, `capacitor://localhost` to bridge CORS allowlist (keep `/api/gemini-live/token` loopback-only regardless of `--lan-bind`!). (2) Opt-in CLI: `--lan-bind [--lan-token <secret>]` binds `0.0.0.0`, generates a 256-bit ephemeral token if omitted, prints token once to stdout, restricts client IPs to `is_loopback_ip(ip) or is_private_lan_ip(ip)` (RFC1918 only, never public), accepts `Authorization: Bearer <token>` for APIs AND an `HttpOnly; SameSite=Strict` session cookie (minted by `POST /auth` from dashboard) or short-lived query token for `<img src="/stream.mjpg">` / `/apk` on LAN. Print a clear startup banner explaining `--lan-bind` for phone/LAN users. |
| **Trap 3: Localhost CSRF remains exploitable via GET mutations** | Removing `ACA-Origin: *` only blocks cross-origin *reads*; external websites can still fire `new Image().src = 'http://127.0.0.1:5000/speak?text=...'` or `fetch(..., {mode:'no-cors'})`. | `http_handlers.py:273-292` exposes `/display`, `/rotate`, `/volume`, `/cam_flip`, `/speak`, `/beep`, `/recognition/simulate` as `GET`. | Combine `Sec-Fetch-Site: cross-site` blocking (see `NEW-H-02`) with `Origin` validation on all routes, and prefer `POST` with `Content-Type: application/json` for mutating UI calls. |

### 3.2 Challenge to **M-08** Fix Proposal (`serial_transport.py:267`) — 200ms Lock Starvation
- **Phase 0 Proposal:** Wrap `state.ser.readline()` in the idle branch with `with state.lock:`.
- **Flaw:** `open_serial()` (`serial_transport.py:112`) sets `conn.timeout = 0.2`. Acquiring `state.lock` around a blocking `readline()` when ESP32 is silent holds `state.lock` for **200ms every 40ms loop**, adding up to 200ms jitter/stall to `/display`, `/beep`, `/volume`, and `/play_pcm`.
- **Better Fix:** Inside `with state.lock:`, check `if getattr(state.ser, "in_waiting", 0) > 0:` before calling `readline()` (or set a shorter read timeout / non-blocking read buffer), so `state.lock` is never held waiting on an idle UART.

### 3.3 Challenge to **M-09** Fix Proposal (`dual_engine_orchestrator.py` & `dual_engine_pipeline.py`) — Breaks 4 Existing Tests + Bridge Init
- **Phase 0 Proposal:** Gate stub methods behind `allow_stub=False` default and fail closed in `DualEnginePipeline` when no `checkpoint_path` is provided.
- **What Breaks Immediately:**
  - `src/khkt_signcam/tests/test_dual_engine_and_video.py:38` (`DualEngineOrchestrator(debounce_seconds=0.1, confidence_threshold=0.75)`)
  - `src/khkt_signcam/tests/test_dual_engine_and_video.py:52` (`DualEngineOrchestrator(confidence_threshold=0.80)`)
  - `src/khkt_signcam/tests/test_dual_engine_and_video.py:91` (`DualEnginePipeline(confidence_threshold=0.01, debounce_seconds=0.1)`)
  - `src/khkt_signcam/tests/test_dual_engine_and_video.py:129` (`DualEngineOrchestrator(confidence_threshold=0.80)`)
  - `scripts/esp32_bridge/serial_transport.py:42` (`_init_dual_engine()` calls `DualEngineOrchestrator(...)`)
- **Required Amendment:** Either update all 4 tests in `test_dual_engine_and_video.py` to pass `allow_stub=True` / `allow_untrained=True` (and update `serial_transport.py:42` to disable stub inference by default per M-08) in the exact same PR, OR add explicit `is_simulated: True` metadata + warning while keeping test fixtures aligned.

### 3.4 Challenge to **H-12** Regression Test Proposal (`scripts/install-skills.mjs`) — Guard Scope Too Narrow
- **Phase 0 Proposal:** Add a static diff-marker guard test across `.github/workflows/**` and `scripts/**`.
- **Flaw:** That scope misses **19 of the 21** `++ b/` corrupted files in `.claude/`, `.cline/`, `.gemini/`, `.agents/`, and `docs/` (`NEW-H-01`).
- **Required Amendment:** Scan ALL tracked text files (`git ls-files`) for leading diff/conflict markers (`^(\+\+ b/|--- a/|diff --git|<<<<<<< |>>>>>>> )`), and explicitly parse-check `.github/workflows/*.yml`, `.claude/*.json`, `.cline/*.json`, `.gemini/*.json`.

---

## 4. Negative Verification Checklist (Verified Clean)

| Check | Scope | Result |
|---|---|---|
| `torch.load` unsafe deserialization | `src/khkt_signcam/` | **SAFE** — All 3 occurrences (`finetune_online_vsl.py:468,628`, `train_signnet.py:393`) pass `weights_only=True`. |
| Python `subprocess(..., shell=True)` / `os.system` | `scripts/`, `src/khkt_signcam/` | **SAFE** — `audio_streamer.py:80` and `youtube_vsl_harvester.py:168` both pass list args with default `shell=False`. *(Shell `exec` exists only in JS: `scripts/install-skills.mjs:74` & `scripts/open_firebase_auth.mjs:42`.)* |
| Path traversal in `/apk` or data extractors | `scripts/esp32_bridge/http_handlers.py`, `src/khkt_signcam/data/` | **SAFE** — `_resolve_apk_path()` ignores request path; `extract_textbook_pages.py` uses formatted `page_{idx:03d}.jpg`; `youtube_vsl_harvester.py` reads fixed local manifest IDs. |
| Hardcoded API keys / secrets tracked in git | `git ls-files` + `scripts/`, `src/khkt_signcam/`, `proxy/`, `.github/` | **SAFE** — Only `.env.example` placeholder is tracked; zero real `AIza...`, `sk-...`, `ghp_...`, `AKIA...`, or private keys found (only personal email PII in `open_firebase_auth.mjs` / `do_login.mjs`). |
