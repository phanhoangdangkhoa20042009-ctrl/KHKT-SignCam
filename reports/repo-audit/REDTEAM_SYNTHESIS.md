# Phase 0 Red-Team Cross-Check Synthesis — KHKT-SignCam

- **Branch:** `chore/repo-audit` / `chore/repo-restructure-2026-12` (commit `f92053a`)
- **Date:** 2026-12-14 (Strictly READ-ONLY — zero repo files modified)
- **Swarm Coverage:** 12 specialized agents in Phase 0 (4 primary auditors + 8 adversarial red-team cross-checkers)

## 1. Cross-Check Verdict Matrix

| Red-Team Agent | Target Audited | Verified / Confirmed | False Positives / Disputed | New Bugs / Traps Caught | Full Report |
|---|---|---:|---:|---:|---|
| `rt-fe-sec` | Frontend `_draft_audit_code.md` | 10 confirmed | 2 partial (`M-03`, `M-06`), 0 FP | **8 new** (3H, 4M, 1L) + **7 fix regressions** | `_redteam/rt_fe_sec.md` |
| `rt-py-bridge` | Python/Bridge/Proxy/CI | 12/12 confirmed | 0 FP; **4 fix proposals amended** | **9 new** (5H, 4M — incl. **21 files** w/ stray `++ b/`) | `_redteam/rt_py_bridge.md` |
| `rt-fw-and` | Android/Firmware + `FIRMWARE_SPLIT_PLAN.md` | 9 confirmed | 2 partial (`H-02` breaks ESP32, `H-08` FP on pinned lib) | **6 new** (3H, 2M, 1L) + **6 split-plan fixes** | `_redteam/rt_fw_and.md` |
| `rt-dead-models` | `_draft_audit_dead.md` | 114 confirmed | **2 CRITICAL FPs** (`qualityGates.ts`, `.font-xl`), 2 disputed | **9 reconciliations** (`public/models/` safe = `9.87 MB`, not `27.64 MB`) | `_redteam/rt_dead_models.md` |
| `rt-cleanup-root` | `CLEANUP_INVENTORY.md` §§1–2 | 22 DELETE, 46 files + 8 dirs QUARANTINE | **0 safety FPs**, 2 metadata FPs (Unicode tracked files) | **5 traps** (`.gitignore` leak on moved root imgs, `HO_SO_KHKT` count `20`) | `_redteam/rt_cleanup_root.md` |
| `rt-cleanup-sub` | `CLEANUP_INVENTORY.md` §§3–6 | 31 scripts + 10 reports + `signnet.onnx.data` | **2 P0 BLOCKERS** (`copy-wasm.mjs` depth-shift, `tests/unit/recognition/` live tests!) | **5 P1 depth-shift traps** + banned `install-agent-ecosystem.mjs` | `_redteam/rt_cleanup_sub.md` |
| `rt-split-js-py` | `RESTRUCTURE_PLAN.md` Q1, 3B, 3C, 4 | Q1 direction confirmed | **6 CRITICAL JS prototype traps**, **3 CRITICAL Python export omissions** | `readFileSync` negative-invariant blind spot, Raw Node ESM no-`@/`, `monkeypatch` & Windows `spawn` | `_redteam/rt_split_js_py.md` |
| `rt-split-css-html` | `RESTRUCTURE_PLAN.md` 3D, 3E (Q4) | `brightTheme.css` + Q4 parity confirmed | **2 CRITICAL CSS mid-rule syntax cuts** (`responsive.css:959`, `index.css:1162`) | Pre-existing **prod `dist/app.html` CSS cascade flip** + **`C16` must run BEFORE `C5`** | `_redteam/rt_split_css_html.md` |

## 2. Mandatory Amendments Applied Before Phase 1–5 Execution

