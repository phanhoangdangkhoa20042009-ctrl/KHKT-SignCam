# Red-Team Audit & Cross-Check: Phase 3D (CSS Splits) & Phase 3E (Q4 HTML Sync)

- **Target Document:** `reports/repo-audit/RESTRUCTURE_PLAN.md` (§2.2, §3.3, §3.4, §4.1–4.2)
- **Reviewer:** `@rt-split-css-html` (Read-Only Adversarial Audit — zero source/config/test files modified)
- **Date:** 2026-12-14
- **Verdict:** **BLOCKED UNTIL 6 PLAN AMENDMENTS ARE APPLIED** (2 syntax-breaking CSS cut lines that break Vite build, 1 ceiling violation, 3 partial-count contradictions, 1 dev-vs-prod CSS chunk-order blindspot, 2 Phase-ordering/path traps in Q4 & CSS tests).

---

## Executive Summary of Findings

| ID | Severity | Area | Finding (Evidence-Backed) | Required Plan Amendment |
|---|---|---|---|---|
| **RT-CSS-01** | **CRITICAL** | Phase 3D (`responsive.css`) | Proposed cut after `L959` has **brace depth = 2** (slices mid-rule inside `.mobile-translate-mode-btn.active { ... }` inside `@media (max-width: 768px)`), AND wrapping the 3 sub-blocks in `@media (max-width: 768px) { ... }` pushes `L560–L960` to **402 lines** and `L961–L1359` to **401 lines** (`> 400` ceiling). | Split `@media (max-width: 768px)` (`L560–L1675`) into **4** clean depth-1 section partials (`L560–919`, `L920–1231`, `L1232–1495`, `L1496–1675`; max **361 lines**); total **8 partials**. |
| **RT-CSS-02** | **CRITICAL** | Phase 3D (`index.css`) | Proposed cut after `L1162` has **brace depth = 1** (slices mid-rule inside `.tutor-tips-box` `L1156–L1165` between `font-weight: 600;` and `line-height: 1.48;`). | Shift cut to `L1154` (depth = 0, before `.tutor-tips-box` at `L1156`): `signTutorLayout.css` (`L763–L1154`, **392 lines**) + `signTutorControls.css` (`L1156–L1420`, **265 lines**). |
| **RT-CSS-03** | **HIGH** | Phase 3D (Plan Consistency) | Heading, `@import` snippet, and footnote counts contradict each other in 3 of 4 files: `responsive.css` (`6` vs `6` vs `7`), `index.css` (`10` vs `10` vs `12`, actual inline splits = **`13`** with max `400`, not `<= 370`), `skeuomorphicDoodleTheme.css` (`13` vs `14` vs `16`). | Expand every `@import` manifest in §3.3 to list **exact final filenames and line ranges** (2, 8, 13, 16 partials) with zero "split into" inline prose. |
| **RT-CSS-04** | **HIGH** | Phase 3D (Dev vs Prod Parity) | **Pre-existing Prod Chunk-Order Flip:** In `npm run dev` (tested by Playwright `responsive.spec.ts`), `app.html` loads `index → bright → doodle → responsive`. In `npm run build`, `dist/app.html:34-35` emits `main-*.css` (`brightTheme` + `responsive`) **BEFORE** `skeuomorphicDoodleTheme-*.css` (`index` + `doodle`), reversing cascade across **39 exact `responsive ∩ doodle`** and **47 `responsive ∩ index`** selectors! Playwright (`playwright.config.ts`) only tests `npm run dev`, so it is blind to production CSS chunking. | 1) Keep 4 `<link>` tags with strictly **disjoint** `@import` trees (never cross-import partials across the 4 entrypoints or move CSS into JS `import`). 2) Add a **compiled `dist/assets/*.css` equivalence diff** gate after each CSS split (before vs after build). 3) Log the pre-existing prod chunk-order flip in Backlog (do NOT silently alter prod order inside Phase 3D). |
| **RT-CSS-05** | **MEDIUM** | Phase 3A/3D (Test Paths) | Phase 2 (`C4-tests-organize`) moves `tests/realisticMouthRenderer.test.js` and `tests/speechMouthIntegration.test.js` out of root `tests/` BEFORE Phase 3A (`C5`) and Phase 3D (`C14`), yet §2.2/§3.3/§4.2 still cite the old root paths. Also, `realisticMouthRenderer.test.js` asserts selectors split across BOTH `speechTutorStudioA.css` (`L2528`) and `speechTutorStudioB.css` (`L2653–2663`). | Update §2.2/§3.3/§4.2 to reference post-`C4` paths and require an ordered `@import` resolver helper that fails loudly on missing partials. |
| **RT-HTML-01** | **HIGH** | Phase 3E (Phase Order) | Phase 3A (`C5`) edits `app.html:32` & `spa.html:32`, while Phase 3E (`C16`, adding `sync-spa-html.mjs` + `htmlParity.test.js`) runs **11 commits later**, leaving an 11-commit manual-sync drift window. Worse, `firebase.json:10` (`"cleanUrls": true`) serves static `dist/spa.html` on `/spa` in production, while `vite.config.js:34` rewrites `/spa → /app.html` in dev — so drift is **invisible in dev/Playwright** but breaks production `/spa`! | Move `C16-html-parity-q4` **BEFORE** Phase 3A (`C5`) (right after Phase 2 `C3` creates `scripts/build/`). |
| **RT-HTML-02** | **MEDIUM** | Phase 3E (`prebuild` & Scripts) | `RESTRUCTURE_PLAN.md:498` hardcodes `node scripts/copy-wasm.mjs` in `prebuild`, conflicting with `CLEANUP_INVENTORY.md:261` moving it to `scripts/build/copy-wasm.mjs` in Phase 2 `C3`. Also `CLEANUP_INVENTORY.md:285` moves `scripts/run-devtools-audit.mjs` to `scripts/ops/`, where `L15: path.resolve(__dirname, '..')` breaks `spa.html`/`app.html`/`dist/spa.html` resolution! | Align `prebuild` with `C3`'s final `copy-wasm.mjs` path, update `ROOT_DIR` in `run-devtools-audit.mjs` if moved, add CRLF-vs-LF diagnostic in `sync-spa-html.mjs --check`, and enforce `<!DOCTYPE html>` stays on Line 1 (banner strictly on Line 2). |

