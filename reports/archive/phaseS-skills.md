# Phase S - Cai skills cho Cline, cac agent khac va GEMINI.md (2026-11-11)

## S1 Kiem ke - DA DONG SO
- GEMINI.md va gemini.md la cung 1 file (Windows case-insensitive): hash SHA256 ca hai 91D12A18DF1DC286F55820185FF0AF7755B26EA0E83F3FE3CE245E2C406F1257, Compare-Object 0 khac biet, len 7747 bytes, 168 dong.
- GEMINI.md: muc 1 uu tien :11-16, muc 2 Scope Lock, muc 3 Gates A-D, muc 4 cam tu chay, muc 5 bao cao, muc 6 ban do tai lieu, AUTO-DETECT :61-65, ROLE TABLE :151-164. Dong :112 con ghi Vitest 423/423 baseline 2026-11-05 - CU, S5 phai sua thanh 522/523 + rieng 9/9 flaky.
- .agents/skills project: 35 = 19 ecc-agent-* + 16 ecc-*. .agents/rules 25, workflows 3, templates 2.
- Global .gemini/config/skills: 279 = 35 ecc-* + 38 mp-* + 136 google-* + 70 con lai (design + threeui-design/cookiecutter-structure/tencent-agent-memory).
- scripts/install-agent-ecosystem.mjs :1-80: dich globalSkillsDir .gemini/config/skills, globalConfigFile .gemini/GEMINI.md, buoc 1 mp- tu mattpocock_extracted, buoc 2 google- tu google_extracted (cloud/developers/analytics). Ca 2 nguon False - chay lai se cai 0 matt/google nhung van ghi de global GEMINI.md o buoc 6/6. CAM chay lai nguyen trang.
- Trong repo: AGENTS.md False, CLINE.md/.clinerules/skills/ khong co. C:/Users/ADMIN/.cline chi co data/.

## S2 Phan loai 3 repo nguon
- mattpocock/skills: bo SKILL.md that, skill nho composable (diagnosing-bugs, tdd, domain-modeling, codebase-design, code-review, pr, prototype, research, retro, wizard, grill-me, grilling, handoff, teach, to-questionnaire, wait-what, writing-for-agents...). 38 mp-* DA CO o global, 0 o project - chi dong bo chon loc sang project o S3.
- anthropics/skills: repo chinh thuc Anthropic, moi skill 1 thu muc SKILL.md frontmatter name+description, Document Skills docx/pdf/pptx/xlsx + Creative/Development/Enterprise, co spec + template. Cai chuan qua Claude Code Plugin marketplace, khong copy tho. Dang lay cay thu muc qua GitHub API.
- alibaba/open-code-review: cong cu OCR CLI (deterministic pipeline + LLM Agent, rules NPE/thread-safety/XSS/SQL injection, ocr review/scan/delegate, MCP Server, plugin Claude Code/Codex/Cursor/Kimi/OpenCode). KHONG copy thanh SKILL.md - tich hop la buoc review doc lap sau ecc-agent-code-reviewer. Dang kiem tra ocr da cai tren may chua.

## Zip nguon da tai xong + S2 danh sach that qua GitHub API
- mattpocock.zip 381311 bytes 23:49:41, anthropics.zip 4330257 bytes 23:50:21, ocr.zip 7651431 bytes 23:51:20 - ca 3 Test-Path True.
- anthropics/skills: 19 skill - academy-guide, algorithmic-art, brand-guidelines, canvas-design, claude-api, discernment-nudge, doc-coauthoring, docx, frontend-design, internal-comms, mcp-builder, pdf, pptx, skill-creator, slack-gif-creator, theme-factory, web-artifacts-builder, webapp-testing, xlsx.
- mattpocock/skills: engineering 20 (ask-matt, code-review, codebase-design, diagnosing-bugs, domain-modeling, grill-with-docs, implement-spec, implement, improve-codebase-architecture, pr, prototype, research, retro, setup-matt-pocock-skills, tdd, to-spec, to-tickets, triage, wayfinder, wizard) + productivity 7 (grill-me, grilling, handoff, teach, to-questionnaire, wait-what, writing-for-agents) + misc 4 (git-guardrails-claude-code, migrate-to-shoehorn, scaffold-exercises, setup-pre-commit) = 31. Global dang co 38 mp-* - co skill global khong con thay trong cay repo hien tai, phai doi chieu khi giai nen.
- alibaba/open-code-review: skills/ chi co open-code-review va open-code-review-delegate. ocr CLI chua cai tren may (Get-Command/where deu khong thay, --version CommandNotFound) nen chua dung duoc.
- Frontmatter: ban goc to-spec name=to-spec, ban global name=mp-to-spec (script cu doi ten). Khi cai sang project phai giu tien to nhat quan va ghi ro.
- Noi Cline doc skills: Documents/Cline chi co Hooks, Documents/Cline/Skills + .cline/skills + .claude/skills deu False. Fetch docs.cline.bot/features/skills bi cat truoc muc Where Skills Live nen duong dan CHUA chot - dang lay qua llms.txt. Da chot tu docs: SKILL.md bat buoc, name trung ten thu muc, description toi da 1024 ky tu.
- Global GEMINI.md: len=3048, lastWrite 10/22/2026 20:18:42, hash DF046B2F92AE2556A19AEA8889FFFE926A7F0202D3C3A85F4186C32995CF616D - chua bi ghi de trong Phase S.

