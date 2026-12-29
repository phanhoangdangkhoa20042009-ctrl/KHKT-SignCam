# Snapshot cấu hình toàn cục Antigravity / Gemini (2026-12-29)

Thư mục này chứa bản sao sạch (không có secret/token) của toàn bộ hệ thống làm việc Antigravity để khôi phục nguyên trạng trên máy mới.

## Có trong snapshot
- `GEMINI.md` toàn cục (bao gồm Gemini Operating Protocol + Proxy Token Limit Mitigation)
- `config/skills`: **281 skills** (bao gồm `prompt-upgrader`, `token-saver`, bộ `ecc-*`, `mp-*`, `google-*`, design skills)
- `config/rules`: **11 rules** (`00-global-discipline.md`, `01-token-saver.md`, 9 `ecc-common-*.md`)
- `config/mcp_config.template.json`: bản mẫu cấu hình MCP (chỉ giữ placeholder key)

## Không có trong snapshot (máy mới tự đăng nhập lại)
- `oauth_creds.json`, `google_accounts.json`, `installation_id`
- `secrets.json` trong `.cline/data`
- API key Google / Stitch thực tế (tự điền lại nếu dùng MCP ngoài)

## Khôi phục trên máy mới (Windows PowerShell)
```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.gemini\config" | Out-Null
Copy-Item "ai-setup\gemini-global\GEMINI.md" "$env:USERPROFILE\.gemini\GEMINI.md" -Force
Copy-Item "ai-setup\gemini-global\config\rules" "$env:USERPROFILE\.gemini\config\" -Recurse -Force
Copy-Item "ai-setup\gemini-global\config\skills" "$env:USERPROFILE\.gemini\config\" -Recurse -Force
if (-not (Test-Path "$env:USERPROFILE\.gemini\config\mcp_config.json")) {
  Copy-Item "ai-setup\gemini-global\config\mcp_config.template.json" "$env:USERPROFILE\.gemini\config\mcp_config.json"
}
```
> Không chạy `scripts/install-agent-ecosystem.mjs` vì script cũ có thể ghi đè `GEMINI.md` toàn cục.