---

## Task 1: CSS Loading & Vite 5.4 `@import` / `url(...)` Verification

### 1.1 Verified Loading Matrix (100% `<link>`, 0% JS Import)
Scanned all `.js`/`.ts`/`.mjs`/`.cjs` files in `src/` and all root HTML files:
- **`src/main.js` & all `src/**/*.{js,ts}`:** **0 CSS imports** (`[]`).
- **`app.html` & `spa.html` (`L32–35`):**
  1. `/src/styles/index.css`
  2. `/src/ui/themes/brightTheme.css`
  3. `/src/ui/themes/skeuomorphicDoodleTheme.css`
  4. `/src/ui/themes/responsive.css`
- **`index.html` (`L22–23`):** `/src/styles/index.css` → `/src/ui/themes/skeuomorphicDoodleTheme.css` → inline `<style>` (`L25+`).
- **`landing.html` (`L12`):** `/src/styles/index.css` → inline `<style>` (`L13+`). *(Note: `landing.html` is NOT in `vite.config.js` `rollupOptions.input`; it is only packaged by `scripts/release-components.json:20`. Relative `@import './base/*.css'` inside `src/ui/styles/index.css` also works natively in browsers if `landing.html` is ever served statically.)*
- **Runtime `<style>` injection:** `src/ui/controllers/SettingsController.js:31-291` injects `<style id="signcam-media-audio-styles">` (scoped to `.signcam-media-perm-*` / `.signcam-tts-status-banner`, independent of the 4 stylesheets).

### 1.2 Vite 5.4.21 `@import` & `url(...)` Internals (`npm run dev` vs `npm run build`)
Verified directly in `node_modules/vite/dist/node/chunks/dep-BK3b2jBa.js` (`compileCSS`, `cssPlugin.transform`, `UrlRewritePostcssPlugin`, `doUrlReplace`):
- **Dev & Build Parity for `@import`:** Both `npm run dev` (via `isDirectCSSRequest` → `cssPlugin.transform` → `compileCSS`) and `npm run build` execute bundled `postcss-import` whenever `code.includes("@import")`. Every `@import './...'` is **inlined sequentially into the importing façade stylesheet** before response (dev) or Rollup bundling (build). No `postcss.config.*` exists in the repo (`[]`), so Vite's default pipeline runs cleanly.
- **Complete `url(...)` / `@import` / `@charset` / `@font-face` Audit:**
  - `src/styles/index.css:133`: `src: url('/fonts/material-symbols-outlined.woff2') format('woff2');` — root-relative path to `public/fonts/material-symbols-outlined.woff2` (verified present on disk). Vite's `checkPublicFile()` resolves `/fonts/...` from `public/` identically regardless of partial folder depth (`src/ui/styles/base/`).
  - `src/ui/themes/brightTheme.css:217`: `stroke: url(#brightGaugeGradient);` — inline SVG `#` fragment identifier, skipped untouched by `skipUrlReplacer` in `doUrlReplace()`.
  - `src/ui/themes/skeuomorphicDoodleTheme.css` & `src/ui/themes/responsive.css`: **0 `url(...)`**, **0 `@import`**, **0 `@charset`**.
  - **Rule for Future Edits:** `UrlRewritePostcssPlugin` resolves relative `url('./...')` against `declaration.source.input.file` (each partial's directory, NOT the façade's directory). Document this invariant so future relative assets don't break.

