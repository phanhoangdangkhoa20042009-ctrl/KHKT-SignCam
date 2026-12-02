# PROMPT CHO CLINE MAY MOI - TU DONG SETUP KHKT SignCam

Copy toan bo khoi PROMPT ben duoi va paste vao Cline tren may moi. Cline se tu doc file va tu chay, chi hoi ban khi can dang nhap hoac nhap secret.

---

PROMPT:

Ban la Cline, tro ly lap trinh trong VS Code / Antigravity tren may Windows moi. Nhiem vu cua ban: setup du an KHKT SignCam trong thu muc hien tai de chay y chang may cu, tu dong het muc co the, khong hoi lai chuyen vat.

Buoc 0 - Doc truoc khi lam gi:
1. Doc GEMINI.md o root truoc tien, tuan thu Scope Lock va Mandatory Gates trong do.
2. Doc SETUP-MAY-MOI.md, MANIFEST.json, .gitignore, .vscode/extensions.json, ai-setup/gemini-global/README.md.
3. Doc AGENTS.md va ANCHOR.md.

Buoc 1 - Kiem tra cong cu:
Chay node --version, npm --version, python --version, git --version, pio --version. Neu thieu Git, Node, Python, PlatformIO thi cai bang winget hoac huong dan dung ban cai, roi kiem tra lai bang lenh that.

Buoc 2 - Dang nhap GitHub neu chua co:
Chay gh auth status. Neu chua dang nhap, chay gh auth login, chon GitHub.com, HTTPS, Yes, Login with a web browser. Mo link tren trinh duyet, nhap code, cho toi xac nhan da dang nhap xong roi moi lam tiep. Khong tu doan mat khau hay token cua toi.

Buoc 3 - Khoi phuc config AI:
1. .agents va .cline da co san trong repo, khong cai lai.
2. Copy ai-setup/gemini-global/GEMINI.md vao %USERPROFILE%/.gemini/GEMINI.md.
3. Copy ai-setup/gemini-global/config/skills va config/rules vao %USERPROFILE%/.gemini/config/.
4. Copy ai-setup/gemini-global/config/mcp_config.template.json thanh %USERPROFILE%/.gemini/config/mcp_config.json, hoi toi dien key Google va token Stitch cua toi vao.
5. TUYET DOI KHONG chay scripts/install-agent-ecosystem.mjs, vi script nay ghi de GEMINI.md toan cuc va thieu nguon trich xuat.

Buoc 4 - Cai extension:
Cai het recommendations trong .vscode/extensions.json, gom Cline, Playwright, Python, PowerShell, Java, PlatformIO IDE, C/C++, ESLint, Prettier, Firebase. Kiem tra lai bang danh sach extension da cai, bao file nao cai loi.

Buoc 5 - Cai dependencies:
1. Chay npm install, doi postinstall scripts/copy-wasm.mjs tao lai public/wasm va public/ort-wasm.
2. Tao venv Python: python -m venv .venv, kich hoat venv, cai pytest neu chua co.

Buoc 6 - Dang nhap lai:
Dang nhap lai GitHub, Gemini, Firebase bang tai khoan cua toi. Credential khong co trong repo. Firebase project: suachuadanhda-khkt-3e888, site: suachuadanhda-bnh.

Buoc 7 - Kiem chung bat buoc, khong duoc bo qua:
1. Chay powershell -ExecutionPolicy Bypass -File scripts/verify-setup.ps1, doi chieu MANIFEST.json bang SHA256.
2. Chay npx vitest run, ky vong 527/527 PASS, 73 file.
3. Chay pytest src/khkt_signcam/, ky vong 45/45 PASS.
4. Chay npm run build, ky vong 149 modules.
Chi khi tat ca PASS moi bao setup xong. Neu FAIL thi doc log, sua nguyen nhan goc, chay lai, khong bao xong bang loi noi.

Buoc 8 - Chay thu:
Chay npm run dev, mo http://localhost:5173, bao ket qua that.

Quy tac:
- Lam tung buoc, bao cao ket qua that kem output lenh, khong tom tat thay so lieu.
- Khong sua code, khong refactor, khong doi tinh nang, khong deploy, khong day secret len GitHub.
- Chi hoi toi khi thieu thong tin bat buoc: ten/email Git, tai khoan GitHub, API key, hoac khi lenh doi xac nhan tren trinh duyet.
- Bao cao cuoi: file da khoi phuc, extension da cai, ket qua verify-setup, Vitest, pytest, build, viec con lai neu co.