### Phase 1 (Security & Bugs) Amendments
1. **Stray `++ b/` Diff Header Scope Expanded (`C-01` + `H-12` + `NEW-H-01`):** Fix all **21 affected files** (`.github/workflows/ci.yml`, `scripts/install-skills.mjs`, `.claude/settings.json`, `.cline/settings.json`, `.cline/mcp.json`, `.gemini/settings.json`, 6 hook scripts, 3 workflows, 6 docs) + add static diff-marker test.
2. **Android `H-02` Safe Fix:** Do **NOT** blindly disable `allowMixedContent` / cleartext without replacing the transport — doing so breaks ESP32 SoftAP (`ws://192.168.4.1:81`) and STA LAN IPs. Either defer full loopback-relay architecture to a dedicated Android PR/Backlog OR implement the loopback `127.0.0.1` RFC1918 relay while immediately shipping safe **Phase 1 fixes**: `H-03` (strict WebView `onPermissionRequest` origin allowlist + drop unknown-resource catch-all) and `M-11` (`activePermissionRequest` queue desync fix + `allowBackup="false"`, keeping `minifyEnabled` disabled until `@JavascriptInterface` keep rules in `proguard-rules.pro:11-13` are uncommented & tested).
3. **Bridge `C-02` Safe Fix:** Bind default `127.0.0.1`, support `--lan-bind` with RFC1918 + token, keep `/api/gemini-live/token` loopback-only, allow same-origin/no-Origin `GET /`, `/ping`, `/status`, `/stream` while enforcing `Sec-Fetch-Site: cross-site` CSRF rejection on state-changing routes and strict CORS allowlist (never `*`).
4. **Frontend Fix Guards:**
   - `M-03` (`DomRegistry.js`): Keep unique line 329 `speechRateSlider`; delete only the 12 actual duplicate keys.
   - `M-02` (`tts.js`): Fix `AudioContext` leak in `finally`; keep opt-in Google TTS gate compatible with `tests/unit/audio/tts.test.js:258-272` (or update test explicitly if removing external URL).
   - `H-07` (`SpeechPracticeEngine`): When `pitch: null` on ESP32 mic, redistribute `MultiFactorSpeechScorer` weight so valid speech isn't capped below 80% pass threshold.
   - Add **RT-FE-01** (`iframe.src` / `videoUrl` allowlist + `postMessage` target origin) and **RT-FE-02** (`signcam_hardware_host` RFC1918/loopback validation) to Phase 1 CRITICAL/HIGH queue.
   - Add **M-15** (`mobileAuditHelper.ts:1208` atomic write+rename with Windows retry) to Phase 1.

### Phase 2 (Cleanup & Restructure) Amendments
1. **DO NOT delete `tests/unit/recognition/`** — contains 2 live Vitest tests (`normalization/rotationInvariant.test.js`, `scaleInvariant.test.js`).
2. **Fix depth shifts (`..` → `.., ..`) in the SAME commit** when moving scripts into `scripts/{build,bench,ops,data}/`: `copy-wasm.mjs:10`, `benchmark-3tier-latency.mjs:37`, `run-devtools-audit.mjs:15`, `create-vrm-model.mjs:16,189`, `download-vrm-model.mjs:15`, `resize_pwa_icons.py:4` (`parents[2]`).
3. **Quarantine `scripts/install-agent-ecosystem.mjs`** (banned in 4 docs for overwriting `~/.gemini/GEMINI.md`).
4. **Add `archive/cleanup-2026-12/` (or its moved untracked media/bak paths) to `.gitignore`** OR track intentionally in manifest — do NOT silently commit 4.93 MB of previously gitignored `.jpg/.png/.bak` files!
5. **Use `git -c core.quotepath=false mv`** for tracked Vietnamese paths (`kịch-bản-1.docx`, `tài liệu camera/`).
6. **DO NOT touch `src/recognition/evaluation/qualityGates.ts`, CSS `.font-xl`, or `public/models/real_vsl_templates.json` / `signnet_vsl_fp32.onnx` / `signnet_int8.onnx`** (all verified active or test-asserted).

### Phase 3–4 (Modularization) Amendments
1. **Reorder `C16` (Q4 `app.html`/`spa.html` parity script) BEFORE `C5` (Phase 3A)** so Firebase `cleanUrls` static `spa.html` never drifts from `app.html`.
2. **Preserve ALL prototype `_methods` on JS façades** (`globalEventBinder._bind*`, `tts._streamPcmToEsp32/_canUseLocalHardwareBridge/_resolveHardwareBridgeHost`, `TutorModeController._playLessonOnAvatar`, `SpeechTutorController._ensureMouth3d`, `SignAvatarRenderer.prototype._resolvePoseKey`, `inferenceLoopController._runTutorFrameEvaluation`), use relative `.js` imports (Raw Node ESM compatibility), and keep mutable `dtwFlatSolver` scratch buffers in-module.
3. **Apply clean depth-0/depth-1 CSS cuts:** `responsive.css` → **8** partials (max 361L, cuts at `L919/L1231/L1495`, NOT `L959`); `index.css` → **13** partials (max 392L, cut at `L1154`, NOT `L1162`); `skeuomorphicDoodleTheme.css` → **16** partials; add compiled `dist/assets/*.css` equivalence diff gate after EACH CSS split.
4. **Preserve ALL Python re-exports & `monkeypatch` targets:** `FEATURE_DIM`, `NMM_DIM`, `TIME_STEPS`, `_build_connected_group_components`, `_validate_record_ids`, 8 ROM constants (`ELBOW_X_*`, `FOREARM_TWIST_*`, `WRIST_X_*`, `WRIST_Z_*`), `_assert_zero_leakage`, keep `extract_from_video_file` & `extract_active_segments_from_video_file` in `video_landmark_extractor.py`, add `__init__.py` + Windows `spawn` pickle smoke tests.
5. **Firmware (`FIRMWARE_SPLIT_PLAN.md`) remains Q3-DEFERRED** until physical ESP32-S3 hardware verification of `FW 2026-12-14-VSL-V4-TFTBOT` (with 6 split-plan discrepancies + `camera_config_t config = {};` pre-split blocker documented in `_redteam/rt_fw_and.md`).