### 1.3 HIGH-SEVERITY FINDING: Pre-Existing Dev-vs-Build CSS Chunk Reversal (`RT-CSS-04`)
Inspecting existing `dist/app.html:34-35` and `dist/assets/*.css`:
```html
<!-- dist/app.html (PRODUCTION BUILD) -->
<link rel="stylesheet" crossorigin href="/assets/main-Ee0RAwzM.css">
<link rel="stylesheet" crossorigin href="/assets/skeuomorphicDoodleTheme-Bjz_r9_u.css">
```
- `dist/assets/main-Ee0RAwzM.css` (`42,154` B) contains **`brightTheme.css` + `responsive.css`** (loaded **1st**).
- `dist/assets/skeuomorphicDoodleTheme-Bjz_r9_u.css` (`158,546` B) contains **`index.css` + `skeuomorphicDoodleTheme.css`** (loaded **2nd / LAST**).
- **Cause:** `index.html` and `app.html`/`spa.html` both import `index.css` + `skeuomorphicDoodleTheme.css`, so Rollup extracts them into a shared CSS chunk and Vite injects entry-only CSS (`main-*.css`) before shared-chunk CSS!
- **Selector Overlap Count:** **39** exact selector overlaps in `responsive.css ∩ skeuomorphicDoodleTheme.css` (e.g., `body.theme-doodle-skeuomorphic .camera-stage::before/::after`, `.dsp-tape-label`, `.settings-font-deck`, `@media (max-width: 768px)`) and **47** in `responsive.css ∩ index.css`.
- **Why Phase 3D Gate Misses Production:** `playwright.config.ts:14-19` runs `webServer: npm run dev`, where the 4 `<link>` tags stay in source order (`responsive.css` LAST).
- **Guardrail for Phase 3D:**
  1. Keep all 4 `<link>` tags and keep partial folders strictly disjoint (`base/`, `bright/`, `doodle/`, `responsive/`) so Rollup chunking stays 100% identical to baseline.
  2. Add a **Build CSS Diff Gate** after each of `C12–C15`: compare compiled `dist/assets/*.css` (stripped of comments/whitespace) before vs after each split — expected result: **0 byte semantic diff** (apart from re-emitted `@media (max-width: 768px)` wrapper headers in `responsive.css`).
  3. Record the pre-existing `dist/app.html` chunk-order flip in `BACKLOG.md` for a dedicated post-restructure ticket (do NOT silently change production CSS order during Phase 3D).

---

## Task 2: Exhaustive Audit of Raw-Text CSS `fs.readFileSync` Tests

Full `git grep` for `readFileSync|readdirSync|existsSync` across all `tests/` (182 files) and `scripts/`:

