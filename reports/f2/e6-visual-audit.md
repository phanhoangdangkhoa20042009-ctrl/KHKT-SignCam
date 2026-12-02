# E6 - Audit bang mat 8 mode x 4 viewport (2026-11-11)

- Test: tests/e2e/e6-visual-audit.spec.ts, 1 passed (3.1m).
- Anh: 32/32 PNG trong test-results/e6 (8 route x 360/768/1280/1440).
- Console error: 52, nhin qua deu la 'Khong the truy cap camera: NotSupportedError: Not supported' o headless, dang nhom rieng de chac khong lan SignNetInference / Infrared / Fallback / Mock.
- Console error da nhom: 52 loi, tat ca la 'Khong the truy cap camera: NotSupportedError'. Phan bo: dich-pov 8, robot-avatar 8, quan-sat-doi-dien 8, hoc-ky-hieu 8, dan-duong-khiem-thi 8, cai-dat 4, tro-thinh 4, luyen-phat-am 4. 0 hit SignNetInference / Infrared / Fallback / Mock / getAllSamples / TypeError.
- Da soi 6/32 anh:
  * robot-avatar-1280: than robot trang, KHONG con tam den che than sau fix f8fafc. Tru nguc ceramic trang hoa voi 2 tam nguc, dau/tay ro tren nen gradient toi cua canvas. Khong tran ngang.
  * robot-avatar-360: mobile sidebar an, canvas vua chieu rong, robot thu nho o giua, khong thay tran ngang.
  * dich-pov-1280: khung video den do headless khong camera, toast loi camera o duoi che mot phan thanh dieu khien - ghi nhan xem lai vi tri toast.
  * hoc-ky-hieu-1280: robot tutor than trang, khung video den voi placeholder trung thuc 'Chua co video bai giang cho bai nay', khong co embed YouTube chet. Chip Bai 1-4 va huong dan 3 buoc hien thi du.
  * dan-duong-khiem-thi-1280: radar den, badge MO PHONG, canh bao 'MO PHONG - CHUA CO DU LIEU THAT', safety UNKNOWN, khong hien AN TOAN gia. Nut SOS va chuyen che do nhin ro.
  * luyen-phat-am-1280: 5 the category mau hien thi du, danh sach bai [A]... hien thi, khung video den voi placeholder. Header FPS 0 o headless.
- Da soi them 6 anh (tong 12/32):
  * quan-sat-doi-dien-1280: khung den headless, panel DANG DICH TRUC TIEP, 'Dang nap bo tang toc WebGL/SIMD (Local WASM)...', cau mau voi tin cay 92%. Robot VSL nho goc phai duoi than trang, khong tam den. Toast camera che mot phan bang TRANG THAI / DO TRE o day.
  * tro-thinh-1280: DSP SAN SANG, Master Gain 2.0x, Noise Gate + High-Pass HOAT DONG. Toast camera van hien va che phan Mach Ket Noi Tai Nghe - mode tro thinh khong can camera nhung van bao loi camera.
  * cai-dat-1280: Module 01 co chu 14/16/18/20px, Module 02 theme Doodle/Chalkboard du, khong tran. Toast camera che Module 03 Ngon Ngu - settings cung khong can camera.
  * dich-pov-360, hoc-ky-hieu-360, luyen-phat-am-360: LOI UX NGHIEM TRONG - toast camera o viewport 360 bien thanh khoi tron den lon giua man hinh, che bang trang thai va noi dung chinh. Desktop la pill dai o day, mobile la khoi tron. Bottom nav 5 muc van du, khong tran ngang ngoai toast.
