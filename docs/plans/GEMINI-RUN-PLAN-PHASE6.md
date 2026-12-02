# PLAN CHO GEMINI (ANTIGRAVITY) THUC THI — CLINE CHI REVIEW

## 0. Phan vai bat buoc
- Gemini (Antigravity): nguoi thuc thi duy nhat. Tu doc file, sua code, chay lenh, do FPS, chay test, ghi log va bao cao bang so that.
- Cline: chi review. Doc diff, doc log, doi chieu so do voi tieu chi chot, chi ra loi/sai lech/thieu bang chung, yeu cau Gemini sua lai. Cline khong tu sua code, khong tu chay thay phan viec cua Gemini, khong tu chot khi chua du bang chung.
- Chu nhiem: nguoi duyet cuoi o cac Gate danh dau [DUYET].
- Android: de sau. Dot nay KHONG tai Android SDK, KHONG build APK, KHONG cai app test.

## 1. Doc bat buoc truoc khi lam (Scope Lock + Mandatory Gates)
Gemini phai doc theo thu tu, doc xong moi duoc sua bat cu file nao:
1. GEMINI.md o root — tuan thu Scope Lock va Mandatory Gates trong do.
2. .agents/PROJECT_MEMORY.md — dong 21 dang ghi cu: 59 test files / 423 tests.
3. AGENTS.md va ANCHOR.md cua project.
4. Cac file sap sua: src/avatar/threeAvatarRenderer.js, src/ui/themes/brightTheme.css, src/ui/controllers/AvatarHeroController.js, src/ui/controllers/TutorModeController.js.
Bao cao mo dau cua Gemini phai ghi ro: da doc file nao, Scope Lock cam sua nhung gi, baseline hien tai la gi. Thieu buoc nay thi Cline tra lai, khong review tiep.

## 2. Baseline phai dung (khong duoc tu thay so)
- FPS headless (SwiftShader) sau cac sua da co: Avatar 44 FPS, Learn RAF 37 FPS / meter 38 FPS, Speech RAF 42 FPS / meter 44 FPS.
- Da sua va phai giu nguyen: (a) AvatarHeroController va TutorModeController dung lai renderer do main.js tao o _initRenderers, khong new trung tren cung canvas; (b) brightTheme.css dong 87-88: animation cua .blob-1/.blob-2/.blob-3 da dat none vi blur 70px + floatBlobs gay repaint toan viewport (an ambient tung do duoc 42 len 60 FPS); (c) threeAvatarRenderer.js _initThree: antialias=false, setPixelRatio(1) — sua nay KHONG cai thien FPS ro ret, phai ghi nhan nhu vay, khong bao la da toi uu xong.
- Tong DOM: 2.550 node (khong phai 25.500). Vocab grid: 121 card, 1.453 node, nam trong workspaceTranslate da display:none khi o Learn, rect height 0 — da loai khoi dien nghi pham chinh, khong quay lai sua DOM/vocab neu khong co so do moi.
- _curlFinger (threeAvatarRenderer.js:582-587) chi gan rotation.x, khong cap phat object — da loai, khong toi uu o day.
## 3. Luong 1 — Phase 6 FPS (luong chinh, chay mot minh khi do)
Quy tac do: moi lan chi thay 1 bien, do lai ngay, ghi so truoc/sau. Khi dang do FPS thi dung moi lenh nang khac (build, vitest, pytest, cai dat) de khong sai so.

Buoc 1.1 — Do headed tren GPU that (lam truoc moi sua moi):
- Chay: tests/e2e/spike-fps-headed.spec.ts, tests/e2e/fps-meter-learn.spec.ts, tests/e2e/fps-meter-speech-tutor.spec.ts, tests/e2e/fps-meter-avatar.spec.ts.
- Ghi cho tung mode Learn / Speech / Avatar: FPS, p50, p95, avgMs, dieu kien do headed hay headless.
- Muc dich: tach gioi han SwiftShader headless khoi bottleneck that. Khong dung so headless mot minh de chot 60 FPS.
- [GATE A — CLINE REVIEW]: Gemini nop bang so headed. Cline kiem: du 3 mode chua, p95 co ghi khong, co lan so headless vao ket luan khong. Thieu thi tra lai do bo sung.

Buoc 1.2 — A/B vat lieu avatar:
- File duy nhat duoc sua: src/avatar/threeAvatarRenderer.js.
- Thu thay MeshPhysicalMaterial co clearcoat (mat avatar) bang MeshStandardMaterial, giu nguyen mau, hinh dang, pose.
- Do lai Avatar / Learn / Speech ngay sau sua. Neu FPS khong tang ro (duoi 3 FPS) hoac hinh anh vo: hoan lai, ghi ro da thu va loai.
- [GATE B1 — CLINE REVIEW]: Cline xem diff (chi dung doan vat lieu, khong lan sang logic pose), xem so do, quyet dinh giu hay yeu cau hoan lai.

Buoc 1.3 — A/B anh sang:
- Van chi sua threeAvatarRenderer.js. Hien co 4 den: Ambient 1.25, Key Directional 2.3, Fill 1.5, Rim 2.8. Thu giam con 2 den (Ambient + Key), giu nguyen ACESFilmicToneMapping va exposure 1.15 o buoc nay de tach dung hieu ung den.
- Do lai 3 mode. Quy tac giu/hoan lai nhu Buoc 1.2.
- [GATE B2 — CLINE REVIEW]: nhu Gate B1, cong kiem tra avatar con du sang / nhin ro ky hieu tay.

