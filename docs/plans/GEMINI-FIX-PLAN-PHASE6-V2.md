# PLAN SUA PHASE 6 V2 — GEMINI THUC THI, CLINE CHI REVIEW

## 0. Ly do co plan sua nay (ket qua review)
- Gate A CHUA LAM: khong co log headed moi sau khi plan V1 duoc ghi luc 23:20; log moi nhat van la phase6-after-aa-fps.txt 22:55. So headed cu: Learn 40 FPS p95 33.05ms, Speech 54 FPS p95 33.04ms.
- Gate B1 CHUA LAM: src/avatar/threeAvatarRenderer.js:111-117 van la MeshPhysicalMaterial clearcoat 1.0 / clearcoatRoughness 0.06 cho ceramicWhiteMat.
- Gate B2 LAM DO, KHONG SO DO: threeAvatarRenderer.js:94-101 da comment Fill va Rim, chi con Ambient + Key, nhung khong co log FPS truoc/sau va khong co anh kiem tra sang; code comment de lai trong production la code chet.
- Gate C CHUA LAM: khong co log verify-setup / vitest / pytest / build sau sua B2.
- Gate D + backlog CHUA LAM: .agents/PROJECT_MEMORY.md:21 van ghi 59 test files / 423 tests, chua len 527; chua co bang Phase 5/8/9.
- Sua antialias=false + pixelRatio=1 chua duoc danh gia lai: headless di ngang hoac giam (Learn meter 47 -> 38, Speech meter 56 -> 44), khong duoc chot bang 1 lan do headless.

## 1. Phan vai va quy tac bat buoc
- Gemini (Antigravity): thuc thi duy nhat — sua code, chay lenh, do FPS, chup anh, chay test, nop bao cao bang so that.
- Cline: chi review diff, log, anh va so do; khong tu sua thay, khong chot khi thieu bang chung.
- Chu nhiem: duyet o cac Gate danh dau [DUYET].
- Android de sau: KHONG tai SDK, KHONG build APK, KHONG cai app test.
- Moi lan chi thay 1 bien, do lai ngay, ghi truoc/sau canh nhau. Khi do FPS thi dung moi lenh nang khac.
- Khong de code comment thay cho cau hinh; khong bao PASS khi thieu log/anh.
- Giu nguyen cac sua da dung: dung lai renderer o AvatarHeroController/TutorModeController; brightTheme.css:87-88 animation blob = none; khong quay lai sua DOM vocab (2.550 node, vocab 121 card da loai) hay _curlFinger (chi gan rotation.x) khi khong co bang chung moi.

## 2. P0 — Do lai baseline headed (bat buoc truoc moi sua moi)
1. Chay rieng, khong chay build/test cung luc: tests/e2e/spike-fps-headed.spec.ts, tests/e2e/fps-meter-learn.spec.ts, tests/e2e/fps-meter-speech-tutor.spec.ts, tests/e2e/fps-meter-avatar.spec.ts.
2. Chay 2 lan lien tiep, ghi bang Learn / Speech / Avatar: FPS, p50, p95, avgMs, dieu kien headed.
3. Chup anh baseline avatar o /app/robot-avatar va Learn o /app/hoc-ky-hieu de doi chieu o P1/P2.
4. [GATE A-FIX — CLINE REVIEW]: du 3 mode, du p95, 2 lan chenh nhau <= 3 FPS moi duoc qua; thieu thi do lai.
## 3. P1 — Lam dung B1 vat lieu, chi sua 1 file
File duy nhat: src/avatar/threeAvatarRenderer.js:111-117
1. Thay ceramicWhiteMat tu MeshPhysicalMaterial { clearcoat: 1.0, clearcoatRoughness: 0.06 } thanh MeshStandardMaterial { color: 0xf8fafc, roughness: 0.18, metalness: 0.08 }, giu nguyen mau/hinh/pose.
2. Khong dung titaniumMat, chromeMat o buoc nay.
3. Do lai headed 3 mode + chup anh so voi baseline P0.
4. Quy tac giu/hoan: tang >= 3 FPS va anh khong vo thi giu, nguoc lai git checkout dung doan do va ghi ro `B1 LOAI`.
5. [GATE B1-FIX]: Cline xem diff chi dung doan vat lieu + bang so + 2 anh.

## 4. P2 — Lam lai B2 anh sang dung cach
1. Xoa toan bo code comment den o dong 94-101 hien tai. Thay bang cau hinh ro rang o dau _initThree: `const LIGHT_MODE = 'perf-2'; // 'full-4' | 'perf-2'`
2. Thu theo thu tu, do sau moi bien, khong bo 2 den cung luc roi ket luan chung:
   - Bien 1: chi bo Rim, giu Ambient + Key + Fill
   - Bien 2: bo Rim + Fill, chi con Ambient + Key