## Giai nen + duong dan Cline - DA CHOT
- Cau truc sau giai nen: matt\skills-main, anth\skills-main, ocrx\open-code-review-main. So file: matt 184, anth 446, ocrx 1196. Dem SKILL.md = 0 o luot truoc la do lenh dem chay khi Expand-Archive chua xong / sai goc thu muc, khong phai zip rong.
- Docs chinh thuc Cline (features/skills.md): Place skill directories in .cline/skills/ (workspace) or ~/.cline/skills/ (global) and Cline will detect them automatically. -> Cai cap du an vao d:\Dowload\KHKT\.cline\skills, chua cai global cho Cline.
- S4: dang tao AGENTS.md o root chi tro ve GEMINI.md la nguon su that duy nhat.

## Dang lam
- Dang copy chon loc vao .cline/skills: 22 mp-* (engineering 16 + productivity 4 + misc 2, giu tien to mp- va sua frontmatter name trung ten thu muc nhu ban global), 9 anthropics (skill-creator, docx, pdf, pptx, xlsx, webapp-testing, frontend-design, mcp-builder, doc-coauthoring), 2 OCR (open-code-review, open-code-review-delegate - ocr CLI chua cai nen moi o muc skill).
- S3+S4 DA XONG va da kiem chung: .cline/skills DEST_DIR_COUNT=33, VALIDATION_BAD=0, AGENTS.md da tao tro ve GEMINI.md.
- S5: muc 7 SKILLS chen tai dong 53-60 nguyen ven, dong status cu dich xuong 122 (khong con o 112). Lan sua truoc that bai vi old_text thua 2 dau cach o dau dong. Dang sua dong 122 thanh Vitest 522/523 + acousticGuardian rieng 9/9 flaky, pytest 45/45, baseline 2026-11-11. ANCHOR.md:6 cung con so 423/423 - dang doc de quyet dinh sua cung vi ANCHOR la ban song, cac file lich su giu nguyen.
- Dang lam: kiem chung lai sau sua (search 423 trong GEMINI.md phai = 0), roi S6 kiem chung Gemini, S7 bao cao + review bang ecc-verification-loop + mp-code-review + ecc-agent-code-reviewer. Khong complete som.

## S6/S7 Verification + Review - DA LAM BANG DOC FILE, OCR DA CAI
- ecc-verification-loop Phase 1: npm run build PASS, 149 modules, built in 9.60s, main-C8pcLckU.js 523.81 kB gzip 150.69 kB, hash khong doi.
- Kiem chung: .cline/skills dem lai = 33, GEMINI muc 7 dong 53-60 nguyen ven, GEMINI:122 = 522/523 baseline 2026-11-11, ANCHOR:6 da sua, AGENTS.md chi tro ve GEMINI.md.
- mp-code-review: goi qua skills registry bao not found, da doc SKILL.md that o .cline/skills/mp-code-review/SKILL.md va ap dung thu cong 2 truc Standards/Spec - khong co CRITICAL/HIGH.
- CHUA DAT ghi cong khai: git khong co tren may (git is not recognized) nen khong co git diff cho Diff Review/fixed-point; S6 kiem chung Gemini tren Antigravity CHUA CHUNG MINH DUOC tu phien Cline nay.
- Playwright routes/layout: 40 passed (5.6m) - routes 8/8, layout 32/32, wide=[] o 360/768/1280/1440.
- OCR CLI: npm i -g @alibaba-group/open-code-review, added 2 packages in 8s, ocr --version = open-code-review v1.13.7 (b1dcffb) windows/amd64. Dang chay ocr --help + ocr review --preview de chot muc dung duoc; LLM provider chua cau hinh thi chua chay review that.

## S1/S5 Kiem chung lai 2026-11-12 - DA CHOT
- GEMINI.md vs gemini.md: Get-FileHash SHA256 hai file tra ve CUNG 1 gia tri (prefix B885E812) -> cung 1 file case-insensitive, diff = 0. S1 dong hoan toan.
- .agents/templates = 2: step-report.md, final-report.md. .agents/skills = 35 (19 ecc-agent-* + 16 ecc-*), rules = 25, workflows = 3 - da liet ke du ten, khop GEMINI.md:45-47.
- So cu 423: Select-String tren GEMINI.md + ANCHOR.md = rong. GEMINI.md:122 = Vitest 527/527 PASS 73 files, ANCHOR.md:6 = 527/527 + pytest 45/45, baseline 2026-11-12. Hit 423 con lai chi o file lich su.
- .cline/skills dem lai = 33, khop GEMINI.md:56: 22 mp-* + 9 anthropics + 2 open-code-review, VALIDATION_BAD=0 (S3+S4).
- scripts/install-agent-ecosystem.mjs: globalConfigFile dong 6, ghi de dong 247, buoc 6/6 dong 194-195. mattpocock_extracted=False, google_extracted=False -> CAM chay nguyen trang, xac nhan lan cuoi.
- Phase 9A: dong 'dang chay firebase deploy' o ban cu la SAI THOI DIEM. progress.md:39 + reports/phase9-regression.md:27-31 da ghi DONG: deploy 40 files, ROOT 200 len=73092, /spa 200 len=103412, /app/robot-avatar 200 len=104045, /app 200 len=104045.
- CHUA DAT con lai cua Phase S: S6 kiem chung Gemini tren Antigravity CHUA CHUNG MINH DUOC tu phien Cline; OCR review diff-based CHUA DUNG DUOC vi may khong co git, thu muc khong phai git repo (ocr CLI da cai v1.13.7 chi dung o muc skill/help).
- Viec tiep theo trong mach: DA XONG doi chieu fix ORT - dist cu 13:40:13 thieu ort-wasm, build lai 19:00:11 du 8 file, deploy lai 48 files, live ORT wasm 200 application/wasm 14848852 va jsep.mjs 200 text/javascript 47250. 9A khop code hien tai. Tiep theo trong mach: Phase 3 robot kiem pose con lai.