| Test / Script File | Line | File Read | Exact Assertions Affected by CSS Split | Risk & Required Action |
|---|---:|---|---|---|
| `tests/realisticMouthRenderer.test.js` *(moving in Phase 2 `C4`!)* | `L290` | `src/styles/index.css` | 3 regexes: `\.viseme-mouth-container \{[^}]*height:\s*245px;` (`L2528–2530` → **`speechTutorStudioA.css`**), `\.speech-mirror-video-box \{[^}]*height:\s*245px;` (`L2660–2663` → **`speechTutorStudioB.css`**), `#speechVisemeSvg[\s\S]*width:\s*100%;[\s\S]*height:\s*100%;` (`L2653–2658` → **`speechTutorStudioB.css`**) | **BREAKS in Phase 3A (`C5`) & Phase 3D (`C14`).** Selectors span **2 different partials**! Must resolve `@import` chain from `src/ui/styles/index.css` in order. |
| `tests/speechMouthIntegration.test.js` *(moving in Phase 2 `C4`!)* | `L302` | `src/styles/index.css` | 10 substrings (`#speechMouth3dHost`, `.viseme-mouth-container.has-3d-mouth .speech-mouth-svg-fallback`, `#visemeMouthContainer.has-3d-mouth #speechVisemeSvg`, `display: none !important;`, `.speech-mouth-live-badge`, `.speech-mouth-toolbar`, `.mouth-view-pill`, `background: #FFFDF7;`, `background: #0284C7;`, `background: #FFF1F2;`) — all at `L2542–2635` → **`speechTutorStudioA.css`** | **BREAKS in Phase 3A (`C5`) & Phase 3D (`C14`).** Use the same shared `@import` CSS loader helper. |
| `tests/unit/ui-utils/landingMobileUx.test.js` | `L7` | `index.html` | Asserts inline `<style>` tokens (`--safe-top`, `--dock-height`, `html.font-sm`, etc.) inside `index.html`. | **UNAFFECTED** by Phase 3D CSS splits. |
| All other `tests/` & `scripts/` | — | None read `brightTheme.css`, `responsive.css`, or `skeuomorphicDoodleTheme.css` | **0** raw-text tests for the 3 theme CSS files. | Verified clean. |

**Mandatory Helper Design (for `C14`):**
```js
// Resolve @import './...' statements in exact declaration order (fails if any partial is missing)
function readCssWithImports(entryPath) {
  const dir = path.dirname(entryPath);
  const raw = readFileSync(entryPath, 'utf8');
  return raw.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, rel) =>
    readCssWithImports(path.resolve(dir, rel))
  );
}
```
Note: `RESTRUCTURE_PLAN.md` §2.2 (`L187-188`), §3.3 (`L447`), and §4.2 (`L600`) MUST note that `realisticMouthRenderer.test.js` and `speechMouthIntegration.test.js` will already live at their post-`C4` paths (`tests/unit/...` or `tests/integration/...`) by the time Phase 3A/3D executes.

---

## Task 3: Cascade, Specificity, Brace-Depth & Boundary Audit (All 4 CSS Files)

Programmatic brace-depth & comment-state verification across every proposed cut line:

### 3.1 `src/ui/themes/brightTheme.css` (`551` lines, `111` `!important`, `0` `@keyframes`)
- Proposed cut after `L247`: **PASS** (`depth=0, inComment=false`; `L247` blank, `L248` section header).
- Partials: `2` (`247` + `304` lines, max `304 <= 400`).
- `L84–90` (`.blob-1/.blob-2/.blob-3 { animation: none; }`) and `L217` (`stroke: url(#brightGaugeGradient);`) stay intact in `bright/surfacesAndControls.css`.
- All 9 baseline PNGs verified present in `tests/e2e/baselines/desktop-1280x800/` (`blind`, `hearing`, `landing`, `learn`, `observer`, `pov-avatar`, `pov-speak`, `settings`, `speech-tutor`).

### 3.2 `src/ui/themes/responsive.css` (`1,839` lines, `45` `!important`, `2` `:root`) — **FAILS AS WRITTEN**
- **Verified `@media` structure:**
  - `L1–175`: Top-level `:root` z-index tokens & desktop helpers
  - `L180–527`: `@media (max-width: 1024px)`
  - `L532–555`: `@media (max-width: 1024px) and (min-width: 769px)`
  - `L560–1675`: **Single 1,116-line `@media (max-width: 768px) { ... }`**
  - `L1680–1703`: `@media (max-width: 480px)`
  - `L1708–1739`: `@media (max-width: 420px)`
  - `L1745–1764`: `@media (max-width: 380px)`
  - `L1769–1839`: `@media (max-width: 1024px) and (orientation: landscape) and (max-height: 500px)`
- **Exact Defects in Plan (`L420–430`):**
  1. **Syntax Break (`RT-CSS-01`):** Cut after `L959` has **`depth=2`** — `L955–960` is `.mobile-translate-mode-btn.active { ... box-shadow: 0 2px 0 #263D5B; (L959) | } (L960)`. Slicing at `L959` breaks CSS compilation!
  2. **400-Line Ceiling Violation:** Even after shifting `L959 → L960`, adding required `@media (max-width: 768px) {` / `}` wrappers gives `L560–960` + `}` = **402 lines** and `L961–1359` + 2 lines = **401 lines** (both `> 400`).
  3. **Count Contradiction:** Heading says `6 partials`, snippet has `6` `@import`s, footnote says `7 partials`.
