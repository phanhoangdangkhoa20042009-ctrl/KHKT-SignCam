# SETUP MAY MOI - KHKT SignCam

Doc nay danh cho Cline tren may moi. Doc GEMINI.md o root truoc, roi lam theo tung buoc. Chi bao xong khi verify-setup PASS, Vitest 527/527 va pytest 45/45.

## 1. Yeu cau may moi
- Windows, Git 2.56.0, GitHub CLI 2.104.0
- Node v24.13.1, npm 11.8.0
- Python 3.11.9, PlatformIO Core 6.2.0
- Antigravity hoac VS Code, tai khoan GitHub co quyen vao repo private KHKT-SignCam

## 2. Clone repo
- git clone repo private KHKT-SignCam
- Mo thu muc project trong Antigravity
- Doc GEMINI.md, AGENTS.md, ANCHOR.md

## 3. Khoi phuc config AI
- .agents va .cline da co san trong repo, khong can cai lai.
- Copy ai-setup/gemini-global/GEMINI.md vao C:/Users/<ten-user>/.gemini/GEMINI.md
- Copy ai-setup/gemini-global/config/skills va config/rules vao C:/Users/<ten-user>/.gemini/config/
- Copy ai-setup/gemini-global/config/mcp_config.template.json thanh C:/Users/<ten-user>/.gemini/config/mcp_config.json, dien key cua ban vao cho <YOUR_GOOGLE_API_KEY> va <YOUR_STITCH_TOKEN>
- KHONG chay scripts/install-agent-ecosystem.mjs, vi script nay ghi de GEMINI.md toan cuc va thieu nguon trich xuat.

## 4. Cai extension
- Mo project, chap nhan recommendations trong .vscode/extensions.json
- Danh sach chuan tu profile .antigravity-ide: saoudrizwan.claude-dev, ms-playwright.playwright, ms-python.python, ms-python.debugpy, ms-python.vscode-python-envs, ms-vscode.powershell, redhat.java, vscjava.vscode-java-pack, platformio.platformio-ide, ms-vscode.cpptools, dbaeumer.vscode-eslint, esbenp.prettier-vscode, firebase.firebase-vscode
- Neu Antigravity khong tu cai, chay lenh cai tung extension theo id tren.

## 5. Cai dependencies
- npm install
- Lenh nay chay postinstall scripts/copy-wasm.mjs, tao lai public/wasm va public/ort-wasm
- python -m venv .venv
- Kich hoat venv, cai pytest neu chua co

## 6. Dang nhap lai
- GitHub, Gemini, Firebase: credential khong co trong repo, dang nhap lai bang tai khoan cua ban
- Firebase project: suachuadanhda-khkt-3e888, site: suachuadanhda-bnh

## 7. Kiem chung bat buoc
- powershell -ExecutionPolicy Bypass -File scripts/verify-setup.ps1
- npx vitest run, ky vong 527/527 PASS, 73 file
- pytest src/khkt_signcam/, ky vong 45/45 PASS
- npm run build, ky vong 149 modules
- Chi khi tat ca PASS moi bao setup xong, neu FAIL thi doc log, sua nguyen nhan goc, khong bo qua.

## 8. Chay dev
- npm run dev
- Mo http://localhost:5173
- Vite host 0.0.0.0 port 5173

## 9. Ghi chu
- data: 448 file, 231.3 MB, gom raw 10.26 MB va processed 221.03 MB
- firmware: firmware/platformio.ini, env esp32s3_cam, board lolin_s3, platform espressif32
- public/models va data/processed da co trong repo, khong can tai lai tu nguon ngoai
- File bi loai khoi repo vi tai tao duoc hoac secret: node_modules, dist, .venv, backup, TeamViewer_Setup_x64.exe, flash_download_tool.zip, oauth_creds.json, google_accounts.json
