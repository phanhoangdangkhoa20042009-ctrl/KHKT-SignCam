# Milestone M8 Blocker — `StitchMCP` Step-0 Readiness Check

**Status:** `BLOCKED` (`STITCH_TOKEN_UNCONFIGURED`)
**Checked At:** `2026-12-14T05:44Z`
**Milestone:** M8 (`docs/poster/stitch/`) — Step 0 (`StitchMCP.list_projects`)

---

## 1. Live Probe Result (`StitchMCP.list_projects`)

- **Tool called:** `StitchMCP.list_projects` (`Arguments: {}`)
- **Result:** Failed
- **Exact error message:**
  ```text
  Encountered error in tool execution: calling "tools/call": mcp-remote: Incompatible auth server: does not support dynamic client registration
  ```

---

## 2. Configuration Verification

- **Config file location:** `C:\Users\ADMIN\.gemini\config\mcp_config.json` (`mcpServers.StitchMCP`, lines 9–14)
- **Configured command & endpoint:**
  - `command`: `npx`
  - `args`: `["-y", "mcp-remote", "https://stitch.googleapis.com/mcp", "--header", "X-Goog-Api-Key: <YOUR_STITCH_TOKEN>"]`
- **Root cause:**
  - The `X-Goog-Api-Key` header value is still the literal placeholder `<YOUR_STITCH_TOKEN>` (no API key has been configured).
  - When `https://stitch.googleapis.com/mcp` rejects the unconfigured API key header, `mcp-remote` attempts OAuth dynamic client registration against the endpoint and fails with `Incompatible auth server: does not support dynamic client registration`.

---

## 3. Impact & Scope Isolation

- **Blocked:** Milestone M8 Step 0 and all subsequent `StitchMCP` calls (`create_project`, `create_design_system`, `update_design_system`, `generate_screen_from_text`, `generate_variants`, `edit_screens`). No `project_meta.json`, Stitch HTML screens, or variant previews can be generated yet.
- **Unblocked:** Milestones **M1–M7** remain fully unblocked and do not depend on `StitchMCP`.
- **Fallback option for M9:** If `StitchMCP` remains unconfigured, M9 can proceed with direct HTML/CSS print assembly using M1–M7 assets and `SPEC.md` §4 design tokens upon user/orchestrator approval.

---

## 4. Exact User Remediation Steps

1. Open Google Stitch (`https://stitch.withgoogle.com`), sign in with your Google account, and generate/copy your Stitch API key from Settings / API Keys.
2. Open `C:\Users\ADMIN\.gemini\config\mcp_config.json` in a text editor.
3. Locate `mcpServers.StitchMCP.args` (line 12) and replace **only** `<YOUR_STITCH_TOKEN>` with your real API key, keeping the header prefix intact:
   ```json
   "--header", "X-Goog-Api-Key: YOUR_REAL_KEY_HERE"
   ```
   *(Never paste or commit the real API key into repository files.)*
4. Save `C:\Users\ADMIN\.gemini\config\mcp_config.json` and restart the MCP host / reload MCP servers so `StitchMCP` relaunches with the updated header.
5. Re-run `StitchMCP.list_projects` (`{}`) to verify authentication succeeds, then resume Milestone M8 from `create_project` -> `create_design_system` -> `update_design_system` -> `generate_screen_from_text` -> `generate_variants` -> `edit_screens`.