- **Verified Clean Replacement (8 Partials, Max 361 Lines, Exact Cascade):**
  1. `responsive/tokensAndDesktopHelpers.css` (`L1–L179`, **179 lines**, depth 0)
  2. `responsive/tabletMax1024.css` (`L180–L531`, **352 lines**, depth 0)
  3. `responsive/tabletOnly769to1024.css` (`L532–L559`, **28 lines**, depth 0)
  4. `responsive/mobileMax768Shell.css` (`L560–L919` + `}`, **361 lines** — Sections 1–4C, cuts cleanly before `/* 5. WORKSPACE 1 */` at `L920`)
  5. `responsive/mobileMax768Translate.css` (`@media (max-width: 768px) {` + `L920–L1231` + `}`, **314 lines** — Section 5, cuts cleanly before `/* 6. WORKSPACE: LEARN & SPEECH TUTOR */` at `L1232`)
  6. `responsive/mobileMax768LearnSpeechAvatar.css` (`@media (max-width: 768px) {` + `L1232–L1495` + `}`, **266 lines** — Sections 6–7, cuts cleanly before `/* 8. WORKSPACE: BLIND */` at `L1496`)
  7. `responsive/mobileMax768BlindHearingSettings.css` (`@media (max-width: 768px) {` + `L1496–L1675`, **181 lines** — Sections 8–10, retains closing `}` at `L1675`)
  8. `responsive/mobileSmallAndLandscape.css` (`L1676–L1839`, **164 lines**, depth 0 — 480px, 420px, 380px, landscape)

### 3.3 `src/ui/styles/index.css` (`3,425` lines, `22` `!important`, `3` `@keyframes`, `1` `@font-face`) — **FAILS AS WRITTEN**
- **Exact Defects in Plan (`L432–446`):**
  1. **Syntax Break (`RT-CSS-02`):** Cut after `L1162` has **`depth=1`** — `L1156–L1165` is `.tutor-tips-box { ... font-weight: 600; (L1162) | line-height: 1.48; (L1163) ... }`. Slicing at `L1162` breaks CSS compilation!
  2. **Count & Max-Line Contradiction:** Heading says `10 partials`, snippet has `10` `@import`s, footnote says `12 partials, every partial <= 370 lines`, while the inline split comments actually produce **`13` partials** with max **`400` lines**.
- **Verified Clean Replacement (13 Partials, Max 392 Lines, All Cuts Depth = 0):**
  - All other 11 cuts (`153, 317, 502, 762, 1420, 1763, 2029, 2278, 2639, 2984, 3140`) are verified `depth=0, inComment=false`.
  - Shift `L1162 → L1154` (clean `depth=0` right before `.tutor-tips-box` at `L1156`):
    - `base/signTutorLayout.css`: `L763–L1154` (**392 lines**)
    - `base/signTutorControls.css`: `L1155–L1420` (**266 lines**)
  - List all **13** `@import './base/*.css';` explicitly in §3.3 (no collapsed inline splits).

### 3.4 `src/ui/themes/skeuomorphicDoodleTheme.css` (`4,336` lines, `1,030` `!important`, `10` `@media`) — **CLEAN CUTS, COUNT TYPO**
- All 15 proposed cuts (`273, 547, 730, 1027, 1351, 1665, 1912, 2119, 2478, 2795, 3036, 3313, 3564, 3899, 4025`) verified **`depth=0, inComment=false`**! Max chunk = **`359` lines** (`<= 400`).
- **Defect (`RT-CSS-03`):** Heading L449 says `13 partials`, snippet shows `14` lines, footnote L467 says `16 partials`. Fix heading and snippet to explicitly list all **16** `@import './doodle/01-..16-*.css';` lines.
- Preserve all `1,030` `!important` rules and exact order across all 16 partials (especially Sections `23A–23H` and the `@media` tail `L4032–4336`).

---

## Task 4: Q4 HTML Sync Design (`app.html` → `sync-spa-html.mjs` → `spa.html`) Cross-Check

### 4.1 Verified Baseline & Touchpoint Matrix
- **Current Parity:** `app.html` and `spa.html` are byte-identical (`143,589` B, SHA-256 `8A3BEC8732E39D64DE60A852E8F6BA8EDD7CCB03D365478E32B16823604EF5F2`, pure LF: `CRLF=0, LF=2219`). `dist/app.html` and `dist/spa.html` are also byte-identical (`143,597` B).