3. Moi bien do headed 3 mode + chup anh, kiem tra tay/ngon con nhin ro khong.
4. [GATE B2-FIX]: giu bien nao tang FPS ro nhat ma anh van dat. Neu ca 2 deu lam toi avatar thi hoan ve 4 den va ghi ro.

## 5. P3 — Danh gia lai antialias / pixelRatio
1. Sau B1+B2, neu Learn/Avatar van < 60 FPS headed, thu ma tran nho, moi lan 1 bien:
   - antialias: false, pixelRatio: 1 (hien tai)
   - antialias: true, pixelRatio: 1
   - antialias: false, pixelRatio: min(dpr, 1.5)
2. Khong ket luan bang 1 lan do headless. Tieu chi chot van nhu plan goc: 60 FPS sustained headed, p95 < 33ms, 2 lan on dinh.
## 6. P4 — Hoi quy bat buoc sau moi sua code
Chay du 4 muc, ghi log that, khong bao PASS bang loi noi:
1. powershell -ExecutionPolicy Bypass -File scripts/verify-setup.ps1 — doi chieu MANIFEST.json bang SHA256, ghi so file thieu / sai hash.
2. npx vitest run — ky vong 527/527 PASS.
3. pytest src/khkt_signcam/ — ky vong 45/45 PASS.
4. npm run build — ghi so modules thuc te.
- FAIL o muc nao: doc log, sua nguyen nhan goc trong pham vi Phase 6, chay lai dung muc do.
- [GATE C-FIX — CLINE REVIEW]: Cline doi chieu 4 output voi ky vong; thieu log hoac so khong khop thi tra lai.

## 7. P5 — Don backlog va Gate D
1. Sua .agents/PROJECT_MEMORY.md:21 tu 423 len 527 tests, kiem tra lai so test files thuc te cho khop.
2. Xoa code chet trong brightTheme.css: animation-delay/duration thua o dong 105-106 va 115-116 cua .blob-2/.blob-3, va @keyframes floatBlobs o 119-123 neu quyet dinh tat animation vinh vien; neu khoi phuc animation thi phai do lai FPS truoc khi quyet dinh.
3. Liet ke tests/e2e/phase6-profile-*.spec.ts: file nao giu lam spec do chinh thuc, file nao de xuat xoa — chi de xuat, cho duyet moi xoa.
4. Nop bang ra soat: Phase 5 COCO 11/20, 9 vat chua co (keys, wallet, cane, glasses, plate, door, stairs, watch, medicine) kem tinh trang camera that va khoang cach con thieu 0.5/1/2/3m; Phase 8 firmware USB-only, chua co WiFi AP / WS 81 / BLE NUS, pin map con mau thuan; Phase 9 dung 1 viec con lai va dieu kien chot deploy. Moi muc phai dan file/dong cu the.
5. [GATE D-FIX + DUYET]: Chu nhiem duyet danh sach xoa va noi dung sua PROJECT_MEMORY truoc khi Gemini thuc thi.

## 8. Dieu cam bo sung cho plan sua nay
- Khong sua B1 va B2 cung luc roi do 1 lan; moi bien phai do rieng.
- Khong de code comment thay cho co cau hinh; cau hinh den phai la bien ro rang nhu LIGHT_MODE.
- Khong bao Gate PASS khi thieu log FPS, thieu anh truoc/sau, hoac thieu 1 trong 4 muc hoi quy.
- Khong sua code ngoai threeAvatarRenderer.js o P1/P2/P3; khong refactor, khong doi logic pose, khong doi tinh nang.
- Khong deploy, khong push, khong commit khi chua duoc duyet; khong ghi secret vao file.
- Android van de sau: KHONG tai SDK, KHONG build APK, KHONG cai app test trong dot nay.

## 9. Dinh dang bao cao va cach giao
Moi Gate nop dung mau: (1) Viec da lam + file da sua kem so dong; (2) Lenh da chay + output/so that (FPS, p50, p95, avgMs, so test pass/fail); (3) Truoc/sau dat canh nhau kem anh o P1/P2; (4) Viec con lai hoac ly do CHUA DAT; (5) De xuat buoc tiep theo, cho review moi lam.
Cline review theo checklist: diff co dung scope khong, so do co log goc khong, anh co doi chieu baseline khong, ket luan co vuot qua bang chung khong. Dat thi ghi NHAN va cho qua Gate tiep theo; khong dat thi ghi ro diem phai sua va tra lai Gemini, khong tu sua thay.
Cach giao: mo Antigravity, dan lenh doc file docs/plans/GEMINI-FIX-PLAN-PHASE6-V2.md va thuc thi tu P0/GATE A-FIX, nop bao cao theo mau tren de Cline review.