- KET LUAN TAM E6: robot het tam den o ca desktop va mobile, placeholder video trung thuc, badge MO PHONG/UNKNOWN dung. Van de lon nhat: toast camera hien ca o mode khong can camera (tro-thinh, cai-dat) va vo layout thanh khoi tron o 360px. Can sua CSS responsive toast (max-width, border-radius, vi tri) va chi hien loi camera o mode dung camera, truoc Phase 3.
- Da soi them 6 anh (tong 18/32):
  * dan-duong-khiem-thi-360: radar + badge MO PHONG dung, toast tron den lon giua man hinh che bang trang thai va nut chuyen che do. Bottom nav du 5 muc.
  * quan-sat-doi-dien-360: tuong tu, toast tron den che phan duoi va bang TRANG THAI AI.
  * tro-thinh-360: DSP/gain thay o phan tren, toast tron den che Mach Ket Noi Tai Nghe o duoi - mode khong can camera van bi che.
  * cai-dat-360: Module 01/02 thay, toast tron den che Module 03 Ngon Ngu.
  * robot-avatar-768: than robot trang, khong tam den, canvas vua tablet, toast ve dang pill dai o day, khong con khoi tron - loi vo layout chi nang o 360px.
  * dan-duong-khiem-thi-768: radar + canh bao MO PHONG / UNKNOWN du o tablet, toast pill o day, it che hon 360px nhung van hien.
- KET LUAN TAM CAP NHAT: loi toast camera o 360px la he thong tren ca 4 mode vua soi, khong phai ca biet. Can tim goc CSS toast + noi goi loi camera o mode khong can camera truoc Phase 3.
- Da soi them 6 anh (tong 24/32):
  * dich-pov-768: khung den headless, tu dien du, toast ve dang pill dai o day, khong con khoi tron nhu 360px.
  * robot-avatar-1440: than robot trang, khong tam den sau fix f8fafc, canvas hero vua desktop lon.
  * quan-sat-doi-dien-768: khung den headless, panel DANG DICH TRUC TIEP doc duoc, toast pill o day it che hon 360px.
  * hoc-ky-hieu-768: robot tutor than trang, chip bai + huong dan 3 buoc du o tablet, placeholder trung thuc, khong embed chet.
  * luyen-phat-am-768: 5 the category + danh sach bai du, khong tran ngang ngoai toast.
  * tro-thinh-768: DSP SAN SANG + gain hien thi, toast camera van hien du mode khong can camera.
- Goc toast da lo mot nua: src/main.js:304-306 catch khoi dong camera goi showToast loi camera 6000ms vo dieu kien ngay khi app khoi tao, khong kiem tra mode. CSS #appToastText o src/styles/index.css:951, dang doc khoi .app-toast de chot vi sao 360px vo thanh khoi tron.
- Da soi du 32/32 anh (them 8 anh cuoi):
  * cai-dat-768/1440: Module 01/02 du, khong tran; toast o 768/1440 ve dang pill dai o day, khong con khoi tron, nhung van che Module 03 o 768.
  * dich-pov-1440: khung den headless, tu dien 121 cau du, toast pill o day.
  * hoc-ky-hieu-1440: robot tutor than trang, chip Bai 1-4 + huong dan 3 buoc du, placeholder trung thuc, khong embed chet.
  * luyen-phat-am-1440: 5 the category + danh sach bai du, khung video den placeholder.
  * dan-duong-khiem-thi-1440: radar den, badge MO PHONG, canh bao MO PHONG - CHUA CO DU LIEU THAT, safety UNKNOWN, khong hien AN TOAN gia.
  * tro-thinh-1440: DSP SAN SANG, Gain 2.0x, Noise Gate + High-Pass HOAT DONG, nhung toast loi camera van hien du mode khong can camera.
  * quan-sat-doi-dien-1440: panel DANG DICH TRUC TIEP, cau mau tin cay 92%, robot VSL nho than trang, khong tam den.
- KET LUAN E6: robot het tam den o ca 360/768/1280/1440, placeholder video trung thuc, badge MO PHONG/UNKNOWN dung, khong tran ngang ngoai toast. Loi lon nhat: toast camera.
- GOC TOAST: (1) CSS src/styles/index.css:923-944 .app-toast border-radius var(--radius-pill)=9999px, max-width min(92vw,560px); o 360px text dai wrap 5-6 dong, cao ~180-220px, bien thanh khoi tron che giua man hinh. (2) Logic src/main.js:300-307 showToast loi camera vo dieu kien trong init(), truoc khi router chay o :313-317, nen HEARING/SETTINGS van bi toast du khong can camera.
- Buoc tiep: tao failing test tests/e2e/e6-toast-360.spec.ts, chay de xac nhan RED, roi sua CSS mobile + gate toast theo mode can camera, chay lai E6 + Vitest/build.