| Touchpoint | Verified Behavior | Impact / Trap Found |
|---|---|---|
| `vite.config.js` (`L33-34`, `L58-62`) | Builds `{ main: 'index.html', app: 'app.html', spa: 'spa.html' }`. **Dev/preview middleware `appRouteRewrite()` rewrites `/spa` → `/app.html`!** | Local `vite dev` & Playwright never load `spa.html` when visiting `/spa`; drift cannot be caught by dev E2E. |
| `firebase.json` (`L10-28`, `L65-67`) | Sets **`"cleanUrls": true`** (`L10`) + rewrites `/spa` → `/app.html`. Keeps `Referrer-Policy: strict-origin-when-cross-origin`. | **CRITICAL:** In Firebase Hosting, static files (`dist/spa.html` matched via `cleanUrls: true`) **take precedence over rewrites**! So production `/spa` & `/spa.html` serve `dist/spa.html`, NOT `dist/app.html`! Makes Q4 parity check mission-critical. |
| `tests/curriculumVideoIntegrity.test.js` (`L279-292`) | Reads `['index.html', 'app.html', 'spa.html']`, checks `meta[name="referrer"]` + 2 `YoutubeIframe` tags with `referrerpolicy` in `app.html` & `spa.html`. | **COMPATIBLE** — byte-exact sync guarantees both files always pass together. |
| `scripts/run-devtools-audit.mjs` (`L15, 95, 102, 194`) | Reads `spa.html`, `app.html` (checks no forced redirect) and checks `dist/index.html` + `dist/spa.html` exist. | **CROSS-PHASE TRAP:** `CLEANUP_INVENTORY.md:285` moves this file to `scripts/ops/`, breaking `L15: ROOT_DIR = path.resolve(__dirname, '..')` unless updated to `'../..'`. |
| `scripts/release-components.json` (`L10, 20`) & `verify-release-packages.mjs` (`L44-46`) | Packages `"scripts"` (includes `scripts/build/sync-spa-html.mjs`), `"app.html"`, `"spa.html"`, `"index.html"`, `"landing.html"`. Verify script extracts zip and runs `npm run build` + `vitest run`. | **COMPATIBLE** — both `prebuild --check` and `htmlParity.test.js` will execute cleanly inside release verification. |

### 4.2 Required Amendments to Phase 3E (Q4)
1. **Reorder `C16-html-parity-q4` BEFORE Phase 3A (`C5`):** Install `scripts/build/sync-spa-html.mjs`, `package.json` hooks, and `tests/unit/ui-utils/htmlParity.test.js` immediately after Phase 2 `C3` creates `scripts/build/`. That eliminates the 11-commit manual drift window when `C5` edits `app.html:32` (`/src/styles/index.css` → `/src/ui/styles/index.css`).
2. **Fix `prebuild` Script Path Conflict (`L498` vs `CLEANUP_INVENTORY.md:261`):** Phase 2 `C3` plans moving `scripts/copy-wasm.mjs` → `scripts/build/copy-wasm.mjs`. Update §3.4 `L498` so `prebuild` uses the exact post-`C3` path (`node scripts/build/sync-spa-html.mjs --check && node scripts/build/copy-wasm.mjs` — or keep a root shim at `scripts/copy-wasm.mjs`).
3. **Banner Placement & Byte Parity:** Place `<!-- Canonical SPA source: edit app.html only; run npm run sync:html to mirror spa.html -->` strictly on **Line 2** (AFTER `<!DOCTYPE html>` on Line 1 to prevent HTML Quirks Mode) and sync identically to `spa.html` so `Buffer.compare === 0` holds.
4. **Windows CRLF-vs-LF Guard in `sync-spa-html.mjs`:** Because `app.html` and `spa.html` are pure LF (`CRLF=0`), `sync-spa-html.mjs --check` should detect when `Buffer.compare !== 0` is caused solely by CRLF/LF mismatch and print an explicit remediation message (`Line-ending drift detected; run npm run sync:html`), while `--write` copies raw bytes via `fs.copyFileSync('app.html', 'spa.html')`.
5. **CI Fast-Fail:** In `.github/workflows/ci.yml` (after fixing Line 1 in Phase 1), add `npm run check:html` to the `typecheck` job so HTML drift fails in ~1s (in addition to `htmlParity.test.js` in `unit` and `prebuild` in `e2e-prod`/`deploy`).