Buoc 1.4 — Neu van chua dat:
- Chay lai tests/e2e/phase6-profile-learn.spec.ts (avatar ON vs OFF) de tach chi phi avatar con lai khoi chi phi trang.
- Chi duoc de xuat huong tiep theo dua tren so profile moi. Cam quay lai sua CSS blob, DOM vocab, hay _curlFinger khi khong co bang chung moi.
- Tieu chi chot Luong 1: Learn, Speech, Avatar deu 60 FPS sustained o headed, p95 duoi 33ms, do lap 2 lan lien tiep on dinh (chenh lech khong qua 3 FPS). Chua dat thi ghi ro CHUA DAT + so that, khong duoc bao xong.

## 4. Luong 2 — Hoi quy + backlog (chay sau cua so do cua Luong 1)
Buoc 2.1 — Hoi quy bat buoc, chay du 4 muc, ghi output that:
1. powershell -ExecutionPolicy Bypass -File scripts/verify-setup.ps1 — doi chieu MANIFEST.json bang SHA256, ghi so file thieu / sai hash.
2. npx vitest run — ky vong 527/527 PASS.
3. pytest src/khkt_signcam/ — ky vong 45/45 PASS.
4. npm run build — ky vong build thanh cong, ghi so modules thuc te.
- FAIL o muc nao: doc log, sua nguyen nhan goc trong pham vi Phase 6, chay lai dung muc do. Khong bo qua, khong bao PASS bang loi noi.
- [GATE C — CLINE REVIEW]: Cline doi chieu 4 output voi ky vong. Thieu log hoac so khong khop thi tra lai.

Buoc 2.2 — Backlog:
- Sua .agents/PROJECT_MEMORY.md dong 21: 423 tests thanh 527 tests, dong thoi kiem tra va cap nhat so test files cho khop thuc te neu da thay doi.
- Ra tests/e2e/phase6-profile-*.spec.ts: liet ke file nao la spec tham do tam, file nao giu lai lam spec do chinh thuc. Chi de xuat xoa, cho duyet moi xoa.
- [DUYET]: Chu nhiem duyet danh sach xoa va noi dung sua PROJECT_MEMORY truoc khi Gemini thuc thi.
## 5. Luong 3 — Ra soat viec con do (chi doc, khong sua code)
Gemini chi doc docs/code trong project bang tim kiem truc tiep trong thu muc project (khong dung tim kiem cua workspace chat vi pham vi sai), va nop 1 bang liet ke:
- Phase 5 (vat the nguoi mu): COCO phu 11/20; 9 vat chua ho tro: keys, wallet, cane, glasses, plate, door, stairs, watch, medicine. Ghi ro vat nao da thay bang camera that, vat nao chua, con thieu do o khoang cach nao trong 0.5 / 1 / 2 / 3m.
- Phase 8 (firmware ESP32): hien USB-only, chua co WiFi AP / WebSocket cong 81 / BLE NUS, pin map con mau thuan, firmware.bin da bien dich 398672 bytes. Liet ke viec con lai, khong sua firmware dot nay.
- Phase 9 (deploy): ghi ro dung 1 viec con lai va dieu kien de chot deploy.
- Android (chuan bi cho lan sau, khong lam): thu muc android/ da co gradlew, capacitor.settings.gradle, app/, MainActivity vn.signcam.app, capacitor.config.json da co. Checklist con thieu: Android SDK, Java, ANDROID_HOME, chap nhan license, npx cap sync, build APK, test may that.
- [GATE D — CLINE REVIEW]: Cline kiem bang liet ke co dan file/dong cu the khong, co viec nao bia them khong.

## 6. Dieu cam tuyet doi cho Gemini
- Khong sua code ngoai pham vi Luong 1 va muc 2.2 da duyet; khong refactor, khong doi tinh nang, khong doi giao dien ngoai A/B vat lieu/den da neu.
- Khong deploy, khong push, khong commit khi chua duoc duyet.
- Khong day hay ghi secret/API key vao bat cu file nao; mcp_config.json chi dung template.
- Khong bao mot Gate la PASS khi chua co log/so do dinh kem.
- Khong chay scripts/install-agent-ecosystem.mjs.

## 7. Dinh dang bao cao Gemini phai nop cho Cline review
Moi Gate nop dung mau: (1) Viec da lam + file da sua kem so dong; (2) Lenh da chay + output/so that (FPS, p50, p95, so test pass/fail); (3) Truoc/sau dat canh nhau; (4) Viec con lai hoac ly do CHUA DAT; (5) De xuat buoc tiep theo, cho review moi lam.
Cline review theo checklist: diff co dung scope khong, so do co log goc khong, ket luan co vuot qua bang chung khong, hoi quy co du 4 muc khong. Dat thi ghi NHAN va cho qua Gate tiep theo; khong dat thi ghi ro diem phai sua va tra lai Gemini, khong tu sua thay.

## 8. Cach giao cho Gemini
Mo Antigravity, dan lenh: doc file docs/plans/GEMINI-RUN-PLAN-PHASE6.md va thuc thi tu Gate A, nop bao cao theo mau muc 7 de Cline review.


