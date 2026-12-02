# Snapshot config toan cuc Gemini

Thu muc nay la ban snapshot config toan cuc de khoi phuc tren may moi, khong chua secret.

## Co trong snapshot
- GEMINI.md toan cuc
- config/skills: 279 skills
- config/rules: 10 rules
- config/mcp_config.template.json: ban mau, dien key cua ban vao

## Khong co trong snapshot, may moi dang nhap lai
- oauth_creds.json, google_accounts.json, installation_id
- secrets.json trong .cline/data
- API key Google va token Stitch trong mcp_config.json goc

## Khoi phuc tren may moi
1. Copy GEMINI.md vao %USERPROFILE%\.gemini\GEMINI.md
2. Copy config/skills va config/rules vao %USERPROFILE%\.gemini\config\
3. Copy mcp_config.template.json thanh %USERPROFILE%\.gemini\config\mcp_config.json, thay <YOUR_GOOGLE_API_KEY> va <YOUR_STITCH_TOKEN> bang key cua ban
4. Khong chay lai scripts/install-agent-ecosystem.mjs, vi script nay ghi de GEMINI.md toan cuc va thieu nguon trich xuat.
