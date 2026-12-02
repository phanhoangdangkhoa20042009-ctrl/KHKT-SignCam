# Workflow: verify-and-release

## Muc dich
Kiem chung toan dien truoc ban giao: test, build va so lieu phai lay tu output that cua lan chay nay, doi chieu voi BASELINE_STAGE0.md.

## Dau vao bat buoc
- Danh sach file/thay doi can kiem chung
- BASELINE_STAGE0.md (moc: Vitest 423 tests / 59 files, pytest 45 passed, build Vite 5.4.21, main bundle 1600580 byte)
- GEMINI.md muc 5: Giao thuc bao cao tien trinh

## Cac buoc
1. Chay npm test, ghi Test Files / Tests passed va Duration nguyen van tu output.
2. Chay python -m pytest src/khkt_signcam/ -q, ghi so passed va so warnings.
3. Chay npm run build, ghi ket qua build, so modules transformed va kich thuoc dist/assets.
4. So sanh tung so lieu voi BASELINE_STAGE0.md: tang/giam bao nhieu, co vuot nguong canh bao chunk > 500 kB khong.
5. Quet TODO/stub trong pham vi thay doi bang grep_search.
6. Chi khi ca 3 lenh tren deu PASS moi duoc bao ban giao. Cap nhat so lieu trong GEMINI.md / ANCHOR.md chi bang so do cua lan chay nay.

## Dieu kien dung
- Bat ky lenh nao fail: dung ban giao, bao ro lenh fail, output loi va buoc tiep theo. Khong ha tieu chuan, khong bo qua.
- Khong chay duoc lenh vi moi truong: bao ro ly do, trang thai ghi la CHUA KIEM CHUNG, khong ghi PASS.

## Cam
- Khong tu deploy trong workflow nay. Deploy chi khi nguoi dung ra lenh rieng.
- Khong sua so lieu tai lieu theo uoc luong hoac tu lan chay cu.

## Dau ra bat buoc
- Bang doi chieu baseline vs lan chay nay
- Output that cua 3 lenh kiem chung
- Ket luan PASS / FAIL / CHUA KIEM CHUNG va viec con lai
