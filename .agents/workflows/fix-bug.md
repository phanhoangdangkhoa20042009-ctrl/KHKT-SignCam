# Workflow: fix-bug

## Muc dich
Sua mot loi cu the trong pham vi da khoa, khong refactor ngoai yeu cau, khong de them nhiem vu.

## Dau vao bat buoc
- Mo ta loi va log loi day du (neu co)
- File/module nghi ngo do nguoi dung chi dinh hoac tu log loi
- GEMINI.md muc 1-2: Thu tu uu tien va Scope Lock

## Cac buoc
1. Ghi Scope Lock: loi can sua, file trong pham vi, file ngoai pham vi, dieu kien dung.
2. GATE A: view_file file loi + grep_search noi import/goi no. Doc het log loi truoc khi sua.
3. Tim nguyen nhan goc, khong sua trieu chung. Neu chua chac nguyen nhan: ghi ro chua kiem chung va tiep tuc dieu tra, khong sua doan.
4. GATE B: neu cham >2 file hoac doi kien truc: viet plan ngan va cho duyet.
5. Viet test tai hien loi truoc (failing test), chay do, roi sua diff nho nhat de test xanh.
6. GATE C: chay test lien quan truoc, sau do npm test va pytest src/khkt_signcam/ -q, paste output that.
7. Doc lai file da sua va doi chieu Scope Lock truoc khi bao xong.

## Dieu kien dung
- Test cu bi fail do thay doi nay ma khong sua duoc trong pham vi: dung, bao cao nguyen nhan, khong xoa/skip test.
- Can dependency moi, deploy, hoac sua file ngoai pham vi: dung va xin phep rieng.

## Cam
- Khong de TODO/stub/ham rong trong code ban giao.
- Khong ghi de ca file khi chi can sua vai dong.

## Dau ra bat buoc
- Nguyen nhan goc + file:dong da sua
- Output test that (truoc va sau khi sua)
- Viec con lai + backlog phat hien nhung chua lam
