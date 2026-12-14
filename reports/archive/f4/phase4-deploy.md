# Phase 4 - Deploy Firebase Hosting (2026-11-11)

## Deploy
- Lenh: firebase deploy --only hosting --project suachuadanhda-khkt-3e888
- Ket qua: hosting[suachuadanhda-bnh] found 40 files in dist, file upload complete, version finalized, release complete, Deploy complete.
- Hosting URL: https://suachuadanhda-bnh.web.app
- Project Console: https://console.firebase.google.com/project/suachuadanhda-khkt-3e888/overview
- Cau hinh: firebase.json site suachuadanhda-bnh, public dist, rewrites /app/** -> /app.html, /spa/** -> /spa.html, firebase CLI 15.6.0.
- Canh bao DEP0040 punycode la deprecation cua firebase-tools, khong phai loi deploy.

## Hoi quy truoc deploy
- Vitest 65 files, 503/503 PASS (29.62s). npm run build PASS 149 modules (13.56s).
- E6 sau sua: 32/32 PNG, console 52 loi deu la camera NotSupportedError o headless, toast @1280 y=72 bottom=128, overlay khung video hien 'Khong truy cap duoc camera'.

## Kiem chung live - GREEN (2026-11-11)
- GET / : HTTP/1.1 200 OK, Content-Length 75525, Content-Type text/html; charset=utf-8, Cross-Origin-Opener-Policy same-origin-allow-popups, Last-Modified Wed, 11 Nov 2026 11:33:16 GMT, Date 11:33:57 GMT. Noi dung that: 'SignCam Hat — He Sinh Thai Tro Ly AI Da Giac Quan KHKT', 'Mu Thong Minh AI SignCam Hat', 5 module VSL / Radar NoIR / Luyen Am / Robot 3D / Mu ESP32, 'Vao Studio Ngay'.
- GET /app/hoc-ky-hieu : 200, 107732 bytes, tra ve app.html that, khong phai 404. Noi dung: workspace Hoc Ky Hieu AI, 'Video Bai Giang Thuc Te', placeholder trung thuc 'Chua co video bai giang cho bai nay. Bam nut Sua link de them link YouTube con hoat dong.', 'Thuc Hanh Camera & Cham Diem AI', quiz VSL, DSP Tro Thinh, Cai Dat Chung.
- HEAD /app/dich-pov : HTTP/1.1 200 OK, Content-Length 107732, rewrite /app/** -> /app.html dung.
- Luu y: Cache-Control live la max-age=3600, khac no-cache/no-store/must-revalidate ghi trong firebase.json cho **/*.html. Can theo doi, khong anh huong noi dung hien tai. Exit code 1 cua curl.exe trong PowerShell chi do progress output bi hieu la NativeCommandError, khong phai loi HTTP - header 200 da ve day du.

## Chua dat / gioi han cong khai
- Nhan dien cu chi chua do tren nguoi that, detector chua do camera that, tai nghe Bluetooth chua test thiet bi that, video bai giang that chua gan, Android/Capacitor/ESP32/BLE that chua lam.
- FPS header Learn 4 va Blind 6 o anh E6 van la bang chung lag that, chua sua het bottleneck.

## Buoc tiep
- Gui link https://suachuadanhda-bnh.web.app cho ban duyet kem checklist Phase 4. Duyet xong moi Capacitor/Android + test may that.
