# Workflow: review-project

## Muc dich
Review du an/module chi doc, khong sua file. Moi phat hien phai co bang chung file:dong hoac output lenh.

## Dau vao bat buoc
- Pham vi review cu the (module/thu muc/file) do nguoi dung chi dinh
- BASELINE_STAGE0.md de doi chieu so lieu test/build
- GEMINI.md muc 1-2: Thu tu uu tien va Scope Lock

## Cac buoc
1. Ghi Scope Lock: pham vi trong, pham vi ngoai, lenh chi doc duoc phep chay.
2. Doc toan bo file lien quan bang view_file, tra cuu import/call bang grep_search. Khong ket luan tu ten file hay tri nho.
3. Phan loai phat hien: CRITICAL / HIGH / MEDIUM / LOW, moi muc kem file:dong va bang chung.
4. Doi chieu so lieu tai lieu (README, GEMINI.md, ANCHOR.md, PROJECT_MEMORY.md) voi output that cua npm test / pytest / npm run build neu so lieu nam trong pham vi.
5. Tong hop bao cao theo templates/final-report.md.

## Dieu kien dung
- File trong pham vi khong doc duoc hoac output lenh khong ket luan duoc: dung, bao ro phan chua xac minh, khong doan thay.
- Phat hien van de ngoai pham vi: chi ghi backlog, khong mo rong review.

## Cam
- Khong sua, xoa, di chuyen bat ky file nao trong workflow nay.
- Khong chay lenh thay doi trang thai (deploy, cai package, ghi de file).

## Dau ra bat buoc
- Danh sach phat hien theo muc do, kem bang chung
- So lieu da doi chieu (neu co)
- Backlog: van de phat hien nhung chua xu ly
